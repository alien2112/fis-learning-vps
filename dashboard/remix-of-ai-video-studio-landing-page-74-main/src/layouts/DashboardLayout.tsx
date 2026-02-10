import { Outlet, useLocation, Link } from "react-router-dom";
import { TopBar } from "@/components/dashboard/TopBar";
import { Home } from "lucide-react";

export function DashboardLayout() {
  const location = useLocation();
  const isHome = location.pathname === "/";

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <TopBar />
      {/* Breadcrumb */}
      {!isHome && (
        <div className="px-6 pt-4">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-body text-primary hover:text-primary/80 transition-colors">
            <Home className="w-4 h-4" />
            <span>العودة للرئيسية</span>
          </Link>
        </div>
      )}
      <main className="p-6 max-w-7xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
