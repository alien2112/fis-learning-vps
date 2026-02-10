import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';

export const useKPI = () => {
  return useQuery({
    queryKey: ['kpi'],
    queryFn: () => apiService.getKPIDashboard(),
    refetchInterval: 30000, // Refetch every 30 seconds
    retry: 3,
    staleTime: 10000, // Consider data fresh for 10 seconds
  });
};

export const useSystemHealth = () => {
  return useQuery({
    queryKey: ['system-health'],
    queryFn: () => apiService.getSystemHealth(),
    refetchInterval: 15000, // Refetch every 15 seconds
    retry: 3,
    staleTime: 5000,
  });
};

export const useUsers = (params?: {
  page?: number;
  limit?: number;
  role?: string;
  search?: string;
}) => {
  return useQuery({
    queryKey: ['users', params],
    queryFn: () => apiService.getUsers(params),
    staleTime: 30000,
  });
};

export const useEngagementMetrics = (params?: {
  dateFrom?: string;
  dateTo?: string;
  groupBy?: string;
}) => {
  return useQuery({
    queryKey: ['engagement', params],
    queryFn: () => apiService.getEngagementMetrics(params),
    refetchInterval: 60000, // Refetch every minute
    staleTime: 30000,
  });
};

export const useAuditLogs = (params?: {
  page?: number;
  limit?: number;
  severity?: string;
  userId?: string;
}) => {
  return useQuery({
    queryKey: ['audit-logs', params],
    queryFn: () => apiService.getAuditLogs(params),
    staleTime: 60000,
  });
};

export const useFeatureFlags = () => {
  return useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiService.getFeatureFlags(),
    staleTime: 300000, // 5 minutes
  });
};

export const useRoles = () => {
  return useQuery({
    queryKey: ['roles'],
    queryFn: () => apiService.getRoles(),
    staleTime: 300000, // 5 minutes
  });
};

export const usePermissions = () => {
  return useQuery({
    queryKey: ['permissions'],
    queryFn: () => apiService.getPermissions(),
    staleTime: 300000, // 5 minutes
  });
};

// Moderation hooks
export const useModerationQueue = (params?: {
  page?: number;
  limit?: number;
  status?: string;
  severity?: string;
}) => {
  return useQuery({
    queryKey: ['moderation-queue', params],
    queryFn: () => apiService.getModerationQueue(params),
    refetchInterval: 30000,
    staleTime: 10000,
  });
};

export const useModerationQueueStats = () => {
  return useQuery({
    queryKey: ['moderation-queue-stats'],
    queryFn: () => apiService.getModerationQueueStats(),
    refetchInterval: 30000,
    staleTime: 10000,
  });
};

export const useModerationRules = () => {
  return useQuery({
    queryKey: ['moderation-rules'],
    queryFn: () => apiService.getModerationRules(),
    staleTime: 60000,
  });
};

// Compliance hooks
export const useDSARRequests = () => {
  return useQuery({
    queryKey: ['dsar-requests'],
    queryFn: () => apiService.getDSARRequests(),
    staleTime: 30000,
  });
};

export const useRetentionPolicies = () => {
  return useQuery({
    queryKey: ['retention-policies'],
    queryFn: () => apiService.getRetentionPolicies(),
    staleTime: 60000,
  });
};

export const useComplianceAuditLogs = (params?: {
  page?: number;
  limit?: number;
  severity?: string;
}) => {
  return useQuery({
    queryKey: ['compliance-audit-logs', params],
    queryFn: () => apiService.getComplianceAuditLogs(params),
    staleTime: 30000,
  });
};

// Settings hooks
export const useSettings = () => {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => apiService.getSettings(),
    staleTime: 60000,
  });
};

// Reports hooks
export const useReports = () => {
  return useQuery({
    queryKey: ['reports'],
    queryFn: () => apiService.getReports(),
    staleTime: 300000,
  });
};
