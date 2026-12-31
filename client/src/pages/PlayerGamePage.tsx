import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  CheckCircle2,
  Clock,
  Crown,
  Dices,
  Flame,
  RefreshCw,
  Send,
  ThumbsUp,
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
  type LobbyReactionKind,
  type RealtimeSessionEvent,
  type TeamDTO,
} from '@quiz-platform/shared';
import { apiFetch, apiFetchParticipant, resolveMediaUrl } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import { soundEngine } from '../lib/sound';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import { ThemeSelector } from '../components/ThemeSelector';
import { BrandLogo } from '../components/BrandLogo';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ArcadePodium } from '../components/ArcadePodium';
import { Squares } from '../components/reactbits/Squares';
import { SplitText } from '../components/reactbits/SplitText';
import { TiltedCard } from '../components/reactbits/TiltedCard';
import { CountUp } from '../components/reactbits/CountUp';
import { ConfettiBurst } from '../components/reactbits/ConfettiBurst';

const PLAYER_TOKEN_KEY = 'quizfan_participant_token';
const PLAYER_PIN_KEY = 'quizfan_participant_pin';

const PRESET_BY_ID = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

const LOBBY_REACTIONS: Array<{
  kind: LobbyReactionKind;
  label: string;
  icon: typeof Zap;
  colorClass: string;
}> = [
  { kind: 'hype', label: 'Hype', icon: Zap, colorClass: 'bg-amber-400/20 text-amber-700 border-amber-400/50 dark:text-amber-300' },
  { kind: 'fire', label: 'Fire', icon: Flame, colorClass: 'bg-accent-soft text-accent-ink border-accent-border' },
  { kind: 'crown', label: 'Ready', icon: Crown, colorClass: 'bg-blue-500/15 text-blue-700 border-blue-400/50 dark:text-blue-300' },
  { kind: 'clap', label: 'Bravo', icon: ThumbsUp, colorClass: 'bg-success-bg text-success-ink border-success-border' },
];

interface FloatingReaction {
  id: string;
  nickname: string;
  reaction: LobbyReactionKind;
  xPercent: number;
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
  const [isConnected, setIsConnected] = useState(true);
  const [showAvatarDrawer, setShowAvatarDrawer] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const reconcileTimerRef = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const phaseRef = useRef<string | undefined>(undefined);
  phaseRef.current = state?.phase;

  const { seconds, progress } = useSyncedTimer(state?.timer);

