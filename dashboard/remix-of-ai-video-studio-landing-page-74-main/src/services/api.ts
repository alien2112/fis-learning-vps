import axios, { AxiosInstance, AxiosResponse } from 'axios';

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

// Auth Types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

// User Management Types
export interface User {
  id: string;
  email: string;
  name: string;
  username: string;
  role: string;
  phone?: string;
  school?: string;
  grade?: number;
  status: 'active' | 'suspended' | 'deleted';
  createdAt: string;
  lastLogin?: string;
  isOnline?: boolean;
}

// Banner Management Types
export interface Banner {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  actionUrl: string;
  actionType: 'url' | 'screen' | 'external';
  targetRole: 'student' | 'parent' | 'teacher' | 'all';
  isActive: boolean;
  displayOrder: number;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface BannerFormData {
  title: string;
  description: string;
  imageUrl: string;
  actionUrl: string;
  actionType: 'url' | 'screen' | 'external';
  targetRole: 'student' | 'parent' | 'teacher' | 'all';
  isActive: boolean;
  displayOrder: number;
  startsAt: string;
  endsAt: string;
}

export interface BannersListResponse {
  success: boolean;
  data: {
    banners: Banner[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface UsersListResponse {
  success: boolean;
  users: User[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Analytics Types
export interface KPIData {
  totalUsers: number;
  activeUsers: number;
  aiBudgetUsed: number;
  criticalAlerts: number;
  systemHealth: 'operational' | 'degraded' | 'down';
}

export interface SystemHealth {
  status: 'operational' | 'degraded' | 'down';
  uptime: number;
  responseTime: number;
  errorRate: number;
  database: 'connected' | 'disconnected';
  storage: 'healthy' | 'warning' | 'critical';
}

export interface EngagementMetrics {
  dailyActiveUsers: number;
  weeklyActiveUsers: number;
  monthlyActiveUsers: number;
  averageSessionDuration: number;
  pageViews: number;
  interactionRate: number;
}

// RBAC Types
export interface Role {
  id: string;
  name: string;
  displayName: string;
  description: string;
  level: number;
  permissions: Permission[];
  createdAt: string;
  updatedAt: string;
}

export interface Permission {
  id: string;
  name: string;
  description: string;
  resource: string;
  action: string;
}

// Audit Log Types
export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  resourceId: string;
  details: any;
  ipAddress: string;
  userAgent: string;
  timestamp: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

// Feature Flag Types
export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  scope: 'global' | 'user' | 'role';
  isEnabled: boolean;
  conditions?: any;
  createdAt: string;
  updatedAt: string;
}

class ApiService {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001',
      timeout: parseInt(import.meta.env.VITE_API_TIMEOUT || '30000'),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('admin_token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          // Token expired or invalid
          localStorage.removeItem('admin_token');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // Auth Endpoints
  async login(credentials: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    const response = await this.client.post('/api/v1/auth/admin-login', credentials);
    return response.data;
  }

  async getMyPermissions(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/rbac/me');
    return response.data;
  }

  // User Management Endpoints
  async getUsers(params?: {
    page?: number;
    limit?: number;
    role?: string;
    search?: string;
  }): Promise<ApiResponse<UsersListResponse>> {
    const response = await this.client.get('/api/v1/admin/users', { params });
    return response.data;
  }

  async getUser(userId: string): Promise<ApiResponse<User>> {
    const response = await this.client.get(`/api/v1/admin/users/${userId}`);
    return response.data;
  }

  async createUser(userData: Partial<User>): Promise<ApiResponse<User>> {
    const response = await this.client.post('/api/v1/admin/users', userData);
    return response.data;
  }

  async suspendUser(userId: string, reason: string, expiresAt?: string): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/api/v1/admin/users/${userId}/suspend`, {
      reason,
      expiresAt,
    });
    return response.data;
  }

  async reactivateUser(userId: string, reason: string): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/api/v1/admin/users/${userId}/reactivate`, {
      reason,
    });
    return response.data;
  }

  async deleteUser(userId: string, reason?: string): Promise<ApiResponse<any>> {
    const response = await this.client.delete(`/api/v1/admin/users/${userId}`, {
      data: { reason },
    });
    return response.data;
  }

  // Analytics Endpoints
  async getKPIDashboard(): Promise<ApiResponse<KPIData>> {
    const response = await this.client.get('/api/v1/admin/analytics/kpi');
    return response.data;
  }

  async getSystemHealth(): Promise<ApiResponse<SystemHealth>> {
    const response = await this.client.get('/api/v1/admin/analytics/system-health');
    return response.data;
  }

  async getEngagementMetrics(params?: {
    dateFrom?: string;
    dateTo?: string;
    groupBy?: string;
  }): Promise<ApiResponse<EngagementMetrics>> {
    const response = await this.client.get('/api/v1/admin/analytics/engagement', { params });
    return response.data;
  }

  // RBAC Endpoints
  async getRoles(): Promise<ApiResponse<Role[]>> {
    const response = await this.client.get('/api/v1/admin/rbac/roles');
    return response.data;
  }

  async getRole(roleId: string): Promise<ApiResponse<Role>> {
    const response = await this.client.get(`/api/v1/admin/rbac/roles/${roleId}`);
    return response.data;
  }

  async createRole(roleData: Partial<Role>): Promise<ApiResponse<Role>> {
    const response = await this.client.post('/api/v1/admin/rbac/roles', roleData);
    return response.data;
  }

  async getPermissions(): Promise<ApiResponse<Permission[]>> {
    const response = await this.client.get('/api/v1/admin/rbac/permissions');
    return response.data;
  }

  async assignRole(userId: string, roleId: string, expiresAt?: string): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/admin/rbac/assign', {
      userId,
      roleId,
      expiresAt,
    });
    return response.data;
  }

