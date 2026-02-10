import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  variant?: "default" | "emerald" | "navy" | "gold" | "danger";
  children?: ReactNode;
}

const variantStyles = {
  default: "bg-card border-border",
  emerald: "bg-card border-r-4 border-r-success border-border",
  navy: "bg-card border-r-4 border-r-primary border-border",
  gold: "bg-card border-r-4 border-r-warning border-border",
  danger: "bg-card border-r-4 border-r-danger border-border",
};

const iconVariantStyles = {
  default: "bg-muted text-muted-foreground",
  emerald: "bg-success/10 text-success",
  navy: "bg-primary/10 text-primary",
  gold: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
};

export function KPICard({ title, value, subtitle, icon: Icon, trend, variant = "default", children }: KPICardProps) {
  return (
    <div className={`rounded-xl border p-4 card-shadow hover:card-shadow-hover transition-all duration-200 ${variantStyles[variant]}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-xs font-body text-muted-foreground mb-1">{title}</p>
          <p className="text-xl font-display font-bold text-foreground">{value}</p>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground mt-0.5 font-body">{subtitle}</p>
          )}
          {trend && (
            <div className="flex items-center gap-1 mt-1.5">
              <span className={`text-xs font-medium ${trend.value >= 0 ? 'text-success' : 'text-danger'}`}>
                {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}%
              </span>
              <span className="text-[11px] text-muted-foreground">{trend.label}</span>
            </div>
          )}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconVariantStyles[variant]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {children}
    </div>
  );
}
