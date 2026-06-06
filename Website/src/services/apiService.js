// API Service Client for Axymix Platform
import { tokenStorage } from '../utils/tokenStorage';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL;
    this.token = tokenStorage.getAccessToken();
    this.refreshToken = tokenStorage.getRefreshToken();
  }

  // Set authentication tokens
  setTokens(accessToken, refreshToken) {
    this.token = accessToken;
    this.refreshToken = refreshToken;
    tokenStorage.setTokens(accessToken, refreshToken);
  }

  // Clear authentication tokens
  clearTokens() {
    this.token = null;
    this.refreshToken = null;
    tokenStorage.clearTokens();
  }

  // Get auth headers
  getAuthHeaders() {
    const headers = {
      'Content-Type': 'application/json',
    };
    
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    
    return headers;
  }

  // Decode JWT expiry without a library (payload is plain base64 JSON)
  _tokenExpiresIn() {
    try {
      const payload = JSON.parse(atob(this.token.split('.')[1]));
      return payload.exp * 1000 - Date.now(); // ms until expiry
    } catch { return 0; }
  }

  // Refresh the access token — deduplicates concurrent calls
  async _tryRefresh() {
    if (!this.refreshToken) return false;
    if (this._refreshPromise) return this._refreshPromise;
    this._refreshPromise = (async () => {
      try {
        const res = await fetch(`${this.baseURL}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: this.refreshToken }),
        });
        if (!res.ok) { this.clearTokens(); return false; }
        const data = await res.json();
        if (data.tokens) { this.setTokens(data.tokens.accessToken, data.tokens.refreshToken); return true; }
        return false;
      } catch { this.clearTokens(); return false; }
      finally { this._refreshPromise = null; }
    })();
    return this._refreshPromise;
  }

  // Make API request — proactively refreshes when token is within 60s of expiry
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const isAuthEndpoint = endpoint.startsWith('/api/auth/');

    if (!isAuthEndpoint && this.token && this._tokenExpiresIn() < 60_000) {
      await this._tryRefresh();
    }

    try {
      const response = await fetch(url, { headers: this.getAuthHeaders(), ...options });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || `HTTP error! status: ${response.status}`);
      return data;
    } catch (error) {
      console.error('API request failed:', error);
      throw error;
    }
  }

  // Authentication endpoints
  async login(email, password) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // Set tokens on successful login
    if (data.tokens) {
      this.setTokens(data.tokens.accessToken, data.tokens.refreshToken);
    }

    return data;
  }

  async register(userData) {
    const data = await this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    });

    // Set tokens on successful registration
    if (data.tokens) {
      this.setTokens(data.tokens.accessToken, data.tokens.refreshToken);
    }

    return data;
  }

  async logout() {
    try {
      await this.request('/api/auth/logout', {
        method: 'POST',
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      this.clearTokens();
    }
  }

  async refreshToken() {
    if (!this.refreshToken) {
      throw new Error('No refresh token available');
    }

    const data = await this.request('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: this.refreshToken }),
    });

    // Update tokens
    if (data.tokens) {
      this.setTokens(data.tokens.accessToken, data.tokens.refreshToken);
    }

    return data;
  }

  async verifyToken() {
    return await this.request('/api/auth/verify');
  }

  async forgotPassword(email) {
    return this.request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token, newPassword) {
    return this.request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  }

  // Services endpoints
  async getServices() {
    return await this.request('/api/services');
  }

  async getServiceDetails(serviceId) {
    return await this.request(`/api/services/${serviceId}`);
  }

  async getServicePlans(serviceId) {
    return await this.request(`/api/services/${serviceId}/plans`);
  }

  // Customer endpoints
  async getCustomerProfile() {
    return await this.request('/api/customers/profile');
  }

  async getCustomerDashboard() {
    return await this.request('/api/customers/dashboard');
  }

  async getTeamMembers() {
    return await this.request('/api/customers/team');
  }

  async inviteTeamMember(data) {
    return await this.request('/api/customers/team', {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async updateTeamMember(memberId, data) {
    return await this.request(`/api/customers/team/${memberId}`, {
      method: 'PATCH', body: JSON.stringify(data),
    });
  }

  async removeTeamMember(memberId) {
    return await this.request(`/api/customers/team/${memberId}`, {
      method: 'DELETE',
    });
  }

  async getCustomerSubscriptions() {
    return await this.request('/api/customers/subscriptions');
  }

  // Lead capture
  async submitLead(leadData) {
    return await this.request('/api/leads', {
      method: 'POST',
      body: JSON.stringify(leadData),
    });
  }

  // ── Admin ──────────────────────────────────────────────────────────────────

  async getAdminStats() {
    return this.request('/api/admin/stats');
  }

  async getAdminCustomers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/admin/customers${qs ? `?${qs}` : ''}`);
  }

  async getAdminCustomer(id) {
    return this.request(`/api/admin/customers/${id}`);
  }

  async updateAdminCustomer(id, data) {
    return this.request(`/api/admin/customers/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  async setCustomerStatus(id, status) {
    return this.request(`/api/admin/customers/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }

  async forceLogoutCustomer(id) {
    return this.request(`/api/admin/customers/${id}/sessions`, { method: 'DELETE' });
  }

  async resetCustomerPassword(id, newPassword) {
    return this.request(`/api/admin/customers/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ newPassword }) });
  }

  async getAdminSessions(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/admin/sessions${qs ? `?${qs}` : ''}`);
  }

  async killSession(sessionId) {
    return this.request(`/api/admin/sessions/${sessionId}`, { method: 'DELETE' });
  }

  async getAdminStaff() {
    return this.request('/api/admin/staff');
  }

  async inviteStaff(email, roleId) {
    return this.request('/api/admin/staff', { method: 'POST', body: JSON.stringify({ email, roleId }) });
  }

  async updateStaffRole(staffId, roleId) {
    return this.request(`/api/admin/staff/${staffId}`, { method: 'PATCH', body: JSON.stringify({ roleId }) });
  }

  async removeStaff(staffId) {
    return this.request(`/api/admin/staff/${staffId}`, { method: 'DELETE' });
  }

  async getAdminRoles() {
    return this.request('/api/admin/roles');
  }

  async createRole(data) {
    return this.request('/api/admin/roles', { method: 'POST', body: JSON.stringify(data) });
  }

  async updateRole(roleId, data) {
    return this.request(`/api/admin/roles/${roleId}`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  async deleteRole(roleId) {
    return this.request(`/api/admin/roles/${roleId}`, { method: 'DELETE' });
  }

  async getAdminServiceStats() {
    return this.request('/api/admin/services/stats');
  }

  // ── Infrastructure ────────────────────────────────────────────────────────────

  async getInfraSystemStats() {
    return this.request('/api/admin/infrastructure/system');
  }

  async getInfraServices() {
    return this.request('/api/admin/infrastructure/services');
  }

  async infraRestart(name) {
    return this.request(`/api/admin/infrastructure/services/${encodeURIComponent(name)}/restart`, { method: 'POST' });
  }

  async infraStop(name) {
    return this.request(`/api/admin/infrastructure/services/${encodeURIComponent(name)}/stop`, { method: 'POST' });
  }

  async infraStart(name) {
    return this.request(`/api/admin/infrastructure/services/${encodeURIComponent(name)}/start`, { method: 'POST' });
  }

  async infraScale(service, replicas) {
    return this.request(`/api/admin/infrastructure/services/${encodeURIComponent(service)}/scale`, {
      method: 'POST',
      body: JSON.stringify({ replicas }),
    });
  }

  // ── Chat ─────────────────────────────────────────────────────────────────────

  async requestChatOtp(email, name) {
    return this.request('/api/chat/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    });
  }

  async verifyChatOtp(email, code) {
    return this.request('/api/chat/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  }

  async getChatConversations(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/chat/conversations${qs ? `?${qs}` : ''}`);
  }

  async getChatConversationMessages(conversationId) {
    return this.request(`/api/chat/conversations/${conversationId}/messages`);
  }

  // ── Logistics ────────────────────────────────────────────────────────────────

  // Vehicles
  async getVehicles() {
    return this.request('/api/logistics/vehicles');
  }
  async getVehicle(id) {
    return this.request(`/api/logistics/vehicles/${id}`);
  }
  async createVehicle(data) {
    return this.request('/api/logistics/vehicles', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateVehicle(id, data) {
    return this.request(`/api/logistics/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async deleteVehicle(id) {
    return this.request(`/api/logistics/vehicles/${id}`, { method: 'DELETE' });
  }
  async updateVehicleLocation(id, data) {
    return this.request(`/api/logistics/vehicles/${id}/location`, { method: 'POST', body: JSON.stringify(data) });
  }

  // Drivers
  async getDrivers() {
    return this.request('/api/logistics/drivers');
  }
  async getDriver(id) {
    return this.request(`/api/logistics/drivers/${id}`);
  }
  async createDriver(data) {
    return this.request('/api/logistics/drivers', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateDriver(id, data) {
    return this.request(`/api/logistics/drivers/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async deleteDriver(id) {
    return this.request(`/api/logistics/drivers/${id}`, { method: 'DELETE' });
  }

  // Routes
  async getRoutes() {
    return this.request('/api/logistics/routes');
  }
  async getRoute(id) {
    return this.request(`/api/logistics/routes/${id}`);
  }
  async createRoute(data) {
    return this.request('/api/logistics/routes', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateRoute(id, data) {
    return this.request(`/api/logistics/routes/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async deleteRoute(id) {
    return this.request(`/api/logistics/routes/${id}`, { method: 'DELETE' });
  }

  // Live tracking
  async getLiveTracking() {
    return this.request('/api/logistics/tracking/live');
  }
  async getVehicleTrackingHistory(vehicleId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/logistics/tracking/vehicles/${vehicleId}/history${qs ? `?${qs}` : ''}`);
  }

  // Driver hours / compliance
  async getDriverHoursHistory(driverId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/logistics/driver-hours/history/${driverId}${qs ? `?${qs}` : ''}`);
  }
  async getDriverComplianceReport(driverId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/logistics/driver-hours/compliance/${driverId}${qs ? `?${qs}` : ''}`);
  }
  async getDriverWeeklySummary(driverId) {
    return this.request(`/api/logistics/driver-hours/weekly/${driverId}`);
  }
  async clockInDriver(driverId, data = {}) {
    return this.request(`/api/logistics/driver-hours/clock-in/${driverId}`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }
  async clockOutDriver(driverId, data = {}) {
    return this.request(`/api/logistics/driver-hours/clock-out/${driverId}`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }
  async startDriverBreak(driverId, data = {}) {
    return this.request(`/api/logistics/driver-hours/break-start/${driverId}`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }
  async endDriverBreak(driverId, data = {}) {
    return this.request(`/api/logistics/driver-hours/break-end/${driverId}`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  // ── Tasks ──────────────────────────────────────────────────────────────────
  async getTasks(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/tasks${qs ? `?${qs}` : ''}`);
  }
  async createTask(data) {
    return this.request('/api/tasks', { method: 'POST', body: JSON.stringify(data) });
  }
  async getTask(taskId) {
    return this.request(`/api/tasks/${taskId}`);
  }
  async updateTask(taskId, data) {
    return this.request(`/api/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async deleteTask(taskId) {
    return this.request(`/api/tasks/${taskId}`, { method: 'DELETE' });
  }
  async updateTaskAssignees(taskId, assignees) {
    return this.request(`/api/tasks/${taskId}/assignees`, { method: 'PUT', body: JSON.stringify({ assignees }) });
  }
  async addTaskComment(taskId, content) {
    return this.request(`/api/tasks/${taskId}/comments`, { method: 'POST', body: JSON.stringify({ content }) });
  }
  async editTaskComment(taskId, commentId, content) {
    return this.request(`/api/tasks/${taskId}/comments/${commentId}`, { method: 'PATCH', body: JSON.stringify({ content }) });
  }
  async deleteTaskComment(taskId, commentId) {
    return this.request(`/api/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' });
  }
  async uploadTaskFile(taskId, file, commentId = null) {
    const formData = new FormData();
    formData.append('file', file);
    if (commentId) formData.append('commentId', commentId);
    const headers = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const response = await fetch(`${this.baseURL}/api/tasks/${taskId}/files`, {
      method: 'POST', headers, body: formData,
    });
    if (!response.ok) throw new Error('File upload failed');
    return response.json();
  }
  async deleteTaskFile(taskId, fileId) {
    return this.request(`/api/tasks/${taskId}/files/${fileId}`, { method: 'DELETE' });
  }
  getTaskFileDownloadUrl(taskId, fileId) {
    return `${this.baseURL}/api/tasks/${taskId}/files/${fileId}/download`;
  }
  async toggleTaskWatch(taskId, watching) {
    return this.request(`/api/tasks/${taskId}/watch`, { method: 'POST', body: JSON.stringify({ watching }) });
  }
  async getTaskStaffMembers() {
    return this.request('/api/tasks/staff-members');
  }

  // ── Staff Chat ─────────────────────────────────────────────────────────────
  async getStaffChannels() {
    return this.request('/api/staff-chat/channels');
  }
  async createStaffChannel(data) {
    return this.request('/api/staff-chat/channels', { method: 'POST', body: JSON.stringify(data) });
  }
  async getStaffChannel(channelId) {
    return this.request(`/api/staff-chat/channels/${channelId}`);
  }
  async joinStaffChannel(channelId) {
    return this.request(`/api/staff-chat/channels/${channelId}/join`, { method: 'POST' });
  }
  async leaveStaffChannel(channelId) {
    return this.request(`/api/staff-chat/channels/${channelId}/leave`, { method: 'POST' });
  }
  async inviteToStaffChannel(channelId, staffIds) {
    return this.request(`/api/staff-chat/channels/${channelId}/invite`, { method: 'POST', body: JSON.stringify({ staffIds }) });
  }
  async getStaffMessages(channelId, before = null, limit = 50) {
    const params = { limit };
    if (before) params.before = before;
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/staff-chat/channels/${channelId}/messages?${qs}`);
  }
  async markStaffChannelRead(channelId) {
    return this.request(`/api/staff-chat/channels/${channelId}/read`, { method: 'POST' });
  }
  async getOrCreateDm(targetStaffId) {
    return this.request('/api/staff-chat/dm', { method: 'POST', body: JSON.stringify({ targetStaffId }) });
  }

  // Security
  async getSecurityStats() { return this.request('/api/admin/security/stats'); }
  async getSecurityEvents(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/admin/security/events?${qs}`);
  }
  async getBlockedIps() { return this.request('/api/admin/security/blocked-ips'); }
  async blockIp(ip, reason, expires_at) {
    return this.request('/api/admin/security/blocked-ips', { method: 'POST', body: JSON.stringify({ ip, reason, expires_at }) });
  }
  async unblockIp(ip) {
    return this.request(`/api/admin/security/blocked-ips/${encodeURIComponent(ip)}`, { method: 'DELETE' });
  }
  async getSecuritySessions(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/admin/security/sessions?${qs}`);
  }
  async revokeSession(sessionId) {
    return this.request(`/api/admin/security/sessions/${sessionId}`, { method: 'DELETE' });
  }
  async revokeAllUserSessions(userId) {
    return this.request(`/api/admin/security/sessions/user/${userId}`, { method: 'DELETE' });
  }

  // Calls
  async getCallToken(roomName, participantName) {
    return this.request('/api/calls/token', { method: 'POST', body: JSON.stringify({ roomName, participantName }) });
  }
  async createCallRoom(roomName) {
    return this.request('/api/calls/rooms', { method: 'POST', body: JSON.stringify({ roomName }) });
  }
  async listCallRooms() {
    return this.request('/api/calls/rooms');
  }

  // ── Demo Requests ────────────────────────────────────────────────────────────
  async submitDemoRequest(data) {
    return this.request('/api/demo-requests', { method: 'POST', body: JSON.stringify(data) });
  }
  async getDemoRequests(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/demo-requests${qs ? `?${qs}` : ''}`);
  }
  async getDemoRequest(id) {
    return this.request(`/api/demo-requests/${id}`);
  }
  async updateDemoRequest(id, data) {
    return this.request(`/api/demo-requests/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async assignDemoRequest(id, staffId) {
    return this.request(`/api/demo-requests/${id}/assign`, { method: 'POST', body: JSON.stringify({ staffId }) });
  }

  // ── Calendar ──────────────────────────────────────────────────────────────────
  async getCalendarEvents(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/calendar/events${qs ? `?${qs}` : ''}`);
  }
  async createCalendarEvent(data) {
    return this.request('/api/calendar/events', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateCalendarEvent(id, data) {
    return this.request(`/api/calendar/events/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  }
  async deleteCalendarEvent(id) {
    return this.request(`/api/calendar/events/${id}`, { method: 'DELETE' });
  }
  async respondToCalendarEvent(id, status) {
    return this.request(`/api/calendar/events/${id}/respond`, { method: 'POST', body: JSON.stringify({ status }) });
  }
  async getStaffAvailability(staffIds, start, end) {
    const qs = new URLSearchParams({ staffIds: staffIds.join(','), start, end }).toString();
    return this.request(`/api/calendar/availability?${qs}`);
  }
  async startMeeting(eventId) {
    return this.request(`/api/calendar/events/${eventId}/start-meeting`, { method: 'POST' });
  }
  async joinMeeting(roomName, participantName) {
    return this.request(`/api/calendar/meeting/${roomName}/join`, { method: 'POST', body: JSON.stringify({ participantName }) });
  }

  // ── Phone ─────────────────────────────────────────────────────────────────────
  async getPhoneConfig() {
    return this.request('/api/phone/config');
  }
  async setStaffExtension(staffId, extension, password) {
    return this.request(`/api/phone/extensions/${staffId}`, { method: 'PUT', body: JSON.stringify({ extension, password }) });
  }
}

// Create singleton instance
const apiService = new ApiService();

export default apiService;
