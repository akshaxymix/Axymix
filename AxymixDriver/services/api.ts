import * as SecureStore from 'expo-secure-store';

const API_BASE = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';
const TOKEN_KEY = 'driver_access_token';

class DriverAPI {
  private token: string | null = null;

  async loadToken() {
    this.token = await SecureStore.getItemAsync(TOKEN_KEY);
  }

  async saveToken(t: string) {
    this.token = t;
    await SecureStore.setItemAsync(TOKEN_KEY, t);
  }

  async clearToken() {
    this.token = null;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
    }
    return data as T;
  }

  // Auth
  login(email: string, password: string) {
    return this.request<{ accessToken: string; driver: any }>('POST', '/api/driver/auth/login', { email, password });
  }

  registerFcmToken(fcmToken: string) {
    return this.request('POST', '/api/driver/auth/fcm', { fcmToken });
  }

  // Profile
  getProfile() {
    return this.request<{ driver: any }>('GET', '/api/driver/me');
  }

  // Routes
  getRoutes() {
    return this.request<{ routes: any[] }>('GET', '/api/driver/routes');
  }

  getRoute(routeId: string) {
    return this.request<{ route: any }>('GET', `/api/driver/routes/${routeId}`);
  }

  updateRouteStatus(routeId: string, status: string, checkpointId?: string, checkpointStatus?: string) {
    return this.request('POST', `/api/driver/routes/${routeId}/status`, {
      status,
      checkpointId,
      checkpointStatus,
    });
  }

  // Location
  updateLocation(lat: number, lng: number, speed?: number, heading?: number) {
    return this.request('POST', '/api/driver/location', { latitude: lat, longitude: lng, speed, heading });
  }

  // HOS
  getHos() {
    return this.request<any>('GET', '/api/driver/hos');
  }

  clockIn(vehicleId?: string, routeId?: string) {
    return this.request('POST', '/api/driver/hos/clock-in', { vehicleId, routeId });
  }

  clockOut() {
    return this.request('POST', '/api/driver/hos/clock-out');
  }

  // Messages
  getMessages(routeId?: string, before?: string) {
    const params = new URLSearchParams();
    if (routeId) params.set('routeId', routeId);
    if (before) params.set('before', before);
    const qs = params.toString();
    return this.request<{ messages: any[] }>('GET', `/api/driver/messages${qs ? `?${qs}` : ''}`);
  }

  sendMessage(content: string, routeId?: string, isEmergency = false) {
    return this.request<{ message: any }>('POST', '/api/driver/messages', { content, routeId, isEmergency });
  }

  getUnreadCount() {
    return this.request<{ unread: number }>('GET', '/api/driver/messages/unread');
  }

  // Calls
  getCallToken(roomName: string) {
    return this.request<{ token: string; wsUrl: string }>('POST', '/api/driver/calls/token', { roomName });
  }
}

export const driverApi = new DriverAPI();
