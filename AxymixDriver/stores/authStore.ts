import { create } from 'zustand';
import { driverApi } from '../services/api';
import * as SecureStore from 'expo-secure-store';
import type { Driver } from '../types';

const TOKEN_KEY = 'driver_access_token';

interface AuthState {
  driver: Driver | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  initAuth: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  driver: null,
  token: null,
  isLoading: true,
  error: null,

  initAuth: async () => {
    set({ isLoading: true });
    try {
      await driverApi.loadToken();
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      const data = await driverApi.getProfile();
      set({ driver: data.driver, token, isLoading: false });
    } catch {
      set({ driver: null, token: null, isLoading: false });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await driverApi.login(email, password);
      await driverApi.saveToken(data.accessToken);
      set({ driver: data.driver, token: data.accessToken, isLoading: false, error: null });
    } catch (err: any) {
      set({ isLoading: false, error: err.message || 'Login failed' });
      throw err;
    }
  },

  logout: async () => {
    await driverApi.clearToken();
    set({ driver: null, token: null, error: null });
  },

  clearError: () => set({ error: null }),
}));
