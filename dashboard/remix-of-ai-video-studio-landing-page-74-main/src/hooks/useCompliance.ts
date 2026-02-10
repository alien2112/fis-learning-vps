import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';

export const useCompliance = () => {
  const { data: dsarData } = useQuery({
    queryKey: ['dsar-requests'],
    queryFn: () => apiService.getDSARRequests(),
    refetchInterval: 30000,
    staleTime: 10000,
  });

  const { data: policiesData } = useQuery({
    queryKey: ['retention-policies'],
    queryFn: () => apiService.getRetentionPolicies(),
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: auditData } = useQuery({
    queryKey: ['compliance-audit-logs'],
    queryFn: () => apiService.getComplianceAuditLogs(),
    refetchInterval: 30000,
    staleTime: 10000,
  });

  return {
    dsarRequests: dsarData?.data || [],
    retentionPolicies: policiesData?.data || [],
    auditLogs: auditData?.data || [],
    isLoading: !dsarData && !policiesData && !auditData,
  };
};
