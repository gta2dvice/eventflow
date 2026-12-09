import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button, Loading, Notice } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute() {
  const { organization, loading, error, restore } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Opening your workspace…" />;
  if (error) {
    return <main id="main" className="center-panel"><Notice error>{error}</Notice><Button onClick={() => restore()}>Try again</Button></main>;
  }
  if (!organization) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <Outlet />;
}

export function GuestRoute() {
  const { organization, loading } = useAuth();
  if (loading) return <Loading />;
  return organization ? <Navigate to="/dashboard" replace /> : <Outlet />;
}
