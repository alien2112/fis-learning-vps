import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiService } from '@/services/api';

export const useNotifications = (params?: {
  page?: number;
  limit?: number;
  type?: string;
  read?: boolean;
}) => {
  return useQuery({
    queryKey: ['notifications', params],
    queryFn: () => apiService.getNotifications(params),
    refetchInterval: 30000,
    staleTime: 10000,
  });
};

export const useNotificationStats = () => {
  return useQuery({
    queryKey: ['notification-stats'],
    queryFn: () => apiService.getNotificationStats(),
    refetchInterval: 60000,
    staleTime: 30000,
  });
};

export const useCronStatus = () => {
  return useQuery({
    queryKey: ['notification-cron-status'],
    queryFn: () => apiService.getNotificationCronStatus(),
    staleTime: 30000,
  });
};

export const useSendPushNotification = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      title: string;
      message: string;
      user_ids?: string[];
      role?: string;
      type?: string;
      priority?: string;
      action_url?: string;
    }) => apiService.sendPushNotification(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
    },
  });
};

export const useBroadcastNotification = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      type: string;
      title: string;
      message: string;
      priority?: string;
      action_url?: string;
    }) => apiService.broadcastNotification(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
    },
  });
};

export const useTriggerCron = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (job: string) => apiService.triggerNotificationCron(job),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
    },
  });
};
