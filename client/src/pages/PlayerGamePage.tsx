import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Crosshair,
  Dices,
  Flame,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Scissors,
  Send,
  Shield,
  Swords,
  TrendingUp,
  Trophy,
  Users,
  WifiOff,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  AVATAR_PRESETS,
  OPTION_LABELS,
  REALTIME_CHANNEL_PREFIX,
  REALTIME_EVENT_NAME,
  type GameStateSyncPayload,
  type LeaderboardEntryDTO,
  type LobbyActionKind,
  type PowerUpKind,
  type RealtimeSessionEvent,
  type TeamDTO,
} from '@quiz-platform/shared';
import { apiFetch, apiFetchParticipant, resolveMediaUrl } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import { soundEngine } from '../lib/sound';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import { ThemeSelector } from '../components/ThemeSelector';
import { BrandLogo } from '../components/BrandLogo';
import { ArcadeLoader } from '../components/ArcadeLoader';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ArcadePodium } from '../components/ArcadePodium';
import { Squares } from '../components/reactbits/Squares';
import { SplitText } from '../components/reactbits/SplitText';
import { TiltedCard } from '../components/reactbits/TiltedCard';
import { CountUp } from '../components/reactbits/CountUp';
import { ConfettiBurst } from '../components/reactbits/ConfettiBurst';
import {
  FlyingProjectileLayer,
  getLobbyActionMeta,
  LOBBY_ACTIONS,
  LobbyActionIcon,
  LobbyImpactOverlay,
  type ActiveFlight,
} from '../components/LobbyArenaFX';

const PLAYER_TOKEN_KEY = 'quizfan_participant_token';
const PLAYER_PIN_KEY = 'quizfan_participant_pin';

const PRESET_BY_ID = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

const POWERUP_META: Record<
  PowerUpKind,
  { label: string; desc: string; Icon: typeof Zap; colorClass: string }
> = {
  DOUBLE_POINTS: {
    label: '2X Boost',
    desc: 'Double points on this question',
    Icon: Zap,
    colorClass: 'border-amber-400 bg-amber-400/20 text-amber-700 dark:text-amber-300',
  },
  FIFTY_FIFTY: {
    label: '50-50',
    desc: 'Eliminate 2 wrong choices',
    Icon: Scissors,
    colorClass: 'border-sky-400 bg-sky-400/20 text-sky-700 dark:text-sky-300',
  },
  STREAK_SHIELD: {
    label: 'Streak Shield',
    desc: 'Protects your streak if you miss',
    Icon: Shield,
    colorClass: 'border-emerald-400 bg-emerald-400/20 text-emerald-700 dark:text-emerald-300',
  },
};

interface PlayerFeedItem {
  id: string;
  kind: 'host_msg' | 'player_msg' | 'action';
  senderName: string;
  text: string;
  action?: LobbyActionKind;
}

interface PlayerSpeechBubble {
  id: string;
  text: string;
}

interface PlayerHitState {
  id: string;
  action: LobbyActionKind;
  fromName: string;
}

