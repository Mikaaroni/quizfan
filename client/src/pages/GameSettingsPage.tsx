import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Users, Shield, Sparkles, Sliders } from 'lucide-react';
import { TIMER_PRESETS, type GameMode, type GameSettingsDTO } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../lib/api';

const MODES: Array<{ id: GameMode; title: string; desc: string }> = [
  { id: 'CLASSIC', title: 'Classic Mode', desc: 'Individual competition with speed-based points & live leaderboard.' },
  { id: 'TEAM', title: 'Team Mode', desc: 'Players join teams and compete for collective team glory.' },
  { id: 'PRACTICE', title: 'Practice Mode', desc: 'Low-pressure solo/group practice without competitive rankings.' },
  { id: 'HOST_CONTROLLED', title: 'Host-Controlled', desc: 'Zero auto-advance. Host manually paces every step.' },
];

export function GameSettingsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();

  const [settings, setSettings] = useState<GameSettingsDTO>({
    mode: 'CLASSIC',
    maxParticipants: 50,
    defaultDurationSec: 20,
    defaultPoints: 1000,
    speedScoring: true,
    randomizeQuestions: false,
    randomizeOptions: false,
    showLeaderboardEachQ: true,
    allowLateJoin: true,
    requireApproval: false,
    musicEnabled: true,
    sfxEnabled: true,
    showNicknames: true,
    autoAdvance: false,
    allowAnswerReview: true,
    teamCount: 2,
  });
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunch = async () => {
    setLaunching(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: { id: string } }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId, settings }),
      });
      navigate(`/host/session/${res.session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create session');
      setLaunching(false);
    }
  };

  const toggle = (key: keyof GameSettingsDTO) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/host')}
              className="rounded-xl border border-line-strong bg-surface p-2 text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-2xl font-extrabold text-ink">Game Session Settings</h1>
              <p className="text-sm text-ink-muted">Configure rules before generating your Game PIN.</p>
            </div>
          </div>

          <button
            onClick={handleLaunch}
            disabled={launching}
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Play className="h-4 w-4 fill-current" />
            {launching ? 'Creating Lobby...' : 'Generate Game PIN'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-danger-border bg-danger-bg p-3 text-sm text-danger-ink">
            {error}
          </div>
        )}

        {/* Mode Selection */}
        <section className="mt-8">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink-muted uppercase">
            <Sparkles className="h-4 w-4 text-accent-ink" />
            Game Mode
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSettings({ ...settings, mode: m.id })}
                className={`card-shadow theme-transition rounded-2xl border p-4 text-left ${
                  settings.mode === m.id
                    ? 'border-accent bg-accent-soft ring-2 ring-accent/20'
                    : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <div className="font-bold text-ink">{m.title}</div>
                <div className="mt-1 text-xs text-ink-muted">{m.desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Numeric & Timer Settings */}
        <section className="card-shadow theme-transition mt-8 rounded-3xl border border-line bg-surface p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink-muted uppercase">
            <Sliders className="h-4 w-4 text-accent-ink" />
            Timer, Points &amp; Capacity
          </h2>

          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Default Question Timer
              </label>
              <select
                value={settings.defaultDurationSec}
                onChange={(e) =>
                  setSettings({ ...settings, defaultDurationSec: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              >
                <option value={0}>Timer Disabled</option>
                {TIMER_PRESETS.map((s) => (
                  <option key={s} value={s}>
                    {s} seconds
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Default Points
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step={100}
                value={settings.defaultPoints}
                onChange={(e) =>
                  setSettings({ ...settings, defaultPoints: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Max Participants
              </label>
              <input
                type="number"
                min={2}
                max={500}
                value={settings.maxParticipants}
                onChange={(e) =>
                  setSettings({ ...settings, maxParticipants: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-line-strong bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {settings.mode === 'TEAM' && (
            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-4">
              <Users className="h-5 w-5 text-accent-ink" />
              <span className="text-sm font-semibold text-ink">Number of Teams:</span>
              {[2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setSettings({ ...settings, teamCount: count })}
                  className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                    settings.teamCount === count
                      ? 'bg-accent text-white'
                      : 'border border-line-strong bg-surface-alt text-ink-muted hover:text-ink'
                  }`}
                >
                  {count} Teams
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Toggles */}
        <section className="card-shadow theme-transition mt-6 rounded-3xl border border-line bg-surface p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink-muted uppercase">
            <Shield className="h-4 w-4 text-accent-ink" />
            Gameplay &amp; Moderation Rules
          </h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                ['speedScoring', 'Speed-Based Scoring', 'Faster correct answers earn bonus points'],
                ['randomizeQuestions', 'Randomize Question Order', 'Shuffle questions at game start'],
                ['randomizeOptions', 'Randomize Answer Order', 'Shuffle answer choices per question'],
                ['showLeaderboardEachQ', 'Show Leaderboard After Question', 'Display standings between rounds'],
                ['allowLateJoin', 'Allow Late Joining', 'Players can join after the game starts'],
                ['requireApproval', 'Require Host Approval', 'Hold players in waiting queue until approved'],
                ['musicEnabled', 'Lobby & Game Music', 'Enable background audio synthesizer'],
                ['sfxEnabled', 'Sound Effects', 'Play ticks, submit, and reveal chimes'],
                ['showNicknames', 'Display Nicknames', 'Show player nicknames on public leaderboards'],
                ['autoAdvance', 'Auto-Reveal on Timeout', 'Automatically reveal answer when timer hits zero'],
                ['allowAnswerReview', 'Allow Answer Review', 'Show explanations to players after reveal'],
              ] as Array<[keyof GameSettingsDTO, string, string]>
            ).map(([key, label, desc]) => (
              <label
                key={key}
                className="theme-transition flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-alt p-3.5 hover:border-line-strong"
              >
                <div className="pr-3">
                  <div className="text-sm font-semibold text-ink">{label}</div>
                  <div className="text-xs text-ink-muted">{desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={() => toggle(key)}
                  className="h-5 w-5 accent-violet-600 dark:accent-violet-500"
                />
              </label>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
