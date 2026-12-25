import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, ShieldCheck, Sliders, Users, Zap } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!cleaned) return;
    navigate(`/join?pin=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-soft px-3.5 py-1 text-xs font-semibold tracking-wide text-accent-ink uppercase">
              <Zap className="h-3.5 w-3.5" />
              Host-Authoritative Real-Time Quiz Engine
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Live quizzes with{' '}
              <span className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 bg-clip-text text-transparent dark:from-violet-400 dark:via-fuchsia-400 dark:to-amber-300">
                total Host control.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-muted">
              Pause timers, add bonus seconds, approve players, monitor live answer distributions,
              and run Classic, Team, Practice, or Host-Controlled sessions across any device.
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <button
                onClick={() => navigate(user ? '/host' : '/auth')}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-violet-600/20 transition hover:brightness-110"
              >
                {user ? 'Open Host Studio' : 'Start Hosting Free'}
                <ArrowRight className="h-5 w-5" />
              </button>
              <button
                onClick={() => navigate('/join')}
                className="theme-transition inline-flex items-center gap-2 rounded-2xl border border-line-strong bg-surface px-6 py-3.5 text-base font-bold text-ink hover:bg-surface-hover"
              >
                Join with PIN
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="card-shadow theme-transition rounded-3xl border border-line bg-surface p-8 backdrop-blur"
          >
            <h2 className="text-xl font-bold text-ink">Have a Game PIN?</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Enter the 6-digit PIN from your Host&apos;s screen to jump straight into the lobby.
            </p>
            <form onSubmit={handleJoinSubmit} className="mt-6 space-y-4">
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter Game PIN (e.g. 482910)"
                className="font-mono-pin theme-transition w-full rounded-2xl border border-line-strong bg-surface-alt px-5 py-4 text-center text-2xl font-bold tracking-[0.25em] text-ink placeholder:text-base placeholder:tracking-normal placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-2xl bg-emerald-600 py-4 text-lg font-extrabold text-white transition hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                Enter Game Lobby
              </button>
            </form>
          </motion.div>
        </div>

        <section className="mt-24 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Clock,
              title: 'Server-Synced Timers',
              desc: 'Pause, resume, add +5/+10/+15s, reduce, or disable the clock with zero client drift.',
            },
            {
              icon: Sliders,
              title: 'Live Answer Analytics',
              desc: 'Watch real-time submission counts, accuracy splits, and animated option distributions.',
            },
            {
              icon: Users,
              title: '4 Dynamic Game Modes',
              desc: 'Run Classic, Team, Practice, or Host-Controlled sessions with 15+ custom rules.',
            },
            {
              icon: ShieldCheck,
              title: 'Anti-Cheat & Reconnect',
              desc: 'Server-authoritative scoring, duplicate guards, lobby locks, and seamless mobile reconnect.',
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="card-shadow theme-transition rounded-2xl border border-line bg-surface p-6"
            >
              <feat.icon className="h-8 w-8 text-accent-ink" />
              <h3 className="mt-4 text-lg font-bold text-ink">{feat.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{feat.desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
