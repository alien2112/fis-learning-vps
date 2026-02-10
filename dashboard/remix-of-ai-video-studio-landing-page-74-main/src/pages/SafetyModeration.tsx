import { useState } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useModerationQueue, useModerationQueueStats, useModerationRules } from "@/hooks/useKPI";
import { apiService } from "@/services/api";
import { useQueryClient } from "@tanstack/react-query";
import {
  Shield,
  AlertTriangle,
  Eye,
  Send,
  ArrowUp,
  X,
  Search,
  Filter,
  Loader2,
  AlertCircle,
} from "lucide-react";

export default function SafetyModeration() {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  const { data: queueData, isLoading: queueLoading, error: queueError } = useModerationQueue();
  const { data: statsData } = useModerationQueueStats();
  const { data: rulesData, isLoading: rulesLoading } = useModerationRules();

  const queue = queueData?.data || [];
  const stats = statsData?.data || {};
  const rules = rulesData?.data || [];

  const handleResolve = async (id: string, resolution: string) => {
    try {
      await apiService.resolveModerationItem(id, resolution, `تم ${resolution === 'approved' ? 'الموافقة' : 'الرفض'} بواسطة المدير`);
      queryClient.invalidateQueries({ queryKey: ['moderation-queue'] });
      queryClient.invalidateQueries({ queryKey: ['moderation-queue-stats'] });
    } catch (error) {
      console.error('Failed to resolve item:', error);
    }
  };

  const handleEscalate = async (id: string) => {
    try {
      await apiService.escalateModerationItem(id, 2, 'يتطلب مراجعة إضافية');
      queryClient.invalidateQueries({ queryKey: ['moderation-queue'] });
    } catch (error) {
      console.error('Failed to escalate item:', error);
    }
  };

  const filteredQueue = search
    ? queue.filter((item: any) =>
        JSON.stringify(item).toLowerCase().includes(search.toLowerCase())
      )
    : queue;

  if (queueLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="الأمان والمراجعة" subtitle="حماية المستخدمين ومراقبة المحتوى — أولوية سلامة الأطفال">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-danger/10 border border-danger/20 rounded-lg">
          <Shield className="w-4 h-4 text-danger" />
          <span className="text-xs font-body font-medium text-danger">وضع حماية الأطفال مُفعّل</span>
        </div>
      </SectionHeader>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: "بانتظار المراجعة", value: stats.pending || 0, color: "text-warning" },
          { label: "تم الحل اليوم", value: stats.resolvedToday || 0, color: "text-success" },
          { label: "إنذارات حرجة", value: stats.critical || 0, color: "text-danger" },
          { label: "إجمالي القواعد", value: rules.length || 0, color: "text-muted-foreground" },
        ].map((stat) => (
          <div key={stat.label} className="bg-card rounded-lg border border-border p-4 card-shadow text-center">
            <p className={`text-2xl font-display font-bold ${stat.color}`}>{stat.value}</p>
            <p className="text-xs font-body text-muted-foreground mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Moderation Queue */}
      <div className="bg-card rounded-lg border border-border card-shadow">
        <div className="p-5 border-b border-border">
          <div className="flex items-center justify-between">
            <SectionHeader title="قائمة المراجعة" />
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="بحث..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-muted/50 border border-border rounded-lg pr-9 pl-3 py-1.5 text-xs font-body placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/30 w-48"
                />
              </div>
            </div>
          </div>
        </div>

        {queueError ? (
          <div className="p-8 text-center">
            <AlertCircle className="w-8 h-8 text-danger mx-auto mb-2" />
            <p className="text-sm font-body text-muted-foreground">فشل في تحميل قائمة المراجعة</p>
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="p-8 text-center">
            <Shield className="w-8 h-8 text-success mx-auto mb-2" />
            <p className="text-sm font-body text-muted-foreground">لا توجد عناصر بانتظار المراجعة</p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {filteredQueue.map((item: any) => (
              <div key={item.id} className="p-4 hover:bg-muted/20 transition-colors">
                <div className="flex items-start gap-4">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    item.severity === "critical" ? "bg-danger/10" :
                    item.severity === "high" ? "bg-warning/10" :
                    item.severity === "medium" ? "bg-info/10" : "bg-muted"
                  }`}>
                    <AlertTriangle className={`w-5 h-5 ${
                      item.severity === "critical" ? "text-danger" :
                      item.severity === "high" ? "text-warning" :
                      item.severity === "medium" ? "text-info" : "text-muted-foreground"
                    }`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-body font-medium text-foreground">
                        {item.resource_type || item.type || 'محتوى'}
                      </span>
                      <StatusBadge status={item.severity || item.status || 'pending'} />
                    </div>
                    <p className="text-sm font-body text-muted-foreground mb-1">{item.reason || item.flagged_reason || ''}</p>
                    {item.content_excerpt && (
                      <div className="bg-muted/40 rounded-md p-2.5 mb-2">
                        <p className="text-xs font-body text-foreground/80 leading-relaxed">{item.content_excerpt}</p>
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-xs text-muted-foreground font-body">
                      <span>{item.created_at ? new Date(item.created_at).toLocaleString('ar-SA') : ''}</span>
                      <span>الحالة: {item.status}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => handleResolve(item.id, 'approved')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-body bg-success/10 text-success hover:bg-success/20 transition-colors"
                      title="موافقة"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      موافقة
                    </button>
                    <button
                      onClick={() => handleResolve(item.id, 'warning_suspended')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-body bg-warning/10 text-warning hover:bg-warning/20 transition-colors"
                      title="تحذير"
                    >
                      <Send className="w-3.5 h-3.5" />
                      تحذير
                    </button>
                    <button
                      onClick={() => handleEscalate(item.id)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-body bg-danger/10 text-danger hover:bg-danger/20 transition-colors"
                      title="تصعيد"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      تصعيد
                    </button>
                    <button
                      onClick={() => handleResolve(item.id, 'rejected')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-body bg-muted text-muted-foreground hover:bg-muted/80 transition-colors"
                      title="رفض"
                    >
                      <X className="w-3.5 h-3.5" />
                      رفض
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detection Rules */}
      <div className="bg-card rounded-lg border border-border p-5 card-shadow">
        <SectionHeader title="قواعد الكشف" />
        {rulesLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : rules.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">لا توجد قواعد كشف</p>
        ) : (
          <div className="space-y-2">
            {rules.map((rule: any) => (
              <div key={rule.id || rule.name} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <Shield className="w-4 h-4 text-primary" />
                  <div>
                    <span className="text-sm font-body font-medium text-foreground">{rule.name}</span>
                    <span className="text-xs font-body text-muted-foreground mr-2">({rule.rule_type || rule.type})</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-body text-muted-foreground">{rule.severity}</span>
                  <StatusBadge status={rule.is_active ? 'active' : 'inactive'} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
