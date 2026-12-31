import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Send, Trophy, WifiOff, XCircle } from 'lucide-react';
import {
  AVATAR_PRESETS,
  OPTION_LABELS,
  REALTIME_CHANNEL_PREFIX,
  REALTIME_EVENT_NAME,
  type GameStateSyncPayload,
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

  const reconcileTimerRef = useRef<number | null>(null);
  const { seconds, progress } = useSyncedTimer(state?.timer);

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
      },
    });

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

    const fallbackPoll = window.setInterval(() => fetchPlayerState(participantToken), 10000);

    return () => {
      window.clearInterval(fallbackPoll);
      supabase.removeChannel(channel);
    };
  }, [state?.sessionId, state?.self?.id, participantToken, fetchPlayerState]);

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

  // 1. JOIN SCREEN
  if (!state) {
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

        <div className="relative z-10 mb-6">
          <BrandLogo showSubtitle size="md" />
        </div>

        <TiltedCard maxTilt={4} className="relative z-10 w-full max-w-md">
          <div className="card-pop theme-transition rounded-2xl border-2 border-ink bg-surface p-5 sm:p-7 dark:border-line-strong">
            <div className="flex items-center justify-between border-b-2 border-dashed border-line-strong pb-3.5">
              <div>
                <h1 className="font-display text-lg font-extrabold text-ink">
                  {pinVerified ? 'Build Your Player Badge' : 'Join Live Arena'}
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
                    Pick Your Icon Badge
                  </label>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {AVATAR_PRESETS.map((preset) => {
                      const selected = avatar === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAvatar(preset.id)}
                          title={preset.label}
                          aria-label={preset.label}
                          aria-pressed={selected}
                          className={`flex min-h-[46px] items-center justify-center rounded-xl border-2 p-1.5 transition hover:scale-105 active:scale-95 ${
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
                  Enter Lobby
                </button>
              </form>
            )}
          </div>
        </TiltedCard>
      </div>
    );
  }

  // 2. WAITING LOBBY / APPROVAL PENDING
  if (state.phase === 'LOBBY' || state.self?.approvalStatus === 'PENDING') {
    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-page p-6 text-center text-ink">
        <Squares
          direction="diagonal"
          speed={0.25}
          squareSize={50}
          borderColor="rgba(120, 113, 108, 0.12)"
          hoverFillColor="rgba(13, 148, 136, 0.16)"
        />
        <div className="pt-safe absolute top-4 right-4 z-20">
          <ThemeSelector variant="compact" />
        </div>

        <div className="relative z-10 w-full max-w-sm">
          {!isConnected && (
            <div className="mb-4 inline-flex items-center gap-2 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-1.5 text-xs font-bold text-warning-ink">
              <WifiOff className="h-3.5 w-3.5" />
              Reconnecting to live session...
            </div>
          )}

          <TiltedCard maxTilt={6}>
            <div className="card-pop rounded-2xl border-2 border-ink bg-surface p-6 dark:border-line-strong">
              <div className="flex justify-center">
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                >
                  <PlayerAvatar avatarId={state.self?.avatar} size="xl" />
                </motion.div>
              </div>
              <span className="font-mono-pin mt-4 inline-block rounded-md border border-success-border bg-success-bg px-2.5 py-0.5 text-[11px] font-bold text-success-ink uppercase">
                {state.self?.approvalStatus === 'PENDING' ? 'Awaiting Host Approval' : 'Locked In'}
              </span>
              <h1 className="font-display mt-2 text-2xl font-extrabold text-ink">
                {state.self?.nickname}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {state.self?.approvalStatus === 'PENDING'
                  ? 'The host will approve your entry shortly.'
                  : 'Spot your name on the host screen. Ready for round 1!'}
              </p>
              <div className="font-mono-pin mt-5 rounded-xl border border-line bg-surface-alt px-3.5 py-2 text-xs font-bold text-accent-ink">
                {state.quizTitle} • PIN {state.gamePin}
              </div>
            </div>
          </TiltedCard>

          {state.settings.mode === 'TEAM' &&
            state.teams.length > 0 &&
            state.self?.approvalStatus === 'APPROVED' && (
              <div className="mt-6">
                <p className="mb-2 text-xs font-bold text-ink-muted uppercase">Switch Squad</p>
                <div className="grid grid-cols-2 gap-2">
                  {state.teams.map((t) => {
                    const active = state.self?.teamId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSwitchTeam(t.id)}
                        className={`btn-arcade min-h-[50px] rounded-xl border-2 p-2.5 text-left text-xs font-extrabold transition ${
                          active
                            ? 'border-accent bg-accent-soft text-ink'
                            : 'border-line bg-surface text-ink-muted hover:border-line-strong'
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

  // 4. LEADERBOARD / FINISHED WITH TOP-3 PODIUM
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
              <SplitText text={state.phase === 'FINISHED' ? 'Final Standings' : 'Scoreboard'} />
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
            <div className="space-y-2">
              {state.leaderboard.slice(3, 8).map((entry) => {
                const isSelf = entry.participantId === state.self?.id;
                return (
                  <div
                    key={entry.participantId}
                    className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 ${
                      isSelf
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono-pin shrink-0 text-sm font-bold text-ink-muted">
                        #{entry.rank}
                      </span>
                      <PlayerAvatar avatarId={entry.avatar} size="sm" />
                      <span className="truncate font-bold text-ink">
                        {entry.nickname}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-semibold text-accent-ink">
                            (You)
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-mono-pin shrink-0 font-extrabold text-success-ink">
                      {entry.score}
                    </span>
                  </div>
                );
              })}
            </div>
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

  // 5. ANSWER REVEALED / RESULTS WITH CONFETTI & COUNTUP
  if (state.phase === 'ANSWER_REVEALED' && state.selfResult) {
    return (
      <div
        className={`theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center p-6 text-center ${
          state.selfResult.isCorrect
            ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-white'
            : 'bg-red-50 text-red-950 dark:bg-red-950 dark:text-white'
        }`}
      >
        <ConfettiBurst active={state.selfResult.isCorrect} />
        <motion.div
          initial={{ scale: 0.6, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 16 }}
        >
          {state.selfResult.isCorrect ? (
            <CheckCircle2 className="h-16 w-16 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="h-16 w-16 text-red-600 dark:text-red-400" />
          )}
        </motion.div>
        <h1 className="font-display mt-4 text-3xl font-extrabold sm:text-4xl">
          <SplitText text={state.selfResult.isCorrect ? 'Spot On!' : 'Not Quite!'} />
        </h1>
        <p className="font-mono-pin mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-300">
          <CountUp to={state.selfResult.pointsAwarded} prefix="+" suffix=" pts" />
        </p>
        {state.selfResult.explanation && (
          <div className="card-shadow mt-6 max-w-md rounded-xl border-2 border-line bg-surface p-4 text-sm font-medium text-ink">
            {state.selfResult.explanation}
          </div>
        )}
        <div className="tabular-nums mt-6 text-sm font-semibold opacity-90">
          Total Score: <span className="font-extrabold">{state.self?.score ?? 0}</span>
          {state.settings.mode !== 'PRACTICE' && ` • Rank #${state.self?.rank || '-'}`}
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
              Waiting for the host to reveal the answer...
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
