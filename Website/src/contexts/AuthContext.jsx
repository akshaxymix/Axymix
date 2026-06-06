import { createContext, useContext, useReducer, useEffect } from 'react';
import apiService from '../services/apiService';
import { tokenStorage } from '../utils/tokenStorage';

// Auth context initial state
const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  subscriptions: [],
  axymixRole: null,
  axymixPermissions: [],
};

// Auth action types
const AUTH_ACTIONS = {
  LOGIN_START: 'LOGIN_START',
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILURE: 'LOGIN_FAILURE',
  LOGOUT: 'LOGOUT',
  REGISTER_START: 'REGISTER_START',
  REGISTER_SUCCESS: 'REGISTER_SUCCESS',
  REGISTER_FAILURE: 'REGISTER_FAILURE',
  LOAD_USER_START: 'LOAD_USER_START',
  LOAD_USER_SUCCESS: 'LOAD_USER_SUCCESS',
  LOAD_USER_FAILURE: 'LOAD_USER_FAILURE',
  CLEAR_ERROR: 'CLEAR_ERROR',
  UPDATE_SUBSCRIPTIONS: 'UPDATE_SUBSCRIPTIONS'
};

// Auth reducer
const authReducer = (state, action) => {
  switch (action.type) {
    case AUTH_ACTIONS.LOGIN_START:
    case AUTH_ACTIONS.REGISTER_START:
    case AUTH_ACTIONS.LOAD_USER_START:
      return {
        ...state,
        isLoading: true,
        error: null
      };

    case AUTH_ACTIONS.LOGIN_SUCCESS:
    case AUTH_ACTIONS.REGISTER_SUCCESS:
      return {
        ...state,
        user: action.payload.user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        subscriptions: action.payload.subscriptions || [],
        axymixRole: action.payload.axymixRole || null,
        axymixPermissions: action.payload.axymixPermissions || [],
      };

    case AUTH_ACTIONS.LOAD_USER_SUCCESS:
      return {
        ...state,
        user: action.payload.user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        subscriptions: action.payload.subscriptions || [],
        axymixRole: action.payload.axymixRole || null,
        axymixPermissions: action.payload.axymixPermissions || [],
      };

    case AUTH_ACTIONS.LOGIN_FAILURE:
    case AUTH_ACTIONS.REGISTER_FAILURE:
    case AUTH_ACTIONS.LOAD_USER_FAILURE:
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: action.payload,
        subscriptions: [],
        axymixRole: null,
        axymixPermissions: [],
      };

    case AUTH_ACTIONS.LOGOUT:
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
        subscriptions: [],
        axymixRole: null,
        axymixPermissions: [],
      };

    case AUTH_ACTIONS.CLEAR_ERROR:
      return {
        ...state,
        error: null
      };

    case AUTH_ACTIONS.UPDATE_SUBSCRIPTIONS:
      return {
        ...state,
        subscriptions: action.payload
      };

    default:
      return state;
  }
};

// Create auth context
const AuthContext = createContext();

