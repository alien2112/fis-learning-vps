import { useState } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { useReports } from "@/hooks/useKPI";
import { apiService } from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import { FileText, Download, Calendar, BarChart3, Users, Brain, Shield, Loader2 } from "lucide-react";

const iconMap: Record<string, any> = {
  BarChart3,
  Users,
  Brain,
  Shield,
  FileText,
};

export default function Reports() {
  const { data: reportsData, isLoading } = useReports();
  const { toast } = useToast();
  const [generating, setGenerating] = useState<string | null>(null);

  const reports = reportsData?.data || [];

  const handleGenerate = async (reportId: string) => {
    setGenerating(reportId);
    try {
      await apiService.generateReport(reportId);
      toast({ title: "جاري الإنشاء", description: "سيتم إنشاء التقرير خلال 2-5 دقائق" });
    } catch (error) {
      toast({ title: "خطأ", description: "فشل في إنشاء التقرير", variant: "destructive" });
    } finally {
      setGenerating(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="التقارير والتصدير" subtitle="إنشاء وتحميل التقارير التحليلية" />

      {/* Report Templates */}
      {reports.length === 0 ? (
        <div className="bg-card rounded-lg border border-border p-8 card-shadow text-center">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm font-body text-muted-foreground">لا توجد قوالب تقارير متاحة</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reports.map((report: any) => {
            const Icon = iconMap[report.icon] || FileText;
            return (
              <div key={report.id || report.name} className="bg-card rounded-lg border border-border p-5 card-shadow hover:card-shadow-hover transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <span className="text-xs font-body text-muted-foreground bg-muted px-2 py-0.5 rounded">{report.frequency}</span>
                </div>
                <h3 className="text-sm font-body font-medium text-foreground mb-1">{report.name}</h3>
                <p className="text-xs font-body text-muted-foreground mb-4">
                  {report.lastGenerated ? `آخر إنشاء: ${report.lastGenerated}` : report.type}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleGenerate(report.id || report.name)}
                    disabled={generating === (report.id || report.name)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-body bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    {generating === (report.id || report.name) ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    تحميل
                  </button>
                  <button className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-body text-muted-foreground border border-border hover:bg-muted transition-colors">
                    <Calendar className="w-3.5 h-3.5" />
                    جدولة
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
