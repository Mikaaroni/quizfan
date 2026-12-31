import { useEffect, useMemo, useState } from 'react';
import { Activity, BookOpen, Search, Shield, Trash2, Users, X } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: 'HOST' | 'ADMIN';
  isActive: boolean;
  _count: { quizzes: number; sessions: number };
}

interface AdminQuiz {
  id: string;
  title: string;
  category: string;
  owner: { displayName: string; email: string };
  _count: { questions: number; sessions: number };
}

interface AdminSession {
  id: string;
  gamePin: string;
  status: string;
  createdAt: string;
  quiz: { title: string };
  host: { displayName: string };
  _count: { participants: number };
}

export function AdminDashboard() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<'users' | 'quizzes' | 'sessions'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, q, s] = await Promise.all([
        apiFetch<{ users: AdminUser[] }>('/api/admin/users'),
        apiFetch<{ quizzes: AdminQuiz[] }>('/api/admin/quizzes'),
        apiFetch<{ sessions: AdminSession[] }>('/api/admin/sessions'),
      ]);
      setUsers(u.users);
      setQuizzes(q.quizzes);
      setSessions(s.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserActive = async (u: AdminUser) => {
    try {
      setError(null);
      const res = await apiFetch<{ user: AdminUser }>(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, ...res.user } : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account status');
    }
  };

  const toggleUserRole = async (u: AdminUser) => {
    const nextRole = u.role === 'ADMIN' ? 'HOST' : 'ADMIN';
    try {
      setError(null);
      const res = await apiFetch<{ user: AdminUser }>(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, ...res.user } : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role');
    }
  };

  const deleteQuiz = async (id: string) => {
    if (!window.confirm('Delete this quiz and all associated sessions permanently?')) return;
    try {
      setError(null);
      await apiFetch(`/api/admin/quizzes/${id}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete quiz');
    }
  };

  const qLower = search.trim().toLowerCase();

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !qLower ||
          u.displayName.toLowerCase().includes(qLower) ||
          u.email.toLowerCase().includes(qLower) ||
          u.role.toLowerCase().includes(qLower)
      ),
    [users, qLower]
  );

  const filteredQuizzes = useMemo(
    () =>
      quizzes.filter(
        (q) =>
          !qLower ||
          q.title.toLowerCase().includes(qLower) ||
          q.category.toLowerCase().includes(qLower) ||
          q.owner.displayName.toLowerCase().includes(qLower)
      ),
    [quizzes, qLower]
  );

  const filteredSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          !qLower ||
          s.quiz.title.toLowerCase().includes(qLower) ||
          s.host.displayName.toLowerCase().includes(qLower) ||
          s.gamePin.includes(qLower)
      ),
    [sessions, qLower]
  );

  return (
    <div className="theme-transition pb-safe min-h-dvh bg-page text-ink">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-3 border-b border-line pb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-warning-border bg-warning-bg text-warning-ink">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              System Administration
            </h1>
            <p className="text-xs text-ink-muted sm:text-sm">
              Manage accounts, moderate quizzes, and inspect session telemetry.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-danger-border bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger-ink">
            <span>{error}</span>
            <button onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Tabs + Search Bar */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {[
              { id: 'users', label: `Accounts (${users.length})`, icon: Users },
              { id: 'quizzes', label: `Quizzes (${quizzes.length})`, icon: BookOpen },
              { id: 'sessions', label: `Sessions (${sessions.length})`, icon: Activity },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  tab === item.id
                    ? 'bg-accent text-white'
                    : 'border border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Filter ${tab}...`}
              className="w-full rounded-lg border border-line-strong bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="mt-6 space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-16 animate-pulse rounded-xl border border-line bg-surface"
              />
            ))}
          </div>
        ) : (
          <>
            {tab === 'users' && (
              <>
                <div className="mt-5 space-y-2.5 md:hidden">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <div
                        key={u.id}
                        className="card-shadow space-y-3 rounded-xl border border-line bg-surface p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">
                              {u.displayName}{' '}
                              {isSelf && (
                                <span className="text-xs font-semibold text-accent-ink">(You)</span>
                              )}
                            </div>
                            <div className="truncate text-xs text-ink-muted">{u.email}</div>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
                              u.isActive
                                ? 'bg-success-bg text-success-ink'
                                : 'bg-danger-bg text-danger-ink'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <div className="tabular-nums flex items-center gap-3 text-xs text-ink-muted">
                          <span className="rounded-md border border-line bg-surface-alt px-2 py-0.5 font-bold text-ink">
                            {u.role}
                          </span>
                          <span>{u._count.quizzes} quizzes</span>
                          <span>{u._count.sessions} sessions</span>
                        </div>
                        {!isSelf && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => toggleUserRole(u)}
                              className="min-h-[38px] rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                            >
                              Set {u.role === 'ADMIN' ? 'Host' : 'Admin'}
                            </button>
                            <button
                              onClick={() => toggleUserActive(u)}
                              className="min-h-[38px] rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                            >
                              {u.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="card-shadow theme-transition mt-5 hidden overflow-x-auto rounded-xl border border-line bg-surface md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                      <tr>
                        <th className="px-4 py-3">Account</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Quizzes</th>
                        <th className="px-4 py-3">Sessions</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredUsers.map((u) => {
                        const isSelf = u.id === currentUser?.id;
                        return (
                          <tr key={u.id} className="hover:bg-surface-alt/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-ink">
                                {u.displayName}{' '}
                                {isSelf && (
                                  <span className="text-xs font-semibold text-accent-ink">
                                    (You)
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-ink-muted">{u.email}</div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-md border border-line bg-surface-alt px-2 py-0.5 text-xs font-bold text-ink">
                                {u.role}
                              </span>
                            </td>
                            <td className="tabular-nums px-4 py-3 text-ink-muted">
                              {u._count.quizzes}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-ink-muted">
                              {u._count.sessions}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                                  u.isActive
                                    ? 'bg-success-bg text-success-ink'
                                    : 'bg-danger-bg text-danger-ink'
                                }`}
                              >
                                {u.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </td>
                            <td className="space-x-2 px-4 py-3 text-right">
                              {isSelf ? (
                                <span className="text-xs text-ink-subtle">Protected</span>
                              ) : (
                                <>
                                  <button
                                    onClick={() => toggleUserRole(u)}
                                    className="rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                                  >
                                    Set {u.role === 'ADMIN' ? 'Host' : 'Admin'}
                                  </button>
                                  <button
                                    onClick={() => toggleUserActive(u)}
                                    className="rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                                  >
                                    {u.isActive ? 'Disable' : 'Enable'}
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {tab === 'quizzes' && (
              <>
                <div className="mt-5 space-y-2.5 md:hidden">
                  {filteredQuizzes.map((q) => (
                    <div
                      key={q.id}
                      className="card-shadow space-y-3 rounded-xl border border-line bg-surface p-4"
                    >
                      <div>
                        <div className="font-semibold text-ink">{q.title}</div>
                        <div className="tabular-nums mt-1 text-xs text-ink-muted">
                          By {q.owner.displayName} • {q.category} • {q._count.questions} questions
                        </div>
                      </div>
                      <button
                        onClick={() => deleteQuiz(q.id)}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-danger-border bg-danger-bg px-3 py-1.5 text-xs font-semibold text-danger-ink hover:opacity-90"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Quiz
                      </button>
                    </div>
                  ))}
                </div>

                <div className="card-shadow theme-transition mt-5 hidden overflow-x-auto rounded-xl border border-line bg-surface md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                      <tr>
                        <th className="px-4 py-3">Quiz Title</th>
                        <th className="px-4 py-3">Owner</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Questions</th>
                        <th className="px-4 py-3 text-right">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredQuizzes.map((q) => (
                        <tr key={q.id} className="hover:bg-surface-alt/50">
                          <td className="px-4 py-3 font-semibold text-ink">{q.title}</td>
                          <td className="px-4 py-3 text-ink-muted">{q.owner.displayName}</td>
                          <td className="px-4 py-3 text-ink-muted">{q.category}</td>
                          <td className="tabular-nums px-4 py-3 text-ink-muted">
                            {q._count.questions}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => deleteQuiz(q.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-danger-border bg-danger-bg px-3 py-1.5 text-xs font-semibold text-danger-ink hover:opacity-90"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {tab === 'sessions' && (
              <>
                <div className="mt-5 space-y-2.5 md:hidden">
                  {filteredSessions.map((s) => (
                    <div
                      key={s.id}
                      className="card-shadow rounded-xl border border-line bg-surface p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-ink">{s.quiz.title}</div>
                          <div className="tabular-nums mt-1 text-xs text-ink-muted">
                            Host: {s.host.displayName} • {s._count.participants} players
                          </div>
                        </div>
                        <span className="font-mono-pin shrink-0 text-xs font-bold text-accent-ink">
                          {s.gamePin}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-semibold text-ink-muted">
                        Status: {s.status}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="card-shadow theme-transition mt-5 hidden overflow-x-auto rounded-xl border border-line bg-surface md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                      <tr>
                        <th className="px-4 py-3">Quiz</th>
                        <th className="px-4 py-3">Host</th>
                        <th className="px-4 py-3">PIN</th>
                        <th className="px-4 py-3">Players</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredSessions.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-alt/50">
                          <td className="px-4 py-3 font-semibold text-ink">{s.quiz.title}</td>
                          <td className="px-4 py-3 text-ink-muted">{s.host.displayName}</td>
                          <td className="font-mono-pin px-4 py-3 font-semibold text-accent-ink">
                            {s.gamePin}
                          </td>
                          <td className="tabular-nums px-4 py-3 text-ink-muted">
                            {s._count.participants}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-ink-muted">
                            {s.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
