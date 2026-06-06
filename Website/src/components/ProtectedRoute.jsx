import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import './ProtectedRoute.css';

const ProtectedRoute = ({ children, requiredService = null }) => {
  const { isAuthenticated, isLoading, user, hasServiceAccess } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking authentication
  if (isLoading) {
    return (
      <div className="protected-route-loading">
        <div className="loading-content">
          <Loader2 className="spinner" size={40} />
          <p>Verifying authentication...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return (
      <Navigate 
        to="/login" 
        state={{ 
          message: 'Please sign in to access this page',
          from: location.pathname 
        }} 
        replace 
      />
    );
  }

  // Check if user has access to required service
  if (requiredService && !hasServiceAccess(requiredService)) {
    return (
      <Navigate 
        to="/dashboard" 
        state={{ 
          message: `You need a subscription to ${requiredService} to access this page` 
        }} 
        replace 
      />
    );
  }

  // User is authenticated and has required access
  return children;
};

export default ProtectedRoute;
