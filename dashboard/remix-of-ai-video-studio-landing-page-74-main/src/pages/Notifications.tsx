import { useState } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import {
  useNotifications,
  useNotificationStats,
  useCronStatus,
  useSendPushNotification,
  useBroadcastNotification,
  useTriggerCron,
} from "@/hooks/useNotifications";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Bell,
  Check,
  AlertTriangle,
  Info,
  X,
  Send,
  Search,
  Loader2,
  Clock,
  Users,
  Smartphone,
  BarChart3,
  Play,
  Radio,
  Megaphone,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CheckCheck,
} from "lucide-react";

// Notification type display config
const notificationTypeLabels: Record<string, string> = {
  parent_link_request: "طلب ربط ولي أمر",
  parent_link_approved: "موافقة ربط ولي أمر",
  parent_link_rejected: "رفض ربط ولي أمر",
  quiz_completed: "اكتمال اختبار",
  quiz_graded: "تصحيح اختبار",
  achievement_unlocked: "إنجاز جديد",
  streak_milestone: "سلسلة إنجازات",
  study_reminder: "تذكير بالمذاكرة",
  daily_goal_reached: "تحقيق الهدف اليومي",
  level_up: "ترقية مستوى",
  new_material: "مادة جديدة",
  system_announcement: "إعلان نظام",
  ai_summary_ready: "ملخص ذكي جاهز",
};

const priorityConfig: Record<string, { label: string; color: string }> = {
  low: { label: "منخفض", color: "bg-slate-100 text-slate-600" },
  normal: { label: "عادي", color: "bg-blue-100 text-blue-600" },
  high: { label: "مرتفع", color: "bg-orange-100 text-orange-600" },
  urgent: { label: "عاجل", color: "bg-red-100 text-red-600" },
};

const typeIcons: Record<string, typeof Bell> = {
  study_reminder: Clock,
  system_announcement: Megaphone,
  achievement_unlocked: BarChart3,
  quiz_completed: Check,
  quiz_graded: CheckCheck,
  parent_link_request: Users,
  parent_link_approved: Check,
  parent_link_rejected: X,
};

