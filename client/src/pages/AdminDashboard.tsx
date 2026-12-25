import { useEffect, useState } from 'react';
import { Shield, Trash2, Users, BookOpen, Activity } from 'lucide-react';
import { Navbar } from '../components/Navbar';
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
  const [tab, setTab] = useState<'users' | 'quizzes' | 'sessions'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);

  const loadAll = async () => {
    const [u, q, s] = await Promise.all([
      apiFetch<{ users: AdminUser[] }>('/api/admin/users'),
      apiFetch<{ quizzes: AdminQuiz[] }>('/api/admin/quizzes'),
      apiFetch<{ sessions: AdminSession[] }>('/api/admin/sessions'),
    ]);
    setUsers(u.users);
    setQuizzes(q.quizzes);
    setSessions(s.sessions);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserActive = async (u: AdminUser) => {
    const res = await apiFetch<{ user: AdminUser }>(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, ...res.user } : item)));
  };

  const toggleUserRole = async (u: AdminUser) => {
    const nextRole = u.role === 'ADMIN' ? 'HOST' : 'ADMIN';
    const res = await apiFetch<{ user: AdminUser }>(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    });
    setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, ...res.user } : item)));
  };

  const deleteQuiz = async (id: string) => {
    if (!window.confirm('Delete this quiz permanently?')) return;
    await apiFetch(`/api/admin/quizzes/${id}`, { method: 'DELETE' });
    setQuizzes((prev) => prev.filter((q) => q.id !== id));
  };

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-warning-border bg-warning-bg text-warning-ink">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink">Admin Management</h1>
            <p className="text-sm text-ink-muted">
              Manage users, moderate quizzes, and inspect global game session history.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-b border-line pb-3">
          {[
            { id: 'users', label: `Users (${users.length})`, icon: Users },
            { id: 'quizzes', label: `Quizzes (${quizzes.length})`, icon: BookOpen },
            { id: 'sessions', label: `Sessions (${sessions.length})`, icon: Activity },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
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

        {tab === 'users' && (
          <>
            <div className="mt-6 space-y-3 md:hidden">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="card-shadow rounded-2xl border border-line bg-surface p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ink">{u.displayName}</div>
                      <div className="truncate text-xs text-ink-muted">{u.email}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.isActive ? 'bg-success-bg text-success-ink' : 'bg-danger-bg text-danger-ink'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-ink-muted">
                    <span className="rounded-lg border border-line bg-surface-alt px-2.5 py-1 font-bold text-ink">
                      {u.role}
                    </span>
                    <span>{u._count.quizzes} quizzes</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => toggleUserRole(u)}
                      className="min-h-[40px] rounded-xl border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                    >
                      Toggle Role
                    </button>
                    <button
                      onClick={() => toggleUserActive(u)}
                      className="min-h-[40px] rounded-xl border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                    >
                      {u.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="card-shadow theme-transition mt-6 hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Quizzes</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-alt/50">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-ink">{u.displayName}</div>
                      <div className="text-xs text-ink-muted">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-lg border border-line bg-surface-alt px-2.5 py-1 text-xs font-bold text-ink">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-ink-muted">{u._count.quizzes}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.isActive ? 'bg-success-bg text-success-ink' : 'bg-danger-bg text-danger-ink'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      <button
                        onClick={() => toggleUserRole(u)}
                        className="rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                      >
                        Toggle Role
                      </button>
                      <button
                        onClick={() => toggleUserActive(u)}
                        className="rounded-lg border border-line-strong bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
                      >
                        {u.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {tab === 'quizzes' && (
          <>
            <div className="mt-6 space-y-3 md:hidden">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="card-shadow rounded-2xl border border-line bg-surface p-4 space-y-3"
                >
                  <div>
                    <div className="font-semibold text-ink">{q.title}</div>
                    <div className="mt-1 text-xs text-ink-muted">
                      By {q.owner.displayName} • {q.category} • {q._count.questions} questions
                    </div>
                  </div>
                  <button
                    onClick={() => deleteQuiz(q.id)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-danger-border bg-danger-bg px-3 py-1.5 text-xs font-semibold text-danger-ink hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Quiz
                  </button>
                </div>
              ))}
            </div>

            <div className="card-shadow theme-transition mt-6 hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3.5">Quiz Title</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Questions</th>
                  <th className="px-5 py-3.5 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {quizzes.map((q) => (
                  <tr key={q.id} className="hover:bg-surface-alt/50">
                    <td className="px-5 py-3.5 font-semibold text-ink">{q.title}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{q.owner.displayName}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{q.category}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{q._count.questions}</td>
                    <td className="px-5 py-3.5 text-right">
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
            <div className="mt-6 space-y-3 md:hidden">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="card-shadow rounded-2xl border border-line bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ink">{s.quiz.title}</div>
                      <div className="mt-1 text-xs text-ink-muted">
                        Host: {s.host.displayName} • {s._count.participants} players
                      </div>
                    </div>
                    <span className="font-mono-pin shrink-0 text-xs font-bold text-accent-ink">
                      {s.gamePin}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-semibold text-ink-muted">Status: {s.status}</div>
                </div>
              ))}
            </div>

            <div className="card-shadow theme-transition mt-6 hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-alt text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3.5">Quiz</th>
                  <th className="px-5 py-3.5">Host</th>
                  <th className="px-5 py-3.5">PIN</th>
                  <th className="px-5 py-3.5">Players</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-alt/50">
                    <td className="px-5 py-3.5 font-semibold text-ink">{s.quiz.title}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{s.host.displayName}</td>
                    <td className="font-mono-pin px-5 py-3.5 font-semibold text-accent-ink">{s.gamePin}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{s._count.participants}</td>
                    <td className="px-5 py-3.5 text-ink-muted">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </main>
    </div>
  );
}
