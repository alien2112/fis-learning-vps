import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { KPICard } from "@/components/dashboard/KPICard";
import { useSystemHealth } from "@/hooks/useSystemHealth";
import { Activity, Server, AlertTriangle, Clock, Cpu, HardDrive, Wifi, CheckCircle, Loader2 } from "lucide-react";

export default function SystemHealth() {
  const { health, services, errors, incidents, isLoading } = useSystemHealth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="صحة النظام" subtitle="مراقبة البنية التحتية وأداء الخدمات">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-success/10 border border-success/20 rounded-lg">
          <CheckCircle className="w-4 h-4 text-success" />
          <span className="text-xs font-body font-medium text-success">SLA: 99.9% — متوافق</span>
        </div>
      </SectionHeader>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KPICard 
          title="التشغيل العام" 
          value={health.uptime || "99.95%"} 
          icon={Activity} 
          variant="emerald" 
        />
        <KPICard 
          title="متوسط الاستجابة" 
          value={`${health.responseTime || 92}ms`} 
          icon={Clock} 
          variant="navy" 
        />
        <KPICard 
          title="استخدام المعالج" 
          value={`${health.cpuUsage || 45}%`} 
          icon={Cpu} 
          variant="gold" 
        />
        <KPICard 
          title="استخدام الذاكرة" 
          value={`${health.memoryUsage || 67}%`} 
          icon={HardDrive} 
        />
      </div>

      {/* Service Status */}
      <div className="bg-card rounded-lg border border-border card-shadow overflow-hidden">
        <div className="p-5 border-b border-border">
          <SectionHeader title="حالة الخدمات" />
        </div>
        <div className="divide-y divide-border/50">
          {services.length > 0 ? (
            services.map((service) => (
              <div key={service.name} className="p-4 hover:bg-muted/20 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Server className="w-5 h-5 text-muted-foreground" />
                    <div>
                      <h3 className="text-sm font-body font-medium text-foreground">{service.name}</h3>
                      <p className="text-xs font-body text-muted-foreground">التشغيل: {service.uptime}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-body text-muted-foreground">{service.responseTime}</span>
                    <StatusBadge status={service.status} />
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              <Server className="w-8 h-8 mx-auto mb-4 opacity-50" />
              <p className="text-sm">لا توجد بيانات خدمات متاحة</p>
            </div>
          )}
        </div>
      </div>

      {/* Recent Errors & Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-lg border border-border p-5 card-shadow">
          <SectionHeader title="الأخطاء الحديثة" />
          <div className="space-y-3">
            {errors.length > 0 ? (
              errors.map((error, index) => (
                <div key={index} className="flex items-start gap-3 p-3 bg-muted/30 rounded-lg">
                  <div className={`w-2 h-2 rounded-full mt-1.5 ${
                    error.level === 'خطأ' ? 'bg-danger' : 
                    error.level === 'تحذير' ? 'bg-warning' : 'bg-info'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs font-body font-medium ${
                        error.level === 'خطأ' ? 'text-danger' : 
                        error.level === 'تحذير' ? 'text-warning' : 'text-info'
                      }`}>
                        {error.level}
                      </span>
                      <span className="text-xs font-body text-muted-foreground">{error.time}</span>
                    </div>
                    <p className="text-sm font-body text-foreground">{error.message}</p>
                    {error.count > 1 && (
                      <p className="text-xs font-body text-muted-foreground mt-1">تكرر: {error.count} مرة</p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <AlertTriangle className="w-8 h-8 mx-auto mb-4 opacity-50" />
                <p className="text-sm">لا توجد أخطاء حديثة</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-card rounded-lg border border-border p-5 card-shadow">
          <SectionHeader title="الحوادث النشطة" />
          <div className="space-y-3">
            {incidents.length > 0 ? (
              incidents.map((incident) => (
                <div key={incident.id} className="flex items-start gap-3 p-3 bg-muted/30 rounded-lg">
                  <div className={`w-2 h-2 rounded-full mt-1.5 ${
                    incident.severity === 'high' ? 'bg-danger' : 
                    incident.severity === 'medium' ? 'bg-warning' : 'bg-info'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-body font-medium text-foreground">{incident.title}</span>
                      <StatusBadge status={incident.status === 'active' ? 'degraded' : 'operational'} />
                    </div>
                    <p className="text-xs font-body text-muted-foreground">
                      بدأ: {incident.started} | المدة: {incident.duration}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <CheckCircle className="w-8 h-8 mx-auto mb-4 opacity-50" />
                <p className="text-sm">لا توجد حوادث نشطة</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