  const pushFloatingReaction = useCallback(
    (item: { id: string; nickname: string; reaction: LobbyReactionKind }) => {
      const xPercent = 12 + Math.random() * 76;
      setFloatingReactions((prev) => [...prev.slice(-14), { ...item, xPercent }]);
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id));
      }, 2200);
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
        } else if (evt.type === 'lobby_reaction') {
          pushFloatingReaction({
            id: evt.id,
            nickname: evt.nickname,
            reaction: evt.reaction,
          });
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
  }, [state?.sessionId, state?.self?.id, participantToken, fetchPlayerState, pushFloatingReaction]);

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
      state.timer.enabled &&
      state.timer.isRunning &&
      !state.timer.isPaused &&
      state.timer.endsAt
    ) {
      const delay = Math.max(80, state.timer.endsAt - (Date.now() + offset) + 180);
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
    state?.timer.countdownEndsAt,
    state?.timer.endsAt,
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
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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

  const sendLobbyReaction = (reaction: LobbyReactionKind) => {
    if (!state?.self) return;
    const payload: RealtimeSessionEvent = {
      type: 'lobby_reaction',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      participantId: state.self.id,
      nickname: state.self.nickname,
      reaction,
    };
    pushFloatingReaction({
      id: payload.id,
      nickname: payload.nickname,
      reaction: payload.reaction,
    });
    channelRef.current?.send({
      type: 'broadcast',
      event: REALTIME_EVENT_NAME,
      payload,
    });
  };

  const randomizeAvatar = () => {
    const others = AVATAR_PRESETS.filter((p) => p.id !== avatar);
    const pick = others[Math.floor(Math.random() * others.length)] ?? AVATAR_PRESETS[0];
    setAvatar(pick.id);
  };

  const submitAnswer = async (optionIds: string[], text?: string) => {
    if (!participantToken || !state?.playerQuestion || submitting || state.selfAnswered) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetchParticipant<{ accepted: boolean; state: GameStateSyncPayload }>(
        '/api/sessions/player/answer',
        participantToken,
        {
          method: 'POST',
          body: JSON.stringify({
            questionId: state.playerQuestion.id,
            selectedOptionIds: optionIds,
            textAnswer: text,
          }),
        }
      );
      if (!state.self?.isMuted) {
        soundEngine.playSubmit(state.settings.sfxEnabled);
      }
      applyNextState(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit answer');
    } finally {
      setSubmitting(false);
    }
  };

  if (kickedMsg) {
    return (
      <div className="theme-transition pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-page p-6 text-center text-ink">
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

  // 1. JOIN SCREEN — PIN & CHARACTER CREATOR
  if (!state) {
    const activePreset = PRESET_BY_ID.get(avatar) ?? AVATAR_PRESETS[0];

    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-page px-4 py-12 text-ink">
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
                  className="btn-arcade min-h-[50px] w-full rounded-xl border-2 border-black/15 bg-accent py-3.5 text-base font-extrabold text-white hover:bg-accent-hover"
                >
                  Continue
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
                  className="btn-arcade min-h-[52px] w-full rounded-xl border-2 border-black/15 bg-success-solid py-3.5 text-base font-extrabold text-white hover:bg-success-solid-hover"
                >
                  Enter Party Lobby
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

    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col overflow-hidden bg-page text-ink">
        <Squares
          direction="diagonal"
          speed={0.26}
          squareSize={50}
          borderColor="rgba(120, 113, 108, 0.12)"
          hoverFillColor="rgba(13, 148, 136, 0.15)"
        />

        {/* Floating Live Hype Reaction Bursts */}
        <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
          <AnimatePresence>
            {floatingReactions.map((item) => {
              const meta =
                LOBBY_REACTIONS.find((r) => r.kind === item.reaction) ?? LOBBY_REACTIONS[0];
              const Icon = meta.icon;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20, scale: 0.7 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -220, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 2.1, ease: 'easeOut' }}
                  style={{ left: `${item.xPercent}%`, bottom: '18%' }}
                  className={`absolute -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-extrabold shadow-md ${meta.colorClass} bg-surface`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.nickname}</span>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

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

        <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8">
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Left: Your Interactive Player Pass + Live Customizer */}
            <div className="space-y-4 lg:col-span-5">
              <TiltedCard maxTilt={5}>
                <div className="card-pop rounded-2xl border-2 border-ink bg-surface p-6 text-center dark:border-line-strong">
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
                </div>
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

            {/* Right: Live Room Roster Wall + Real-Time Hype Reaction Bar */}
            <div className="space-y-4 lg:col-span-7">
              <div className="card-shadow rounded-2xl border-2 border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4.5 w-4.5 text-accent-ink" />
                    <h2 className="font-display text-base font-extrabold text-ink sm:text-lg">
                      Players in the Arena
                    </h2>
                  </div>
                  <span className="font-mono-pin rounded-lg border border-line bg-surface-alt px-2.5 py-1 text-xs font-extrabold text-ink">
                    <CountUp to={Math.max(1, lobbyPlayers.length)} /> joined
                  </span>
                </div>

                {lobbyPlayers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-muted">
                    You&apos;re the first one here! Waiting for others to join...
                  </p>
                ) : (
                  <div className="mt-4 grid max-h-[340px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
                    {lobbyPlayers.map((lp, idx) => {
                      const isSelf = lp.id === state.self?.id;
                      const lpPreset = PRESET_BY_ID.get(lp.avatar);
                      return (
                        <motion.div
                          key={lp.id}
                          initial={{ opacity: 0, scale: 0.85, y: 8 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{
                            type: 'spring',
                            stiffness: 320,
                            damping: 22,
                            delay: Math.min(idx * 0.03, 0.3),
                          }}
                          className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 ${
                            isSelf
                              ? 'border-accent bg-accent-soft'
                              : 'border-line bg-surface-alt'
                          }`}
                        >
                          <PlayerAvatar avatarId={lp.avatar} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-xs font-extrabold text-ink sm:text-sm">
                                {lp.nickname}
                              </span>
                            </div>
                            <div className="truncate text-[10px] font-semibold text-ink-muted">
                              {isSelf ? 'You' : lpPreset?.label ?? 'Player'}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}

                {/* Live Hype Reaction Bar */}
                {state.self?.approvalStatus === 'APPROVED' && (
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="mb-2 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
                      Send Live Hype to the Room
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {LOBBY_REACTIONS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => sendLobbyReaction(item.kind)}
                            className={`btn-arcade flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-2 text-xs font-extrabold ${item.colorClass}`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="hidden sm:inline">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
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
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-countdown p-6 text-center text-countdown-ink">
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
      <div className="theme-transition pt-safe pb-safe min-h-dvh bg-page px-4 py-6 text-ink">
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
            <div className="mt-4 flex justify-center gap-8 border-b border-line pb-4">
              <div>
                <div className="text-[11px] font-bold text-ink-muted uppercase">Your Score</div>
                <div className="font-mono-pin text-2xl font-extrabold text-success-ink">
                  <CountUp to={state.self?.score ?? 0} />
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
                <ArcadePodium entries={state.leaderboard} selfId={state.self?.id} />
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

  // 5. ANSWER REVEALED — INSTANT RESULT + LIVE TOP 10 RANKINGS RIGHT AFTER EVERY QUESTION
  if (state.phase === 'ANSWER_REVEALED' && state.selfResult) {
    return (
      <div
        className={`theme-transition pt-safe pb-safe relative min-h-dvh px-4 py-6 ${
          state.selfResult.isCorrect
            ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-white'
            : 'bg-red-50 text-red-950 dark:bg-red-950 dark:text-white'
        }`}
      >
        <ConfettiBurst active={state.selfResult.isCorrect} />

        <div className="mx-auto flex w-full max-w-lg flex-col items-center space-y-5 pt-4 text-center">
          <motion.div
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 16 }}
          >
            {state.selfResult.isCorrect ? (
              <CheckCircle2 className="h-14 w-14 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-14 w-14 text-red-600 dark:text-red-400" />
            )}
          </motion.div>

          <div>
            <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
              <SplitText text={state.selfResult.isCorrect ? 'Spot On!' : 'Not Quite!'} />
            </h1>
            <div className="mt-2 flex items-center justify-center gap-3">
              <span className="font-mono-pin text-2xl font-extrabold text-amber-600 dark:text-amber-300">
                <CountUp to={state.selfResult.pointsAwarded} prefix="+" suffix=" pts" />
              </span>
              {(state.self?.streak ?? 0) >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-extrabold text-white">
                  <Flame className="h-3.5 w-3.5" />
                  {state.self?.streak} Streak
                </span>
              )}
            </div>
            <div className="tabular-nums mt-2 text-sm font-semibold opacity-90">
              Total Score: <span className="font-extrabold">{state.self?.score ?? 0}</span>
              {state.settings.mode !== 'PRACTICE' && ` • Rank #${state.self?.rank || '-'}`}
            </div>
          </div>

          {state.selfResult.explanation && (
            <div className="card-shadow w-full rounded-xl border-2 border-line bg-surface p-4 text-sm font-medium text-ink">
              {state.selfResult.explanation}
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
      <header className="theme-transition pt-safe sticky top-0 z-30 flex items-center justify-between gap-2 border-b-2 border-line bg-header px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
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
              <div>
                <span className="font-mono-pin inline-block rounded-md bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink uppercase">
                  Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
                </span>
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
                      const active = selectedOptionIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            setSelectedOptionIds((prev) =>
                              prev.includes(opt.id)
                                ? prev.filter((id) => id !== opt.id)
                                : [...prev, opt.id]
                            )
                          }
                          className={`btn-arcade flex min-h-[68px] items-center gap-3 rounded-xl border-2 border-black/20 p-4 text-left text-base font-extrabold text-white sm:min-h-[80px] sm:p-5 ${
                            active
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
                  {q.options.map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => submitAnswer([opt.id])}
                      className="btn-arcade flex min-h-[70px] items-center gap-3.5 rounded-xl border-2 border-black/20 p-4 text-left text-base font-extrabold text-white disabled:opacity-60 sm:min-h-[88px] sm:p-5 sm:text-lg"
                      style={{ backgroundColor: opt.color }}
                    >
                      <span className="font-mono-pin flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-black/25 text-sm font-bold">
                        {OPTION_LABELS[idx] ?? idx + 1}
                      </span>
                      <span>{opt.text}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </main>
    </div>
  );
}
