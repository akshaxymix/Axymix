import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedLogisticsRoute = ({ children }) => {
  const { isAuthenticated, isLoading, hasServiceAccess } = useAuth();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#f1f5f9' }}>
        <div style={{ fontSize: 14, color: '#64748b' }}>Loading…</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ message: 'Please sign in to access your logistics portal.' }} replace />;
  }

  if (!hasServiceAccess('logistics-service')) {
    return <Navigate to="/dashboard" state={{ message: 'You do not have an active logistics subscription.' }} replace />;
  }

  return children;
};

export default ProtectedLogisticsRoute;
