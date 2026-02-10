import { useState } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { KPICard } from "@/components/dashboard/KPICard";
import { useEngagementMetrics } from "@/hooks/useKPI";
import { Users, TrendingUp, BookOpen, BarChart3, Calendar, Loader2 } from "lucide-react";

type DateRange = '7d' | '30d' | '90d';

export default function LearningAnalytics() {
  const [dateRange, setDateRange] = useState<DateRange>('30d');

  const dateParams = {
    '7d': { dateFrom: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString() },
    '30d': { dateFrom: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
    '90d': { dateFrom: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString() },
  };

  const { data: engagementData, isLoading, error } = useEngagementMetrics(dateParams[dateRange]);

  const metrics = engagementData?.data || {};

  return (
    <div className="space-y-6">
      <SectionHeader title="التحليلات التعليمية" subtitle="رؤى شاملة حول أداء الطلاب وتفاعل المنصة">
        <div className="flex items-center gap-2">
          {([
            { key: '7d', label: 'آخر 7 أيام' },
            { key: '30d', label: 'آخر 30 يوم' },
            { key: '90d', label: 'آخر 90 يوم' },
          ] as const).map((option) => (
            <button
              key={option.key}
              onClick={() => setDateRange(option.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-body transition-colors ${
                dateRange === option.key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground border border-border hover:bg-muted'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {option.label}
            </button>
          ))}
        </div>
      </SectionHeader>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="bg-card rounded-lg border border-border p-8 text-center">
          <p className="text-sm font-body text-muted-foreground">فشل في تحميل بيانات التحليلات</p>
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <KPICard
              title="المستخدمون النشطون يومياً"
              value={metrics.dailyActiveUsers?.toLocaleString() || '0'}
              icon={Users}
              variant="emerald"
              trend={{ value: 0, label: "DAU" }}
            />
            <KPICard
              title="المستخدمون النشطون أسبوعياً"
              value={metrics.weeklyActiveUsers?.toLocaleString() || '0'}
              icon={Users}
              variant="navy"
              trend={{ value: 0, label: "WAU" }}
            />
            <KPICard
              title="المستخدمون النشطون شهرياً"
              value={metrics.monthlyActiveUsers?.toLocaleString() || '0'}
              icon={Users}
              variant="gold"
              trend={{ value: 0, label: "MAU" }}
            />
            <KPICard
              title="معدل التفاعل"
              value={metrics.interactionRate ? `${metrics.interactionRate}%` : '0%'}
              icon={TrendingUp}
              trend={{ value: 0, label: "مقارنة بالفترة السابقة" }}
            />
          </div>

          {/* Metrics Details */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <SectionHeader title="ملخص التفاعل" />
              <div className="space-y-4 mt-4">
                <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                  <span className="text-sm font-body text-foreground">متوسط مدة الجلسة</span>
                  <span className="text-sm font-body font-medium text-primary">
                    {metrics.averageSessionDuration ? `${Math.round(metrics.averageSessionDuration / 60)} دقيقة` : 'غير متاح'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                  <span className="text-sm font-body text-foreground">مشاهدات الصفحات</span>
                  <span className="text-sm font-body font-medium text-primary">
                    {metrics.pageViews?.toLocaleString() || '0'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                  <span className="text-sm font-body text-foreground">معدل التفاعل</span>
                  <span className="text-sm font-body font-medium text-primary">
                    {metrics.interactionRate ? `${metrics.interactionRate}%` : '0%'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <SectionHeader title="تبني الميزات" />
              <div className="grid grid-cols-2 gap-4 mt-4">
                {[
                  { feature: "اختبارات الذكاء الاصطناعي", icon: BookOpen },
                  { feature: "المحادثة التعليمية", icon: BarChart3 },
                  { feature: "خطط الدراسة", icon: TrendingUp },
                  { feature: "نظام النقاط", icon: Users },
                ].map((item) => (
                  <div key={item.feature} className="text-center p-4 bg-muted/30 rounded-lg">
                    <item.icon className="w-6 h-6 text-primary mx-auto mb-2" />
                    <p className="text-xs font-body text-muted-foreground mt-1">{item.feature}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
