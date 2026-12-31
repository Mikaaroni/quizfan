import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FileBarChart2,
  Flag,
  Flame,
  Keyboard,
  Loader2,
  Lock,
  Maximize2,
  Megaphone,
  MessageCircle,
  Minimize2,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  Send,
  SkipBack,
  SkipForward,
  Sliders,
  Swords,
  ThumbsUp,
  Trophy,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  AVATAR_PRESETS,
  OPTION_LABELS,
  REALTIME_CHANNEL_PREFIX,
  REALTIME_EVENT_NAME,
  type GameStateSyncPayload,
  type LobbyActionKind,
  type LobbyReactionKind,
  type ParticipantDTO,
  type RealtimeSessionEvent,
} from '@quiz-platform/shared';
import { apiFetch, getAuthToken, resolveMediaUrl } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import { soundEngine } from '../lib/sound';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import { ThemeSelector } from '../components/ThemeSelector';
import { ThemeSelect } from '../components/ThemeSelect';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ArcadePodium } from '../components/ArcadePodium';
import { ArcadeLoader } from '../components/ArcadeLoader';
import { DecryptedText } from '../components/reactbits/DecryptedText';
import { CountUp } from '../components/reactbits/CountUp';
import { ConfettiBurst } from '../components/reactbits/ConfettiBurst';
import { Squares } from '../components/reactbits/Squares';
import {
  FlyingProjectileLayer,
  getLobbyActionMeta,
  LOBBY_ACTIONS,
  LobbyActionIcon,
  LobbyImpactOverlay,
  type ActiveFlight,
} from '../components/LobbyArenaFX';

interface FloatingHostReaction {
  id: string;
  nickname: string;
  kind: LobbyReactionKind;
  xPercent: number;
}

interface JoinToast {
  id: string;
  participantId: string;
  nickname: string;
  avatar: string;
  characterLabel: string;
}

interface RoomFeedItem {
  id: string;
  kind: 'host_msg' | 'player_msg' | 'action';
  senderName: string;
  text: string;
  action?: LobbyActionKind;
}

interface AvatarBubble {
  id: string;
  text: string;
}

interface AvatarHitState {
  id: string;
  action: LobbyActionKind;
  fromName: string;
}

const HOST_QUICK_SHOUTS = [
  'Starting in 10 seconds!',
  'Pick your favorite character!',
  'Get ready for Question 1!',
] as const;

const REACTION_META: Record<
  LobbyReactionKind,
  { label: string; Icon: typeof Zap; badgeBg: string }
> = {
  hype: { label: 'Hype!', Icon: Zap, badgeBg: '#FF4D2D' },
  fire: { label: 'On Fire!', Icon: Flame, badgeBg: '#EA580C' },
  crown: { label: 'Ready to Win!', Icon: Crown, badgeBg: '#CA8A04' },
  clap: { label: 'Let us Go!', Icon: ThumbsUp, badgeBg: '#0D9488' },
};

function getPresetById(avatarId: string) {
  return AVATAR_PRESETS.find((p) => p.id === avatarId) ?? AVATAR_PRESETS[0];
}

function formatPin(pin: string) {
  if (pin.length === 6) return `${pin.slice(0, 3)} ${pin.slice(3)}`;
  return pin;
}

