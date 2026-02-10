import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';

export const useSystemHealth = () => {
  const { data: healthData } = useQuery({
    queryKey: ['system-health'],
    queryFn: () => apiService.getSystemHealth(),
    refetchInterval: 15000, // Refetch every 15 seconds
    staleTime: 5000,
  });

  const { data: servicesData } = useQuery({
    queryKey: ['system-services'],
    queryFn: () => apiService.getSystemServices(),
    refetchInterval: 15000, // Refetch every 15 seconds
    staleTime: 5000,
  });

  const { data: errorsData } = useQuery({
    queryKey: ['system-errors'],
    queryFn: () => apiService.getSystemErrors(),
    refetchInterval: 30000, // Refetch every 30 seconds
    staleTime: 10000,
  });

  const { data: incidentsData } = useQuery({
    queryKey: ['system-incidents'],
    queryFn: () => apiService.getSystemIncidents(),
    refetchInterval: 60000, // Refetch every minute
    staleTime: 30000,
  });

  return {
    health: healthData?.data || {},
    services: servicesData?.data || [],
    errors: errorsData?.data || [],
    incidents: incidentsData?.data || [],
    isLoading: !healthData && !servicesData && !errorsData && !incidentsData,
  };
};
