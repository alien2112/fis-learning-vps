import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';

export const useAIGovernance = () => {
  const { data: kpiData } = useQuery({
    queryKey: ['ai-kpi'],
    queryFn: () => apiService.getAIKPI(),
    refetchInterval: 30000, // Refetch every 30 seconds
    staleTime: 10000,
  });

  const { data: providersData } = useQuery({
    queryKey: ['ai-providers'],
    queryFn: () => apiService.getAIProviders(),
    refetchInterval: 15000, // Refetch every 15 seconds
    staleTime: 5000,
  });

  const { data: costData } = useQuery({
    queryKey: ['ai-costs'],
    queryFn: () => apiService.getAICosts(),
    refetchInterval: 60000, // Refetch every minute
    staleTime: 30000,
  });

  const { data: limitsData } = useQuery({
    queryKey: ['ai-limits'],
    queryFn: () => apiService.getAIUsageLimits(),
    refetchInterval: 30000, // Refetch every 30 seconds
    staleTime: 15000,
  });

  return {
    kpiData: kpiData?.data || {},
    providers: providersData?.data || [],
    costs: costData?.data || [],
    limits: limitsData?.data || [],
    isLoading: !kpiData && !providersData && !costData && !limitsData,
  };
};
