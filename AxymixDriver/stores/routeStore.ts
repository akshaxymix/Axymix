import { create } from 'zustand';
import { driverApi } from '../services/api';
import type { Route } from '../types';

interface RouteState {
  routes: Route[];
  activeRoute: Route | null;
  isLoading: boolean;
  error: string | null;
  fetchRoutes: () => Promise<void>;
  fetchRoute: (id: string) => Promise<void>;
  updateStatus: (routeId: string, status: string, checkpointId?: string, checkpointStatus?: string) => Promise<void>;
}

export const useRouteStore = create<RouteState>((set, get) => ({
  routes: [],
  activeRoute: null,
  isLoading: false,
  error: null,

  fetchRoutes: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await driverApi.getRoutes();
      set({ routes: data.routes, isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  fetchRoute: async (id) => {
    set({ isLoading: true, error: null });
    try {
      const data = await driverApi.getRoute(id);
      set({ activeRoute: data.route, isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  updateStatus: async (routeId, status, checkpointId, checkpointStatus) => {
    try {
      const data = await driverApi.updateRouteStatus(routeId, status, checkpointId, checkpointStatus) as { route: Route };
      // Update the route in the list
      const routes = get().routes.map((r) => (r.id === routeId ? data.route : r));
      const activeRoute = get().activeRoute?.id === routeId ? data.route : get().activeRoute;
      set({ routes, activeRoute });
    } catch (err: any) {
      set({ error: err.message });
      throw err;
    }
  },
}));
