interface StatusBadgeProps {
  status: "operational" | "degraded" | "down" | "active" | "inactive" | "suspended" | "critical" | "high" | "medium" | "low" | "draft" | "pending" | "approved" | "published" | "archived";
  size?: "sm" | "md";
}

const statusConfig: Record<string, { label: string; className: string }> = {
  operational: { label: "تشغيلي", className: "bg-success/10 text-success border-success/20" },
  degraded: { label: "متدهور", className: "bg-warning/10 text-warning border-warning/20" },
  down: { label: "متوقف", className: "bg-danger/10 text-danger border-danger/20" },
  active: { label: "نشط", className: "bg-success/10 text-success border-success/20" },
  inactive: { label: "غير نشط", className: "bg-muted text-muted-foreground border-border" },
  suspended: { label: "موقوف", className: "bg-danger/10 text-danger border-danger/20" },
  critical: { label: "حرج", className: "bg-danger/10 text-danger border-danger/20" },
  high: { label: "عالي", className: "bg-warning/10 text-warning border-warning/20" },
  medium: { label: "متوسط", className: "bg-info/10 text-info border-info/20" },
  low: { label: "منخفض", className: "bg-muted text-muted-foreground border-border" },
  draft: { label: "مسودة", className: "bg-muted text-muted-foreground border-border" },
  pending: { label: "قيد المراجعة", className: "bg-warning/10 text-warning border-warning/20" },
  approved: { label: "معتمد", className: "bg-success/10 text-success border-success/20" },
  published: { label: "منشور", className: "bg-primary/10 text-primary border-primary/20" },
  archived: { label: "مؤرشف", className: "bg-muted text-muted-foreground border-border" },
};

export function StatusBadge({ status, size = "sm" }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.inactive;
  
  return (
    <span
      className={`inline-flex items-center rounded-md border font-body font-medium ${config.className} ${
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ml-1.5 ${
        status === "operational" || status === "active" || status === "approved" || status === "published" ? "bg-success" :
        status === "degraded" || status === "high" || status === "pending" ? "bg-warning" :
        status === "down" || status === "critical" || status === "suspended" ? "bg-danger" :
        "bg-muted-foreground"
      }`} />
      {config.label}
    </span>
  );
}
