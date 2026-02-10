import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { SectionProvider } from "./contexts/SectionContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DashboardLayout } from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import Users from "./pages/Users";
import LearningAnalytics from "./pages/LearningAnalytics";
import AIGovernance from "./pages/AIGovernance";
import ContentManagement from "./pages/ContentManagement";
import SafetyModeration from "./pages/SafetyModeration";
import Notifications from "./pages/Notifications";
import Reports from "./pages/Reports";
import SystemHealth from "./pages/SystemHealth";
import Compliance from "./pages/Compliance";
import Settings from "./pages/Settings";
import BannersReal from "./pages/BannersReal";
import NotFound from "./pages/NotFound";
import { AlertCircle } from "lucide-react";

const queryClient = new QueryClient();

// Error Boundary
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="bg-card rounded-lg border border-border p-8 card-shadow max-w-md w-full text-center">
            <AlertCircle className="w-12 h-12 text-danger mx-auto mb-4" />
            <h2 className="text-lg font-display font-bold text-foreground mb-2">حدث خطأ غير متوقع</h2>
            <p className="text-sm font-body text-muted-foreground mb-4">
              {this.state.error?.message || "حدث خطأ أثناء تحميل الصفحة"}
            </p>
            <button
              onClick={() => { this.setState({ hasError: false, error: null }); window.location.href = '/'; }}
              className="bg-primary text-primary-foreground px-6 py-2 rounded-lg text-sm font-body font-medium hover:bg-primary/90 transition-colors"
            >
              العودة للرئيسية
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Protected Route Component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <SectionProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <ErrorBoundary>
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<Login />} />
                
                {/* Protected Routes */}
                <Route
                  element={
                    <ProtectedRoute>
                      <DashboardLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/users" element={<Users />} />
                  <Route path="/analytics" element={<LearningAnalytics />} />
                  <Route path="/ai-governance" element={<AIGovernance />} />
                  <Route path="/content" element={<ContentManagement />} />
                  <Route path="/banners" element={<BannersReal />} />
                  <Route path="/safety" element={<SafetyModeration />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/system-health" element={<SystemHealth />} />
                  <Route path="/compliance" element={<Compliance />} />
                  <Route path="/settings" element={<Settings />} />
                </Route>
                
                {/* Fallback */}
                <Route path="*" element={<NotFound />} />
              </Routes>
              </ErrorBoundary>
            </BrowserRouter>
          </SectionProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
