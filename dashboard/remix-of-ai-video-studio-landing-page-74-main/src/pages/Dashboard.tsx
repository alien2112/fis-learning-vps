import { Link } from "react-router-dom";
import { KPICard } from "@/components/dashboard/KPICard";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useSection } from "@/contexts/SectionContext";
import { useKPI, useSystemHealth, useAuditLogs } from "@/hooks/useKPI";
import { useAuth } from "@/contexts/AuthContext";
import {
  LayoutDashboard,
  Users,
  BarChart3,
  Brain,
  BookOpen,
  Shield,
  Bell,
  FileText,
  Activity,
  Lock,
  Settings,
  AlertTriangle,
  TrendingUp,
  Zap,
  Upload,
  Loader2,
} from "lucide-react";

const getNavTiles = (section: string) => {
  const baseTiles = [
    { path: "/content", icon: BookOpen, label: "المحتوى والمناهج", subtitle: section === "secondary" ? "شيتات وملفات ومذكرات" : "المقررات الجامعية", color: "bg-tile-teal" },
    { path: "/content?tab=upload", icon: Upload, label: "رفع البيانات", subtitle: section === "secondary" ? "رفع شيتات Excel وPDF" : "رفع مقررات ومراجع", color: "bg-tile-sky" },
    { path: "/users", icon: Users, label: "المستخدمون", subtitle: "إدارة الحسابات والأدوار", color: "bg-tile-blue" },
    { path: "/analytics", icon: BarChart3, label: "التحليلات التعليمية", subtitle: "الأداء والتفاعل", color: "bg-tile-cyan" },
    { path: "/ai-governance", icon: Brain, label: "الذكاء الاصطناعي", subtitle: "المراقبة والتكاليف", color: "bg-tile-indigo" },
    { path: "/safety", icon: Shield, label: "الأمان والمراجعة", subtitle: "سلامة الطلاب", color: "bg-tile-rose" },
    { path: "/notifications", icon: Bell, label: "الإشعارات", subtitle: "التنبيهات والتواصل", color: "bg-tile-amber" },
    { path: "/reports", icon: FileText, label: "التقارير", subtitle: "التصدير والتحليل", color: "bg-tile-violet" },
    { path: "/system-health", icon: Activity, label: "صحة النظام", subtitle: "البنية التحتية", color: "bg-tile-emerald" },
    { path: "/compliance", icon: Lock, label: "الامتثال والخصوصية", subtitle: "GDPR والحقوق", color: "bg-tile-slate" },
    { path: "/settings", icon: Settings, label: "الإعدادات", subtitle: "تخصيص المنصة", color: "bg-tile-orange" },
  ];
  return baseTiles;
};

const providerHealth = [
  { name: "OpenAI", status: "operational" as const, latency: "120ms" },
  { name: "Google AI", status: "operational" as const, latency: "95ms" },
  { name: "Anthropic", status: "degraded" as const, latency: "340ms" },
];