  // Audit Logs
  async getAuditLogs(params?: {
    page?: number;
    limit?: number;
    severity?: string;
    userId?: string;
  }): Promise<ApiResponse<{ logs: AuditLog[]; stats: any }>> {
    const response = await this.client.get('/api/v1/admin/audit-logs', { params });
    return response.data;
  }

  // Feature Flags
  async getFeatureFlags(): Promise<ApiResponse<FeatureFlag[]>> {
    const response = await this.client.get('/api/v1/admin/feature-flags');
    return response.data;
  }

  async toggleFeatureFlag(flagId: string, isEnabled: boolean): Promise<ApiResponse<FeatureFlag>> {
    const response = await this.client.patch(`/api/v1/admin/feature-flags/${flagId}/toggle`, {
      isEnabled,
    });
    return response.data;
  }

  // Health Check
  async healthCheck(): Promise<ApiResponse<{ status: string }>> {
    const response = await this.client.get('/api/health');
    return response.data;
  }

  // AI Governance Endpoints
  async getAIKPI(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/ai/kpi');
    return response.data;
  }

  async getAIProviders(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/ai/providers');
    return response.data;
  }

  async getAICosts(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/ai/costs');
    return response.data;
  }

  async getAIUsageLimits(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/ai/usage-limits');
    return response.data;
  }

  async emergencyKillSwitch(data: { reason: string; autoReenableMinutes?: number }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/admin/ai/kill-switch', data);
    return response.data;
  }

  async resumeAIFeatures(): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/admin/ai/resume');
    return response.data;
  }

