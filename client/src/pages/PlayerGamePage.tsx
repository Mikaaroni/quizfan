import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
        <XCircle className="h-12 w-12 text-danger-ink" />
        <h1 className="mt-4 text-xl font-extrabold sm:text-2xl">{kickedMsg}</h1>
        <button
          onClick={() => {
            setKickedMsg(null);
            setPinVerified(false);
          }}
          className="mt-6 min-h-[46px] rounded-xl bg-accent px-6 py-3 text-sm font-bold text-white hover:bg-accent-hover"
        >
          Join Another Session
        </button>
      </div>
    );
  }

  // 1. JOIN SCREEN
  if (!state) {
    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center bg-page px-4 py-12 text-ink">
        <div className="pt-safe absolute top-4 right-4">
          <ThemeSelector variant="compact" />
        </div>

        <div className="mb-6">
          <BrandLogo showSubtitle size="md" />
        </div>

        <div className="card-shadow theme-transition w-full max-w-md rounded-2xl border border-line bg-surface p-5 sm:p-7">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div>
              <h1 className="text-base font-bold text-ink">
                {pinVerified ? 'Choose Your Profile' : 'Join a Live Session'}
              </h1>
              <p className="text-xs text-ink-muted">
                {pinVerified
                  ? `Session PIN ${pin}`
                  : 'Enter the 6-digit PIN from your host screen.'}
              </p>
            </div>
            <span className="font-mono-pin rounded-md border border-line bg-surface-alt px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
              Step {pinVerified ? '2/2' : '1/2'}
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
                className="font-mono-pin w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-4 text-center text-2xl font-extrabold tracking-[0.35em] text-ink placeholder:tracking-[0.35em] placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
              {error && (
                <p className="text-center text-xs font-semibold text-danger-ink">{error}</p>
              )}
              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-accent py-3.5 text-sm font-bold text-white hover:bg-accent-hover sm:text-base"
              >
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="mt-5 space-y-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-ink-muted uppercase">
                    Nickname
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPinVerified(false);
                      setError(null);
                    }}
                    className="text-xs font-semibold text-accent-ink hover:underline"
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
                  placeholder="Enter display name"
                  className="w-full rounded-xl border border-line-strong bg-surface-alt px-3.5 py-3 text-base font-bold text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-ink-muted uppercase">
                  Select Icon Badge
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
                        className={`flex min-h-[44px] items-center justify-center rounded-xl border p-1.5 transition ${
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
                  <label className="mb-2 block text-xs font-semibold text-ink-muted uppercase">
                    Select Team
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTeamId(t.id)}
                        className={`min-h-[44px] rounded-lg border p-3 text-left text-sm font-bold transition ${
                          selectedTeamId === t.id
                            ? 'border-accent bg-accent-soft text-ink'
                            : 'border-line bg-surface-alt text-ink-muted'
                        }`}
                        style={{ borderLeftWidth: 4, borderLeftColor: t.color }}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <p className="text-center text-xs font-semibold text-danger-ink">{error}</p>
              )}

              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-success-solid py-3.5 text-sm font-bold text-white hover:bg-success-solid-hover sm:text-base"
              >
                Enter Lobby
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // 2. WAITING LOBBY / APPROVAL PENDING
  if (state.phase === 'LOBBY' || state.self?.approvalStatus === 'PENDING') {
    return (
      <div className="theme-transition pt-safe pb-safe relative flex min-h-dvh flex-col items-center justify-center bg-page p-6 text-center text-ink">
        <div className="pt-safe absolute top-4 right-4">
          <ThemeSelector variant="compact" />
        </div>
        {!isConnected && (
          <div className="mb-4 inline-flex items-center gap-2 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-1.5 text-xs font-bold text-warning-ink">
            <WifiOff className="h-3.5 w-3.5" />
            Reconnecting to live session...
          </div>
        )}

        <PlayerAvatar avatarId={state.self?.avatar} size="xl" />
        <h1 className="mt-4 text-2xl font-extrabold text-ink">{state.self?.nickname}</h1>
        <p className="mt-1.5 max-w-xs text-sm text-ink-muted">
          {state.self?.approvalStatus === 'PENDING'
            ? 'Waiting for the host to approve your entry.'
            : 'Connected to lobby. Waiting for the host to start the session.'}
        </p>

        {state.settings.mode === 'TEAM' &&
          state.teams.length > 0 &&
          state.self?.approvalStatus === 'APPROVED' && (
            <div className="mt-6 w-full max-w-sm">
              <p className="mb-2 text-xs font-bold text-ink-muted uppercase">Switch Team</p>
              <div className="grid grid-cols-2 gap-2">
                {state.teams.map((t) => {
                  const active = state.self?.teamId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSwitchTeam(t.id)}
                      className={`min-h-[48px] rounded-xl border p-2.5 text-left text-xs font-bold transition ${
                        active
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-surface text-ink-muted hover:border-line-strong'
                      }`}
                      style={{ borderLeftWidth: 4, borderLeftColor: t.color }}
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

        <div className="font-mono-pin mt-6 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-accent-ink">
          {state.quizTitle} • PIN {state.gamePin}
        </div>
      </div>
    );
  }

  // 3. COUNTDOWN
  if (state.phase === 'COUNTDOWN') {
    return (
      <div className="theme-transition pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-countdown p-6 text-center text-countdown-ink">
        <p className="font-mono-pin text-xs font-bold tracking-widest text-countdown-sub uppercase sm:text-sm">
          Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">Get Ready</h1>
      </div>
    );
  }

  // 4. LEADERBOARD / FINISHED
  if (state.phase === 'LEADERBOARD' || state.phase === 'FINISHED') {
    return (
      <div className="theme-transition pt-safe pb-safe min-h-dvh bg-page px-4 py-6 text-ink">
        <div className="mx-auto max-w-md space-y-5">
          <div className="flex justify-end">
            <ThemeSelector variant="compact" />
          </div>
          <div className="card-shadow rounded-2xl border border-line bg-surface p-6 text-center">
            <Trophy className="mx-auto h-9 w-9 text-warning-solid" />
            <h1 className="mt-2 text-2xl font-extrabold text-ink">
              {state.phase === 'FINISHED' ? 'Final Results' : 'Standings'}
            </h1>
            <div className="mt-4 flex justify-center gap-8">
              <div>
                <div className="text-[11px] font-semibold text-ink-muted uppercase">Score</div>
                <div className="font-mono-pin text-2xl font-extrabold text-success-ink">
                  {state.self?.score ?? 0}
                </div>
              </div>
              {state.settings.mode !== 'PRACTICE' && (
                <div>
                  <div className="text-[11px] font-semibold text-ink-muted uppercase">Rank</div>
                  <div className="font-mono-pin text-2xl font-extrabold text-warning-ink">
                    #{state.self?.rank || '-'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {state.leaderboard && state.leaderboard.length > 0 && (
            <div className="space-y-2">
              {state.leaderboard.slice(0, 5).map((entry) => {
                const isSelf = entry.participantId === state.self?.id;
                return (
                  <div
                    key={entry.participantId}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                      isSelf
                        ? 'border-accent bg-accent-soft ring-1 ring-accent/30'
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
              className="min-h-[48px] w-full rounded-xl bg-accent py-3.5 text-sm font-bold text-white hover:bg-accent-hover"
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  // 5. ANSWER REVEALED / RESULTS
  if (state.phase === 'ANSWER_REVEALED' && state.selfResult) {
    return (
      <div
        className={`theme-transition pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center p-6 text-center ${
          state.selfResult.isCorrect
            ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/90 dark:text-white'
            : 'bg-red-50 text-red-950 dark:bg-red-950/90 dark:text-white'
        }`}
      >
        {state.selfResult.isCorrect ? (
          <CheckCircle2 className="h-14 w-14 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <XCircle className="h-14 w-14 text-red-600 dark:text-red-400" />
        )}
        <h1 className="mt-4 text-3xl font-extrabold">
          {state.selfResult.isCorrect ? 'Correct' : 'Incorrect'}
        </h1>
        <p className="font-mono-pin mt-2 text-xl font-bold text-amber-700 dark:text-amber-300">
          +{state.selfResult.pointsAwarded} pts
        </p>
        {state.selfResult.explanation && (
          <div className="mt-6 max-w-md rounded-xl border border-line bg-surface p-4 text-sm text-ink">
            {state.selfResult.explanation}
          </div>
        )}
        <div className="tabular-nums mt-6 text-sm opacity-85">
          Total Score: <span className="font-bold">{state.self?.score ?? 0}</span>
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
      <header className="theme-transition pt-safe sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-header px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
          <PlayerAvatar avatarId={state.self?.avatar} size="xs" />
          <span className="truncate">{state.self?.nickname}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ThemeSelector variant="compact" />
          {state.timer.enabled && (
            <span className="font-mono-pin inline-flex items-center gap-1 rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1 text-xs font-extrabold text-warning-ink sm:text-sm">
              <Clock className="h-3.5 w-3.5" />
              {seconds}s
            </span>
          )}
          <span className="font-mono-pin rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-extrabold text-accent-ink sm:text-sm">
            {state.self?.score ?? 0} pts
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
        <div className="h-1.5 w-full bg-surface-alt">
          <div
            className={`h-full transition-all duration-100 ${timerBarColor}`}
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-lg border border-danger-border bg-danger-bg px-4 py-2.5 text-center text-xs font-semibold text-danger-ink">
            {error}
          </div>
        )}

        {state.phase === 'PAUSED' ? (
          <div className="rounded-2xl border border-warning-border bg-warning-bg p-8 text-center">
            <h2 className="text-xl font-extrabold text-warning-ink sm:text-2xl">
              Session Paused
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Waiting for the host to resume the timer.
            </p>
          </div>
        ) : state.selfAnswered || state.phase === 'QUESTION_ENDED' ? (
          <div className="card-shadow rounded-2xl border border-line bg-surface p-8 text-center">
            <h2 className="text-xl font-extrabold text-ink sm:text-2xl">
              {state.selfAnswered ? 'Answer Submitted' : 'Time Expired'}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Waiting for the host to reveal the answer.
            </p>
          </div>
        ) : (
          q && (
            <div className="space-y-5 sm:space-y-6">
              <div>
                <span className="font-mono-pin text-xs font-bold text-accent-ink uppercase">
                  Question {state.currentQuestionIndex + 1} / {state.totalQuestions}
                </span>
                <h2 className="mt-2 text-lg font-extrabold text-ink sm:text-2xl lg:text-3xl">
                  {q.title}
                </h2>
                {q.mediaUrl && q.mediaType === 'IMAGE' && (
                  <img
                    src={resolveMediaUrl(q.mediaUrl)}
                    alt="Question"
                    className="mt-4 max-h-56 w-full rounded-xl object-contain"
                  />
                )}
                {q.mediaUrl && q.mediaType === 'VIDEO' && (
                  <video
                    src={resolveMediaUrl(q.mediaUrl)}
                    controls
                    playsInline
                    className="mt-4 max-h-60 w-full rounded-xl bg-black object-contain"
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
                    className="w-full rounded-xl border border-line-strong bg-surface px-4 py-4 text-base font-bold text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-success-solid py-4 text-sm font-bold text-white hover:bg-success-solid-hover disabled:opacity-50 sm:text-base"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Submitting...' : 'Submit Answer'}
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
                          className={`flex min-h-[64px] items-center gap-3 rounded-xl p-4 text-left text-base font-bold text-white transition active:scale-[0.98] sm:min-h-[76px] sm:p-5 ${
                            active
                              ? 'ring-3 ring-ink ring-offset-2 ring-offset-page'
                              : 'opacity-92 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: opt.color }}
                        >
                          <span className="font-mono-pin flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-black/25 text-xs font-bold">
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
                    className="min-h-[52px] w-full rounded-xl bg-accent py-4 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-40 sm:text-base"
                  >
                    {submitting
                      ? 'Submitting...'
                      : `Submit Selected (${selectedOptionIds.length})`}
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
                      className="flex min-h-[66px] items-center gap-3 rounded-xl p-4 text-left text-base font-bold text-white transition active:scale-[0.98] disabled:opacity-60 sm:min-h-[84px] sm:p-5 sm:text-lg"
                      style={{ backgroundColor: opt.color }}
                    >
                      <span className="font-mono-pin flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-black/25 text-sm font-bold">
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
