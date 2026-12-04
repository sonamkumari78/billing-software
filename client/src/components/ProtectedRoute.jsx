
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Blocks a page if not logged in (or not Super Admin when required)
export default function ProtectedRoute({ children, superAdminOnly = false }) {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;
  if (superAdminOnly && !user.isSuperAdmin) return <Navigate to="/workspaces" replace />;

  return children;
}