  // Notifications Endpoints
  async getNotifications(params?: {
    page?: number;
    limit?: number;
    type?: string;
    read?: boolean;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/notifications', { params });
    return response.data;
  }

  async sendPushNotification(data: {
    title: string;
    message: string;
    user_ids?: string[];
    role?: string;
    type?: string;
    priority?: string;
    action_url?: string;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/notifications/admin/send-push', data);
    return response.data;
  }

  async broadcastNotification(data: {
    type: string;
    title: string;
    message: string;
    priority?: string;
    action_url?: string;
    action_data?: Record<string, any>;
    metadata?: Record<string, any>;
    exclude_user_ids?: string[];
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/notifications/broadcast', data);
    return response.data;
  }

  async triggerNotificationCron(job: string): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/notifications/admin/trigger-cron', { job });
    return response.data;
  }

  async getNotificationCronStatus(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/notifications/admin/cron-status');
    return response.data;
  }

  async getNotificationStats(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/notifications/admin/stats');
    return response.data;
  }

  // System Health Endpoints
  async getSystemServices(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/system/services');
    return response.data;
  }

  async getSystemErrors(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/system/errors');
    return response.data;
  }

  async getSystemIncidents(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/system/incidents');
    return response.data;
  }

  // Compliance Endpoints
  async getDSARRequests(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/compliance/data-requests');
    return response.data;
  }

  async getRetentionPolicies(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/compliance/retention');
    return response.data;
  }

  async getComplianceAuditLogs(params?: {
    page?: number;
    limit?: number;
    severity?: string;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/audit-logs', { params });
    return response.data;
  }

  // Moderation Endpoints
  async getModerationQueue(params?: {
    page?: number;
    limit?: number;
    status?: string;
    severity?: string;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/moderation/queue', { params });
    return response.data;
  }

  async getModerationQueueStats(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/moderation/queue/stats');
    return response.data;
  }

  async resolveModerationItem(id: string, resolution: string, notes: string): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/api/v1/admin/moderation/queue/${id}/resolve`, {
      resolution,
      notes,
    });
    return response.data;
  }

  async escalateModerationItem(id: string, level: number, reason: string): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/api/v1/admin/moderation/queue/${id}/escalate`, {
      level,
      reason,
    });
    return response.data;
  }

  async getModerationRules(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/moderation/rules');
    return response.data;
  }

  async toggleModerationRule(id: string, isActive: boolean): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/api/v1/admin/moderation/rules/${id}/toggle`, { isActive });
    return response.data;
  }

  // Settings Endpoints
  async getSettings(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/settings');
    return response.data;
  }

  async updateSettings(category: string, settings: any): Promise<ApiResponse<any>> {
    const response = await this.client.put('/api/v1/admin/settings', { category, settings });
    return response.data;
  }

  async getSystemInfo(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/settings/system-info');
    return response.data;
  }

  // Reports Endpoints
  async getReports(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/api/v1/admin/reports');
    return response.data;
  }

  async generateReport(reportId: string): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/api/v1/admin/reports/${reportId}/generate`);
    return response.data;
  }

  // Content Management Endpoints
  async getContent(params?: {
    section?: string;
    type?: string;
    status?: string;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/v1/admin/content', { params });
    return response.data;
  }

  async uploadContent(formData: FormData): Promise<ApiResponse<any>> {
    const response = await this.client.post('/api/v1/admin/content/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  // Legacy stats endpoint (for compatibility)
  async getStats(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/api/stats');
    return response.data;
  }

  // Banner Management Endpoints
  async getBanners(params?: {
    page?: number;
    limit?: number;
    target_role?: string;
    is_active?: string;
  }): Promise<ApiResponse<BannersListResponse>> {
    const response = await this.client.get('/api/v1/admin/banners', { params });
    return response.data;
  }

  async getBanner(id: string): Promise<ApiResponse<Banner>> {
    const response = await this.client.get(`/api/v1/admin/banners/${id}`);
    return response.data;
  }

  async createBanner(formData: FormData): Promise<ApiResponse<Banner>> {
    const response = await this.client.post('/api/v1/admin/banners', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  async updateBanner(id: string, formData: FormData): Promise<ApiResponse<Banner>> {
    const response = await this.client.put(`/api/v1/admin/banners/${id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  async deleteBanner(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.delete(`/api/v1/admin/banners/${id}`);
    return response.data;
  }

  async toggleBannerStatus(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/api/v1/admin/banners/${id}/toggle`);
    return response.data;
  }
}

export const apiService = new ApiService();
export default apiService;
