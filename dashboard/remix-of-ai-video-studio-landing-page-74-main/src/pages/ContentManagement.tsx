import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useSection } from "@/contexts/SectionContext";
import {
  BookOpen,
  Search,
  Filter,
  Plus,
  Eye,
  RotateCcw,
  ChevronLeft,
  Upload,
  FileSpreadsheet,
  FileText,
  Image,
  File,
  Trash2,
  Download,
  CheckCircle,
  Clock,
  AlertCircle,
} from "lucide-react";
import { useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";

// Mock data per section
const contentBySection = {
  secondary: [
    { id: 1, title: "شيت رياضيات — المعادلات التربيعية", subject: "رياضيات", grade: "الصف الثالث", type: "Excel", status: "published" as const, version: "2.1", lastUpdated: "2026-02-05", author: "أ. محمد" },
    { id: 2, title: "مذكرة فيزياء — الميكانيكا", subject: "فيزياء", grade: "الصف الثالث", type: "PDF", status: "approved" as const, version: "1.8", lastUpdated: "2026-02-04", author: "أ. أحمد" },
    { id: 3, title: "شيت كيمياء — العضوية", subject: "كيمياء", grade: "الصف الثاني", type: "Excel", status: "pending" as const, version: "1.2", lastUpdated: "2026-02-03", author: "أ. فاطمة" },
    { id: 4, title: "بنك أسئلة — لغة عربية", subject: "لغة عربية", grade: "الصف الثالث", type: "PDF", status: "draft" as const, version: "0.5", lastUpdated: "2026-02-02", author: "أ. خالد" },
    { id: 5, title: "شيت أحياء — الوراثة", subject: "أحياء", grade: "الصف الثاني", type: "Excel", status: "published" as const, version: "3.0", lastUpdated: "2026-02-01", author: "أ. نورة" },
  ],
  university: [
    { id: 1, title: "مقرر الجبر الخطي", subject: "رياضيات", grade: "سنة أولى", type: "PDF", status: "published" as const, version: "4.2", lastUpdated: "2026-02-05", author: "د. أحمد" },
    { id: 2, title: "محاضرات البرمجة", subject: "حاسوب", grade: "سنة ثانية", type: "PDF", status: "approved" as const, version: "2.1", lastUpdated: "2026-02-04", author: "د. فاطمة" },
    { id: 3, title: "بحوث العمليات — تمارين", subject: "هندسة", grade: "سنة ثالثة", type: "Excel", status: "pending" as const, version: "1.5", lastUpdated: "2026-02-03", author: "د. خالد" },
  ],
};

const fileTypeIcon: Record<string, typeof FileSpreadsheet> = {
  Excel: FileSpreadsheet,
  CSV: FileSpreadsheet,
  PDF: FileText,
  Image: Image,
  Other: File,
};

const fileTypeColor: Record<string, string> = {
  Excel: "text-tile-emerald bg-tile-emerald/10",
  CSV: "text-tile-emerald bg-tile-emerald/10",
  PDF: "text-tile-rose bg-tile-rose/10",
  Image: "text-tile-violet bg-tile-violet/10",
  Other: "text-tile-slate bg-tile-slate/10",
};

interface UploadedFile {
  id: string;
  name: string;
  size: string;
  type: string;
  status: "uploading" | "success" | "error";
  progress: number;
}

const workflowSteps = ["مسودة", "قيد المراجعة", "معتمد", "منشور", "مؤرشف"];

export default function ContentManagement() {
  const { activeSection, sectionLabel } = useSection();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "upload" ? "upload" : "library";
  const [activeTab, setActiveTab] = useState<"library" | "upload" | "taxonomy">(initialTab);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const contentItems = contentBySection[activeSection];

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const getFileType = (fileName: string): string => {
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    if (["xlsx", "xls"].includes(ext)) return "Excel";
    if (ext === "csv") return "CSV";
    if (ext === "pdf") return "PDF";
    if (["png", "jpg", "jpeg", "webp"].includes(ext)) return "Image";
    return "Other";
  };

  const simulateUpload = (files: FileList | null) => {
    if (!files) return;
    const newFiles: UploadedFile[] = Array.from(files).map((file, i) => ({
      id: `${Date.now()}-${i}`,
      name: file.name,
      size: `${(file.size / 1024 / 1024).toFixed(1)} MB`,
      type: getFileType(file.name),
      status: "uploading" as const,
      progress: 0,
    }));

    setUploadedFiles((prev) => [...newFiles, ...prev]);

    // Simulate progress
    newFiles.forEach((f) => {
      let progress = 0;
      const interval = setInterval(() => {
        progress += Math.random() * 30;
        if (progress >= 100) {
          progress = 100;
          clearInterval(interval);
          setUploadedFiles((prev) =>
            prev.map((pf) => (pf.id === f.id ? { ...pf, progress: 100, status: "success" } : pf))
          );
        } else {
          setUploadedFiles((prev) =>
            prev.map((pf) => (pf.id === f.id ? { ...pf, progress: Math.round(progress) } : pf))
          );
        }
      }, 300);
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    simulateUpload(e.dataTransfer.files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    simulateUpload(e.target.files);
  };

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`المحتوى والمناهج — ${sectionLabel}`}
        subtitle={activeSection === "secondary" ? "رفع وإدارة شيتات ومذكرات الثانوي العام" : "إدارة المقررات والمراجع الجامعية"}
      >
        <button
          onClick={() => { setActiveTab("upload"); }}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-body font-medium hover:bg-primary/90 transition-colors"
        >
          <Upload className="w-4 h-4" />
          رفع ملفات
        </button>
      </SectionHeader>

      {/* Workflow Steps */}
      <div className="bg-card rounded-xl border border-border p-5 card-shadow">
        <h3 className="text-sm font-display font-bold text-foreground mb-3">مسار الموافقة</h3>
        <div className="flex items-center justify-between">
          {workflowSteps.map((step, i) => (
            <div key={step} className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-body font-medium ${
                i <= 3 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}>
                {i + 1}
              </div>
              <span className="text-sm font-body text-foreground hidden md:inline">{step}</span>
              {i < workflowSteps.length - 1 && (
                <ChevronLeft className="w-4 h-4 text-muted-foreground mx-1" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-muted/50 rounded-xl p-1 w-fit">
        {[
          { key: "library" as const, label: "مكتبة المحتوى" },
          { key: "upload" as const, label: "رفع البيانات" },
          { key: "taxonomy" as const, label: "تصنيف المناهج" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-body font-medium transition-colors ${
              activeTab === tab.key ? "bg-card text-foreground card-shadow" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Upload Tab */}
      {activeTab === "upload" && (
        <div className="space-y-6">
          {/* Drop Zone */}
          <div
            className={`bg-card rounded-xl border-2 border-dashed p-10 text-center transition-all ${
              dragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.pptx"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Upload className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-base font-body font-semibold text-foreground">
                  اسحب الملفات هنا أو{" "}
                  <button onClick={() => fileInputRef.current?.click()} className="text-primary hover:underline">
                    اختر من جهازك
                  </button>
                </p>
                <p className="text-sm text-muted-foreground font-body mt-1">
                  Excel, CSV, PDF, صور — حتى 20 ميجا لكل ملف
                </p>
              </div>
              <div className="flex items-center gap-4 mt-2">
                {[
                  { icon: FileSpreadsheet, label: "Excel/CSV", color: "text-tile-emerald" },
                  { icon: FileText, label: "PDF", color: "text-tile-rose" },
                  { icon: Image, label: "صور", color: "text-tile-violet" },
                ].map((ft) => (
                  <div key={ft.label} className="flex items-center gap-1.5 text-xs font-body text-muted-foreground">
                    <ft.icon className={`w-4 h-4 ${ft.color}`} />
                    {ft.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Uploaded Files */}
          {uploadedFiles.length > 0 && (
            <div className="bg-card rounded-xl border border-border card-shadow overflow-hidden">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-display font-bold text-foreground">الملفات المرفوعة ({uploadedFiles.length})</h3>
                <button
                  onClick={() => setUploadedFiles([])}
                  className="text-xs text-muted-foreground font-body hover:text-danger transition-colors"
                >
                  مسح الكل
                </button>
              </div>
              <div className="divide-y divide-border/50">
                {uploadedFiles.map((file) => {
                  const TypeIcon = fileTypeIcon[file.type] || File;
                  const colorClass = fileTypeColor[file.type] || fileTypeColor.Other;
                  return (
                    <div key={file.id} className="flex items-center gap-3 p-3 hover:bg-muted/20 transition-colors">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colorClass}`}>
                        <TypeIcon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-body font-medium text-foreground truncate">{file.name}</span>
                          <span className="text-xs font-body text-muted-foreground">{file.size}</span>
                        </div>
                        {file.status === "uploading" && (
                          <div className="mt-1.5 w-full h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${file.progress}%` }} />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {file.status === "uploading" && (
                          <div className="flex items-center gap-1 text-xs font-body text-primary">
                            <Clock className="w-3.5 h-3.5 animate-spin" />
                            {file.progress}%
                          </div>
                        )}
                        {file.status === "success" && (
                          <div className="flex items-center gap-1 text-xs font-body text-success">
                            <CheckCircle className="w-3.5 h-3.5" />
                            تم الرفع
                          </div>
                        )}
                        {file.status === "error" && (
                          <div className="flex items-center gap-1 text-xs font-body text-danger">
                            <AlertCircle className="w-3.5 h-3.5" />
                            فشل
                          </div>
                        )}
                        <button onClick={() => removeFile(file.id)} className="p-1 rounded hover:bg-danger/10 transition-colors">
                          <Trash2 className="w-4 h-4 text-muted-foreground hover:text-danger" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Upload Guidelines */}
          <div className="bg-primary/5 border border-primary/10 rounded-xl p-5">
            <h3 className="text-sm font-display font-bold text-primary mb-3">إرشادات الرفع</h3>
            <ul className="space-y-2 text-sm font-body text-foreground/80">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span><strong>شيتات Excel:</strong> تأكد من تسمية الأعمدة بشكل واضح (رقم السؤال، السؤال، الإجابة، المادة)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span><strong>ملفات PDF:</strong> يفضل أن تكون قابلة للبحث (غير مسح ضوئي) لتحسين فهرسة المحتوى</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span><strong>التصنيف:</strong> سيتم تصنيف الملفات تلقائياً حسب المادة والصف بعد الرفع</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span><strong>الحجم:</strong> الحد الأقصى 20 ميجا لكل ملف — يمكن رفع حتى 10 ملفات في المرة</span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Content Library Tab */}
      {activeTab === "library" && (
        <div className="bg-card rounded-xl border border-border card-shadow overflow-hidden">
          <div className="p-4 border-b border-border flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="بحث في المحتوى..."
                className="w-full bg-background border border-border rounded-lg pr-10 pl-4 py-2 text-sm font-body placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <button className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-body text-muted-foreground border border-border hover:bg-muted transition-colors">
              <Filter className="w-3.5 h-3.5" />
              فلترة
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">العنوان</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">المادة</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">{activeSection === "secondary" ? "الصف" : "السنة"}</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">النوع</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الحالة</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الإصدار</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">المؤلف</th>
                  <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {contentItems.map((item) => {
                  const TypeIcon = fileTypeIcon[item.type] || File;
                  const colorClass = fileTypeColor[item.type] || fileTypeColor.Other;
                  return (
                    <tr key={item.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colorClass}`}>
                            <TypeIcon className="w-4 h-4" />
                          </div>
                          <span className="text-sm font-body font-medium text-foreground">{item.title}</span>
                        </div>
                      </td>
                      <td className="p-3 text-sm font-body text-muted-foreground">{item.subject}</td>
                      <td className="p-3 text-sm font-body text-muted-foreground">{item.grade}</td>
                      <td className="p-3">
                        <span className={`text-xs font-body font-medium px-2 py-0.5 rounded ${colorClass}`}>{item.type}</span>
                      </td>
                      <td className="p-3"><StatusBadge status={item.status} /></td>
                      <td className="p-3 text-sm font-body text-muted-foreground">v{item.version}</td>
                      <td className="p-3 text-sm font-body text-muted-foreground">{item.author}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-1">
                          <button className="p-1.5 rounded hover:bg-muted transition-colors" title="معاينة">
                            <Eye className="w-4 h-4 text-muted-foreground" />
                          </button>
                          <button className="p-1.5 rounded hover:bg-muted transition-colors" title="تحميل">
                            <Download className="w-4 h-4 text-muted-foreground" />
                          </button>
                          <button className="p-1.5 rounded hover:bg-muted transition-colors" title="استرجاع إصدار">
                            <RotateCcw className="w-4 h-4 text-muted-foreground" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Taxonomy Tab */}
      {activeTab === "taxonomy" && (
        <div className="bg-card rounded-xl border border-border p-5 card-shadow">
          <SectionHeader title={`تصنيف مناهج ${sectionLabel}`} />
          <div className="space-y-3 mt-4">
            {(activeSection === "secondary"
              ? [
                  { name: "رياضيات", units: 8, lessons: 32 },
                  { name: "فيزياء", units: 7, lessons: 28 },
                  { name: "كيمياء", units: 6, lessons: 24 },
                  { name: "أحياء", units: 6, lessons: 22 },
                  { name: "لغة عربية", units: 10, lessons: 40 },
                  { name: "لغة إنجليزية", units: 8, lessons: 30 },
                ]
              : [
                  { name: "رياضيات", units: 12, lessons: 48 },
                  { name: "حاسوب", units: 10, lessons: 40 },
                  { name: "هندسة", units: 8, lessons: 32 },
                  { name: "إدارة أعمال", units: 9, lessons: 36 },
                  { name: "علوم طبية", units: 14, lessons: 56 },
                ]
            ).map((subject) => (
              <div key={subject.name} className="p-4 bg-background rounded-lg border border-border/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <BookOpen className="w-5 h-5 text-primary" />
                    <span className="text-sm font-body font-medium text-foreground">{subject.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-body text-muted-foreground">{subject.units} وحدة</span>
                    <span className="text-xs font-body text-muted-foreground">•</span>
                    <span className="text-xs font-body text-muted-foreground">{subject.lessons} درس</span>
                    <ChevronLeft className="w-4 h-4 text-muted-foreground" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
