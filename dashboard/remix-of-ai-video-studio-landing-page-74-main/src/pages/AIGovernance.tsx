import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { KPICard } from "@/components/dashboard/KPICard";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useAIGovernance } from "@/hooks/useAIGovernance";
import { useAuth } from "@/contexts/AuthContext";
import { apiService } from "@/services/api";
import {
  Brain,
  DollarSign,
  Zap,
  AlertTriangle,
  Power,
  Gauge,
  TrendingUp,
  Clock,
  ShieldAlert,
  ToggleRight,
  Loader2,
} from "lucide-react";
import { useState } from "react";

export default function AIGovernance() {
  const { hasPermission } = useAuth();
  const { kpiData, providers, costs, limits, isLoading } = useAIGovernance();
  const [isKillingAI, setIsKillingAI] = useState(false);
  const [isResumingAI, setIsResumingAI] = useState(false);
  const [aiStatus, setAiStatus] = useState<'active' | 'paused'>('active');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const budgetPercentage = (kpiData.monthlyCost / kpiData.monthlyBudget) * 100;

  const handleKillSwitch = async () => {
    if (!hasPermission('ai:kill')) {
      alert('ليس لديك صلاحية إيقاف الذكاء الاصطناعي');
      return;
    }

    setIsKillingAI(true);
    try {
      await apiService.emergencyKillSwitch({
        reason: 'إيقاف يدوي من لوحة التحكم',
        autoReenableMinutes: 60
      });
      setAiStatus('paused');
      alert('تم إيقاف الذكاء الاصطناعي بنجاح');
    } catch (error) {
      console.error('Failed to kill AI:', error);
      alert('فشل في إيقاف الذكاء الاصطناعي');
    } finally {
      setIsKillingAI(false);
    }
  };

  const handleResumeAI = async () => {
    if (!hasPermission('ai:kill')) {
      alert('ليس لديك صلاحية تشغيل الذكاء الاصطناعي');
      return;
    }

    setIsResumingAI(true);
    try {
      await apiService.resumeAIFeatures();
      setAiStatus('active');
      alert('تم تشغيل الذكاء الاصطناعي بنجاح');
    } catch (error) {
      console.error('Failed to resume AI:', error);
      alert('فشل في تشغيل الذكاء الاصطناعي');
    } finally {
      setIsResumingAI(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader title="إدارة الذكاء الاصطناعي" subtitle="مراقبة الاستخدام والتكاليف وصحة مزودي الخدمة">
        {aiStatus === 'active' ? (
          <button 
            onClick={handleKillSwitch}
            disabled={isKillingAI}
            className="flex items-center gap-2 bg-danger text-destructive-foreground px-4 py-2 rounded-lg text-sm font-body font-medium hover:bg-danger/90 transition-colors disabled:opacity-50"
          >
            {isKillingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
            {isKillingAI ? 'جاري الإيقاف...' : 'إيقاف الذكاء الاصطناعي'}
          </button>
        ) : (
          <button 
            onClick={handleResumeAI}
            disabled={isResumingAI}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-body font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50"
          >
            {isResumingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <ToggleRight className="w-4 h-4" />}
            {isResumingAI ? 'جاري التشغيل...' : 'تشغيل الذكاء الاصطناعي'}
          </button>
        )}
      </SectionHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard 
          title="إجمالي الطلبات اليوم" 
          value={kpiData.totalRequests?.toLocaleString() || "0"} 
          icon={Zap} 
          variant="emerald" 
          trend={{ value: kpiData.trend || 0, label: "مقارنة بالأمس" }} 
        />
        <KPICard 
          title="التكلفة الشهرية" 
          value={`$${kpiData.monthlyCost || 0}`} 
          subtitle={`من ميزانية $${kpiData.monthlyBudget || 0}`}
          icon={DollarSign} 
          variant={budgetPercentage > 75 ? "danger" : "gold"} 
        />
        <KPICard 
          title="متوسط وقت الاستجابة" 
          value={`${kpiData.avgResponseTime || 0}ms`} 
          icon={Clock} 
          variant="navy" 
          trend={{ value: -5.2, label: "تحسن" }} 
        />
        <KPICard 
          title="معدل الأخطاء" 
          value={`${kpiData.errorRate || 0}%`} 
          icon={AlertTriangle} 
          variant={kpiData.errorRate > 0.1 ? "danger" : "emerald"} 
          trend={{ value: -2.1, label: "تحسن" }} 
        />
      </div>

      {/* Budget Alerts */}
      <div className="bg-card rounded-lg border border-border p-5 card-shadow">
        <SectionHeader title="تنبيهات الميزانية" />
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-body text-foreground">الميزانية الحالية</span>
            <span className="text-lg font-display font-bold text-accent">
              ${kpiData.monthlyCost || 0} / ${kpiData.monthlyBudget || 0}
            </span>
          </div>
          <div className="w-full h-4 bg-muted rounded-full overflow-hidden relative">
            <div 
              className="h-full rounded-full bg-primary transition-all" 
              style={{ width: `${Math.min(budgetPercentage, 100)}%` }} 
            />
            {/* Threshold markers */}
            <div className="absolute top-0 h-full w-0.5 bg-warning/60" style={{ right: "50%" }} />
            <div className="absolute top-0 h-full w-0.5 bg-warning" style={{ right: "25%" }} />
            <div className="absolute top-0 h-full w-0.5 bg-danger" style={{ right: "10%" }} />
          </div>
          <div className="flex justify-between text-xs font-body text-muted-foreground">
            <span>0%</span>
            <span className="text-warning">50%</span>
            <span className="text-warning">75%</span>
            <span className="text-danger">90%</span>
            <span>100%</span>
          </div>
          {budgetPercentage > 50 && (
            <div className={`p-3 ${budgetPercentage > 75 ? 'bg-danger/5 border border-danger/20' : 'bg-warning/5 border border-warning/20'} rounded-lg`}>
              <div className="flex items-center gap-2">
                <AlertTriangle className={`w-4 h-4 ${budgetPercentage > 75 ? 'text-danger' : 'text-warning'}`} />
                <span className={`text-sm font-body ${budgetPercentage > 75 ? 'text-danger' : 'text-warning'}`}>
                  تنبيه: الميزانية وصلت {budgetPercentage.toFixed(0)}% — التوقع: نفاد بحلول اليوم الـ25
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Provider Health Matrix */}
      <div className="bg-card rounded-lg border border-border card-shadow overflow-hidden">
        <div className="p-5 border-b border-border">
          <SectionHeader title="صحة مزودي الخدمة" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">المزود</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الحالة</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">التشغيل</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">P50</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">P95</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">P99</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الأخطاء</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">القاطع</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">آخر حادث</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {providers.length > 0 ? (
                providers.map((p) => (
                  <tr key={p.name} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <Brain className="w-4 h-4 text-primary" />
                        <span className="text-sm font-body font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td className="p-3"><StatusBadge status={p.status} /></td>
                    <td className="p-3 text-sm font-body text-foreground">{p.uptime}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{p.p50}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{p.p95}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{p.p99}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{p.errorRate}</td>
                    <td className="p-3 text-sm font-body text-muted-foreground">{p.circuitBreaker}</td>
                    <td className="p-3 text-xs font-body text-muted-foreground">{p.lastIncident}</td>
                    <td className="p-3">
                      <button className="p-1.5 rounded hover:bg-danger/10 transition-colors">
                        <ToggleRight className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-muted-foreground">
                    لا توجد بيانات مزودي خدمة متاحة
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cost by Feature & Usage Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-lg border border-border p-5 card-shadow">
          <SectionHeader title="التكلفة حسب الميزة" />
          <div className="space-y-4">
            {costs.length > 0 ? (
              costs.map((item) => (
                <div key={item.feature}>
                  <div className="flex justify-between text-sm font-body mb-1">
                    <span className="text-foreground">{item.feature}</span>
                    <span className="text-muted-foreground">{item.cost}</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${item.percentage}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">لا توجد بيانات تكاليف متاحة</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-card rounded-lg border border-border p-5 card-shadow">
          <SectionHeader title="حدود الاستخدام حسب الدور" />
          <div className="space-y-4">
            {limits.length > 0 ? (
              limits.map((limit) => (
                <div key={limit.role} className="p-3 bg-muted/30 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-body font-medium text-foreground">{limit.role}</span>
                    <span className="text-xs font-body text-muted-foreground">{limit.current} / {limit.dailyLimit} يومي</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${(limit.current / limit.dailyLimit) > 0.8 ? 'bg-warning' : 'bg-primary'}`}
                      style={{ width: `${(limit.current / limit.dailyLimit) * 100}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground font-body mt-1">الحد الشهري: {limit.monthlyLimit}</p>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">لا توجد بيانات حدود استخدام متاحة</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