export function HostControlDashboard() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [state, setState] = useState<GameStateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [customSec, setCustomSec] = useState('30');
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'stage' | 'deck'>('stage');
  const [showAdvancedControls, setShowAdvancedControls] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [peekAnswer, setPeekAnswer] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);
  const [sfxFlash, setSfxFlash] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(true);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());

  // Live lobby celebration, chat & avatar battle state
  const [joinToasts, setJoinToasts] = useState<JoinToast[]>([]);
  const [newlyJoinedIds, setNewlyJoinedIds] = useState<Set<string>>(new Set());
  const [floatingReactions, setFloatingReactions] = useState<FloatingHostReaction[]>([]);
  const [joinBurstActive, setJoinBurstActive] = useState(false);

  const [hostMsgInput, setHostMsgInput] = useState('');
  const [hostBanner, setHostBanner] = useState<{ id: string; text: string } | null>(null);
  const [roomFeed, setRoomFeed] = useState<RoomFeedItem[]>([]);
  const [speechBubbles, setSpeechBubbles] = useState<Record<string, AvatarBubble>>({});
  const [autoBattle, setAutoBattle] = useState(true);
  const [activeFlights, setActiveFlights] = useState<ActiveFlight[]>([]);
  const [attackingIds, setAttackingIds] = useState<Set<string>>(new Set());
  const [hitStates, setHitStates] = useState<Record<string, AvatarHitState>>({});

  const { seconds, progress } = useSyncedTimer(state?.timer);
  const reconcileTimerRef = useRef<number | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null>(
    null
  );
  const arenaGridRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasHydratedParticipantsRef = useRef(false);
  const knownParticipantIdsRef = useRef<Set<string>>(new Set());
  const prevAnsweredCountRef = useRef<number>(0);
  const sfxEnabledRef = useRef<boolean>(true);
  const presenceFetchTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (state) {
      sfxEnabledRef.current = state.settings.sfxEnabled;
    }
  }, [state?.settings.sfxEnabled]);

  const pushFloatingReaction = useCallback(
    (nickname: string, kind: LobbyReactionKind, playSound = true) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const xPercent = 12 + Math.floor(Math.random() * 76);
      setFloatingReactions((prev) => [...prev.slice(-14), { id, nickname, kind, xPercent }]);
      if (playSound) {
        soundEngine.playReaction(sfxEnabledRef.current);
      }
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
      }, 2400);
    },
    []
  );

  const handleIncomingLobbyMessage = useCallback(
    (msg: {
      id: string;
      senderId: string;
      senderName: string;
      senderRole: 'host' | 'player';
      text: string;
    }) => {
      soundEngine.playMessage(sfxEnabledRef.current);
      if (msg.senderRole === 'host') {
        setHostBanner({ id: msg.id, text: msg.text });
        setRoomFeed((prev) => [
          ...prev.slice(-7),
          { id: msg.id, kind: 'host_msg', senderName: 'Host', text: msg.text },
        ]);
      } else {
        setSpeechBubbles((prev) => ({
          ...prev,
          [msg.senderId]: { id: msg.id, text: msg.text },
        }));
        setRoomFeed((prev) => [
          ...prev.slice(-7),
          { id: msg.id, kind: 'player_msg', senderName: msg.senderName, text: msg.text },
        ]);
        window.setTimeout(() => {
          setSpeechBubbles((prev) => {
            if (prev[msg.senderId]?.id !== msg.id) return prev;
            const copy = { ...prev };
            delete copy[msg.senderId];
            return copy;
          });
        }, 5200);
      }
    },
    []
  );

  const triggerAvatarInteraction = useCallback(
    (payload: {
      id: string;
      fromId: string;
      fromName: string;
      toId: string;
      toName: string;
      action: LobbyActionKind;
    }) => {
      const meta = getLobbyActionMeta(payload.action);
      soundEngine.playLobbyAction(payload.action, sfxEnabledRef.current);

      setRoomFeed((prev) => [
        ...prev.slice(-7),
        {
          id: payload.id,
          kind: 'action',
          senderName: payload.fromName,
          text: `${meta.verb} ${payload.toName}!`,
          action: payload.action,
        },
      ]);

      // Attacker lunge highlight
      setAttackingIds((prev) => {
        const next = new Set(prev);
        next.add(payload.fromId);
        return next;
      });
      window.setTimeout(() => {
        setAttackingIds((prev) => {
          const next = new Set(prev);
          next.delete(payload.fromId);
          return next;
        });
      }, 450);

      // Compute exact DOM flight coordinates between cards inside the Arena Grid
      const container = arenaGridRef.current;
      const fromEl = cardRefs.current[payload.fromId];
      const toEl = cardRefs.current[payload.toId];
      const flightDurationMs =
        payload.action === 'laser' ? 320 : payload.action === 'claw' ? 350 : 520;

      if (container && fromEl && toEl) {
        const cRect = container.getBoundingClientRect();
        const fRect = fromEl.getBoundingClientRect();
        const tRect = toEl.getBoundingClientRect();
        const flight: ActiveFlight = {
          id: payload.id,
          action: payload.action,
          fromX: fRect.left - cRect.left + fRect.width / 2,
          fromY: fRect.top - cRect.top + fRect.height * 0.42,
          toX: tRect.left - cRect.left + tRect.width / 2,
          toY: tRect.top - cRect.top + tRect.height * 0.42,
        };
        setActiveFlights((prev) => [...prev.slice(-6), flight]);
        window.setTimeout(() => {
          setActiveFlights((prev) => prev.filter((item) => item.id !== payload.id));
        }, flightDurationMs + 140);
      }

      // Trigger impact graphic + recoil on target card when projectile lands
      window.setTimeout(() => {
        setHitStates((prev) => ({
          ...prev,
          [payload.toId]: {
            id: payload.id,
            action: payload.action,
            fromName: payload.fromName,
          },
        }));
        window.setTimeout(() => {
          setHitStates((prev) => {
            if (prev[payload.toId]?.id !== payload.id) return prev;
            const copy = { ...prev };
            delete copy[payload.toId];
            return copy;
          });
        }, 1450);
      }, Math.max(180, flightDurationMs - 90));
    },
    []
  );

  const sendHostMessage = (rawText: string) => {
    const trimmed = rawText.trim().slice(0, 120);
    if (!trimmed) return;
    const payload: RealtimeSessionEvent = {
      type: 'lobby_message',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: 'host',
      senderName: 'Host',
      senderRole: 'host',
      text: trimmed,
      sentAt: Date.now(),
    };
    handleIncomingLobbyMessage(payload);
    setHostMsgInput('');
    channelRef.current
      ?.send({
        type: 'broadcast',
        event: REALTIME_EVENT_NAME,
        payload,
      })
      .catch(() => {});
  };

  const launchRandomArenaSkirmish = useCallback(
    (playersList: ParticipantDTO[]) => {
      if (playersList.length < 2) return;
      const fromIdx = Math.floor(Math.random() * playersList.length);
      let toIdx = Math.floor(Math.random() * (playersList.length - 1));
      if (toIdx >= fromIdx) toIdx += 1;
      const from = playersList[fromIdx];
      const to = playersList[toIdx];
      const action = LOBBY_ACTIONS[Math.floor(Math.random() * LOBBY_ACTIONS.length)].id;

      const payload: RealtimeSessionEvent = {
        type: 'lobby_action',
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fromId: from.id,
        fromName: from.nickname,
        toId: to.id,
        toName: to.nickname,
        action,
      };
      triggerAvatarInteraction(payload);
      channelRef.current
        ?.send({
          type: 'broadcast',
          event: REALTIME_EVENT_NAME,
          payload,
        })
        .catch(() => {});
    },
    [triggerAvatarInteraction]
  );

  const fetchHostState = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await apiFetch<{ state: GameStateSyncPayload }>(
        `/api/sessions/${sessionId}/host-state`
      );
      setState(res.state);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Host session');
    }
  }, [sessionId]);

  const triggerSoundboard = (kind: 'drumroll' | 'horn' | 'cheer') => {
    const enabled = state?.settings.sfxEnabled ?? true;
    if (kind === 'drumroll') soundEngine.playDrumroll(enabled);
    else if (kind === 'horn') soundEngine.playAirhorn(enabled);
    else soundEngine.playCheer(enabled);
    setSfxFlash(kind);
    window.setTimeout(() => setSfxFlash(null), 700);
  };

  const sendHostAction = useCallback(
    async (action: string, body: Record<string, unknown> = {}) => {
      if (!sessionId) return;
      try {
        setBusyAction(action);
        setActionError(null);
        if (action === 'start_game') {
          soundEngine.playStart(sfxEnabledRef.current);
        } else if (action === 'reveal_answer') {
          soundEngine.playCorrect(sfxEnabledRef.current);
        }
        const res = await apiFetch<{ state: GameStateSyncPayload }>(
          `/api/sessions/${sessionId}/host/${action}`,
          {
            method: 'POST',
            body: JSON.stringify(body),
          }
        );
        setState(res.state);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Host action failed');
      } finally {
        setBusyAction(null);
      }
    },
    [sessionId]
  );

  // Detect newly joined participants -> chime, celebration toast, card highlight, burst!
  useEffect(() => {
    if (!state) return;
    const active = (state.participants ?? []).filter(
      (p) => p.approvalStatus === 'APPROVED' && !p.isBlocked
    );

    if (!hasHydratedParticipantsRef.current) {
      knownParticipantIdsRef.current = new Set(active.map((p) => p.id));
      hasHydratedParticipantsRef.current = true;
      return;
    }

    const newcomers: ParticipantDTO[] = [];
    for (const p of active) {
      if (!knownParticipantIdsRef.current.has(p.id)) {
        knownParticipantIdsRef.current.add(p.id);
        newcomers.push(p);
      }
    }

    if (newcomers.length > 0) {
      soundEngine.playJoin(state.settings.sfxEnabled);
      setJoinBurstActive(true);
      window.setTimeout(() => setJoinBurstActive(false), 1600);

      const addedIds = newcomers.map((n) => n.id);
      setNewlyJoinedIds((prev) => {
        const next = new Set(prev);
        for (const id of addedIds) next.add(id);
        return next;
      });
      window.setTimeout(() => {
        setNewlyJoinedIds((prev) => {
          const next = new Set(prev);
          for (const id of addedIds) next.delete(id);
          return next;
        });
      }, 2800);

      const newToasts: JoinToast[] = newcomers.map((n) => ({
        id: `${Date.now()}-${n.id}`,
        participantId: n.id,
        nickname: n.nickname,
        avatar: n.avatar,
        characterLabel: getPresetById(n.avatar).label,
      }));
      setJoinToasts((prev) => [...prev.slice(-2), ...newToasts].slice(-3));
      for (const toast of newToasts) {
        window.setTimeout(() => {
          setJoinToasts((prev) => prev.filter((t) => t.id !== toast.id));
        }, 4000);
      }
    }
  }, [state?.participants, state?.settings.sfxEnabled]);

  // Subtle audio pulse when players submit answers during active question
  useEffect(() => {
    if (!state) return;
    const current = state.answerStats?.answeredCount ?? 0;
    if (state.phase === 'QUESTION_ACTIVE' && current > prevAnsweredCountRef.current) {
      soundEngine.playTick(state.settings.sfxEnabled);
    }
    prevAnsweredCountRef.current = current;
  }, [state?.answerStats?.answeredCount, state?.phase, state?.settings.sfxEnabled]);

  // Initial load + Supabase Realtime subscription (Broadcast + Presence)
  useEffect(() => {
    const token = getAuthToken();
    if (!token || !sessionId) {
      navigate('/auth');
      return;
    }

    fetchHostState();

    const supabase = getSupabaseClient();
    if (!supabase) {
      const pollId = window.setInterval(fetchHostState, 2000);
      return () => {
        soundEngine.setLobbyMusic(false);
        window.clearInterval(pollId);
      };
    }

    const channel = supabase.channel(`${REALTIME_CHANNEL_PREFIX}${sessionId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: `host:${sessionId}` },
      },
    });
    channelRef.current = channel;

    channel
      .on('broadcast', { event: REALTIME_EVENT_NAME }, ({ payload }) => {
        const evt = payload as RealtimeSessionEvent;
        if (!evt) return;
        if (evt.type === 'timer_sync') {
          setState((prev) => (prev ? { ...prev, timer: evt.timer } : prev));
        } else if (evt.type === 'audio_state') {
          setState((prev) =>
            prev ? { ...prev, settings: { ...prev.settings, ...evt.audio } } : prev
          );
        } else if (evt.type === 'lobby_reaction') {
          pushFloatingReaction(evt.nickname, evt.reaction, true);
        } else if (evt.type === 'lobby_message') {
          handleIncomingLobbyMessage(evt);
        } else if (evt.type === 'lobby_action') {
          triggerAvatarInteraction(evt);
        } else {
          fetchHostState();
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const presenceState = channel.presenceState<{ participantId?: string }>();
        const active = new Set<string>();
        let hasUnseenParticipant = false;
        for (const entries of Object.values(presenceState)) {
          for (const entry of entries) {
            if (entry.participantId) {
              active.add(entry.participantId);
              if (
                hasHydratedParticipantsRef.current &&
                !knownParticipantIdsRef.current.has(entry.participantId)
              ) {
                hasUnseenParticipant = true;
              }
            }
          }
        }
        setOnlineIds(active);
        if (hasUnseenParticipant) {
          if (presenceFetchTimeoutRef.current) {
            window.clearTimeout(presenceFetchTimeoutRef.current);
          }
          presenceFetchTimeoutRef.current = window.setTimeout(() => {
            fetchHostState();
          }, 150);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
          channel.track({ role: 'host' });
          fetchHostState();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setIsConnected(false);
        }
      });

    // Tight 4s fallback safety sync so joins and answers never lag even on flaky Wi-Fi
    const fallbackPoll = window.setInterval(fetchHostState, 4000);

    return () => {
      soundEngine.setLobbyMusic(false);
      window.clearInterval(fallbackPoll);
      if (presenceFetchTimeoutRef.current) {
        window.clearTimeout(presenceFetchTimeoutRef.current);
      }
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [
    sessionId,
    navigate,
    fetchHostState,
    pushFloatingReaction,
    handleIncomingLobbyMessage,
    triggerAvatarInteraction,
  ]);

  // Autonomous playful avatar-to-avatar skirmishes in the Waiting Lobby (2+ players)
  useEffect(() => {
    if (!state || state.phase !== 'LOBBY' || !autoBattle) return;
    const eligible = (state.participants ?? []).filter(
      (p) => p.approvalStatus === 'APPROVED' && !p.isBlocked
    );
    if (eligible.length < 2) return;

    const timerId = window.setInterval(() => {
      launchRandomArenaSkirmish(eligible);
    }, 4200);

    return () => window.clearInterval(timerId);
  }, [state?.phase, state?.participants, autoBattle, launchRandomArenaSkirmish]);

  // Auto-reconcile COUNTDOWN -> QUESTION_ACTIVE, QUESTION_ACTIVE -> ENDED, and Full Autoplay phaseEndsAt
  useEffect(() => {
    if (reconcileTimerRef.current) {
      window.clearTimeout(reconcileTimerRef.current);
      reconcileTimerRef.current = null;
    }
    if (!state) return;

    const offset = state.timer.serverNow - Date.now();
    if (state.phase === 'COUNTDOWN' && state.timer.countdownEndsAt) {
      const delay = Math.max(50, state.timer.countdownEndsAt - (Date.now() + offset) + 80);
      reconcileTimerRef.current = window.setTimeout(fetchHostState, delay);
    } else if (
      state.phase === 'QUESTION_ACTIVE' &&
      !state.isSelfPaced &&
      state.timer.enabled &&
      state.timer.isRunning &&
      !state.timer.isPaused &&
      state.timer.endsAt
    ) {
      const delay = Math.max(50, state.timer.endsAt - (Date.now() + offset) + 120);
      reconcileTimerRef.current = window.setTimeout(fetchHostState, delay);
    } else if (
      (state.phase === 'ANSWER_REVEALED' || state.phase === 'LEADERBOARD') &&
      state.timer.phaseEndsAt
    ) {
      const delay = Math.max(80, state.timer.phaseEndsAt - (Date.now() + offset) + 120);
      reconcileTimerRef.current = window.setTimeout(fetchHostState, delay);
    }

    return () => {
      if (reconcileTimerRef.current) {
        window.clearTimeout(reconcileTimerRef.current);
        reconcileTimerRef.current = null;
      }
    };
  }, [
    state?.phase,
    state?.isSelfPaced,
    state?.timer.countdownEndsAt,
    state?.timer.endsAt,
    state?.timer.phaseEndsAt,
    state?.timer.isRunning,
    state?.timer.isPaused,
    state?.timer.enabled,
    state?.timer.serverNow,
    fetchHostState,
  ]);

  // Host Keyboard Shortcuts (Space = Pause/Resume, Enter = Primary Advance, F = Cinema Stage, 1/2/3 = SFX)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!state || busyAction !== null) return;

      if (e.code === 'Space' && !state.isSelfPaced) {
        if (state.phase === 'QUESTION_ACTIVE') {
          e.preventDefault();
          void sendHostAction('pause_game');
        } else if (state.phase === 'PAUSED') {
          e.preventDefault();
          void sendHostAction('resume_game');
        }
      } else if (e.key === 'Enter') {
        if (state.phase === 'LOBBY') {
          e.preventDefault();
          void sendHostAction('start_game');
        } else if (!state.isSelfPaced && (state.phase === 'QUESTION_ACTIVE' || state.phase === 'QUESTION_ENDED')) {
          e.preventDefault();
          void sendHostAction('reveal_answer');
        } else if (state.phase === 'ANSWER_REVEALED' || state.phase === 'LEADERBOARD') {
          e.preventDefault();
          void sendHostAction('next_question');
        }
      } else if (e.key === 'f' || e.key === 'F') {
        if (state.phase !== 'LOBBY') {
          e.preventDefault();
          setProjectorMode((v) => !v);
        }
      } else if (e.key === '1') {
        triggerSoundboard('drumroll');
      } else if (e.key === '2') {
        triggerSoundboard('horn');
      } else if (e.key === '3') {
        triggerSoundboard('cheer');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, busyAction, sendHostAction]);

  useEffect(() => {
    if (!state) return;
    const shouldPlayMusic =
      state.settings.musicEnabled &&
      (state.phase === 'LOBBY' || state.phase === 'QUESTION_ACTIVE');
    soundEngine.setLobbyMusic(shouldPlayMusic);
  }, [state?.settings.musicEnabled, state?.phase]);

  const joinUrl = state ? `${window.location.origin}/join?pin=${state.gamePin}` : '';
  const displayJoinHost =
    typeof window !== 'undefined' ? `${window.location.host}/join` : '/join';

  const copyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard.writeText(joinUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyPinOnly = () => {
    if (!state) return;
    navigator.clipboard.writeText(state.gamePin);
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 1800);
  };

  if (error) {
    return (
      <div className="theme-transition flex min-h-dvh flex-col items-center justify-center bg-page p-6 text-ink">
        <p className="text-sm font-semibold text-danger-ink">{error}</p>
        <button
          onClick={() => navigate('/host')}
          className="btn-arcade mt-4 rounded-xl border-2 border-black/15 bg-accent px-5 py-2.5 text-sm font-extrabold text-white"
        >
          Back to Host Studio
        </button>
      </div>
    );
  }

  if (!state) {
    return (
      <ArcadeLoader
        fullScreen
        title="Warming up the Control Room..."
        subtitle="Connecting live session, scoreboard & arcade audio"
      />
    );
  }

  const participants = state.participants ?? [];
  const pendingPlayers = participants.filter((p) => p.approvalStatus === 'PENDING');
  const activePlayers = participants.filter((p) => p.approvalStatus === 'APPROVED' && !p.isBlocked);
  const answeredPlayers = activePlayers.filter((p) => p.hasAnsweredCurrent);
  const selectedParticipant =
    participants.find((p) => p.id === selectedParticipantId) ?? null;
  const stats = state.answerStats;
  const q = state.hostQuestion;
  const isLobby = state.phase === 'LOBBY';
  const isRevealed = state.phase === 'ANSWER_REVEALED';
  const showCorrectOnStage = isRevealed || peekAnswer;
  const isLastQuestion = state.currentQuestionIndex + 1 >= state.totalQuestions;

  const timerBarColor =
    seconds <= 3 ? 'bg-danger-solid' : seconds <= 5 ? 'bg-warning-solid' : 'bg-accent';
  const ringStrokeColor =
    seconds <= 3 ? '#EF4444' : seconds <= 5 ? '#F59E0B' : '#FF4D2D';
  const ringCircumference = 2 * Math.PI * 36;
  const ringDashOffset = ringCircumference * (1 - Math.max(0, Math.min(1, progress)));

  const getTeamById = (teamId?: string | null) =>
    teamId ? state.teams.find((t) => t.id === teamId) ?? null : null;

  return (
    <div className="theme-transition pb-safe relative min-h-dvh overflow-x-clip bg-page text-ink">
      <ConfettiBurst active={state.phase === 'FINISHED' || joinBurstActive} />

      {/* Always-Alive Subtle Arcade Grid Backdrop */}
      <div
        className={`pointer-events-none fixed inset-0 z-0 ${
          isLobby || state.phase === 'FINISHED' ? 'opacity-65' : 'opacity-40'
        }`}
      >
        <Squares
          direction="diagonal"
          speed={state.phase === 'QUESTION_ACTIVE' ? 0.35 : 0.22}
          squareSize={52}
          borderColor="rgba(148, 163, 184, 0.11)"
          hoverFillColor="rgba(255, 77, 45, 0.12)"
        />
      </div>

      {/* Floating Hype Reactions Overlay (from players & host) */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        <AnimatePresence>
          {floatingReactions.map((r) => {
            const meta = REACTION_META[r.kind];
            const IconComp = meta.Icon;
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 120, scale: 0.7 }}
                animate={{ opacity: [0, 1, 1, 0], y: -260, scale: [0.8, 1.12, 1] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.3, ease: 'easeOut' }}
                style={{ left: `${r.xPercent}%`, bottom: '9%' }}
                className="absolute -translate-x-1/2"
              >
                <div
                  className="flex items-center gap-2 rounded-full border-2 border-white/30 px-4 py-2 text-sm font-extrabold text-white shadow-xl"
                  style={{ backgroundColor: meta.badgeBg }}
                >
                  <IconComp className="h-4 w-4 fill-current" />
                  <span>{r.nickname}</span>
                  <span className="text-xs font-bold opacity-85">{meta.label}</span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Live New Challenger Join Toasts */}
      <div className="pointer-events-none fixed top-20 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {joinToasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -24, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className="flex items-center gap-3 rounded-2xl border-2 border-accent bg-surface px-4 py-2.5 shadow-2xl"
            >
              <PlayerAvatar avatarId={toast.avatar} size="sm" />
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
                    New Challenger
                  </span>
                  <span className="truncate text-sm font-extrabold text-ink">
                    {toast.nickname}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-ink-muted">
                  Entered as <span className="text-ink">{toast.characterLabel}</span>
                </p>
              </div>
              <UserPlus className="h-4 w-4 shrink-0 text-success-solid" />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Top Broadcast Command Bar */}
      <header className="theme-transition pt-safe sticky top-0 z-30 border-b border-line bg-header backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-3 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => navigate('/host')}
              className="min-h-[38px] shrink-0 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted transition hover:text-ink"
            >
              Exit
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="truncate text-sm font-extrabold text-ink sm:text-base">
                  {state.quizTitle}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-ink uppercase sm:text-[11px]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                  {state.phase.replace('_', ' ')}
                </span>
                <span className="hidden rounded-md border border-line bg-surface-alt px-2 py-0.5 text-[11px] font-semibold text-ink-muted sm:inline-block">
                  {state.settings.mode}
                </span>
              </div>
            </div>
          </div>

          {/* Compact PIN Pill (in Live phases — Lobby shows a giant hero PIN on stage) */}
          {!isLobby && (
            <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-3 py-1.5">
              <span className="text-[11px] font-bold text-accent-ink uppercase">PIN</span>
              <button
                onClick={copyPinOnly}
                className="font-mono-pin text-base font-extrabold tracking-widest text-ink hover:text-accent-ink sm:text-lg"
                title="Click to copy PIN"
              >
                {copiedPin ? 'COPIED' : formatPin(state.gamePin)}
              </button>
              <button
                onClick={() => setShowQrModal(true)}
                className="rounded-lg border border-accent-border bg-surface p-1.5 text-accent-ink hover:bg-accent hover:text-white"
                title="Show Join QR Code"
                aria-label="Show Join QR Code"
              >
                <QrCode className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Global Controls */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ThemeSelector variant="compact" />
            <div className="flex items-center gap-1.5">
              <button
                onClick={() =>
                  sendHostAction('update_audio', { musicEnabled: !state.settings.musicEnabled })
                }
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  state.settings.musicEnabled
                    ? 'border-accent-border bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-ink-subtle'
                }`}
                title="Toggle Music"
                aria-label="Toggle Music"
              >
                <Music className="h-4 w-4" />
              </button>
              <button
                onClick={() =>
                  sendHostAction('update_audio', { sfxEnabled: !state.settings.sfxEnabled })
                }
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  state.settings.sfxEnabled
                    ? 'border-accent-border bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-ink-subtle'
                }`}
                title="Toggle Sound Effects"
                aria-label="Toggle Sound Effects"
              >
                {state.settings.sfxEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={() =>
                  sendHostAction('toggle_lobby_lock', { locked: !state.isLobbyLocked })
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                  state.isLobbyLocked
                    ? 'border-warning-border bg-warning-bg text-warning-ink'
                    : 'border-line-strong bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {state.isLobbyLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {state.isLobbyLocked ? 'Locked' : 'Lock Lobby'}
                </span>
              </button>
              <button
                onClick={() => {
                  if (window.confirm('End this session and publish final standings?')) {
                    sendHostAction('end_game');
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-solid px-3 text-xs font-bold text-white hover:bg-danger-solid-hover"
              >
                <Flag className="h-3.5 w-3.5" />
                End
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Portrait Tablet Tab Switcher (only needed during Live Game, Lobby is unified!) */}
        {!isLobby && (
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab('stage')}
              className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-bold transition ${
                mobileTab === 'stage'
                  ? 'bg-accent text-white'
                  : 'border border-line bg-surface text-ink-muted'
              }`}
            >
              Live Stage
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('deck')}
              className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-bold transition ${
                mobileTab === 'deck'
                  ? 'bg-accent text-white'
                  : 'border border-line bg-surface text-ink-muted'
              }`}
            >
              Deck & Players ({activePlayers.length}
              {pendingPlayers.length > 0 ? ` +${pendingPlayers.length}` : ''})
            </button>
          </div>
        )}
        </div>
      </header>

      {!isConnected && (
        <div className="relative z-20 flex items-center justify-center gap-2 border-b border-warning-border bg-warning-bg px-4 py-2 text-xs font-bold text-warning-ink">
          <WifiOff className="h-3.5 w-3.5" />
          Realtime reconnecting — syncing live updates automatically...
        </div>
      )}

      {actionError && (
        <div className="relative z-20 flex items-center justify-between border-b border-danger-border bg-danger-bg px-4 py-2 text-xs font-bold text-danger-ink">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* PHASE 1: FULL-SCREEN ARCADE LOBBY SHOW STAGE                         */}
      {/* =================================================================== */}
      {isLobby ? (
        <main className="relative z-10 mx-auto max-w-7xl space-y-5 p-3 sm:p-6">
          {/* Hero Join Stage Ticket: Giant PIN + QR Code + Start CTA */}
          <section className="card-pop theme-transition overflow-hidden rounded-3xl border-2 border-line bg-surface shadow-xl">
            <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:items-center">
              {/* Left 8 Cols: Giant PIN, Quiz Pills, Primary Start Action */}
              <div className="space-y-5 lg:col-span-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase ${
                      state.isLobbyLocked
                        ? 'bg-warning-bg text-warning-ink'
                        : 'bg-success-bg text-success-ink'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5 animate-pulse" />
                    {state.isLobbyLocked ? 'Lobby Locked' : 'Lobby Open — Ready to Join'}
                  </span>
                  <span className="rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-bold text-ink-muted">
                    {state.totalQuestions}{' '}
                    {state.totalQuestions === 1 ? 'Question' : 'Questions'}
                  </span>
                  <span className="rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-bold text-ink-muted">
                    {state.settings.mode} Mode
                  </span>
                  {state.settings.speedScoring && (
                    <span className="rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-xs font-bold text-accent-ink">
                      Speed Bonus ON
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs font-bold tracking-wider text-ink-muted uppercase">
                    Join at{' '}
                    <span className="font-mono-pin text-ink">{displayJoinHost}</span> with Game
                    PIN
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={copyPinOnly}
                      title="Click to copy Game PIN"
                      className="group inline-flex items-center gap-3 rounded-2xl border-2 border-accent-border bg-accent-soft px-5 py-3 transition hover:border-accent"
                    >
                      <span className="font-mono-pin text-4xl font-black tracking-[0.16em] text-ink sm:text-6xl">
                        <DecryptedText text={formatPin(state.gamePin)} speed={28} />
                      </span>
                      <span className="rounded-lg bg-surface px-2.5 py-1 text-xs font-extrabold text-accent-ink shadow-sm transition group-hover:bg-accent group-hover:text-white">
                        {copiedPin ? 'Copied!' : 'Copy PIN'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={copyJoinLink}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-line-strong bg-surface-alt px-4 py-3 text-sm font-extrabold text-ink transition hover:border-accent hover:text-accent-ink"
                    >
                      {copiedLink ? (
                        <Check className="h-4 w-4 text-success-solid" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedLink ? 'Invite Link Copied!' : 'Copy Invite Link'}
                    </button>
                  </div>
                </div>

                {/* Primary Start Game CTA + Live Host Room Message Bar */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => sendHostAction('start_game')}
                      className="btn-arcade inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border-2 border-black/15 bg-success-solid px-7 py-3 text-base font-black text-white shadow-lg transition hover:bg-success-solid-hover disabled:opacity-60 sm:text-lg"
                    >
                      {busyAction === 'start_game' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Play className="h-5 w-5 fill-current" />
                      )}
                      {busyAction === 'start_game'
                        ? 'Starting Game...'
                        : activePlayers.length > 0
                          ? `Start Game (${activePlayers.length} Ready)`
                          : 'Start Game Now'}
                      <ArrowRight className="h-5 w-5" />
                    </button>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendHostMessage(hostMsgInput);
                      }}
                      className="flex min-w-[260px] flex-1 items-center gap-2 rounded-2xl border-2 border-line-strong bg-surface-alt p-1.5 focus-within:border-accent"
                    >
                      <Megaphone className="ml-2 h-4 w-4 shrink-0 text-accent-ink" />
                      <input
                        type="text"
                        maxLength={120}
                        value={hostMsgInput}
                        onChange={(e) => setHostMsgInput(e.target.value)}
                        placeholder="Send a live message to everyone in the room..."
                        className="w-full bg-transparent px-1 py-2 text-sm font-semibold text-ink placeholder:text-ink-subtle focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!hostMsgInput.trim()}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-extrabold text-white transition hover:bg-accent-hover disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>
                  </div>

                  {/* Quick Host Shout Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-ink-subtle uppercase">
                      Quick shout:
                    </span>
                    {HOST_QUICK_SHOUTS.map((presetText) => (
                      <button
                        key={presetText}
                        type="button"
                        onClick={() => sendHostMessage(presetText)}
                        className="rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-bold text-ink-muted transition hover:border-accent hover:text-accent-ink"
                      >
                        {presetText}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 4 Cols: Scannable QR Ticket */}
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line-strong bg-surface-alt p-5 text-center lg:col-span-4">
                <div className="rounded-2xl border-2 border-black/10 bg-white p-3.5 shadow-md">
                  <QRCodeSVG
                    value={joinUrl}
                    size={168}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#111827"
                  />
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-sm font-extrabold text-ink">
                  <QrCode className="h-4 w-4 text-accent-ink" />
                  Scan with Phone to Join
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Auto-fills PIN <span className="font-mono-pin font-bold">{state.gamePin}</span>
                </p>
              </div>
            </div>
          </section>

          {/* Approval Queue Banner (when host approval is enabled) */}
          {pendingPlayers.length > 0 && (
            <section className="rounded-2xl border-2 border-warning-border bg-warning-bg p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold tracking-wider text-warning-ink uppercase">
                  Waiting for Your Approval ({pendingPlayers.length})
                </h2>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {pendingPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar avatarId={p.avatar} size="sm" />
                      <span className="truncate text-sm font-extrabold text-ink">
                        {p.nickname}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() =>
                          sendHostAction('approve_participant', {
                            participantId: p.id,
                            approved: true,
                          })
                        }
                        className="rounded-lg bg-success-solid p-2 text-white hover:bg-success-solid-hover"
                        title="Approve"
                        aria-label={`Approve ${p.nickname}`}
                      >
                        <UserCheck className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() =>
                          sendHostAction('approve_participant', {
                            participantId: p.id,
                            approved: false,
                          })
                        }
                        className="rounded-lg bg-danger-solid p-2 text-white hover:bg-danger-solid-hover"
                        title="Reject"
                        aria-label={`Reject ${p.nickname}`}
                      >
                        <UserX className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Team Roster Strip (TEAM mode) */}
          {state.settings.mode === 'TEAM' && state.teams.length > 0 && (
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {state.teams.map((t) => (
                <div
                  key={t.id}
                  className="card-shadow flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3.5"
                  style={{ borderLeftWidth: 5, borderLeftColor: t.color }}
                >
                  <div>
                    <div className="text-sm font-extrabold text-ink">{t.name}</div>
                    <div className="text-xs font-semibold text-ink-muted">Squad Roster</div>
                  </div>
                  <div className="font-mono-pin rounded-xl bg-surface-alt px-3 py-1 text-lg font-black text-ink">
                    {t.memberCount}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Live Host Announcement Banner (pinned when host sends a room shout) */}
          <AnimatePresence>
            {hostBanner && (
              <motion.section
                key={hostBanner.id}
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-accent bg-accent-soft px-5 py-3.5 shadow-md"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black tracking-wider text-accent-ink uppercase">
                      Host Announcement
                    </span>
                    <p className="truncate text-sm font-extrabold text-ink sm:text-base">
                      {hostBanner.text}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHostBanner(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                  aria-label="Clear host announcement"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.section>
            )}
          </AnimatePresence>

          {/* CENTERPIECE: LIVE CHALLENGERS ARENA WALL */}
          <section className="card-shadow theme-transition rounded-3xl border border-line bg-surface p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-ink sm:text-xl">
                    Challengers in the Arena
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Avatars playfully toss durians, fruit, lasers &amp; claws while waiting! Click
                    any player to manage.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activePlayers.length >= 2 && (
                  <>
                    <button
                      type="button"
                      onClick={() => launchRandomArenaSkirmish(activePlayers)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-accent-border bg-accent-soft px-3 text-xs font-extrabold text-accent-ink transition hover:bg-accent hover:text-white"
                      title="Trigger a random avatar interaction now"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Throw Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoBattle((v) => !v)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                        autoBattle
                          ? 'border-success-border bg-success-bg text-success-ink'
                          : 'border-line bg-surface-alt text-ink-muted'
                      }`}
                    >
                      Auto-Antics: {autoBattle ? 'ON' : 'OFF'}
                    </button>
                  </>
                )}

                <div className="flex items-center gap-2 rounded-2xl border border-accent-border bg-accent-soft px-4 py-2">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-success-solid" />
                  <span className="font-mono-pin text-2xl font-black text-ink">
                    <CountUp to={activePlayers.length} />
                  </span>
                  <span className="text-xs font-extrabold text-accent-ink uppercase">
                    {activePlayers.length === 1 ? 'Player' : 'Players'}
                  </span>
                </div>
              </div>
            </div>

            {activePlayers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <div className="relative flex h-24 w-24 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent/20" />
                  <span className="absolute inset-2 rounded-full border-2 border-dashed border-accent/50" />
                  <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
                    <Users className="h-8 w-8" />
                  </div>
                </div>
                <h3 className="mt-5 text-lg font-extrabold text-ink">
                  Waiting for the first challenger...
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-ink-muted">
                  Have players scan the QR code or enter PIN{' '}
                  <span className="font-mono-pin font-bold text-ink">
                    {formatPin(state.gamePin)}
                  </span>
                  . Once 2+ players join, their avatars start tossing durians, fruits &amp; lasers
                  live!
                </p>
              </div>
            ) : (
              <div
                ref={arenaGridRef}
                className="relative mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
              >
                {/* Flying Projectiles Layer (Durians, Melons, Lasers, Claws, Pies, Splashes) */}
                <FlyingProjectileLayer flights={activeFlights} />

                <AnimatePresence mode="popLayout">
                  {activePlayers.map((p) => {
                    const preset = getPresetById(p.avatar);
                    const isOnline =
                      onlineIds.size > 0
                        ? onlineIds.has(p.id)
                        : p.connectionStatus === 'CONNECTED';
                    const isJustJoined = newlyJoinedIds.has(p.id);
                    const isAttacking = attackingIds.has(p.id);
                    const hitState = hitStates[p.id];
                    const bubble = speechBubbles[p.id];
                    const team = getTeamById(p.teamId);

                    return (
                      <motion.button
                        key={p.id}
                        ref={(el) => {
                          cardRefs.current[p.id] = el;
                        }}
                        layout
                        type="button"
                        initial={{ opacity: 0, scale: 0.55, y: 24 }}
                        animate={
                          hitState
                            ? {
                                opacity: 1,
                                scale: [1, 0.92, 1.04, 1],
                                x: [0, -7, 7, -5, 5, 0],
                                rotate: [0, -5, 5, -3, 0],
                              }
                            : isAttacking
                              ? { opacity: 1, scale: 1.08, y: -6, rotate: -3 }
                              : { opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }
                        }
                        exit={{ opacity: 0, scale: 0.75 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                        onClick={() => setSelectedParticipantId(p.id)}
                        className={`group relative flex flex-col items-center rounded-2xl border-2 p-4 text-center transition hover:-translate-y-1 hover:shadow-lg ${
                          hitState
                            ? 'border-danger-solid bg-danger-bg/40 ring-4 ring-danger-solid/25'
                            : isJustJoined
                              ? 'border-accent bg-accent-soft ring-4 ring-accent/25'
                              : selectedParticipant?.id === p.id
                                ? 'border-accent bg-accent-soft'
                                : 'border-line bg-surface-alt hover:border-accent-border'
                        }`}
                      >
                        {/* Comic Speech Bubble above avatar when player sends a message */}
                        <AnimatePresence>
                          {bubble && (
                            <motion.div
                              key={bubble.id}
                              initial={{ opacity: 0, y: 8, scale: 0.8 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -6, scale: 0.85 }}
                              className="pointer-events-none absolute -top-11 left-1/2 z-30 w-max max-w-[170px] -translate-x-1/2 rounded-xl border-2 border-ink bg-surface px-2.5 py-1 text-[11px] font-extrabold text-ink shadow-lg dark:border-accent"
                            >
                              <span className="line-clamp-2">{bubble.text}</span>
                              <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-ink bg-surface dark:border-accent" />
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Cartoon Hit Impact Overlay */}
                        <AnimatePresence>
                          {hitState && (
                            <LobbyImpactOverlay
                              key={hitState.id}
                              action={hitState.action}
                              fromName={hitState.fromName}
                            />
                          )}
                        </AnimatePresence>

                        {/* Live online status dot */}
                        <span
                          className={`absolute top-3 right-3 h-2.5 w-2.5 rounded-full ${
                            isOnline
                              ? 'bg-success-solid ring-4 ring-success-solid/20'
                              : 'bg-ink-subtle/40'
                          }`}
                          title={isOnline ? 'Connected' : 'Reconnecting'}
                        />

                        {isJustJoined && !bubble && (
                          <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-accent px-2 py-0.5 text-[10px] font-black tracking-wider text-white uppercase shadow">
                            Joined!
                          </span>
                        )}

                        <div className="transition-transform duration-200 group-hover:scale-110">
                          <PlayerAvatar avatarId={p.avatar} size="lg" />
                        </div>

                        <div className="mt-3 w-full truncate text-sm font-extrabold text-ink">
                          {p.nickname}
                        </div>
                        <div className="mt-0.5 w-full truncate text-[11px] font-semibold text-ink-muted">
                          {preset.label}
                        </div>

                        {team && (
                          <span
                            className="mt-2 inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                            style={{ backgroundColor: team.color }}
                          >
                            {team.name}
                          </span>
                        )}

                        {p.isMuted && (
                          <span className="mt-1.5 rounded bg-surface px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                            Muted
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}

            {/* Compact Live Room Chat & Battle Play-by-Play Ticker */}
            {roomFeed.length > 0 && (
              <div className="mt-6 border-t border-line pt-4">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-ink-muted uppercase">
                  <MessageCircle className="h-3.5 w-3.5 text-accent-ink" />
                  Live Arena Feed
                </div>
                <div className="flex flex-wrap gap-2">
                  {roomFeed.slice(-5).map((item) => (
                    <div
                      key={item.id}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        item.kind === 'host_msg'
                          ? 'border-accent-border bg-accent-soft text-accent-ink'
                          : item.kind === 'action'
                            ? 'border-line bg-surface-alt text-ink'
                            : 'border-line-strong bg-surface text-ink'
                      }`}
                    >
                      {item.action && <LobbyActionIcon action={item.action} size={16} />}
                      {item.kind === 'host_msg' && <Megaphone className="h-3.5 w-3.5" />}
                      <span className="font-extrabold">{item.senderName}</span>
                      <span className="text-ink-muted">
                        {item.kind === 'action' ? item.text : `: "${item.text}"`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </main>
      ) : (
        /* =================================================================== */
        /* PHASE 2: STAGE-FIRST LIVE GAME-SHOW BROADCAST DECK                  */
        /* =================================================================== */
        <div className="relative z-10 mx-auto grid max-w-[1600px] gap-5 p-3 sm:p-5 lg:grid-cols-12">
          {/* MAIN STAGE (8 cols normally, or full 12 cols in Projector Focus Mode!) */}
          <main
            className={`space-y-4 lg:block ${
              projectorMode ? 'lg:col-span-12' : 'lg:col-span-8'
            } ${mobileTab === 'stage' ? 'block' : 'hidden'}`}
          >
            {/* Contextual Primary Stage Action Bar */}
            <div className="card-shadow theme-transition flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-pin rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-extrabold text-accent-ink">
                  Q{state.currentQuestionIndex + 1} / {state.totalQuestions}
                </span>

                {/* Spoiler Guard Toggle — hides correct answer while projecting! */}
                {!isRevealed &&
                  state.phase !== 'LEADERBOARD' &&
                  state.phase !== 'FINISHED' &&
                  state.phase !== 'COUNTDOWN' && (
                    <button
                      type="button"
                      onClick={() => setPeekAnswer((v) => !v)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                        peekAnswer
                          ? 'border-warning-border bg-warning-bg text-warning-ink'
                          : 'border-line bg-surface-alt text-ink-muted hover:text-ink'
                      }`}
                      title="Toggle private answer preview on host screen"
                    >
                      {peekAnswer ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      <span>{peekAnswer ? 'Answer Visible' : 'Spoiler-Safe'}</span>
                    </button>
                  )}

                {/* Projector / Full-Stage Mode Toggle */}
                <button
                  type="button"
                  onClick={() => setProjectorMode((v) => !v)}
                  className={`hidden min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition lg:inline-flex ${
                    projectorMode
                      ? 'border-accent-border bg-accent-soft text-accent-ink'
                      : 'border-line bg-surface-alt text-ink-muted hover:text-ink'
                  }`}
                  title="Expand stage for TV or projector"
                >
                  {projectorMode ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                  <span>{projectorMode ? 'Show Sidebar' : 'Cinema Stage'}</span>
                </button>
              </div>

              {/* Contextual 1-Click Primary Flow Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {state.timer.phaseEndsAt &&
                  (state.phase === 'ANSWER_REVEALED' || state.phase === 'LEADERBOARD') && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-accent-border bg-accent-soft px-3 py-1.5 text-xs font-extrabold text-accent-ink">
                      <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
                      Autoplay Active
                    </span>
                  )}

                {state.isSelfPaced && state.phase === 'QUESTION_ACTIVE' && (
                  <button
                    disabled={busyAction !== null}
                    onClick={() => {
                      if (window.confirm('End this Self-Paced race and publish final podium?')) {
                        void sendHostAction('end_game');
                      }
                    }}
                    className="btn-arcade inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-4 py-2 text-xs font-extrabold text-white hover:bg-accent-hover disabled:opacity-60"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    End Race &amp; Show Podium
                  </button>
                )}

                {!state.isSelfPaced && state.phase === 'QUESTION_ACTIVE' && (
                  <>
                    <button
                      disabled={busyAction !== null}
                      onClick={() => sendHostAction('pause_game')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-xs font-extrabold text-warning-ink hover:opacity-90 disabled:opacity-50"
                    >
                      {busyAction === 'pause_game' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Pause className="h-3.5 w-3.5" />
                      )}
                      Pause
                    </button>
                    <button
                      disabled={busyAction !== null}
                      onClick={() => sendHostAction('reveal_answer')}
                      className="btn-arcade inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-4 py-2 text-xs font-extrabold text-white hover:bg-accent-hover disabled:opacity-60"
                    >
                      {busyAction === 'reveal_answer' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      Reveal Answer Now
                    </button>
                  </>
                )}

                {state.phase === 'PAUSED' && (
                  <>
                    <button
                      disabled={busyAction !== null}
                      onClick={() => sendHostAction('resume_game')}
                      className="btn-arcade inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-success-solid px-4 py-2 text-xs font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-60"
                    >
                      {busyAction === 'resume_game' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      Resume Question
                    </button>
                    <button
                      disabled={busyAction !== null}
                      onClick={() => sendHostAction('reveal_answer')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-surface-alt px-3.5 py-2 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Reveal
                    </button>
                  </>
                )}

                {state.phase === 'QUESTION_ENDED' && (
                  <button
                    disabled={busyAction !== null}
                    onClick={() => sendHostAction('reveal_answer')}
                    className="btn-arcade inline-flex min-h-[42px] items-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid px-5 py-2 text-sm font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-60"
                  >
                    {busyAction === 'reveal_answer' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                    Reveal Correct Answer
                  </button>
                )}

                {state.phase === 'ANSWER_REVEALED' && (() => {
                  const willGoToLeaderboard =
                    state.settings.showLeaderboardEachQ &&
                    state.settings.mode !== 'PRACTICE' &&
                    !isLastQuestion;
                  return (
                    <>
                      {!willGoToLeaderboard && state.settings.mode !== 'PRACTICE' && (
                        <button
                          disabled={busyAction !== null}
                          onClick={() => sendHostAction('show_leaderboard')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-xs font-extrabold text-warning-ink hover:opacity-90 disabled:opacity-50"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          Full Podium
                        </button>
                      )}
                      <button
                        disabled={busyAction !== null}
                        onClick={() => sendHostAction('next_question')}
                        className="btn-arcade inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-5 py-2 text-sm font-extrabold text-white hover:bg-accent-hover disabled:opacity-60"
                      >
                        {busyAction === 'next_question' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : willGoToLeaderboard ? (
                          <Trophy className="h-4 w-4" />
                        ) : (
                          <SkipForward className="h-4 w-4" />
                        )}
                        {isLastQuestion
                          ? 'Finish & Final Podium'
                          : willGoToLeaderboard
                            ? 'Show Top 10 Standings'
                            : 'Next Question'}
                      </button>
                    </>
                  );
                })()}

                {state.phase === 'LEADERBOARD' && (
                  <button
                    disabled={busyAction !== null}
                    onClick={() => sendHostAction('next_question')}
                    className="btn-arcade inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-5 py-2 text-sm font-extrabold text-white hover:bg-accent-hover disabled:opacity-60"
                  >
                    {busyAction === 'next_question' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <SkipForward className="h-4 w-4" />
                    )}
                    {isLastQuestion ? 'Final Podium' : 'Launch Next Question'}
                  </button>
                )}

                {state.phase === 'FINISHED' && (
                  <>
                    <button
                      onClick={() => navigate(`/host/session/${state.sessionId}/report`)}
                      className="btn-arcade inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-success-solid px-4 py-2 text-sm font-extrabold text-white hover:bg-success-solid-hover"
                    >
                      <FileBarChart2 className="h-4 w-4" />
                      Full Report &amp; CSV
                    </button>
                    <button
                      onClick={() => navigate('/host')}
                      className="btn-arcade inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-black/15 bg-accent px-5 py-2 text-sm font-extrabold text-white hover:bg-accent-hover"
                    >
                      Back to Host Studio
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* SELF-PACED LIVE CLASS PROGRESS MATRIX (Wayground-style Dashboard!) */}
            {state.isSelfPaced && state.phase === 'QUESTION_ACTIVE' ? (
              <div className="card-pop theme-transition rounded-3xl border-2 border-line bg-surface p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                  <div>
                    <span className="font-mono-pin inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-0.5 text-[11px] font-black tracking-wider text-white uppercase">
                      <Radio className="h-3 w-3 animate-pulse" />
                      {state.settings.mode === 'PRACTICE'
                        ? 'Self-Paced Practice Live'
                        : 'Self-Paced Race Live'}
                    </span>
                    <h2 className="font-display mt-2 text-2xl font-black text-ink sm:text-3xl">
                      Live Challenger Progress
                    </h2>
                    <p className="text-xs font-semibold text-ink-muted">
                      Players answer all {state.totalQuestions} questions at their own speed
                      {state.settings.powerUpsEnabled ? ' with Power-Ups' : ''}
                      {state.settings.redemptionEnabled ? ' & Redemption' : ''}.
                    </p>
                  </div>

                  {/* Class Accuracy + Finishers Summary */}
                  {(() => {
                    const totalAns = activePlayers.reduce((s, p) => s + p.answeredCount, 0);
                    const totalCorr = activePlayers.reduce((s, p) => s + p.correctCount, 0);
                    const classAcc = totalAns > 0 ? Math.round((totalCorr / totalAns) * 100) : 0;
                    const finishedCount = activePlayers.filter((p) => p.isFinished).length;
                    return (
                      <div className="flex items-center gap-3">
                        <div className="rounded-2xl border-2 border-success-border bg-success-bg px-4 py-2.5 text-center">
                          <div className="font-mono-pin text-2xl font-black text-success-ink">
                            {classAcc}%
                          </div>
                          <div className="text-[10px] font-extrabold text-success-ink uppercase">
                            Class Accuracy
                          </div>
                        </div>
                        <div className="rounded-2xl border-2 border-line bg-surface-alt px-4 py-2.5 text-center">
                          <div className="font-mono-pin text-2xl font-black text-ink">
                            {finishedCount}/{activePlayers.length}
                          </div>
                          <div className="text-[10px] font-extrabold text-ink-muted uppercase">
                            Finished
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {activePlayers.length === 0 ? (
                  <p className="py-12 text-center text-sm font-semibold text-ink-muted">
                    Waiting for players to join and begin answering...
                  </p>
                ) : (
                  <div className="mt-5 space-y-3">
                    {activePlayers.map((p) => {
                      const pct =
                        state.totalQuestions > 0
                          ? Math.min(
                              100,
                              Math.round((p.answeredCount / state.totalQuestions) * 100)
                            )
                          : 0;
                      const onFire = p.streak >= 3;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedParticipantId(p.id)}
                          className="flex w-full flex-col gap-2 rounded-2xl border-2 border-line bg-surface-alt p-3.5 text-left transition hover:border-accent-border sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="font-mono-pin w-7 shrink-0 text-sm font-black text-ink-muted">
                              #{p.rank || '-'}
                            </span>
                            <div className="relative">
                              <PlayerAvatar
                                avatarId={p.avatar}
                                size="sm"
                                className={onFire ? 'ring-2 ring-orange-500' : ''}
                              />
                              {onFire && (
                                <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-white">
                                  <Flame className="h-2.5 w-2.5 fill-current" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-extrabold text-ink">
                                  {p.nickname}
                                </span>
                                {p.isFinished ? (
                                  <span className="rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-black text-success-ink uppercase">
                                    Finished
                                  </span>
                                ) : (
                                  <span className="font-mono-pin rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-ink">
                                    Q{Math.min(p.currentQuestionIndex + 1, state.totalQuestions)}/
                                    {state.totalQuestions}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-2 w-36 overflow-hidden rounded-full bg-surface sm:w-48">
                                  <div
                                    className="h-full rounded-full bg-accent transition-all duration-300"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono-pin text-[11px] font-bold text-ink-muted">
                                  {p.accuracyPct}% acc
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                            {p.streak >= 2 && (
                              <span className="inline-flex items-center gap-0.5 rounded-lg bg-orange-500/15 px-2 py-1 text-xs font-extrabold text-orange-600 dark:text-orange-400">
                                <Flame className="h-3.5 w-3.5" />
                                {p.streak}
                              </span>
                            )}
                            <span className="font-mono-pin text-base font-black text-success-ink">
                              <CountUp to={p.score} suffix=" pts" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : state.phase === 'COUNTDOWN' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card-pop theme-transition flex min-h-[380px] flex-col items-center justify-center rounded-3xl border-2 border-accent-border bg-surface p-8 text-center"
              >
                <span className="font-mono-pin rounded-full bg-accent-soft px-4 py-1 text-xs font-extrabold tracking-widest text-accent-ink uppercase">
                  Question {state.currentQuestionIndex + 1} of {state.totalQuestions}
                </span>
                <h2 className="font-display mt-5 text-4xl font-black text-ink sm:text-5xl">
                  Get Ready!
                </h2>
                <p className="mt-3 text-sm font-semibold text-ink-muted">
                  Fingers on the buzzer — speed bonus is live!
                </p>
                <div className="mt-7 h-3 w-56 overflow-hidden rounded-full bg-surface-alt">
                  <motion.div
                    initial={{ width: '100%' }}
                    animate={{ width: '0%' }}
                    transition={{ duration: 1.5, ease: 'linear' }}
                    className="h-full rounded-full bg-accent"
                  />
                </div>
              </motion.div>
            ) : state.phase === 'LEADERBOARD' || state.phase === 'FINISHED' ? (
              /* LEADERBOARD & FINAL PODIUM STAGE */
              <div className="card-shadow theme-transition rounded-3xl border-2 border-line bg-surface p-5 sm:p-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-display flex items-center gap-2.5 text-xl font-black text-ink sm:text-2xl">
                    <Trophy className="h-6 w-6 text-warning-solid" />
                    {state.phase === 'FINISHED' ? 'Final Championship Podium' : 'Top 10 Standings'}
                  </h2>
                  <span className="font-mono-pin rounded-lg bg-surface-alt px-3 py-1 text-xs font-bold text-ink-muted">
                    Q{state.currentQuestionIndex + 1} / {state.totalQuestions}
                  </span>
                </div>

                {state.settings.mode === 'TEAM' && state.teamLeaderboard && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {state.teamLeaderboard.map((t, i) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-2xl border border-line bg-surface-alt p-4"
                        style={{ borderLeftWidth: 6, borderLeftColor: t.color }}
                      >
                        <div>
                          <div className="font-mono-pin text-xs font-bold text-ink-muted">
                            #{i + 1} Squad
                          </div>
                          <div className="text-base font-extrabold text-ink">{t.name}</div>
                        </div>
                        <div className="font-mono-pin text-xl font-black text-ink">
                          <CountUp to={t.totalScore} suffix=" pts" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {state.leaderboard && state.leaderboard.length > 0 && (
                  <div className="mt-5 border-b border-line pb-5">
                    <ArcadePodium
                      entries={state.leaderboard}
                      ceremony={state.phase === 'FINISHED'}
                      sfxEnabled={state.settings.sfxEnabled}
                    />
                  </div>
                )}

                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {(state.leaderboard ?? []).slice(3, 10).map((entry) => (
                    <div
                      key={entry.participantId}
                      className="flex items-center justify-between rounded-xl border border-line bg-surface-alt px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="font-mono-pin w-7 shrink-0 text-sm font-black text-ink-muted">
                          #{entry.rank}
                        </span>
                        <PlayerAvatar avatarId={entry.avatar} size="sm" />
                        <span className="truncate text-sm font-extrabold text-ink">
                          {entry.nickname}
                        </span>
                      </div>
                      <div className="font-mono-pin shrink-0 text-sm font-black text-success-ink">
                        <CountUp to={entry.score} suffix=" pts" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* ACTIVE / ENDED / REVEALED ARCADE GAME-SHOW QUESTION STAGE */
              q && (
                <>
                  <motion.div
                    key={q.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="card-pop theme-transition overflow-hidden rounded-3xl border-2 border-line bg-surface shadow-xl"
                  >
                    {/* Edge-to-Edge Live Countdown Progress Bar */}
                    {state.timer.enabled && (
                      <div className="h-2.5 w-full bg-surface-alt">
                        <div
                          className={`h-full transition-all duration-100 ${timerBarColor}`}
                          style={{ width: `${progress * 100}%` }}
                        />
                      </div>
                    )}

                    {/* 2X FINALE BANNER on the Final Question! */}
                    {state.isDoubleFinale && (
                      <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-4 py-2 text-center text-xs font-black tracking-widest text-white uppercase shadow-inner sm:text-sm">
                        <Zap className="h-4 w-4 fill-current" />
                        2X Finale Round — Double Points Up For Grabs!
                        <Zap className="h-4 w-4 fill-current" />
                      </div>
                    )}

                    <div className="p-5 sm:p-7">
                      {/* Hero Header: Question + Giant Radial Countdown Ring + Buzzer Gauge */}
                      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-pin rounded-full bg-accent px-3 py-0.5 text-[11px] font-black tracking-wider text-white uppercase">
                              Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
                            </span>
                            <span className="font-mono-pin rounded-full border border-line bg-surface-alt px-3 py-0.5 text-[11px] font-bold text-ink-muted uppercase">
                              {q.type.replace('_', ' ')} • {q.points} pts
                            </span>
                            {state.phase === 'PAUSED' && (
                              <span className="rounded-full bg-warning-bg px-3 py-0.5 text-[11px] font-black text-warning-ink uppercase">
                                Paused
                              </span>
                            )}
                            {state.phase === 'QUESTION_ENDED' && (
                              <span className="rounded-full bg-danger-bg px-3 py-0.5 text-[11px] font-black text-danger-ink uppercase">
                                Time&apos;s Up!
                              </span>
                            )}
                            {isRevealed && (
                              <span className="rounded-full bg-success-bg px-3 py-0.5 text-[11px] font-black text-success-ink uppercase">
                                Answer Revealed
                              </span>
                            )}
                          </div>

                          <h2 className="font-display mt-3.5 text-2xl leading-tight font-black text-ink sm:text-3xl 2xl:text-4xl">
                            {q.title}
                          </h2>
                        </div>

                        {/* Giant Animated Radial Countdown Ring + Buzzer Count */}
                        <div className="flex shrink-0 items-center gap-4 self-start sm:self-center">
                          {state.timer.enabled && (
                            <motion.div
                              animate={
                                state.phase === 'QUESTION_ACTIVE' && seconds <= 5 && seconds > 0
                                  ? { scale: [1, 1.09, 1] }
                                  : { scale: 1 }
                              }
                              transition={{ duration: 0.55, repeat: Infinity }}
                              className="relative flex h-24 w-24 items-center justify-center"
                            >
                              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84">
                                <circle
                                  cx="42"
                                  cy="42"
                                  r="36"
                                  fill="none"
                                  stroke="currentColor"
                                  className="text-surface-alt"
                                  strokeWidth="8"
                                />
                                <circle
                                  cx="42"
                                  cy="42"
                                  r="36"
                                  fill="none"
                                  stroke={ringStrokeColor}
                                  strokeWidth="8"
                                  strokeLinecap="round"
                                  strokeDasharray={ringCircumference}
                                  strokeDashoffset={ringDashOffset}
                                  className="transition-all duration-100"
                                />
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span
                                  className={`font-mono-pin text-2xl font-black ${
                                    seconds <= 5 ? 'text-danger-ink' : 'text-ink'
                                  }`}
                                >
                                  {seconds}
                                </span>
                                <span className="text-[9px] font-extrabold tracking-widest text-ink-muted uppercase">
                                  SEC
                                </span>
                              </div>
                            </motion.div>
                          )}

                          {/* Live Buzzer Counter Badge */}
                          <div className="flex min-w-[96px] flex-col items-center justify-center rounded-2xl border-2 border-line bg-surface-alt px-4 py-3 text-center">
                            <span className="font-mono-pin text-2xl font-black text-ink">
                              <CountUp to={stats?.answeredCount ?? 0} />
                              <span className="text-sm font-bold text-ink-muted">
                                /{stats?.totalParticipants ?? activePlayers.length}
                              </span>
                            </span>
                            <span className="mt-0.5 text-[10px] font-extrabold tracking-wider text-accent-ink uppercase">
                              Buzzed In
                            </span>
                          </div>
                        </div>
                      </div>

                      {q.mediaUrl && q.mediaType === 'IMAGE' && (
                        <div className="mt-5 flex justify-center rounded-2xl border border-line bg-surface-alt/60 p-3">
                          <img
                            src={resolveMediaUrl(q.mediaUrl)}
                            alt="Question"
                            className="max-h-72 rounded-xl object-contain"
                          />
                        </div>
                      )}
                      {q.mediaUrl && q.mediaType === 'VIDEO' && (
                        <video
                          src={resolveMediaUrl(q.mediaUrl)}
                          controls
                          playsInline
                          className="mt-5 max-h-72 w-full rounded-2xl bg-black object-contain"
                        />
                      )}

                      {/* VIBRANT GAME-SHOW ANSWER TILES */}
                      <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        {q.options.map((opt, idx) => {
                          const dist = stats?.distribution.find((d) => d.optionId === opt.id);
                          const isWinner = opt.isCorrect && showCorrectOnStage;
                          const isDimmed = isRevealed && !opt.isCorrect;

                          return (
                            <motion.div
                              key={opt.id}
                              initial={{ opacity: 0, scale: 0.94, y: 10 }}
                              animate={{
                                opacity: isDimmed ? 0.36 : 1,
                                scale: isWinner ? 1.02 : isDimmed ? 0.98 : 1,
                                y: 0,
                              }}
                              transition={{ delay: idx * 0.05, type: 'spring', stiffness: 320, damping: 24 }}
                              style={{ backgroundColor: opt.color }}
                              className={`relative flex min-h-[76px] items-center justify-between gap-3 overflow-hidden rounded-2xl border-2 px-4 py-4 text-white shadow-md transition ${
                                isWinner
                                  ? 'border-white ring-4 ring-success-solid/70'
                                  : 'border-black/20'
                              }`}
                            >
                              {/* Subtle glossy top sheen */}
                              <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />

                              <div className="relative z-10 flex min-w-0 items-center gap-3.5">
                                <span className="font-mono-pin flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-black/25 text-base font-black text-white shadow-inner">
                                  {OPTION_LABELS[idx] ?? idx + 1}
                                </span>
                                <span className="text-base leading-snug font-extrabold text-white drop-shadow-xs sm:text-lg">
                                  {opt.text}
                                </span>
                              </div>

                              <div className="relative z-10 flex shrink-0 items-center gap-2">
                                {isRevealed && dist && (
                                  <span className="font-mono-pin rounded-lg bg-black/30 px-2.5 py-1 text-xs font-black text-white">
                                    {dist.count} ({dist.percentage}%)
                                  </span>
                                )}
                                {isWinner && (
                                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-emerald-600 shadow">
                                    <Check className="h-5 w-5 stroke-[3]" />
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>

                      {/* Explanation Callout on Reveal */}
                      {isRevealed && q.explanation && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-5 rounded-2xl border-2 border-success-border bg-success-bg px-4 py-3 text-sm font-semibold text-success-ink"
                        >
                          <span className="font-black uppercase">Fun Fact / Explanation: </span>
                          {q.explanation}
                        </motion.div>
                      )}
                    </div>
                  </motion.div>

                  {/* LIVE BUZZER PARADE (Shows character avatars popping in as players lock answers!) */}
                  {!isRevealed && (
                    <div className="card-shadow theme-transition rounded-3xl border border-line bg-surface p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-ink uppercase">
                          <Zap className="h-4 w-4 text-accent-ink" />
                          Live Buzzer Parade
                        </h3>
                        <span className="font-mono-pin text-xs font-bold text-ink-muted">
                          {answeredPlayers.length} / {activePlayers.length} locked in
                        </span>
                      </div>

                      {/* Live fill progress bar */}
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-alt">
                        <motion.div
                          animate={{
                            width: `${
                              activePlayers.length > 0
                                ? Math.round((answeredPlayers.length / activePlayers.length) * 100)
                                : 0
                            }%`,
                          }}
                          transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                          className="h-full rounded-full bg-success-solid"
                        />
                      </div>

                      {answeredPlayers.length === 0 ? (
                        <div className="mt-4 flex items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface-alt/50 py-5 text-xs font-bold text-ink-muted">
                          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-accent" />
                          Waiting for the first challenger to hit the buzzer...
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <AnimatePresence mode="popLayout">
                            {answeredPlayers.map((p) => (
                              <motion.div
                                key={p.id}
                                layout
                                initial={{ opacity: 0, scale: 0.6, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.7 }}
                                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                                className="inline-flex items-center gap-2 rounded-full border-2 border-success-border bg-success-bg py-1 pr-3 pl-1.5 text-xs font-extrabold text-success-ink"
                              >
                                <PlayerAvatar avatarId={p.avatar} size="xs" />
                                <span>{p.nickname}</span>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </motion.div>
                            ))}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>
                  )}

                  {/* DRAMATIC VERTICAL ARCADE ANSWER PILLARS (shown ONLY after question ends / reveals!) */}
                  {stats && (isRevealed || state.phase === 'QUESTION_ENDED') && (
                    <div className="card-shadow theme-transition rounded-3xl border border-line bg-surface p-5 sm:p-6">
                      {/* FASTEST FINGER SPOTLIGHT on Reveal! */}
                      {isRevealed && stats.fastestCorrect && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.94, y: 8 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400/60 bg-amber-400/15 px-4 py-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow">
                              <Zap className="h-4 w-4 fill-current" />
                            </div>
                            <PlayerAvatar avatarId={stats.fastestCorrect.avatar} size="sm" />
                            <div>
                              <div className="text-[10px] font-black tracking-wider text-amber-700 uppercase dark:text-amber-300">
                                Fastest Buzzer Spotlight
                              </div>
                              <div className="text-sm font-black text-ink">
                                {stats.fastestCorrect.nickname}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-pin rounded-xl bg-surface px-3 py-1 text-sm font-black text-amber-600 shadow-xs dark:text-amber-300">
                            {(stats.fastestCorrect.responseTimeMs / 1000).toFixed(2)}s
                          </span>
                        </motion.div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-ink uppercase">
                          <BarChart3 className="h-4 w-4 text-accent-ink" />
                          {isRevealed ? 'Official Round Breakdown' : 'Live Vote Breakdown'}
                        </h3>
                        <div className="flex items-center gap-2 text-xs font-bold">
                          {showCorrectOnStage ? (
                            <>
                              <span className="rounded-lg bg-success-bg px-2.5 py-1 text-success-ink">
                                {stats.correctCount} Correct
                              </span>
                              <span className="rounded-lg bg-danger-bg px-2.5 py-1 text-danger-ink">
                                {stats.incorrectCount} Missed
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="rounded-lg bg-accent-soft px-2.5 py-1 text-accent-ink">
                                {stats.answeredCount} Buzzed In
                              </span>
                              <span className="rounded-lg bg-surface-alt px-2.5 py-1 text-ink-muted">
                                {stats.unansweredCount} Waiting
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Vertical Rising Arcade Pillars */}
                      {stats.distribution.length > 0 && (
                        <div
                          className="mt-6 grid items-end gap-3 sm:gap-4"
                          style={{
                            gridTemplateColumns: `repeat(${Math.min(stats.distribution.length, 6)}, minmax(0, 1fr))`,
                          }}
                        >
                          {stats.distribution.map((d, idx) => {
                            const maxPct = Math.max(
                              ...stats.distribution.map((x) => x.percentage),
                              10
                            );
                            const barHeightPx = Math.max(14, Math.round((d.percentage / maxPct) * 130));
                            const showWin = d.isCorrect && showCorrectOnStage;

                            return (
                              <div key={d.optionId} className="flex flex-col items-center">
                                <div className="mb-1.5 flex items-center gap-1 text-center">
                                  {showWin && <CheckCircle2 className="h-4 w-4 text-success-solid" />}
                                  <span className="font-mono-pin text-sm font-black text-ink sm:text-base">
                                    {d.count}
                                  </span>
                                </div>
                                <div className="flex h-[140px] w-full items-end justify-center rounded-2xl bg-surface-alt/70 p-2">
                                  <motion.div
                                    initial={{ height: 0 }}
                                    animate={{ height: barHeightPx }}
                                    transition={{ type: 'spring', stiffness: 180, damping: 20 }}
                                    style={{ backgroundColor: d.color }}
                                    className={`w-full max-w-[68px] rounded-xl shadow-md ${
                                      showWin ? 'ring-3 ring-success-solid' : ''
                                    }`}
                                  />
                                </div>
                                <span
                                  className="font-mono-pin mt-2 flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black text-white"
                                  style={{ backgroundColor: d.color }}
                                >
                                  {OPTION_LABELS[idx] ?? idx + 1}
                                </span>
                                <span className="mt-1 w-full truncate text-center text-[11px] font-bold text-ink-muted">
                                  {d.percentage}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {stats.shortAnswers.length > 0 && (
                        <div className="mt-5 space-y-2 border-t border-line pt-4">
                          <p className="text-xs font-bold text-ink-muted uppercase">
                            Text Responses (Click status to override)
                          </p>
                          {stats.shortAnswers.map((sa) => (
                            <div
                              key={sa.participantId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-alt px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-extrabold text-ink">{sa.nickname}: </span>
                                <span className="text-ink-muted">{sa.textAnswer}</span>
                              </div>
                              <button
                                onClick={() =>
                                  sendHostAction('override_answer', {
                                    participantId: sa.participantId,
                                    questionId: q.id,
                                    isCorrect: !sa.isCorrect,
                                  })
                                }
                                className={`shrink-0 rounded-lg px-3 py-1.5 font-bold ${
                                  sa.isCorrect
                                    ? 'bg-success-bg text-success-ink'
                                    : 'bg-danger-bg text-danger-ink'
                                }`}
                              >
                                {sa.isCorrect ? 'Correct' : 'Incorrect'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )
            )}
          </main>

          {/* RIGHT SIDEBAR (4 cols — hidden in Projector Cinema Mode): Soundboard + Clock + Live Roster */}
          {!projectorMode && (
            <aside
              className={`space-y-4 lg:col-span-4 lg:block ${mobileTab === 'deck' ? 'block' : 'hidden'}`}
            >
              {/* Interactive Host Game-Show Soundboard */}
              <div className="card-shadow theme-transition rounded-2xl border border-line bg-surface p-4">
                <h2 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-ink-muted uppercase">
                  <Volume2 className="h-3.5 w-3.5 text-accent-ink" />
                  Host Soundboard
                </h2>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => triggerSoundboard('drumroll')}
                    className={`btn-arcade flex min-h-[42px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
                      sfxFlash === 'drumroll'
                        ? 'border-accent bg-accent text-white'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-300'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Drumroll</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSoundboard('horn')}
                    className={`btn-arcade flex min-h-[42px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
                      sfxFlash === 'horn'
                        ? 'border-accent bg-accent text-white'
                        : 'border-accent-border bg-accent-soft text-accent-ink hover:bg-accent hover:text-white'
                    }`}
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>Airhorn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSoundboard('cheer')}
                    className={`btn-arcade flex min-h-[42px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
                      sfxFlash === 'cheer'
                        ? 'border-success-solid bg-success-solid text-white'
                        : 'border-success-border bg-success-bg text-success-ink hover:opacity-90'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Cheer</span>
                  </button>
                </div>
              </div>

              {/* Compact Clock & Collapsible Host Overrides */}
              <div className="card-shadow theme-transition rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-ink-muted uppercase">
                  <Clock className="h-3.5 w-3.5 text-accent-ink" />
                  Live Clock
                </h2>
                <span className="font-mono-pin text-xl font-black text-ink">
                  {state.timer.enabled ? `${seconds}s` : 'OFF'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5">
                <button
                  onClick={() => sendHostAction('timer_add', { seconds: 5 })}
                  className="font-mono-pin min-h-[34px] rounded-lg border border-success-border bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                >
                  +5s
                </button>
                <button
                  onClick={() => sendHostAction('timer_add', { seconds: 10 })}
                  className="font-mono-pin min-h-[34px] rounded-lg border border-success-border bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                >
                  +10s
                </button>
                <button
                  onClick={() => sendHostAction('timer_reduce', { seconds: 5 })}
                  className="font-mono-pin min-h-[34px] rounded-lg border border-warning-border bg-warning-bg py-1.5 text-xs font-bold text-warning-ink hover:opacity-90"
                >
                  -5s
                </button>
                <button
                  onClick={() => sendHostAction('timer_end_now')}
                  className="min-h-[34px] rounded-lg border border-danger-border bg-danger-bg py-1.5 text-xs font-bold text-danger-ink hover:opacity-90"
                >
                  End
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedControls((v) => !v)}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-line bg-surface-alt px-3 py-2 text-xs font-bold text-ink-muted transition hover:text-ink"
              >
                <span>Advanced Flow & Timer Overrides</span>
                {showAdvancedControls ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showAdvancedControls && (
                <div className="mt-3 space-y-2.5 border-t border-line pt-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => sendHostAction('prev_question', { rerun: false })}
                      disabled={state.currentQuestionIndex === 0}
                      className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                      Review Prev
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm('Roll back previous question scores and re-run it?')) {
                          sendHostAction('prev_question', { rerun: true });
                        }
                      }}
                      disabled={state.currentQuestionIndex === 0}
                      className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-run Prev
                    </button>
                    <button
                      onClick={() => sendHostAction('restart_question')}
                      disabled={state.phase === 'FINISHED'}
                      className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restart Q
                    </button>
                    <button
                      onClick={() => sendHostAction('skip_question')}
                      disabled={state.phase === 'FINISHED'}
                      className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover disabled:opacity-40"
                    >
                      Skip Q
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={customSec}
                      onChange={(e) => setCustomSec(e.target.value)}
                      className="font-mono-pin w-20 rounded-lg border border-line-strong bg-surface-alt px-2.5 py-1.5 text-xs font-bold text-ink"
                    />
                    <button
                      onClick={() =>
                        sendHostAction('timer_set', { seconds: Number(customSec) || 20 })
                      }
                      className="flex-1 rounded-lg border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover"
                    >
                      Set Sec
                    </button>
                    <button
                      onClick={() => sendHostAction('timer_disable')}
                      className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
                    >
                      Off
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live Approval Queue (if late joiners need approval) */}
            {pendingPlayers.length > 0 && (
              <div className="rounded-2xl border border-warning-border bg-warning-bg p-4">
                <h2 className="text-xs font-extrabold tracking-wider text-warning-ink uppercase">
                  Approval Queue ({pendingPlayers.length})
                </h2>
                <div className="mt-2.5 space-y-2">
                  {pendingPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                        <PlayerAvatar avatarId={p.avatar} size="xs" />
                        <span className="truncate">{p.nickname}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() =>
                            sendHostAction('approve_participant', {
                              participantId: p.id,
                              approved: true,
                            })
                          }
                          className="rounded-md bg-success-solid p-1.5 text-white hover:bg-success-solid-hover"
                          aria-label={`Approve ${p.nickname}`}
                        >
                          <UserCheck className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() =>
                            sendHostAction('approve_participant', {
                              participantId: p.id,
                              approved: false,
                            })
                          }
                          className="rounded-md bg-danger-solid p-1.5 text-white hover:bg-danger-solid-hover"
                          aria-label={`Reject ${p.nickname}`}
                        >
                          <UserX className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live Ranked Player Roster */}
            <div className="card-shadow theme-transition rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-ink-muted uppercase">
                  <Users className="h-4 w-4 text-accent-ink" />
                  Live Leaderboard ({activePlayers.length})
                </h2>
                <span className="text-[11px] font-semibold text-ink-subtle">Click to manage</span>
              </div>

              <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
                {activePlayers.length === 0 ? (
                  <p className="py-8 text-center text-xs text-ink-subtle">
                    No active participants yet.
                  </p>
                ) : (
                  activePlayers.map((p) => {
                    const isOnline =
                      onlineIds.size > 0
                        ? onlineIds.has(p.id)
                        : p.connectionStatus === 'CONNECTED';
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedParticipantId(p.id)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-2.5 transition ${
                          selectedParticipant?.id === p.id
                            ? 'border-accent bg-accent-soft'
                            : 'border-line bg-surface-alt hover:border-line-strong'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="font-mono-pin w-6 shrink-0 text-xs font-black text-ink-muted">
                            #{p.rank || '-'}
                          </span>
                          <div className="relative shrink-0">
                            <PlayerAvatar
                              avatarId={p.avatar}
                              size="sm"
                              className={p.streak >= 3 ? 'ring-2 ring-orange-500' : ''}
                            />
                            {p.streak >= 3 && (
                              <span
                                className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-white shadow"
                                title={`${p.streak} streak!`}
                              >
                                <Flame className="h-2.5 w-2.5 fill-current" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-extrabold text-ink">
                                {p.nickname}
                              </span>
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  isOnline ? 'bg-success-solid' : 'bg-ink-subtle/40'
                                }`}
                                title={isOnline ? 'Connected' : 'Offline'}
                              />
                              {p.isDisqualified && (
                                <span className="rounded bg-danger-bg px-1.5 text-[10px] font-bold text-danger-ink">
                                  DQ
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                              {p.hasAnsweredCurrent ? (
                                <span className="text-success-ink">Locked in</span>
                              ) : (
                                <span className="text-ink-muted">Thinking...</span>
                              )}
                              {p.answeredCount > 0 && (
                                <span className="font-mono-pin text-ink-subtle">
                                  • {p.accuracyPct}%
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono-pin text-sm font-black text-success-ink">
                            {p.score}
                          </span>
                          <Sliders className="h-3.5 w-3.5 text-ink-subtle" />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Subtle Host Keyboard Shortcuts Legend */}
              <div className="mt-3 hidden items-center justify-between border-t border-line pt-3 text-[10px] font-semibold text-ink-subtle lg:flex">
                <span className="inline-flex items-center gap-1">
                  <Keyboard className="h-3 w-3" />
                  Shortcuts
                </span>
                <span className="font-mono-pin">Space • Enter • F • 1-3 SFX</span>
              </div>
            </div>
          </aside>
          )}
        </div>
      )}

      {/* PLAYER MODERATION MODAL (works cleanly in BOTH Lobby & Live Game!) */}
      <AnimatePresence>
        {selectedParticipant && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedParticipantId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border-2 border-accent-border bg-surface p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div className="flex min-w-0 items-center gap-3">
                  <PlayerAvatar avatarId={selectedParticipant.avatar} size="md" />
                  <div className="min-w-0">
                    <div className="truncate text-base font-black text-ink">
                      {selectedParticipant.nickname}
                    </div>
                    <div className="text-xs font-semibold text-ink-muted">
                      {getPresetById(selectedParticipant.avatar).label} •{' '}
                      <span className="font-mono-pin font-bold text-success-ink">
                        {selectedParticipant.score} pts
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedParticipantId(null)}
                  className="rounded-lg border border-line bg-surface-alt p-2 text-ink-muted hover:text-ink"
                  aria-label="Close player controls"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!isLobby && (
                <div className="mt-4">
                  <p className="mb-2 text-[11px] font-extrabold tracking-wider text-ink-muted uppercase">
                    Score Adjustment
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      onClick={() =>
                        sendHostAction('adjust_score', {
                          participantId: selectedParticipant.id,
                          delta: 100,
                        })
                      }
                      className="font-mono-pin flex min-h-[38px] items-center justify-center gap-0.5 rounded-xl bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                    >
                      <Plus className="h-3 w-3" />
                      100
                    </button>
                    <button
                      onClick={() =>
                        sendHostAction('adjust_score', {
                          participantId: selectedParticipant.id,
                          delta: 500,
                        })
                      }
                      className="font-mono-pin flex min-h-[38px] items-center justify-center gap-0.5 rounded-xl bg-success-bg py-1.5 text-xs font-bold text-success-ink hover:opacity-90"
                    >
                      <Plus className="h-3 w-3" />
                      500
                    </button>
                    <button
                      onClick={() =>
                        sendHostAction('adjust_score', {
                          participantId: selectedParticipant.id,
                          delta: -100,
                        })
                      }
                      className="font-mono-pin flex min-h-[38px] items-center justify-center gap-0.5 rounded-xl bg-warning-bg py-1.5 text-xs font-bold text-warning-ink hover:opacity-90"
                    >
                      <Minus className="h-3 w-3" />
                      100
                    </button>
                    <button
                      onClick={() =>
                        sendHostAction('reset_score', { participantId: selectedParticipant.id })
                      }
                      className="min-h-[38px] rounded-xl border border-line-strong bg-surface-alt py-1.5 text-xs font-bold text-ink hover:bg-surface-hover"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}

              {state.settings.mode === 'TEAM' && state.teams.length > 0 && (
                <div className="mt-4">
                  <label className="mb-1.5 block text-[11px] font-extrabold tracking-wider text-ink-muted uppercase">
                    Assign Squad
                  </label>
                  <ThemeSelect
                    size="sm"
                    ariaLabel="Assign participant team"
                    value={selectedParticipant.teamId ?? ''}
                    onChange={(teamId) =>
                      sendHostAction('assign_team', {
                        participantId: selectedParticipant.id,
                        teamId,
                      })
                    }
                    options={state.teams.map((t) => ({ value: t.id, label: t.name }))}
                  />
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    sendHostAction('mute_participant', {
                      participantId: selectedParticipant.id,
                      muted: !selectedParticipant.isMuted,
                    })
                  }
                  className="min-h-[40px] rounded-xl border border-line-strong bg-surface-alt py-2 text-xs font-bold text-ink hover:bg-surface-hover"
                >
                  {selectedParticipant.isMuted ? 'Unmute Audio' : 'Mute Audio'}
                </button>
                <button
                  onClick={() =>
                    sendHostAction('disqualify_participant', {
                      participantId: selectedParticipant.id,
                      disqualified: !selectedParticipant.isDisqualified,
                    })
                  }
                  className="min-h-[40px] rounded-xl border border-warning-border bg-warning-bg py-2 text-xs font-bold text-warning-ink hover:opacity-90"
                >
                  {selectedParticipant.isDisqualified ? 'Requalify' : 'Disqualify'}
                </button>
                <button
                  onClick={() => {
                    sendHostAction('remove_participant', {
                      participantId: selectedParticipant.id,
                      block: false,
                    });
                    setSelectedParticipantId(null);
                  }}
                  className="min-h-[40px] rounded-xl border border-danger-border bg-danger-bg py-2 text-xs font-bold text-danger-ink hover:opacity-90"
                >
                  Kick Player
                </button>
                <button
                  onClick={() => {
                    sendHostAction('remove_participant', {
                      participantId: selectedParticipant.id,
                      block: true,
                    });
                    setSelectedParticipantId(null);
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-danger-solid py-2 text-xs font-extrabold text-white hover:bg-danger-solid-hover"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Block Player
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR CODE POPUP MODAL (for late joiners during active game) */}
      <AnimatePresence>
        {showQrModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowQrModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border-2 border-accent-border bg-surface p-6 text-center shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-ink">Join Game</h3>
                <button
                  onClick={() => setShowQrModal(false)}
                  className="rounded-lg border border-line bg-surface-alt p-1.5 text-ink-muted hover:text-ink"
                  aria-label="Close QR modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 inline-block rounded-2xl border-2 border-black/10 bg-white p-4 shadow-md">
                <QRCodeSVG
                  value={joinUrl}
                  size={200}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#111827"
                />
              </div>
              <div className="font-mono-pin mt-4 text-3xl font-black tracking-widest text-ink">
                {formatPin(state.gamePin)}
              </div>
              <button
                onClick={copyJoinLink}
                className="btn-arcade mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-accent py-2.5 text-sm font-extrabold text-white hover:bg-accent-hover"
              >
                {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedLink ? 'Invite Link Copied!' : 'Copy Invite Link'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