export default function Dashboard() {
  const { activeSection, sectionLabel } = useSection();
  const { user } = useAuth();
  const navTiles = getNavTiles(activeSection);

  // Fetch real data from API
  const { data: kpiData, isLoading: kpiLoading, error: kpiError } = useKPI();
  const { data: healthData, isLoading: healthLoading } = useSystemHealth();
  const { data: auditData } = useAuditLogs({ limit: 5, severity: 'critical' });

  // Get recent alerts from audit logs
  const recentAlerts = auditData?.data?.logs?.slice(0, 3) || [];

  // Get provider health from system health (remove since it doesn't exist in new structure)
  const providerHealth = [];

  // Get KPI values from API with proper defaults
  const kpiValues = {
    systemHealth: 'operational',
    totalUsers: 0,
    activeUsers: 0,
    totalBanners: 0,
    activeBanners: 0,
    currentBanners: 0,
    totalContent: 0,
    newContent: 0,
    students: 0,
    teachers: 0,
    parents: 0,
    admins: 0,
    databaseSize: 0,
    activeConnections: 0,
    userGrowthRate: 0,
    criticalAlerts: 0,
    aiBudgetUsed: 0,
    ...kpiData?.data
  };

  // Add banner navigation tile
  const enhancedNavTiles = [
    ...navTiles.slice(0, 3), // Keep first 3 tiles
    { path: "/banners", icon: Upload, label: "إدارة البانرات", subtitle: "الإعلانات واللافتات", color: "bg-tile-purple" },
    ...navTiles.slice(3) // Add remaining tiles
  ];

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">
          مرحباً، {user?.name || 'أحمد'} 👋
        </h1>
        <p className="text-sm text-muted-foreground font-body mt-1">
          إليك نظرة عامة على قسم <span className="text-primary font-medium">{sectionLabel}</span> اليوم
        </p>
      </div>

      {/* Enhanced KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {kpiLoading ? (
          <div className="col-span-2 md:col-span-4 lg:col-span-6 flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <KPICard 
              title="حالة المنصة" 
              value={kpiValues.systemHealth === 'operational' ? 'تشغيلي' : 'مشاكل'} 
              icon={Activity} 
              variant={kpiValues.systemHealth === 'operational' ? 'emerald' : 'danger'} 
            />
            <KPICard 
              title="إجمالي المستخدمين" 
              value={kpiValues.totalUsers?.toLocaleString() || '0'} 
              icon={Users} 
              variant="navy" 
              trend={{ value: kpiValues.userGrowthRate || 0, label: "هذا الشهر" }} 
            />
            <KPICard 
              title="المستخدمون النشطون" 
              value={kpiValues.activeUsers?.toLocaleString() || '0'} 
              icon={TrendingUp} 
              variant="default" 
            />
            <KPICard 
              title="البنرات النشطة" 
              value={kpiValues.activeBanners || 0} 
              icon={Upload} 
              variant="navy" 
            />
            <KPICard 
              title="المحتوى الإجمالي" 
              value={kpiValues.totalContent?.toLocaleString() || '0'} 
              icon={BookOpen} 
              variant="emerald" 
            />
            <KPICard 
              title="تنبيهات حرجة" 
              value={kpiValues.criticalAlerts || 0} 
              icon={AlertTriangle} 
              variant={kpiValues.criticalAlerts > 0 ? 'danger' : 'emerald'} 
            />
          </>
        )}
      </div>

      {/* Additional Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">الطلاب</p>
              <p className="text-xl font-bold text-blue-600">{kpiValues.students?.toLocaleString() || '0'}</p>
            </div>
            <Users className="w-6 h-6 text-blue-600/20" />
          </div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">المعلمون</p>
              <p className="text-xl font-bold text-green-600">{kpiValues.teachers?.toLocaleString() || '0'}</p>
            </div>
            <BookOpen className="w-6 h-6 text-green-600/20" />
          </div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">أولياء الأمور</p>
              <p className="text-xl font-bold text-purple-600">{kpiValues.parents?.toLocaleString() || '0'}</p>
            </div>
            <Shield className="w-6 h-6 text-purple-600/20" />
          </div>
        </div>
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">حجم قاعدة البيانات</p>
              <p className="text-xl font-bold text-orange-600">{kpiValues.databaseSize ? `${kpiValues.databaseSize}MB` : '0MB'}</p>
            </div>
            <Activity className="w-6 h-6 text-orange-600/20" />
          </div>
        </div>
      </div>

      {/* POS-style Navigation Tiles */}
      <div>
        <h2 className="text-lg font-display font-bold text-foreground mb-4">الأقسام الرئيسية</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {enhancedNavTiles.map((tile) => (
            <Link
              key={tile.path}
              to={tile.path}
              className="group relative bg-card rounded-xl border border-border p-5 tile-shadow hover:tile-shadow-hover hover:-translate-y-1 transition-all duration-200 flex flex-col items-center text-center"
            >
              <div className={`w-14 h-14 rounded-2xl ${tile.color} flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-200`}>
                <tile.icon className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-sm font-body font-semibold text-foreground mb-0.5">{tile.label}</h3>
              <p className="text-[11px] font-body text-muted-foreground leading-tight">{tile.subtitle}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* Quick Info Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Provider Health */}
        <div className="bg-card rounded-xl border border-border p-5 card-shadow">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-display font-bold text-foreground">مزودي الذكاء الاصطناعي</h3>
            <Link to="/ai-governance" className="text-xs text-primary font-body hover:underline">التفاصيل</Link>
          </div>
          <div className="space-y-2.5">
            {providerHealth.length > 0 ? (
              providerHealth.map((p) => (
                <div key={p.name} className="flex items-center justify-between p-2.5 bg-background rounded-lg">
                  <div className="flex items-center gap-2.5">
                    <Brain className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm font-body font-medium text-foreground">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground font-body">{p.latency}</span>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">لا توجد بيانات مزودي خدمة متاحة</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="lg:col-span-2 bg-card rounded-xl border border-border p-5 card-shadow">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-display font-bold text-foreground">آخر التنبيهات</h3>
            <Link to="/notifications" className="text-xs text-primary font-body hover:underline">عرض الكل</Link>
          </div>
          <div className="space-y-2">
            {recentAlerts.length > 0 ? (
              recentAlerts.map((alert) => (
                <div key={alert.id} className="flex items-start gap-3 p-3 bg-background rounded-lg">
                  <AlertTriangle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                    alert.severity === "critical" ? "text-danger" :
                    alert.severity === "high" ? "text-warning" : "text-info"
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-body text-foreground">{alert.action}</p>
                    <p className="text-xs text-muted-foreground font-body mt-0.5">
                      {new Date(alert.timestamp).toLocaleString('ar')}
                    </p>
                  </div>
                  <StatusBadge status={alert.severity} />
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">لا توجد تنبيهات حالية</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Activity Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-xl border border-border p-5 card-shadow">
          <h3 className="text-sm font-display font-bold text-foreground mb-4">نشاط المنصة — 30 يوم</h3>
          <div className="h-40 flex items-end gap-1">
            {Array.from({ length: 30 }, (_, i) => {
              const height = 25 + Math.random() * 75;
              return (
                <div key={i} className="flex-1 bg-primary/15 rounded-t hover:bg-primary/30 transition-colors" style={{ height: `${height}%` }} />
              );
            })}
          </div>
          <div className="flex justify-between mt-2 text-xs text-muted-foreground font-body">
            <span>منذ 30 يوم</span>
            <span>اليوم</span>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-shadow">
          <h3 className="text-sm font-display font-bold text-foreground mb-4">توزيع المستخدمين</h3>
          {kpiValues.totalUsers > 0 ? (
            <div className="space-y-4 mt-2">
              {[
                { label: "طلاب", count: Math.floor(kpiValues.totalUsers * 0.65), color: "bg-tile-blue" },
                { label: "أولياء أمور", count: Math.floor(kpiValues.totalUsers * 0.23), color: "bg-tile-cyan" },
                { label: "معلمون", count: Math.floor(kpiValues.totalUsers * 0.09), color: "bg-tile-amber" },
                { label: "مديرون", count: Math.floor(kpiValues.totalUsers * 0.03), color: "bg-tile-slate" },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex justify-between text-sm font-body mb-1">
                    <span className="text-foreground">{item.label}</span>
                    <span className="text-muted-foreground">{item.count.toLocaleString()}</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${item.color}`} style={{ width: `${(item.count / kpiValues.totalUsers) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <p className="text-sm">لا توجد بيانات مستخدمين متاحة</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
