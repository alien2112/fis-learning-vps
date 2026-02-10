import { Bell, Search, User, GraduationCap, School, Building2, LogOut, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import { useSection } from "@/contexts/SectionContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function TopBar() {
  const { activeSection, setActiveSection } = useSection();
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-card border-b border-border px-6 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Right side - Logo */}
        <Link to="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold text-foreground leading-none">FIS Learning</h1>
            <p className="text-[11px] text-muted-foreground font-body">لوحة التحكم</p>
          </div>
        </Link>

        {/* Center - Section Switcher */}
        <div className="flex items-center bg-background border border-border rounded-xl p-1">
          <button
            onClick={() => setActiveSection("secondary")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-body font-medium transition-all duration-200 ${
              activeSection === "secondary"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <School className="w-4 h-4" />
            الثانوي العام
          </button>
          <button
            onClick={() => setActiveSection("university")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-body font-medium transition-all duration-200 ${
              activeSection === "university"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <Building2 className="w-4 h-4" />
            الجامعات
          </button>
        </div>

        {/* Left side - Actions */}
        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="بحث..."
                className="w-48 bg-background border border-border rounded-lg pr-10 pl-4 py-2 text-sm font-body placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all"
              />
            </div>
          </div>
          <button className="relative p-2 rounded-lg hover:bg-muted transition-colors">
            <Bell className="w-5 h-5 text-muted-foreground" />
            <span className="absolute top-1.5 left-1.5 w-2 h-2 bg-danger rounded-full" />
          </button>
          
          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex items-center gap-3 pr-3 border-r border-border cursor-pointer hover:bg-muted/50 rounded-lg px-2 py-1 transition-colors">
                <div className="text-left hidden sm:block">
                  <p className="text-sm font-medium font-body text-foreground">{user?.name || 'المسؤول'}</p>
                  <p className="text-xs text-muted-foreground font-body">{user?.role || 'مدير النظام'}</p>
                </div>
                <div className="w-9 h-9 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center">
                  <User className="w-4 h-4 text-primary" />
                </div>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2 py-1.5 text-sm">
                <p className="font-medium font-body text-foreground">{user?.name || 'المسؤول'}</p>
                <p className="text-xs text-muted-foreground font-body">{user?.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings" className="flex items-center gap-2 cursor-pointer">
                  <Settings className="w-4 h-4" />
                  <span className="font-body">الإعدادات</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem 
                onClick={logout}
                className="flex items-center gap-2 cursor-pointer text-danger focus:text-danger"
              >
                <LogOut className="w-4 h-4" />
                <span className="font-body">تسجيل الخروج</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
