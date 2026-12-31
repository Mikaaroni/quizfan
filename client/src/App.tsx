import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ClickSpark } from './components/reactbits/ClickSpark';
import { ArcadeLoader } from './components/ArcadeLoader';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { HostDashboard } from './pages/HostDashboard';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { GameSettingsPage } from './pages/GameSettingsPage';
import { HostControlDashboard } from './pages/HostControlDashboard';
import { SessionReportPage } from './pages/SessionReportPage';
import { PlayerGamePage } from './pages/PlayerGamePage';
import { AdminDashboard } from './pages/AdminDashboard';
import { SettingsPage } from './pages/SettingsPage';

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <ArcadeLoader
        fullScreen
        title="Checking your QUIZFAN pass..."
        subtitle="Verifying session credentials"
      />
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (requireAdmin && user.role !== 'ADMIN') return <Navigate to="/host" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ClickSpark>
          <BrowserRouter>
            <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/join" element={<PlayerGamePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            <Route
              path="/host"
              element={
                <ProtectedRoute>
                  <HostDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/quizzes/:quizId/edit"
              element={
                <ProtectedRoute>
                  <QuizEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/quizzes/:quizId/settings"
              element={
                <ProtectedRoute>
                  <GameSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/session/:sessionId"
              element={
                <ProtectedRoute>
                  <HostControlDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/session/:sessionId/report"
              element={
                <ProtectedRoute>
                  <SessionReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ClickSpark>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