function TopTenBoard({
  entries,
  selfId,
  title = 'Top 10 Live Rankings',
  skipTopThree = false,
}: {
  entries: LeaderboardEntryDTO[];
  selfId?: string;
  title?: string;
  skipTopThree?: boolean;
}) {
  if (entries.length === 0) return null;

  const topTen = entries.slice(0, 10);
  const visibleRows = skipTopThree ? topTen.slice(3) : topTen;
  const selfInTopTen = selfId ? topTen.some((e) => e.participantId === selfId) : true;
  const selfEntry = !selfInTopTen && selfId ? entries.find((e) => e.participantId === selfId) : null;

  if (visibleRows.length === 0 && !selfEntry) return null;

  return (
    <div className="card-shadow w-full rounded-2xl border-2 border-line bg-surface p-4 text-left sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display flex items-center gap-2 text-sm font-extrabold text-ink uppercase sm:text-base">
          <Trophy className="h-4 w-4 text-amber-500" />
          {title}
        </h2>
        <span className="font-mono-pin text-[11px] font-bold text-ink-muted">
          Top {Math.min(10, entries.length)} of {entries.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {visibleRows.map((entry) => {
          const isSelf = entry.participantId === selfId;
          const rankBadgeClass =
            entry.rank === 1
              ? 'bg-amber-400 text-amber-950 border-amber-500'
              : entry.rank === 2
                ? 'bg-slate-200 text-slate-900 border-slate-400 dark:bg-slate-600 dark:text-white'
                : entry.rank === 3
                  ? 'bg-orange-300 text-orange-950 border-orange-500'
                  : 'bg-surface-alt text-ink-muted border-line';

          return (
            <div
              key={entry.participantId}
              className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 transition ${
                isSelf
                  ? 'border-accent bg-accent-soft'
                  : 'border-line bg-surface-alt/70'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`font-mono-pin flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ${rankBadgeClass}`}
                >
                  {entry.rank}
                </span>
                <PlayerAvatar avatarId={entry.avatar} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-ink">{entry.nickname}</span>
                    {isSelf && (
                      <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase">
                        You
                      </span>
                    )}
                  </div>
                  {entry.streak >= 2 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-accent-ink">
                      <Flame className="h-3 w-3" />
                      {entry.streak} streak
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-right">
                {entry.delta > 0 && (
                  <span className="font-mono-pin rounded-md bg-success-bg px-1.5 py-0.5 text-[11px] font-bold text-success-ink">
                    +{entry.delta}
                  </span>
                )}
                <span className="font-mono-pin text-sm font-extrabold text-ink">
                  {entry.score.toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}

        {selfEntry && (
          <div className="mt-2 border-t-2 border-dashed border-line pt-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-accent bg-accent-soft px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="font-mono-pin flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg border border-accent-border bg-surface px-1 text-xs font-extrabold text-accent-ink">
                  #{selfEntry.rank}
                </span>
                <PlayerAvatar avatarId={selfEntry.avatar} size="sm" />
                <span className="truncate text-sm font-bold text-ink">
                  {selfEntry.nickname} (You)
                </span>
              </div>
              <span className="font-mono-pin shrink-0 text-sm font-extrabold text-ink">
                {selfEntry.score.toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function PlayerGamePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const urlPin = (searchParams.get('pin') || '').replace(/\D/g, '').slice(0, 6);
  const [pin, setPin] = useState(urlPin);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATAR_PRESETS[0].id);
  const [teams, setTeams] = useState<TeamDTO[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [pinVerified, setPinVerified] = useState(false);

  const [participantToken, setParticipantToken] = useState<string | null>(null);
  const [state, setState] = useState<GameStateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kickedMsg, setKickedMsg] = useState<string | null>(null);

  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [advancingSelf, setAdvancingSelf] = useState(false);
  const [activatingPowerUp, setActivatingPowerUp] = useState<PowerUpKind | null>(null);
  const [rejoining, setRejoining] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);
  const [joining, setJoining] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [showAvatarDrawer, setShowAvatarDrawer] = useState(false);

  // Live lobby messaging & avatar battle state
  const [chatInput, setChatInput] = useState('');
  const [hostAnnouncement, setHostAnnouncement] = useState<{ id: string; text: string } | null>(
    null
  );
  const [roomFeed, setRoomFeed] = useState<PlayerFeedItem[]>([]);
  const [speechBubbles, setSpeechBubbles] = useState<Record<string, PlayerSpeechBubble>>({});
  const [selectedAction, setSelectedAction] = useState<LobbyActionKind>('durian');
  const [activeFlights, setActiveFlights] = useState<ActiveFlight[]>([]);
  const [hitStates, setHitStates] = useState<Record<string, PlayerHitState>>({});
  const [attackingIds, setAttackingIds] = useState<Set<string>>(new Set());
  const [lastActionAt, setLastActionAt] = useState(0);

  const reconcileTimerRef = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const arenaGridRef = useRef<HTMLDivElement | null>(null);
  const playerCardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const phaseRef = useRef<string | undefined>(undefined);
  const sfxAllowedRef = useRef<boolean>(true);
  phaseRef.current = state?.phase;
  sfxAllowedRef.current = Boolean(state?.settings.sfxEnabled && !state?.self?.isMuted);

  const { seconds, progress } = useSyncedTimer(state?.timer);

  const handleIncomingLobbyMessage = useCallback(
    (msg: {
      id: string;
      senderId: string;
      senderName: string;
      senderRole: 'host' | 'player';
      text: string;
    }) => {
      soundEngine.playMessage(sfxAllowedRef.current);
      if (msg.senderRole === 'host') {
        setHostAnnouncement({ id: msg.id, text: msg.text });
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
        }, 5000);
      }
    },
    []
  );

  const handleIncomingLobbyAction = useCallback(
    (payload: {
      id: string;
      fromId: string;
      fromName: string;
      toId: string;
      toName: string;
      action: LobbyActionKind;
    }) => {
      const meta = getLobbyActionMeta(payload.action);
      soundEngine.playLobbyAction(payload.action, sfxAllowedRef.current);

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
      }, 420);

      const container = arenaGridRef.current;
      const fromEl = playerCardRefs.current[payload.fromId];
      const toEl = playerCardRefs.current[payload.toId];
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
          fromY: fRect.top - cRect.top + fRect.height / 2,
          toX: tRect.left - cRect.left + tRect.width / 2,
          toY: tRect.top - cRect.top + tRect.height / 2,
        };
        setActiveFlights((prev) => [...prev.slice(-5), flight]);
        window.setTimeout(() => {
          setActiveFlights((prev) => prev.filter((item) => item.id !== payload.id));
        }, flightDurationMs + 140);
      }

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
      }, Math.max(160, flightDurationMs - 90));
    },
    []
  );

  const applyNextState = useCallback((nextState: GameStateSyncPayload) => {
    setState((prev) => {
      if (prev?.currentQuestionIndex !== nextState.currentQuestionIndex) {
        setSelectedOptionIds([]);
        setTextAnswer('');
        setError(null);
      }
      return nextState;
    });
  }, []);

  const fetchPlayerState = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride ?? participantToken;
      if (!token) return;
      try {
        const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
          '/api/sessions/player/state',
          token
        );
        applyNextState(res.state);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Session disconnected';
        if (/blocked|rejected|not found|no longer exists/i.test(msg)) {
          sessionStorage.removeItem(PLAYER_TOKEN_KEY);
          sessionStorage.removeItem(PLAYER_PIN_KEY);
          setParticipantToken(null);
          setState(null);
          setKickedMsg(msg);
        }
      }
    },
    [participantToken, applyNextState]
  );

  // Auto-rejoin only if no conflicting ?pin= query parameter is present
  useEffect(() => {
    const savedToken =
      sessionStorage.getItem(PLAYER_TOKEN_KEY) ||
      sessionStorage.getItem('quizpulse_participant_token');
    const savedPin =
      sessionStorage.getItem(PLAYER_PIN_KEY) || sessionStorage.getItem('quizpulse_participant_pin');

    if (urlPin && savedPin && urlPin !== savedPin) {
      sessionStorage.removeItem(PLAYER_TOKEN_KEY);
      sessionStorage.removeItem(PLAYER_PIN_KEY);
      sessionStorage.removeItem('quizpulse_participant_token');
      sessionStorage.removeItem('quizpulse_participant_pin');
      return;
    }

    if (savedToken) {
      setRejoining(true);
      setParticipantToken(savedToken);
      apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/state',
        savedToken
      )
        .then((res) => {
          applyNextState(res.state);
          setError(null);
        })
        .catch(() => {
          sessionStorage.removeItem(PLAYER_TOKEN_KEY);
          sessionStorage.removeItem(PLAYER_PIN_KEY);
          setParticipantToken(null);
        })
        .finally(() => {
          setRejoining(false);
        });
    }
  }, [urlPin, applyNextState]);

  // Subscribe to Supabase Realtime Broadcast & Presence
  useEffect(() => {
    if (!state?.sessionId || !state.self?.id || !participantToken) return;

    const supabase = getSupabaseClient();
    if (!supabase) {
      const pollId = window.setInterval(() => fetchPlayerState(participantToken), 2000);
      return () => window.clearInterval(pollId);
    }

    const sessionId = state.sessionId;
    const selfId = state.self.id;

    const channel = supabase.channel(`${REALTIME_CHANNEL_PREFIX}${sessionId}`, {
      config: {
        presence: { key: selfId },
        broadcast: { self: false },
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
        } else if (evt.type === 'player_kicked' && evt.participantId === selfId) {
          sessionStorage.removeItem(PLAYER_TOKEN_KEY);
          sessionStorage.removeItem(PLAYER_PIN_KEY);
          setParticipantToken(null);
          setState(null);
          setKickedMsg(evt.reason);
        } else if (evt.type === 'player_approval' && evt.participantId === selfId) {
          if (evt.approved) fetchPlayerState(participantToken);
        } else if (evt.type === 'lobby_message') {
          handleIncomingLobbyMessage(evt);
        } else if (evt.type === 'lobby_action') {
          handleIncomingLobbyAction(evt);
        } else if (evt.type === 'participants_changed') {
          if (phaseRef.current === 'LOBBY') {
            fetchPlayerState(participantToken);
          }
        } else if (evt.type === 'state_changed') {
          fetchPlayerState(participantToken);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
          channel.track({ participantId: selfId, role: 'player' });
          fetchPlayerState(participantToken);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setIsConnected(false);
        }
      });

    const fallbackPoll = window.setInterval(() => fetchPlayerState(participantToken), 8000);

    return () => {
      window.clearInterval(fallbackPoll);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [
    state?.sessionId,
    state?.self?.id,
    participantToken,
    fetchPlayerState,
    handleIncomingLobbyMessage,
    handleIncomingLobbyAction,
  ]);

  // Auto-reconcile COUNTDOWN & timer expiry smoothly
  useEffect(() => {
    if (reconcileTimerRef.current) {
      window.clearTimeout(reconcileTimerRef.current);
      reconcileTimerRef.current = null;
    }
    if (!state || !participantToken) return;

    const offset = state.timer.serverNow - Date.now();
    if (state.phase === 'COUNTDOWN' && state.timer.countdownEndsAt) {
      const delay = Math.max(80, state.timer.countdownEndsAt - (Date.now() + offset) + 120);
      reconcileTimerRef.current = window.setTimeout(() => fetchPlayerState(participantToken), delay);
    } else if (
      state.phase === 'QUESTION_ACTIVE' &&
      !state.isSelfPaced &&
      state.timer.enabled &&
      state.timer.isRunning &&
      !state.timer.isPaused &&
      state.timer.endsAt
    ) {
      const delay = Math.max(80, state.timer.endsAt - (Date.now() + offset) + 180);
      reconcileTimerRef.current = window.setTimeout(() => fetchPlayerState(participantToken), delay);
    } else if (
      (state.phase === 'ANSWER_REVEALED' || state.phase === 'LEADERBOARD') &&
      state.timer.phaseEndsAt
    ) {
      const delay = Math.max(100, state.timer.phaseEndsAt - (Date.now() + offset) + 180);
      reconcileTimerRef.current = window.setTimeout(() => fetchPlayerState(participantToken), delay);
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
    participantToken,
    fetchPlayerState,
  ]);

  useEffect(() => {
    if (!state || state.self?.isMuted) return;
    if (state.phase === 'ANSWER_REVEALED' && state.selfResult) {
      if (state.selfResult.isCorrect) {
        soundEngine.playCorrect(state.settings.sfxEnabled);
      } else {
        soundEngine.playWrong(state.settings.sfxEnabled);
      }
    }
  }, [state?.phase, state?.selfResult?.isCorrect]);

  const handleCheckPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCheckingPin(true);
    try {
      const res = await apiFetch<{
        session: { mode: string; teams: TeamDTO[] };
      }>(`/api/sessions/pin/${encodeURIComponent(pin.trim())}`);
      setTeams(res.session.teams || []);
      if (res.session.teams?.length > 0) {
        setSelectedTeamId(res.session.teams[0].id);
      }
      // Start each visitor on a fun random character personality
      const randomPreset = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)];
      setAvatar(randomPreset.id);
      setPinVerified(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Game PIN');
    } finally {
      setCheckingPin(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setJoining(true);
    try {
      const res = await apiFetch<{
        participantToken: string;
        sessionId: string;
        state: GameStateSyncPayload;
      }>('/api/sessions/join', {
        method: 'POST',
        body: JSON.stringify({
          gamePin: pin.trim(),
          nickname: nickname.trim(),
          avatar,
          teamId: selectedTeamId || undefined,
        }),
      });
      sessionStorage.setItem(PLAYER_TOKEN_KEY, res.participantToken);
      sessionStorage.setItem(PLAYER_PIN_KEY, pin.trim());
      setParticipantToken(res.participantToken);
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join session');
    } finally {
      setJoining(false);
    }
  };

  const handleSwitchTeam = async (teamId: string) => {
    if (!participantToken) return;
    try {
      const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/select-team',
        participantToken,
        {
          method: 'POST',
          body: JSON.stringify({ teamId }),
        }
      );
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch team');
    }
  };

  const handleLobbyAvatarChange = async (nextAvatarId: string) => {
    if (!participantToken) return;
    // Optimistically reflect right away
    setState((prev) => {
      if (!prev || !prev.self) return prev;
      return {
        ...prev,
        self: { ...prev.self, avatar: nextAvatarId },
        lobbyPlayers: prev.lobbyPlayers?.map((lp) =>
          lp.id === prev.self!.id ? { ...lp, avatar: nextAvatarId } : lp
        ),
      };
    });
    setShowAvatarDrawer(false);
    try {
      const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/avatar',
        participantToken,
        {
          method: 'POST',
          body: JSON.stringify({ avatar: nextAvatarId }),
        }
      );
      applyNextState(res.state);
    } catch {
      // Ignore transient error; next poll reconciles
    }
  };

  const sendPlayerChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state?.self || state.self.isMuted) return;
    const trimmed = chatInput.trim().slice(0, 80);
    if (!trimmed) return;
    const payload: RealtimeSessionEvent = {
      type: 'lobby_message',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: state.self.id,
      senderName: state.self.nickname,
      senderRole: 'player',
      avatar: state.self.avatar,
      text: trimmed,
      sentAt: Date.now(),
    };
    handleIncomingLobbyMessage(payload);
    setChatInput('');
    channelRef.current
      ?.send({
        type: 'broadcast',
        event: REALTIME_EVENT_NAME,
        payload,
      })
      .catch(() => {});
  };

  const fireActionAtPlayer = (target: { id: string; nickname: string }) => {
    if (!state?.self || target.id === state.self.id) return;
    const now = Date.now();
    if (now - lastActionAt < 450) return; // gentle anti-spam cooldown
    setLastActionAt(now);

    const payload: RealtimeSessionEvent = {
      type: 'lobby_action',
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      fromId: state.self.id,
      fromName: state.self.nickname,
      toId: target.id,
      toName: target.nickname,
      action: selectedAction,
    };
    handleIncomingLobbyAction(payload);
    channelRef.current
      ?.send({
        type: 'broadcast',
        event: REALTIME_EVENT_NAME,
        payload,
      })
      .catch(() => {});
  };

  const fireActionAtRandom = () => {
    if (!state?.self) return;
    const targets = (state.lobbyPlayers ?? []).filter((lp) => lp.id !== state.self!.id);
    if (targets.length === 0) return;
    const target = targets[Math.floor(Math.random() * targets.length)];
    fireActionAtPlayer(target);
  };

  const randomizeAvatar = () => {
    const others = AVATAR_PRESETS.filter((p) => p.id !== avatar);
    const pick = others[Math.floor(Math.random() * others.length)] ?? AVATAR_PRESETS[0];
    setAvatar(pick.id);
  };

  const submitAnswer = async (optionIds: string[], text?: string) => {
    if (!participantToken || !state?.playerQuestion || submitting) return;
    if (!state.isRedemptionActive && state.selfAnswered) return;
    setSubmitting(true);
    setError(null);
    try {
      const endpoint = state.isRedemptionActive
        ? '/api/sessions/player/redemption'
        : '/api/sessions/player/answer';
      const res = await apiFetchParticipant<{
        accepted: boolean;
        isCorrect?: boolean;
        state: GameStateSyncPayload;
      }>(endpoint, participantToken, {
        method: 'POST',
        body: JSON.stringify({
          questionId: state.playerQuestion.id,
          selectedOptionIds: optionIds,
          textAnswer: text,
        }),
      });
      if (!state.self?.isMuted) {
        if (state.isSelfPaced || state.isRedemptionActive) {
          const correct = res.isCorrect ?? res.state.selfResult?.isCorrect;
          if (correct) soundEngine.playCorrect(state.settings.sfxEnabled);
          else soundEngine.playWrong(state.settings.sfxEnabled);
        } else {
          soundEngine.playSubmit(state.settings.sfxEnabled);
        }
      }
      setSelectedOptionIds([]);
      setTextAnswer('');
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit answer');
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivatePowerUp = async (kind: PowerUpKind) => {
    if (!participantToken || activatingPowerUp) return;
    setActivatingPowerUp(kind);
    setError(null);
    try {
      const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/powerup',
        participantToken,
        {
          method: 'POST',
          body: JSON.stringify({ kind }),
        }
      );
      if (!state?.self?.isMuted) {
        soundEngine.playReaction(state?.settings.sfxEnabled ?? true);
      }
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate power-up');
    } finally {
      setActivatingPowerUp(null);
    }
  };

  const handleSelfPacedNext = async () => {
    if (!participantToken || advancingSelf) return;
    setAdvancingSelf(true);
    setError(null);
    try {
      const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/next',
        participantToken,
        { method: 'POST' }
      );
      setSelectedOptionIds([]);
      setTextAnswer('');
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not advance to next question');
    } finally {
      setAdvancingSelf(false);
    }
  };

  const handleSelfPacedFinish = async () => {
    if (!participantToken || advancingSelf) return;
    setAdvancingSelf(true);
    try {
      const res = await apiFetchParticipant<{ state: GameStateSyncPayload }>(
        '/api/sessions/player/finish',
        participantToken,
        { method: 'POST' }
      );
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish session');
    } finally {
      setAdvancingSelf(false);
    }
  };

  if (kickedMsg) {
    return (
      <div className="theme-transition flex min-h-dvh flex-col items-center justify-center bg-page px-6 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] text-center text-ink">
        <XCircle className="h-14 w-14 text-danger-ink" />
        <h1 className="font-display mt-4 text-2xl font-extrabold">{kickedMsg}</h1>
        <button
          onClick={() => {
            setKickedMsg(null);
            setPinVerified(false);
          }}
          className="btn-arcade mt-6 min-h-[48px] rounded-xl border-2 border-black/15 bg-accent px-6 py-3 text-sm font-extrabold text-white hover:bg-accent-hover"
        >
          Join Another Session
        </button>
      </div>
    );
  }

  if (rejoining && !state) {
    return (
      <ArcadeLoader
        fullScreen
        title="Rejoining Live Arena..."
        subtitle="Syncing your character and live session state"
      />
    );
  }

  // 1. JOIN SCREEN — PIN & CHARACTER CREATOR
  if (!state) {
    const activePreset = PRESET_BY_ID.get(avatar) ?? AVATAR_PRESETS[0];

    return (
      <div className="theme-transition relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-page px-4 pt-[calc(env(safe-area-inset-top,0px)+3rem)] pb-[calc(env(safe-area-inset-bottom,0px)+3rem)] text-ink">
        <Squares
          direction="diagonal"
          speed={0.28}
          squareSize={48}
          borderColor="rgba(120, 113, 108, 0.14)"
          hoverFillColor="rgba(255, 77, 45, 0.16)"
        />
        <div className="pt-safe absolute top-4 right-4 z-20">
          <ThemeSelector variant="compact" />
        </div>

        <div className="relative z-10 mb-5">
          <BrandLogo showSubtitle size="md" />
        </div>

        <TiltedCard maxTilt={3} className="relative z-10 w-full max-w-lg">
          <div className="card-pop theme-transition rounded-2xl border-2 border-ink bg-surface p-5 sm:p-7 dark:border-line-strong">
            <div className="flex items-center justify-between border-b-2 border-dashed border-line-strong pb-3.5">
              <div>
                <h1 className="font-display text-lg font-extrabold text-ink sm:text-xl">
                  {pinVerified ? 'Choose Your Character' : 'Join Live Arena'}
                </h1>
                <p className="text-xs text-ink-muted">
                  {pinVerified
                    ? `Session PIN ${pin}`
                    : 'Enter the 6-digit PIN from your host screen.'}
                </p>
              </div>
              <span className="font-mono-pin rounded-lg border border-line bg-surface-alt px-2.5 py-1 text-[11px] font-bold text-ink-muted">
                {pinVerified ? '2 / 2' : '1 / 2'}
              </span>
            </div>

            {!pinVerified ? (
              <form onSubmit={handleCheckPin} className="mt-5 space-y-4">
                <input
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="go"
                  required
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="font-mono-pin w-full rounded-xl border-2 border-line-strong bg-surface-alt px-4 py-4 text-center text-3xl font-extrabold tracking-[0.32em] text-ink placeholder:tracking-[0.32em] placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
                {error && (
                  <p className="text-center text-xs font-bold text-danger-ink">{error}</p>
                )}
                <button
                  type="submit"
                  disabled={checkingPin}
                  className="btn-arcade inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-accent py-3.5 text-base font-extrabold text-white hover:bg-accent-hover disabled:opacity-60"
                >
                  {checkingPin && <Loader2 className="h-4 w-4 animate-spin" />}
                  {checkingPin ? 'Checking Game PIN...' : 'Continue'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="mt-5 space-y-5">
                {/* Active Character Spotlight Card */}
                <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-line bg-surface-alt p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <motion.div
                      key={activePreset.id}
                      initial={{ scale: 0.8, rotate: -6 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                    >
                      <PlayerAvatar avatarId={activePreset.id} size="lg" />
                    </motion.div>
                    <div className="min-w-0">
                      <div className="font-display truncate text-base font-extrabold text-ink">
                        {activePreset.label}
                      </div>
                      <div className="truncate text-xs font-medium text-ink-muted">
                        {activePreset.tagline}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={randomizeAvatar}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border-2 border-line-strong bg-surface px-2.5 text-xs font-bold text-ink hover:border-accent hover:text-accent-ink"
                    title="Randomize character"
                  >
                    <Dices className="h-4 w-4" />
                    <span className="hidden sm:inline">Shuffle</span>
                  </button>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-bold text-ink-muted uppercase">
                      Nickname
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPinVerified(false);
                        setError(null);
                      }}
                      className="text-xs font-bold text-accent-ink hover:underline"
                    >
                      Change PIN
                    </button>
                  </div>
                  <input
                    type="text"
                    enterKeyHint="done"
                    required
                    maxLength={30}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Player display name"
                    className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-3 text-base font-bold text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-ink-muted uppercase">
                    Pick Your Personality ({AVATAR_PRESETS.length} Characters)
                  </label>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {AVATAR_PRESETS.map((preset) => {
                      const selected = avatar === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAvatar(preset.id)}
                          title={`${preset.label} — ${preset.tagline}`}
                          aria-label={preset.label}
                          aria-pressed={selected}
                          className={`flex min-h-[48px] items-center justify-center rounded-xl border-2 p-1 transition hover:scale-105 active:scale-95 ${
                            selected
                              ? 'border-accent bg-accent-soft ring-2 ring-accent/30'
                              : 'border-line bg-surface-alt hover:border-line-strong'
                          }`}
                        >
                          <PlayerAvatar avatarId={preset.id} size="sm" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {teams.length > 0 && (
                  <div>
                    <label className="mb-2 block text-xs font-bold text-ink-muted uppercase">
                      Select Squad
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {teams.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTeamId(t.id)}
                          className={`min-h-[46px] rounded-xl border-2 p-3 text-left text-sm font-extrabold transition ${
                            selectedTeamId === t.id
                              ? 'border-accent bg-accent-soft text-ink'
                              : 'border-line bg-surface-alt text-ink-muted'
                          }`}
                          style={{ borderLeftWidth: 5, borderLeftColor: t.color }}
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {error && (
                  <p className="text-center text-xs font-bold text-danger-ink">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="btn-arcade inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid py-3.5 text-base font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-60"
                >
                  {joining && <Loader2 className="h-4 w-4 animate-spin" />}
                  {joining ? 'Entering Arena...' : 'Enter Party Lobby'}
                </button>
              </form>
            )}
          </div>
        </TiltedCard>
      </div>
    );
  }

  // 2. OVERHAULED LIVE INTERACTIVE PARTY LOBBY
  if (state.phase === 'LOBBY' || state.self?.approvalStatus === 'PENDING') {
    const selfPreset = PRESET_BY_ID.get(state.self?.avatar || 'shield') ?? AVATAR_PRESETS[0];
    const lobbyPlayers = state.lobbyPlayers ?? [];
    const otherPlayersCount = lobbyPlayers.filter((lp) => lp.id !== state.self?.id).length;
    const selfHit = state.self?.id ? hitStates[state.self.id] : undefined;
    const selfBubble = state.self?.id ? speechBubbles[state.self.id] : undefined;

    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col overflow-hidden bg-page text-ink">
        <Squares
          direction="diagonal"
          speed={0.26}
          squareSize={50}
          borderColor="rgba(120, 113, 108, 0.12)"
          hoverFillColor="rgba(13, 148, 136, 0.15)"
        />

        {/* Compact Lobby Header */}
        <header className="relative z-20 border-b-2 border-line bg-header px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-success-solid" />
              <span className="font-display text-sm font-extrabold text-ink sm:text-base">
                {state.quizTitle}
              </span>
              <span className="font-mono-pin rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent-ink">
                PIN {state.gamePin}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden rounded-md border border-line bg-surface-alt px-2 py-1 text-[11px] font-bold text-ink-muted sm:inline-block">
                {state.settings.mode} • {state.totalQuestions} Qs
              </span>
              <ThemeSelector variant="compact" />
            </div>
          </div>
        </header>

        {!isConnected && (
          <div className="relative z-20 flex items-center justify-center gap-2 border-b border-warning-border bg-warning-bg px-4 py-2 text-xs font-bold text-warning-ink">
            <WifiOff className="h-3.5 w-3.5" />
            Reconnecting to live party lobby...
          </div>
        )}

        <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-4 px-4 py-6 sm:px-6 sm:py-8">
          {/* Live Host Announcement Banner */}
          <AnimatePresence>
            {hostAnnouncement && (
              <motion.div
                key={hostAnnouncement.id}
                initial={{ opacity: 0, y: -14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-3 rounded-2xl border-2 border-accent bg-accent-soft px-4 py-3 shadow-md"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                  <Megaphone className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-black tracking-wider text-accent-ink uppercase">
                    Message from Host
                  </span>
                  <p className="text-sm font-extrabold text-ink sm:text-base">
                    {hostAnnouncement.text}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Left: Your Interactive Player Pass + Live Customizer */}
            <div className="space-y-4 lg:col-span-5">
              <TiltedCard maxTilt={5}>
                <motion.div
                  animate={
                    selfHit
                      ? { x: [0, -8, 8, -6, 6, 0], rotate: [0, -3, 3, -2, 0] }
                      : { x: 0, rotate: 0 }
                  }
                  transition={{ duration: 0.45 }}
                  className={`card-pop relative rounded-2xl border-2 bg-surface p-6 text-center ${
                    selfHit ? 'border-danger-solid' : 'border-ink dark:border-line-strong'
                  }`}
                >
                  {/* Impact overlay when another player hits YOU */}
                  <AnimatePresence>
                    {selfHit && (
                      <LobbyImpactOverlay
                        key={selfHit.id}
                        action={selfHit.action}
                        fromName={selfHit.fromName}
                      />
                    )}
                  </AnimatePresence>

                  {/* Your own comic speech bubble */}
                  <AnimatePresence>
                    {selfBubble && (
                      <motion.div
                        key={selfBubble.id}
                        initial={{ opacity: 0, y: 8, scale: 0.85 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="mb-3 inline-block max-w-full rounded-xl border-2 border-accent bg-accent-soft px-3 py-1.5 text-xs font-extrabold text-ink"
                      >
                        &ldquo;{selfBubble.text}&rdquo;
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex justify-center">
                    <motion.div
                      key={state.self?.avatar}
                      initial={{ scale: 0.78, rotate: -6 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                    >
                      <PlayerAvatar avatarId={state.self?.avatar} size="xl" />
                    </motion.div>
                  </div>

                  <span className="font-mono-pin mt-4 inline-block rounded-md border border-success-border bg-success-bg px-2.5 py-0.5 text-[11px] font-bold text-success-ink uppercase">
                    {state.self?.approvalStatus === 'PENDING'
                      ? 'Waiting for Host Approval'
                      : 'Locked In & Ready'}
                  </span>
                  <h1 className="font-display mt-2 text-2xl font-extrabold text-ink">
                    {state.self?.nickname}
                  </h1>
                  <p className="text-xs font-semibold text-accent-ink">
                    {selfPreset.label} — {selfPreset.tagline}
                  </p>

                  {state.self?.approvalStatus === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => setShowAvatarDrawer((v) => !v)}
                      className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border-2 border-line-strong bg-surface-alt px-3.5 py-1.5 text-xs font-bold text-ink hover:border-accent hover:text-accent-ink"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {showAvatarDrawer ? 'Close Character Picker' : 'Swap Character'}
                    </button>
                  )}

                  {showAvatarDrawer && (
                    <div className="mt-4 grid grid-cols-4 gap-2 border-t border-line pt-4">
                      {AVATAR_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => void handleLobbyAvatarChange(preset.id)}
                          title={preset.label}
                          className={`flex items-center justify-center rounded-xl border-2 p-1 transition hover:scale-105 ${
                            state.self?.avatar === preset.id
                              ? 'border-accent bg-accent-soft'
                              : 'border-line bg-surface-alt'
                          }`}
                        >
                          <PlayerAvatar avatarId={preset.id} size="sm" />
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              </TiltedCard>

              {/* Squad Switcher in TEAM mode */}
              {state.settings.mode === 'TEAM' &&
                state.teams.length > 0 &&
                state.self?.approvalStatus === 'APPROVED' && (
                  <div className="card-shadow rounded-2xl border-2 border-line bg-surface p-4">
                    <p className="mb-2.5 text-xs font-bold text-ink-muted uppercase">
                      Switch Squad
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {state.teams.map((t) => {
                        const active = state.self?.teamId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => void handleSwitchTeam(t.id)}
                            className={`btn-arcade min-h-[48px] rounded-xl border-2 p-2.5 text-left text-xs font-extrabold transition ${
                              active
                                ? 'border-accent bg-accent-soft text-ink'
                                : 'border-line bg-surface-alt text-ink-muted hover:border-line-strong'
                            }`}
                            style={{ borderLeftWidth: 5, borderLeftColor: t.color }}
                          >
                            <div>{t.name}</div>
                            <div className="tabular-nums text-[10px] opacity-75">
                              {t.memberCount} players
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>

            {/* Right: Live Interactive Arena Wall + Avatar Props + Room Chat */}
            <div className="space-y-4 lg:col-span-7">
              <div className="card-shadow rounded-2xl border-2 border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4.5 w-4.5 text-accent-ink" />
                    <h2 className="font-display text-base font-extrabold text-ink sm:text-lg">
                      Players in the Arena
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    {otherPlayersCount > 0 && state.self?.approvalStatus === 'APPROVED' && (
                      <span className="hidden items-center gap-1 text-[11px] font-bold text-accent-ink sm:inline-flex">
                        <Crosshair className="h-3.5 w-3.5" />
                        Tap a player to throw!
                      </span>
                    )}
                    <span className="font-mono-pin rounded-lg border border-line bg-surface-alt px-2.5 py-1 text-xs font-extrabold text-ink">
                      <CountUp to={Math.max(1, lobbyPlayers.length)} /> joined
                    </span>
                  </div>
                </div>

                {lobbyPlayers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-muted">
                    You&apos;re the first one here! Waiting for others to join...
                  </p>
                ) : (
                  <div
                    ref={arenaGridRef}
                    className="relative mt-4 grid max-h-[340px] grid-cols-2 gap-2.5 overflow-y-auto pt-4 pr-1 sm:grid-cols-3"
                  >
                    <FlyingProjectileLayer flights={activeFlights} />

                    {lobbyPlayers.map((lp, idx) => {
                      const isSelf = lp.id === state.self?.id;
                      const lpPreset = PRESET_BY_ID.get(lp.avatar);
                      const hit = hitStates[lp.id];
                      const bubble = speechBubbles[lp.id];
                      const isAttacker = attackingIds.has(lp.id);
                      const canTarget = !isSelf && state.self?.approvalStatus === 'APPROVED';

                      return (
                        <motion.button
                          key={lp.id}
                          ref={(el) => {
                            playerCardRefs.current[lp.id] = el;
                          }}
                          type="button"
                          disabled={!canTarget}
                          onClick={() => canTarget && fireActionAtPlayer(lp)}
                          initial={{ opacity: 0, scale: 0.85, y: 8 }}
                          animate={
                            hit
                              ? {
                                  opacity: 1,
                                  scale: [1, 0.92, 1.04, 1],
                                  x: [0, -6, 6, -4, 4, 0],
                                }
                              : isAttacker
                                ? { opacity: 1, scale: 1.06, y: -4 }
                                : { opacity: 1, scale: 1, x: 0, y: 0 }
                          }
                          transition={{
                            type: 'spring',
                            stiffness: 340,
                            damping: 22,
                            delay: Math.min(idx * 0.02, 0.2),
                          }}
                          className={`group relative flex items-center gap-2.5 rounded-xl border-2 p-2.5 text-left transition ${
                            hit
                              ? 'border-danger-solid bg-danger-bg/40'
                              : isSelf
                                ? 'border-accent bg-accent-soft'
                                : canTarget
                                  ? 'cursor-pointer border-line bg-surface-alt hover:border-accent hover:bg-accent-soft/40 active:scale-95'
                                  : 'border-line bg-surface-alt'
                          }`}
                        >
                          {/* Comic speech bubble */}
                          <AnimatePresence>
                            {bubble && (
                              <motion.div
                                key={bubble.id}
                                initial={{ opacity: 0, y: 6, scale: 0.85 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4 }}
                                className="pointer-events-none absolute -top-8 left-1/2 z-30 w-max max-w-[140px] -translate-x-1/2 truncate rounded-lg border-2 border-ink bg-surface px-2 py-0.5 text-[10px] font-extrabold text-ink shadow-md dark:border-accent"
                              >
                                {bubble.text}
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Impact overlay */}
                          <AnimatePresence>
                            {hit && (
                              <LobbyImpactOverlay
                                key={hit.id}
                                action={hit.action}
                                fromName={hit.fromName}
                              />
                            )}
                          </AnimatePresence>

                          <PlayerAvatar avatarId={lp.avatar} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-extrabold text-ink sm:text-sm">
                              {lp.nickname}
                            </div>
                            <div className="truncate text-[10px] font-semibold text-ink-muted">
                              {isSelf
                                ? 'You'
                                : canTarget
                                  ? `Tap to ${getLobbyActionMeta(selectedAction).label}!`
                                  : lpPreset?.label ?? 'Player'}
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                )}

                {/* Avatar Battle Arsenal (Durian, Watermelon, Laser, Claw, Pie, Splash) */}
                {state.self?.approvalStatus === 'APPROVED' && (
                  <div className="mt-5 space-y-3 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-ink-muted uppercase">
                        <Swords className="h-3.5 w-3.5 text-accent-ink" />
                        Lobby Arena Moves (Pick &amp; Tap a Player)
                      </p>
                      {otherPlayersCount > 0 && (
                        <button
                          type="button"
                          onClick={fireActionAtRandom}
                          className="inline-flex items-center gap-1 rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-[11px] font-extrabold text-accent-ink transition hover:bg-accent hover:text-white"
                        >
                          <LobbyActionIcon action={selectedAction} size={14} />
                          Throw Random
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {LOBBY_ACTIONS.map((item) => {
                        const active = selectedAction === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedAction(item.id)}
                            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-2 text-[11px] font-extrabold transition ${
                              active
                                ? 'border-accent bg-accent-soft text-ink ring-2 ring-accent/25'
                                : 'border-line bg-surface-alt text-ink-muted hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <LobbyActionIcon action={item.id} size={22} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Live Room Chat Composer */}
                    <form
                      onSubmit={sendPlayerChatMessage}
                      className="flex items-center gap-2 rounded-xl border-2 border-line-strong bg-surface-alt p-1.5 focus-within:border-accent"
                    >
                      <MessageCircle className="ml-2 h-4 w-4 shrink-0 text-ink-muted" />
                      <input
                        type="text"
                        maxLength={80}
                        disabled={state.self.isMuted}
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={
                          state.self.isMuted
                            ? 'You are muted by the host'
                            : 'Say something to the room...'
                        }
                        className="w-full bg-transparent px-1 py-1.5 text-sm font-semibold text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || state.self.isMuted}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-accent px-3.5 text-xs font-extrabold text-white transition hover:bg-accent-hover disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>

                    {/* Compact Live Room Feed */}
                    {roomFeed.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {roomFeed.slice(-4).map((item) => (
                          <span
                            key={item.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              item.kind === 'host_msg'
                                ? 'border-accent-border bg-accent-soft text-accent-ink'
                                : 'border-line bg-surface-alt text-ink'
                            }`}
                          >
                            {item.action && <LobbyActionIcon action={item.action} size={14} />}
                            {item.kind === 'host_msg' && <Megaphone className="h-3 w-3" />}
                            <span className="font-extrabold">{item.senderName}</span>
                            <span className="text-ink-muted">
                              {item.kind === 'action' ? item.text : `: "${item.text}"`}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-line bg-surface-alt px-4 py-3 text-center text-xs font-semibold text-ink-muted">
                Waiting for the host to start Question 1 of {state.totalQuestions}...
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 3. COUNTDOWN STAGE
  if (state.phase === 'COUNTDOWN') {
    return (
      <div className="theme-transition relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-countdown px-6 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] text-center text-countdown-ink">
        <Squares
          direction="diagonal"
          speed={0.85}
          squareSize={42}
          borderColor="rgba(251, 191, 36, 0.14)"
          hoverFillColor="rgba(255, 77, 45, 0.25)"
        />
        <div className="relative z-10">
          <p className="font-mono-pin text-xs font-bold tracking-widest text-countdown-sub uppercase sm:text-sm">
            Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
          </p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight sm:text-6xl">
            <SplitText text="GET READY!" mode="chars" delay={0.035} />
          </h1>
        </div>
      </div>
    );
  }

  // 4. LEADERBOARD / FINISHED WITH TOP-3 PODIUM + FULL TOP 10
  if (state.phase === 'LEADERBOARD' || state.phase === 'FINISHED') {
    return (
      <div className="theme-transition min-h-dvh bg-page px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] text-ink">
        <ConfettiBurst active={state.phase === 'FINISHED'} />
        <div className="mx-auto max-w-lg space-y-5">
          <div className="flex justify-end">
            <ThemeSelector variant="compact" />
          </div>

          <div className="card-pop rounded-2xl border-2 border-ink bg-surface p-5 text-center sm:p-6 dark:border-line-strong">
            <Trophy className="mx-auto h-9 w-9 text-amber-500" />
            <h1 className="font-display mt-2 text-2xl font-extrabold text-ink sm:text-3xl">
              <SplitText text={state.phase === 'FINISHED' ? 'Final Standings' : 'Top 10 Standings'} />
            </h1>
            <div className="mt-4 flex justify-center gap-6 border-b border-line pb-4">
              <div>
                <div className="text-[11px] font-bold text-ink-muted uppercase">Your Score</div>
                <div className="font-mono-pin text-2xl font-extrabold text-success-ink">
                  <CountUp to={state.self?.score ?? 0} />
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-ink-muted uppercase">Accuracy</div>
                <div className="font-mono-pin text-2xl font-extrabold text-accent-ink">
                  {state.self?.accuracyPct ?? 0}%
                </div>
              </div>
              {state.settings.mode !== 'PRACTICE' && (
                <div>
                  <div className="text-[11px] font-bold text-ink-muted uppercase">Rank</div>
                  <div className="font-mono-pin text-2xl font-extrabold text-warning-ink">
                    #{state.self?.rank || '-'}
                  </div>
                </div>
              )}
            </div>

            {state.leaderboard && state.leaderboard.length > 0 && (
              <div className="mt-3">
                <ArcadePodium
                  entries={state.leaderboard}
                  selfId={state.self?.id}
                  ceremony={state.phase === 'FINISHED'}
                  sfxEnabled={Boolean(state.settings.sfxEnabled && !state.self?.isMuted)}
                />
              </div>
            )}
          </div>

          {state.leaderboard && state.leaderboard.length > 3 && (
            <TopTenBoard
              entries={state.leaderboard}
              selfId={state.self?.id}
              title="Ranks #4 – #10"
              skipTopThree
            />
          )}

          {state.phase === 'FINISHED' && (
            <button
              onClick={() => {
                sessionStorage.removeItem(PLAYER_TOKEN_KEY);
                sessionStorage.removeItem(PLAYER_PIN_KEY);
                navigate('/');
              }}
              className="btn-arcade min-h-[50px] w-full rounded-xl border-2 border-black/15 bg-accent py-3.5 text-sm font-extrabold text-white hover:bg-accent-hover"
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4B. SELF-PACED FINISHER SCREEN (Waiting for Host to end race)
  if (state.isSelfPaced && state.self?.isFinished) {
    return (
      <div className="theme-transition min-h-dvh bg-page px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] text-ink">
        <ConfettiBurst active />
        <div className="mx-auto max-w-lg space-y-5">
          <div className="flex justify-end">
            <ThemeSelector variant="compact" />
          </div>

          <div className="card-pop rounded-2xl border-2 border-ink bg-surface p-6 text-center dark:border-line-strong">
            <CheckCircle2 className="mx-auto h-11 w-11 text-success-solid" />
            <h1 className="font-display mt-2 text-2xl font-extrabold text-ink sm:text-3xl">
              You Finished the Race!
            </h1>
            <p className="mt-1 text-xs font-semibold text-ink-muted">
              Watch the live standings while others wrap up...
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
              <div>
                <div className="text-[10px] font-bold text-ink-muted uppercase">Score</div>
                <div className="font-mono-pin text-xl font-black text-success-ink">
                  <CountUp to={state.self.score} />
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-ink-muted uppercase">Accuracy</div>
                <div className="font-mono-pin text-xl font-black text-accent-ink">
                  {state.self.accuracyPct}%
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-ink-muted uppercase">Live Rank</div>
                <div className="font-mono-pin text-xl font-black text-warning-ink">
                  #{state.self.rank || '-'}
                </div>
              </div>
            </div>
          </div>

          {state.leaderboard && state.leaderboard.length > 0 && state.settings.mode !== 'PRACTICE' && (
            <TopTenBoard
              entries={state.leaderboard}
              selfId={state.self.id}
              title="Live Race Top 10"
            />
          )}
        </div>
      </div>
    );
  }

  // 5. ANSWER REVEALED (Synced OR Self-Paced Immediate Feedback)
  const showSelfPacedResult =
    state.isSelfPaced && state.selfAnswered && Boolean(state.selfResult) && !state.isRedemptionActive;

  if ((state.phase === 'ANSWER_REVEALED' || showSelfPacedResult) && state.selfResult) {
    const res = state.selfResult;
    const earnedMeta = res.powerUpEarned ? POWERUP_META[res.powerUpEarned] : null;
    const EarnedIcon = earnedMeta?.Icon;

    return (
      <div
        className={`theme-transition relative min-h-dvh px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] ${
          res.isCorrect
            ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-white'
            : 'bg-red-50 text-red-950 dark:bg-red-950 dark:text-white'
        }`}
      >
        <ConfettiBurst active={res.isCorrect} />

        <div className="mx-auto flex w-full max-w-lg flex-col items-center space-y-5 pt-4 text-center">
          <motion.div
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 16 }}
          >
            {res.isCorrect ? (
              <CheckCircle2 className="h-14 w-14 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-14 w-14 text-red-600 dark:text-red-400" />
            )}
          </motion.div>

          <div>
            <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
              <SplitText text={res.isCorrect ? 'Spot On!' : 'Not Quite!'} />
            </h1>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <span className="font-mono-pin text-2xl font-extrabold text-amber-600 dark:text-amber-300">
                <CountUp to={res.pointsAwarded} prefix="+" suffix=" pts" />
              </span>
              {res.wasDoubleFinale && res.isCorrect && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-black text-white uppercase">
                  <Zap className="h-3 w-3 fill-current" />
                  2X Finale
                </span>
              )}
              {res.wasDoubleBoost && res.isCorrect && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-600 px-2.5 py-0.5 text-xs font-black text-white uppercase">
                  <Zap className="h-3 w-3 fill-current" />
                  2X Boost
                </span>
              )}
              {(state.self?.streak ?? 0) >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-extrabold text-white">
                  <Flame className="h-3.5 w-3.5" />
                  {state.self?.streak} Streak
                </span>
              )}
              {res.shieldSavedStreak && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  <Shield className="h-3.5 w-3.5" />
                  Streak Saved!
                </span>
              )}
            </div>

            {/* Accuracy % + Rank-Climb + Score Strip */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-black/10 px-3 py-1 dark:bg-white/10">
                Score: <span className="font-mono-pin font-black">{state.self?.score ?? 0}</span>
              </span>
              <span className="rounded-full bg-black/10 px-3 py-1 dark:bg-white/10">
                Accuracy: <span className="font-mono-pin font-black">{res.accuracyPct}%</span>
              </span>
              {state.settings.mode !== 'PRACTICE' && (
                <span className="rounded-full bg-black/10 px-3 py-1 dark:bg-white/10">
                  Rank <span className="font-mono-pin font-black">#{state.self?.rank || '-'}</span>
                </span>
              )}
              {res.rankDelta > 0 && state.settings.mode !== 'PRACTICE' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-white shadow">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Up {res.rankDelta} {res.rankDelta === 1 ? 'place' : 'places'}!
                </span>
              )}
            </div>

            {/* Rival-Chasing Callout */}
            {res.rivalAhead && state.settings.mode !== 'PRACTICE' && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-black/10 px-3.5 py-1.5 text-xs font-extrabold dark:bg-white/10">
                <Crosshair className="h-3.5 w-3.5 text-amber-500" />
                Only{' '}
                <span className="font-mono-pin text-amber-600 dark:text-amber-300">
                  {res.rivalAhead.pointsBehind} pts
                </span>{' '}
                behind #{res.rivalAhead.rank} {res.rivalAhead.nickname}!
              </div>
            )}
          </div>

          {/* Power-Up Unlocked Reward Banner */}
          {earnedMeta && EarnedIcon && (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-surface px-4 py-3 text-left text-ink shadow-lg"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
                  <EarnedIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[10px] font-black tracking-wider text-amber-600 uppercase dark:text-amber-300">
                    Power-Up Unlocked!
                  </div>
                  <div className="text-sm font-black text-ink">{earnedMeta.label}</div>
                  <div className="text-xs text-ink-muted">{earnedMeta.desc}</div>
                </div>
              </div>
              <span className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-black text-white uppercase">
                Ready
              </span>
            </motion.div>
          )}

          {/* Self-Paced Next Question Button */}
          {showSelfPacedResult && (
            <button
              type="button"
              disabled={advancingSelf}
              onClick={() => void handleSelfPacedNext()}
              className="btn-arcade inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-black/15 bg-accent px-6 py-3.5 text-base font-black text-white shadow-lg hover:bg-accent-hover disabled:opacity-60"
            >
              {advancingSelf ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ArrowRight className="h-5 w-5" />
              )}
              {state.currentQuestionIndex + 1 >= state.totalQuestions
                ? 'Continue to Finish'
                : `Next Question (${state.currentQuestionIndex + 2} / ${state.totalQuestions})`}
            </button>
          )}

          {res.explanation && (
            <div className="card-shadow w-full rounded-xl border-2 border-line bg-surface p-4 text-sm font-medium text-ink">
              {res.explanation}
            </div>
          )}

          {/* How the Room Voted — shown right after each question is revealed! */}
          {state.answerStats && state.answerStats.distribution.length > 0 && (
            <div className="card-shadow w-full rounded-2xl border-2 border-line bg-surface p-4 text-left text-ink sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display flex items-center gap-2 text-sm font-extrabold text-ink uppercase">
                  <BarChart3 className="h-4 w-4 text-accent-ink" />
                  How the Room Voted
                </h2>
                <span className="font-mono-pin text-[11px] font-bold text-ink-muted">
                  {state.answerStats.answeredCount}{' '}
                  {state.answerStats.answeredCount === 1 ? 'vote' : 'votes'}
                </span>
              </div>

              <div
                className="mt-4 grid items-end gap-2.5"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(state.answerStats.distribution.length, 6)}, minmax(0, 1fr))`,
                }}
              >
                {state.answerStats.distribution.map((d, idx) => {
                  const maxPct = Math.max(
                    ...state.answerStats!.distribution.map((x) => x.percentage),
                    10
                  );
                  const barHeightPx = Math.max(10, Math.round((d.percentage / maxPct) * 86));
                  return (
                    <div key={d.optionId} className="flex flex-col items-center">
                      <div className="mb-1 flex items-center gap-0.5">
                        {d.isCorrect && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        )}
                        <span className="font-mono-pin text-xs font-black text-ink">
                          {d.count}
                        </span>
                      </div>
                      <div className="flex h-[96px] w-full items-end justify-center rounded-xl bg-surface-alt p-1.5">
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: barHeightPx }}
                          transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                          style={{ backgroundColor: d.color }}
                          className={`w-full max-w-[44px] rounded-lg ${
                            d.isCorrect ? 'ring-2 ring-emerald-500' : 'opacity-75'
                          }`}
                        />
                      </div>
                      <span
                        className="font-mono-pin mt-1.5 flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black text-white"
                        style={{ backgroundColor: d.color }}
                      >
                        {OPTION_LABELS[idx] ?? idx + 1}
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold text-ink-muted">
                        {d.percentage}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Immediate Top 10 Live Ranking right after every question! */}
          {state.leaderboard && state.leaderboard.length > 0 && state.settings.mode !== 'PRACTICE' && (
            <TopTenBoard
              entries={state.leaderboard}
              selfId={state.self?.id}
              title={`Top 10 After Question ${state.currentQuestionIndex + 1}`}
            />
          )}
        </div>
      </div>
    );
  }

  // 6. ACTIVE GAMEPLAY / PAUSED / QUESTION ENDED
  const q = state.playerQuestion;
  const timerBarColor =
    seconds <= 3 ? 'bg-danger-solid' : seconds <= 5 ? 'bg-warning-solid' : 'bg-accent';

  return (
    <div className="theme-transition pb-safe flex min-h-dvh flex-col bg-page text-ink">
      {/* Top Bar */}
      <header className="theme-transition pt-safe sticky top-0 z-30 border-b-2 border-line bg-header backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-ink">
            <PlayerAvatar avatarId={state.self?.avatar} size="xs" />
            <span className="truncate">{state.self?.nickname}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ThemeSelector variant="compact" />
            {state.timer.enabled && (
              <span
                className={`font-mono-pin inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold sm:text-sm ${
                  seconds <= 5
                    ? 'animate-pulse border-danger-border bg-danger-bg text-danger-ink'
                    : 'border-warning-border bg-warning-bg text-warning-ink'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {seconds}s
              </span>
            )}
            <span className="font-mono-pin rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-xs font-extrabold text-accent-ink sm:text-sm">
              <CountUp to={state.self?.score ?? 0} suffix=" pts" />
            </span>
          </div>
        </div>
      </header>

      {!isConnected && (
        <div className="flex items-center justify-center gap-2 border-b border-warning-border bg-warning-bg px-4 py-2 text-xs font-bold text-warning-ink">
          <WifiOff className="h-3.5 w-3.5" />
          Connection lost — syncing to live session...
        </div>
      )}

      {state.timer.enabled && (
        <div className="h-2 w-full bg-surface-alt">
          <div
            className={`h-full transition-all duration-100 ${timerBarColor}`}
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-xl border-2 border-danger-border bg-danger-bg px-4 py-2.5 text-center text-xs font-bold text-danger-ink">
            {error}
          </div>
        )}

        {state.phase === 'PAUSED' ? (
          <div className="card-pop rounded-2xl border-2 border-warning-border bg-warning-bg p-8 text-center">
            <h2 className="font-display text-2xl font-extrabold text-warning-ink">
              Session Paused
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Waiting for the host to resume the timer.
            </p>
          </div>
        ) : state.selfAnswered || state.phase === 'QUESTION_ENDED' ? (
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-pop rounded-2xl border-2 border-ink bg-surface p-8 text-center dark:border-line-strong"
          >
            <h2 className="font-display text-2xl font-extrabold text-ink">
              {state.selfAnswered ? 'Answer Locked In!' : 'Time Up!'}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Waiting for the host to reveal the answer and Top 10 rankings...
            </p>
          </motion.div>
        ) : (
          q && (
            <div className="space-y-5 sm:space-y-6">
              {/* Redemption Shot Banner OR 2X Finale Banner */}
              {state.isRedemptionActive ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-amber-400 bg-amber-400/15 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <RotateCcw className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                    <div>
                      <div className="text-xs font-black tracking-wider text-amber-700 uppercase dark:text-amber-300">
                        Redemption Question!
                      </div>
                      <div className="text-xs font-semibold text-ink-muted">
                        Retry this missed question for 50% points &amp; higher accuracy!
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={advancingSelf}
                    onClick={() => void handleSelfPacedFinish()}
                    className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
                  >
                    Skip &amp; Finish
                  </button>
                </div>
              ) : (
                state.isDoubleFinale && (
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-4 py-2 text-center text-xs font-black tracking-widest text-white uppercase shadow">
                    <Zap className="h-4 w-4 fill-current" />
                    2X Finale — Double Points!
                    <Zap className="h-4 w-4 fill-current" />
                  </div>
                )
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-pin inline-block rounded-md bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink uppercase">
                    {state.isRedemptionActive
                      ? 'Redemption Round'
                      : `Question ${state.currentQuestionIndex + 1} / ${state.totalQuestions}`}
                  </span>
                  {state.self?.activePowerUp && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-black text-white uppercase shadow">
                      <Zap className="h-3.5 w-3.5 fill-current" />
                      {POWERUP_META[state.self.activePowerUp].label} Armed!
                    </span>
                  )}
                </div>
                <h2 className="font-display mt-3 text-xl font-extrabold text-ink sm:text-2xl lg:text-3xl">
                  {q.title}
                </h2>
                {q.mediaUrl && q.mediaType === 'IMAGE' && (
                  <img
                    src={resolveMediaUrl(q.mediaUrl)}
                    alt="Question"
                    className="mt-4 max-h-56 w-full rounded-xl border border-line object-contain"
                  />
                )}
                {q.mediaUrl && q.mediaType === 'VIDEO' && (
                  <video
                    src={resolveMediaUrl(q.mediaUrl)}
                    controls
                    playsInline
                    className="mt-4 max-h-60 w-full rounded-xl border border-line bg-black object-contain"
                  />
                )}
              </div>

              {/* Arcade Power-Up Dock */}
              {!state.isRedemptionActive &&
                state.settings.powerUpsEnabled &&
                !state.self?.activePowerUp &&
                (state.self?.powerUps?.length ?? 0) > 0 && (
                  <div className="rounded-2xl border-2 border-line bg-surface p-3">
                    <div className="mb-2 text-[10px] font-black tracking-wider text-ink-muted uppercase">
                      Activate a Power-Up Before Answering
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {state.self!.powerUps.map((kind, i) => {
                        const meta = POWERUP_META[kind];
                        const IconComp = meta.Icon;
                        const disabled5050 =
                          kind === 'FIFTY_FIFTY' &&
                          (q.type === 'SHORT_ANSWER' || q.options.length < 3);
                        return (
                          <button
                            key={`${kind}-${i}`}
                            type="button"
                            disabled={activatingPowerUp !== null || disabled5050}
                            onClick={() => void handleActivatePowerUp(kind)}
                            className={`btn-arcade inline-flex min-h-[40px] items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold transition disabled:opacity-40 ${meta.colorClass}`}
                          >
                            {activatingPowerUp === kind ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <IconComp className="h-3.5 w-3.5" />
                            )}
                            <span>{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {q.type === 'SHORT_ANSWER' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (textAnswer.trim()) submitAnswer([], textAnswer.trim());
                  }}
                  className="space-y-3"
                >
                  <input
                    type="text"
                    enterKeyHint="send"
                    required
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                    placeholder="Type your answer..."
                    className="w-full rounded-xl border-2 border-line-strong bg-surface px-4 py-4 text-base font-bold text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-arcade flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-success-solid py-4 text-base font-extrabold text-white hover:bg-success-solid-hover disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Submitting...' : 'Lock In Answer'}
                  </button>
                </form>
              ) : q.type === 'MCQ_MULTI' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {q.options.map((opt, idx) => {
                      const eliminated = state.eliminatedOptionIds?.includes(opt.id) ?? false;
                      const active = selectedOptionIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={submitting || eliminated}
                          onClick={() =>
                            setSelectedOptionIds((prev) =>
                              prev.includes(opt.id)
                                ? prev.filter((id) => id !== opt.id)
                                : [...prev, opt.id]
                            )
                          }
                          className={`btn-arcade flex min-h-[68px] items-center gap-3 rounded-xl border-2 border-black/20 p-4 text-left text-base font-extrabold text-white sm:min-h-[80px] sm:p-5 ${
                            eliminated
                              ? 'line-through opacity-25 grayscale'
                              : active
                                ? 'ring-4 ring-ink ring-offset-2 ring-offset-page'
                                : 'opacity-95 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: opt.color }}
                        >
                          <span className="font-mono-pin flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/25 text-sm font-bold">
                            {OPTION_LABELS[idx] ?? idx + 1}
                          </span>
                          <span>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={selectedOptionIds.length === 0 || submitting}
                    onClick={() => submitAnswer(selectedOptionIds)}
                    className="btn-arcade min-h-[54px] w-full rounded-xl border-2 border-black/15 bg-accent py-4 text-base font-extrabold text-white hover:bg-accent-hover disabled:opacity-40"
                  >
                    {submitting
                      ? 'Submitting...'
                      : `Lock In Selected (${selectedOptionIds.length})`}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {q.options.map((opt, idx) => {
                    const eliminated = state.eliminatedOptionIds?.includes(opt.id) ?? false;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={submitting || eliminated}
                        onClick={() => submitAnswer([opt.id])}
                        className={`btn-arcade flex min-h-[70px] items-center gap-3.5 rounded-xl border-2 border-black/20 p-4 text-left text-base font-extrabold text-white sm:min-h-[88px] sm:p-5 sm:text-lg ${
                          eliminated
                            ? 'line-through opacity-25 grayscale'
                            : 'disabled:opacity-60'
                        }`}
                        style={{ backgroundColor: opt.color }}
                      >
                        <span className="font-mono-pin flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-black/25 text-sm font-bold">
                          {OPTION_LABELS[idx] ?? idx + 1}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )
        )}
      </main>
    </div>
  );
}