// Auth provider component
export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Load user on app start
  useEffect(() => {
    loadUser();
  }, []);

  // Load user from token
  const loadUser = async () => {
    const token = tokenStorage.getAccessToken();
    
    if (!token) {
      dispatch({ type: AUTH_ACTIONS.LOAD_USER_FAILURE, payload: null });
      return;
    }

    dispatch({ type: AUTH_ACTIONS.LOAD_USER_START });

    try {
      // Verify token and get user data
      const response = await apiService.verifyToken();
      
      // Get user subscriptions
      let subscriptions = [];
      try {
        const subscriptionsResponse = await apiService.getCustomerSubscriptions();
        subscriptions = subscriptionsResponse.subscriptions || [];
      } catch (error) {
        console.error('Failed to load subscriptions:', error);
      }

      dispatch({
        type: AUTH_ACTIONS.LOAD_USER_SUCCESS,
        payload: {
          user: response.customer,
          subscriptions,
          axymixRole: response.axymixStaff?.role || null,
          axymixPermissions: response.axymixStaff?.permissions || [],
        }
      });
    } catch (error) {
      console.error('Failed to load user:', error);

      // Token might be expired, try to refresh
      try {
        await apiService.refreshToken();
        const response = await apiService.verifyToken();

        let subscriptions = [];
        try {
          const subscriptionsResponse = await apiService.getCustomerSubscriptions();
          subscriptions = subscriptionsResponse.subscriptions || [];
        } catch (subError) {
          console.error('Failed to load subscriptions:', subError);
        }

        dispatch({
          type: AUTH_ACTIONS.LOAD_USER_SUCCESS,
          payload: {
            user: response.customer,
            subscriptions,
            axymixRole: response.axymixStaff?.role || null,
            axymixPermissions: response.axymixStaff?.permissions || [],
          }
        });
      } catch (refreshError) {
        console.error('Token refresh failed:', refreshError);
        apiService.clearTokens();
        dispatch({ type: AUTH_ACTIONS.LOAD_USER_FAILURE, payload: null });
      }
    }
  };

  // Login function
  const login = async (email, password) => {
    dispatch({ type: AUTH_ACTIONS.LOGIN_START });

    try {
      const response = await apiService.login(email, password);
      
      dispatch({
        type: AUTH_ACTIONS.LOGIN_SUCCESS,
        payload: {
          user: response.customer,
          subscriptions: response.subscriptions || [],
          axymixRole: response.axymixStaff?.role || null,
          axymixPermissions: response.axymixStaff?.permissions || [],
        }
      });

      return response;
    } catch (error) {
      dispatch({
        type: AUTH_ACTIONS.LOGIN_FAILURE,
        payload: error.message || 'Login failed'
      });
      throw error;
    }
  };

  // Register function
  const register = async (userData) => {
    dispatch({ type: AUTH_ACTIONS.REGISTER_START });

    try {
      const response = await apiService.register(userData);
      
      dispatch({
        type: AUTH_ACTIONS.REGISTER_SUCCESS,
        payload: {
          user: response.customer,
          subscriptions: response.subscriptions || []
        }
      });

      return response;
    } catch (error) {
      dispatch({
        type: AUTH_ACTIONS.REGISTER_FAILURE,
        payload: error.message || 'Registration failed'
      });
      throw error;
    }
  };

  // Logout function
  const logout = async () => {
    try {
      await apiService.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      dispatch({ type: AUTH_ACTIONS.LOGOUT });
    }
  };

  // Clear error
  const clearError = () => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
  };

  // Update subscriptions
  const updateSubscriptions = (subscriptions) => {
    dispatch({
      type: AUTH_ACTIONS.UPDATE_SUBSCRIPTIONS,
      payload: subscriptions
    });
  };

  // Check if user has access to specific service
  const hasServiceAccess = (serviceName) => {
    return state.subscriptions.some(sub => 
      sub.service_name?.toLowerCase() === serviceName.toLowerCase() || 
      sub.name?.toLowerCase() === serviceName.toLowerCase()
    );
  };

  // Get user's service account ID for a specific service
  const getServiceAccountId = (serviceName) => {
    const subscription = state.subscriptions.find(sub =>
      sub.service_name?.toLowerCase() === serviceName.toLowerCase() ||
      sub.name?.toLowerCase() === serviceName.toLowerCase()
    );
    return subscription?.service_account_id;
  };

  const isAxymixStaff = Boolean(state.axymixRole);

  const hasPermission = (permission) => state.axymixPermissions.includes(permission);

  const value = {
    ...state,
    login,
    register,
    logout,
    loadUser,
    clearError,
    updateSubscriptions,
    hasServiceAccess,
    getServiceAccountId,
    isAxymixStaff,
    hasPermission,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  
  return context;
};

export default AuthContext;
