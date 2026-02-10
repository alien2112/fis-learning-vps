import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useDSARRequests, useRetentionPolicies, useComplianceAuditLogs } from "@/hooks/useKPI";
import { Lock, FileText, Trash2, Eye, Download, Search, Shield, Clock, Users, Loader2, AlertCircle } from "lucide-react";

export default function Compliance() {
  const { data: dsarData, isLoading: dsarLoading, error: dsarError } = useDSARRequests();
  const { data: retentionData, isLoading: retentionLoading } = useRetentionPolicies();
  const { data: auditData, isLoading: auditLoading } = useComplianceAuditLogs({ limit: 20 });

  const dsarRequests = dsarData?.data || [];
  const retentionPolicies = retentionData?.data || [];
  const auditLogs = auditData?.data?.logs || auditData?.data || [];

  if (dsarLoading && retentionLoading && auditLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="الامتثال والخصوصية" subtitle="إدارة طلبات حقوق البيانات والامتثال التنظيمي">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 border border-primary/20 rounded-lg">
          <Shield className="w-4 h-4 text-primary" />
          <span className="text-xs font-body font-medium text-primary">متوافق مع GDPR / PDPL</span>
        </div>
      </SectionHeader>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-card rounded-lg border border-border p-4 card-shadow text-center">
          <p className="text-2xl font-display font-bold text-warning">
            {Array.isArray(dsarRequests) ? dsarRequests.filter((r: any) => r.status === 'pending').length : 0}
          </p>
          <p className="text-xs font-body text-muted-foreground mt-1">طلبات DSAR معلقة</p>
        </div>
        <div className="bg-card rounded-lg border border-border p-4 card-shadow text-center">
          <p className="text-2xl font-display font-bold text-success">
            {Array.isArray(dsarRequests) ? dsarRequests.filter((r: any) => r.status === 'completed').length : 0}
          </p>
          <p className="text-xs font-body text-muted-foreground mt-1">طلبات مكتملة</p>
        </div>
        <div className="bg-card rounded-lg border border-border p-4 card-shadow text-center">
          <p className="text-2xl font-display font-bold text-primary">{Array.isArray(retentionPolicies) ? retentionPolicies.length : 0}</p>
          <p className="text-xs font-body text-muted-foreground mt-1">سياسات احتفاظ نشطة</p>
        </div>
        <div className="bg-card rounded-lg border border-border p-4 card-shadow text-center">
          <p className="text-2xl font-display font-bold text-info">{Array.isArray(auditLogs) ? auditLogs.length : 0}</p>
          <p className="text-xs font-body text-muted-foreground mt-1">سجلات تدقيق حديثة</p>
        </div>
      </div>

      {/* DSAR Workflow */}
      <div className="bg-card rounded-lg border border-border card-shadow overflow-hidden">
        <div className="p-5 border-b border-border">
          <SectionHeader title="طلبات حقوق البيانات (DSAR)" />
        </div>
        {dsarError ? (
          <div className="p-8 text-center">
            <AlertCircle className="w-8 h-8 text-danger mx-auto mb-2" />
            <p className="text-sm font-body text-muted-foreground">فشل في تحميل طلبات DSAR</p>
          </div>
        ) : !Array.isArray(dsarRequests) || dsarRequests.length === 0 ? (
          <div className="p-8 text-center">
            <Shield className="w-8 h-8 text-success mx-auto mb-2" />
            <p className="text-sm font-body text-muted-foreground">لا توجد طلبات حقوق بيانات</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">رقم الطلب</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">نوع الطلب</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الحالة</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">تاريخ الطلب</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {dsarRequests.map((req: any) => (
                  <tr key={req.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="p-3 text-sm font-body font-medium text-primary">{req.id?.slice(0, 8) || req.id}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{req.request_type || req.type}</td>
                    <td className="p-3"><StatusBadge status={req.status || 'pending'} /></td>
                    <td className="p-3 text-xs font-body text-muted-foreground">
                      {req.created_at ? new Date(req.created_at).toLocaleDateString('ar-SA') : ''}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <button className="p-1.5 rounded hover:bg-muted transition-colors" title="عرض">
                          <Eye className="w-4 h-4 text-muted-foreground" />
                        </button>
                        <button className="p-1.5 rounded hover:bg-muted transition-colors" title="تصدير">
                          <Download className="w-4 h-4 text-muted-foreground" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Retention Policies */}
      <div className="bg-card rounded-lg border border-border p-5 card-shadow">
        <SectionHeader title="سياسات الاحتفاظ بالبيانات" />
        {retentionLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : !Array.isArray(retentionPolicies) || retentionPolicies.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">لا توجد سياسات احتفاظ</p>
        ) : (
          <div className="space-y-2 mt-4">
            {retentionPolicies.map((policy: any, idx: number) => (
              <div key={policy.id || idx} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-primary" />
                  <span className="text-sm font-body font-medium text-foreground">{policy.data_type || policy.name}</span>
                </div>
                <div className="flex items-center gap-4 text-xs font-body text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {policy.retention_days ? `${policy.retention_days} يوم` : policy.retention}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="bg-card rounded-lg border border-border card-shadow overflow-hidden">
        <div className="p-5 border-b border-border">
          <SectionHeader title="سجل التدقيق (غير قابل للتعديل)" />
        </div>
        {auditLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : !Array.isArray(auditLogs) || auditLogs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">لا توجد سجلات تدقيق</p>
        ) : (
          <div className="divide-y divide-border/50">
            {auditLogs.slice(0, 10).map((log: any, i: number) => (
              <div key={log.id || i} className="flex items-center gap-4 p-3 hover:bg-muted/20 transition-colors">
                <span className="text-xs font-body text-muted-foreground font-mono w-20">
                  {log.created_at ? new Date(log.created_at).toLocaleTimeString('ar-SA') : log.time}
                </span>
                <span className="text-sm font-body font-medium text-foreground w-28">
                  {log.actor_name || log.user || 'النظام'}
                </span>
                <span className="text-sm font-body text-foreground flex-1">{log.action}</span>
                <span className="text-sm font-body text-muted-foreground">{log.resource_type || ''}</span>
                <span className="text-xs font-body text-muted-foreground font-mono">{log.ip_address || ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
