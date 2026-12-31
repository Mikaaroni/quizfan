import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Layers,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { APP_FULL_TITLE, APP_NAME, APP_SUBTITLE } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, '').slice(0, 6);
    if (!cleaned) return;
    navigate(`/join?pin=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="theme-transition flex min-h-dvh flex-col bg-page text-ink">
      <Navbar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14 lg:py-20">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left: Product Identity & Primary Actions */}
          <div className="lg:col-span-7">
            <p className="font-mono-pin text-xs font-semibold tracking-widest text-accent-ink uppercase">
              {APP_FULL_TITLE}
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
              Real-time quizzes built for live rooms.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Run synchronized multiplayer sessions across phones, tablets, laptops, and projection
              screens. Control every timer, question reveal, and leaderboard from one workspace.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                onClick={() => navigate(user ? '/host' : '/auth')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-white transition hover:bg-accent-hover sm:text-base"
              >
                {user ? 'Open Host Studio' : 'Host Sign In'}
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
              <button
                onClick={() => navigate('/join')}
                className="theme-transition inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 py-3 text-sm font-bold text-ink hover:bg-surface-alt sm:text-base"
              >
                Join Session
              </button>
            </div>
          </div>

          {/* Right: Direct Game PIN Entry Panel */}
          <div className="lg:col-span-5">
            <div className="card-shadow theme-transition rounded-2xl border border-line bg-surface p-6 sm:p-7">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div>
                  <h2 className="text-base font-bold text-ink sm:text-lg">Enter a Live Session</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Type the 6-digit PIN shown on the host screen.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-success-border bg-success-bg px-2 py-1 text-[11px] font-semibold text-success-ink">
                  <Radio className="h-3 w-3" />
                  Live
                </span>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="landing-pin"
                    className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase"
                  >
                    Game PIN
                  </label>
                  <input
                    id="landing-pin"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="font-mono-pin theme-transition w-full rounded-xl border border-line-strong bg-surface-alt px-4 py-3.5 text-center text-2xl font-bold tracking-[0.35em] text-ink placeholder:tracking-[0.35em] placeholder:text-ink-subtle focus:border-accent focus:outline-none sm:text-3xl"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pin.length < 4}
                  className="min-h-[48px] w-full rounded-xl bg-success-solid py-3.5 text-sm font-bold text-white transition hover:bg-success-solid-hover disabled:cursor-not-allowed disabled:opacity-45 sm:text-base"
                >
                  Continue to Lobby
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Restrained Capabilities Strip (Zero marketing fluff cards) */}
        <section className="mt-14 border-t border-line pt-8 sm:mt-20 sm:pt-10">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Clock,
                title: 'Synchronized Timers',
                desc: 'Pause, resume, adjust seconds, or disable clocks with server-authoritative timestamps.',
              },
              {
                icon: Layers,
                title: 'Four Session Modes',
                desc: 'Classic, Team, Practice, and Host-Controlled pacing with 6 supported question formats.',
              },
              {
                icon: Radio,
                title: 'Live Telemetry',
                desc: 'Instant submission tracking, per-option answer splits, and live participant presence.',
              },
              {
                icon: ShieldCheck,
                title: 'Server-Verified Scoring',
                desc: 'Answer keys never reach player devices until reveal. Duplicate and late entries are blocked.',
              },
            ].map((item) => (
              <div key={item.title} className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <item.icon className="h-4 w-4 shrink-0 text-accent-ink" />
                  <span>{item.title}</span>
                </div>
                <p className="text-xs leading-relaxed text-ink-muted sm:text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="pb-safe border-t border-line px-4 py-5 text-center text-xs text-ink-subtle sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span className="font-semibold text-ink-muted">
            {APP_NAME} — {APP_SUBTITLE}
          </span>
          <span>Adaptive Web Client • Desktop, Tablet &amp; Mobile</span>
        </div>
      </footer>
    </div>
  );
}