export default function Notifications() {
  const { toast } = useToast();

  // State
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [readFilter, setReadFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendMode, setSendMode] = useState<"push" | "broadcast">("push");

  // Send form state
  const [sendTitle, setSendTitle] = useState("");
  const [sendMessage, setSendMessage] = useState("");
  const [sendRole, setSendRole] = useState<string>("all");
  const [sendType, setSendType] = useState<string>("system_announcement");
  const [sendPriority, setSendPriority] = useState<string>("normal");

  // Queries
  const { data: notificationsData, isLoading } = useNotifications({
    page,
    limit: 20,
    type: typeFilter !== "all" ? typeFilter : undefined,
    read: readFilter === "all" ? undefined : readFilter === "read",
  });
  const { data: statsData, isLoading: statsLoading } = useNotificationStats();
  const { data: cronData } = useCronStatus();

  // Mutations
  const sendPush = useSendPushNotification();
  const broadcast = useBroadcastNotification();
  const triggerCron = useTriggerCron();

  // Derived data
  const notifications = notificationsData?.data?.notifications || [];
  const pagination = notificationsData?.data?.pagination;
  const stats = statsData?.data || {};
  const cronStatus = cronData?.data || {};

  // Filtered by search (client-side)
  const filteredNotifications = searchQuery
    ? notifications.filter(
        (n: any) =>
          n.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          n.message?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : notifications;

  // Handlers
  const handleSendNotification = async () => {
    if (!sendTitle.trim() || !sendMessage.trim()) {
      toast({ title: "خطأ", description: "العنوان والرسالة مطلوبان", variant: "destructive" });
      return;
    }

    try {
      if (sendMode === "broadcast") {
        await broadcast.mutateAsync({
          type: sendType,
          title: sendTitle,
          message: sendMessage,
          priority: sendPriority,
        });
      } else {
        await sendPush.mutateAsync({
          title: sendTitle,
          message: sendMessage,
          role: sendRole !== "all" ? sendRole : undefined,
          type: sendType,
          priority: sendPriority,
        });
      }
      toast({ title: "تم الإرسال", description: "تم إرسال الإشعار بنجاح" });
      setSendDialogOpen(false);
      resetSendForm();
    } catch (error: any) {
      toast({
        title: "فشل الإرسال",
        description: error?.response?.data?.message || "حدث خطأ أثناء إرسال الإشعار",
        variant: "destructive",
      });
    }
  };

  const handleTriggerCron = async (job: string) => {
    try {
      const result = await triggerCron.mutateAsync(job);
      const wasSkipped = result?.data?.skipped === true;
      toast({
        title: wasSkipped ? "تم الإرسال مسبقاً" : "تم التشغيل",
        description: wasSkipped
          ? "تم إرسال هذا الإشعار مسبقاً اليوم — لن يتم إعادة الإرسال"
          : job === "daily_reminder" ? "تم تشغيل التذكير اليومي" : "تم تشغيل تذكير الامتحانات",
        variant: wasSkipped ? "destructive" : undefined,
      });
    } catch (error: any) {
      toast({
        title: "فشل التشغيل",
        description: error?.response?.data?.message || "حدث خطأ أثناء تشغيل المهمة",
        variant: "destructive",
      });
    }
  };

  const resetSendForm = () => {
    setSendTitle("");
    setSendMessage("");
    setSendRole("all");
    setSendType("system_announcement");
    setSendPriority("normal");
    setSendMode("push");
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString("ar-EG", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader title="الإشعارات والتواصل" subtitle="إدارة التنبيهات وإرسال الإشعارات للمستخدمين">
        <button
          onClick={() => setSendDialogOpen(true)}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-body font-medium hover:bg-primary/90 transition-colors"
        >
          <Send className="w-4 h-4" />
          إرسال إشعار
        </button>
      </SectionHeader>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statsLoading ? (
          <div className="col-span-4 flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-body">إجمالي الإشعارات</p>
                  <p className="text-2xl font-bold text-foreground">{(stats.total_notifications || 0).toLocaleString()}</p>
                </div>
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Bell className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-body">أرسلت اليوم</p>
                  <p className="text-2xl font-bold text-green-600">{(stats.sent_today || 0).toLocaleString()}</p>
                </div>
                <div className="p-2 bg-green-100 rounded-lg">
                  <Send className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-body">غير مقروءة</p>
                  <p className="text-2xl font-bold text-orange-600">{(stats.total_unread || 0).toLocaleString()}</p>
                </div>
                <div className="p-2 bg-orange-100 rounded-lg">
                  <AlertTriangle className="w-5 h-5 text-orange-600" />
                </div>
              </div>
            </div>
            <div className="bg-card rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-body">أجهزة نشطة</p>
                  <p className="text-2xl font-bold text-purple-600">{(stats.active_push_devices || 0).toLocaleString()}</p>
                </div>
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Smartphone className="w-5 h-5 text-purple-600" />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Cron Jobs Control */}
      <div className="bg-card rounded-lg border border-border p-5 card-shadow">
        <h3 className="text-sm font-display font-bold text-foreground mb-4 flex items-center gap-2">
          <CalendarClock className="w-4 h-4" />
          المهام المجدولة
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Daily Reminder */}
          <div className="flex items-center justify-between p-4 bg-background rounded-lg border border-border/50">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg">
                <Bell className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-body font-medium text-foreground">التذكير اليومي</p>
                <p className="text-xs text-muted-foreground font-body">
                  يومياً الساعة 8:00 صباحاً
                  {cronStatus?.dailyReminder?.lastRun && (
                    <span className="mr-2">
                      — آخر تشغيل: {formatDate(cronStatus.dailyReminder.lastRun)}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {cronStatus?.dailyReminder?.running ? (
                <Badge className="bg-green-100 text-green-700 border-0">نشط</Badge>
              ) : (
                <Badge variant="secondary">متوقف</Badge>
              )}
              <button
                onClick={() => handleTriggerCron("daily_reminder")}
                disabled={triggerCron.isPending}
                className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-body bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors disabled:opacity-50"
              >
                {triggerCron.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                تشغيل يدوي
              </button>
            </div>
          </div>

          {/* Exam Reminder */}
          <div className="flex items-center justify-between p-4 bg-background rounded-lg border border-border/50">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm font-body font-medium text-foreground">تذكير الامتحانات</p>
                <p className="text-xs text-muted-foreground font-body">
                  يومياً الساعة 7:00 صباحاً
                  {cronStatus?.examReminder?.lastRun && (
                    <span className="mr-2">
                      — آخر تشغيل: {formatDate(cronStatus.examReminder.lastRun)}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {cronStatus?.examReminder?.running ? (
                <Badge className="bg-green-100 text-green-700 border-0">نشط</Badge>
              ) : (
                <Badge variant="secondary">متوقف</Badge>
              )}
              <button
                onClick={() => handleTriggerCron("exam_reminder")}
                disabled={triggerCron.isPending}
                className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-body bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors disabled:opacity-50"
              >
                {triggerCron.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                تشغيل يدوي
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في الإشعارات..."
            className="w-full bg-card border border-border rounded-lg pr-10 pl-4 py-2 text-sm font-body placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
        </div>
        <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[180px] bg-card text-sm font-body">
            <SelectValue placeholder="نوع الإشعار" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">جميع الأنواع</SelectItem>
            {Object.entries(notificationTypeLabels).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={readFilter} onValueChange={(v) => { setReadFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card text-sm font-body">
            <SelectValue placeholder="الحالة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">الكل</SelectItem>
            <SelectItem value="unread">غير مقروء</SelectItem>
            <SelectItem value="read">مقروء</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Notifications List */}
      <div className="bg-card rounded-lg border border-border card-shadow">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : filteredNotifications.length > 0 ? (
          <>
            <div className="divide-y divide-border/50">
              {filteredNotifications.map((notification: any) => {
                const Icon = typeIcons[notification.type] || Info;
                const priority = priorityConfig[notification.priority] || priorityConfig.normal;
                return (
                  <div
                    key={notification.id}
                    className={`p-4 hover:bg-muted/20 transition-colors ${!notification.is_read ? "bg-primary/5" : ""}`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-full shrink-0 ${!notification.is_read ? "bg-primary/10" : "bg-muted"}`}>
                        <Icon className={`w-4 h-4 ${!notification.is_read ? "text-primary" : "text-muted-foreground"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="text-sm font-body font-medium text-foreground">{notification.title}</h3>
                          {notification.type && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {notificationTypeLabels[notification.type] || notification.type}
                            </Badge>
                          )}
                          {notification.priority && notification.priority !== "normal" && (
                            <span className={`text-[10px] px-1.5 py-0 rounded-full font-medium ${priority.color}`}>
                              {priority.label}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-body text-muted-foreground leading-relaxed">{notification.message}</p>
                        <p className="text-xs font-body text-muted-foreground/70 mt-1">
                          {formatDate(notification.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!notification.is_read && (
                          <div className="w-2 h-2 bg-primary rounded-full" title="غير مقروء"></div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {pagination && pagination.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                <p className="text-xs text-muted-foreground font-body">
                  صفحة {pagination.page} من {pagination.totalPages} — إجمالي {pagination.total} إشعار
                </p>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="p-1.5 rounded hover:bg-muted transition-colors disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-body text-foreground px-2">{page}</span>
                  <button
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    disabled={page >= pagination.totalPages}
                    className="p-1.5 rounded hover:bg-muted transition-colors disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-12 text-muted-foreground">
            <Bell className="w-8 h-8 mx-auto mb-4 opacity-50" />
            <p className="text-sm font-body">لا توجد إشعارات</p>
            {(typeFilter !== "all" || readFilter !== "all" || searchQuery) && (
              <button
                onClick={() => { setTypeFilter("all"); setReadFilter("all"); setSearchQuery(""); }}
                className="text-xs text-primary hover:underline mt-2"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
        )}
      </div>

      {/* Send Notification Dialog */}
      <Dialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="font-display text-right">إرسال إشعار جديد</DialogTitle>
            <DialogDescription className="text-right">
              أرسل إشعار push أو إشعار عام لجميع المستخدمين
            </DialogDescription>
          </DialogHeader>

          <Tabs value={sendMode} onValueChange={(v) => setSendMode(v as "push" | "broadcast")} className="mt-2">
            <TabsList className="w-full">
              <TabsTrigger value="push" className="flex-1 gap-1.5 text-xs">
                <Send className="w-3.5 h-3.5" />
                إشعار Push
              </TabsTrigger>
              <TabsTrigger value="broadcast" className="flex-1 gap-1.5 text-xs">
                <Radio className="w-3.5 h-3.5" />
                بث عام
              </TabsTrigger>
            </TabsList>

            <div className="space-y-4 mt-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5 text-right">
                  العنوان
                </label>
                <input
                  type="text"
                  value={sendTitle}
                  onChange={(e) => setSendTitle(e.target.value)}
                  placeholder="عنوان الإشعار"
                  className="w-full bg-background border border-input rounded-md px-3 py-2 text-sm font-body text-right placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/30"
                  maxLength={255}
                  dir="rtl"
                />
              </div>

              {/* Message */}
              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5 text-right">
                  الرسالة
                </label>
                <Textarea
                  value={sendMessage}
                  onChange={(e) => setSendMessage(e.target.value)}
                  placeholder="محتوى الإشعار"
                  className="text-right"
                  maxLength={1000}
                  dir="rtl"
                  rows={3}
                />
              </div>

              {/* Target - only for Push mode */}
              <TabsContent value="push" className="mt-0">
                <label className="block text-sm font-body font-medium text-foreground mb-1.5 text-right">
                  الجمهور المستهدف
                </label>
                <Select value={sendRole} onValueChange={setSendRole}>
                  <SelectTrigger className="w-full text-sm font-body">
                    <SelectValue placeholder="اختر الجمهور" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">جميع المستخدمين</SelectItem>
                    <SelectItem value="student">الطلاب فقط</SelectItem>
                    <SelectItem value="parent">أولياء الأمور فقط</SelectItem>
                    <SelectItem value="admin">المديرون فقط</SelectItem>
                  </SelectContent>
                </Select>
              </TabsContent>

              {/* Type */}
              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5 text-right">
                  نوع الإشعار
                </label>
                <Select value={sendType} onValueChange={setSendType}>
                  <SelectTrigger className="w-full text-sm font-body">
                    <SelectValue placeholder="نوع الإشعار" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(notificationTypeLabels).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Priority */}
              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5 text-right">
                  الأولوية
                </label>
                <Select value={sendPriority} onValueChange={setSendPriority}>
                  <SelectTrigger className="w-full text-sm font-body">
                    <SelectValue placeholder="الأولوية" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">منخفض</SelectItem>
                    <SelectItem value="normal">عادي</SelectItem>
                    <SelectItem value="high">مرتفع</SelectItem>
                    <SelectItem value="urgent">عاجل</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Tabs>

          <DialogFooter className="gap-2 sm:gap-0 mt-2">
            <button
              onClick={() => { setSendDialogOpen(false); resetSendForm(); }}
              className="px-4 py-2 rounded-md text-sm font-body border border-border hover:bg-muted transition-colors"
            >
              إلغاء
            </button>
            <button
              onClick={handleSendNotification}
              disabled={sendPush.isPending || broadcast.isPending || !sendTitle.trim() || !sendMessage.trim()}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-body font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {(sendPush.isPending || broadcast.isPending) ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              إرسال
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
