import { useState, useEffect } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { useSettings } from "@/hooks/useKPI";
import { apiService } from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import { Settings as SettingsIcon, Globe, Bell, Shield, Palette, Users, Database, Save, Loader2 } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";

type SettingsTab = 'platform' | 'ai' | 'security' | 'notifications' | 'storage';

const tabs: { key: SettingsTab; icon: any; label: string }[] = [
  { key: 'platform', icon: Globe, label: "إعدادات عامة" },
  { key: 'notifications', icon: Bell, label: "إعدادات الإشعارات" },
  { key: 'security', icon: Shield, label: "إعدادات الأمان" },
  { key: 'ai', icon: Palette, label: "إعدادات الذكاء الاصطناعي" },
  { key: 'storage', icon: Database, label: "التخزين" },
];

export default function Settings() {
  const { data: settingsData, isLoading } = useSettings();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>('platform');
  const [localSettings, setLocalSettings] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settingsData?.data) {
      setLocalSettings(settingsData.data);
    }
  }, [settingsData]);

  const updateField = (category: string, field: string, value: any) => {
    setLocalSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: value,
      }
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiService.updateSettings(activeTab, localSettings[activeTab]);
      toast({ title: "تم الحفظ", description: "تم حفظ الإعدادات بنجاح" });
    } catch (error) {
      toast({ title: "خطأ", description: "فشل في حفظ الإعدادات", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const settings = localSettings;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="الإعدادات" subtitle="تخصيص إعدادات المنصة والتفضيلات" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Settings Nav */}
        <div className="bg-card rounded-lg border border-border p-4 card-shadow h-fit">
          <nav className="space-y-1">
            {tabs.map((item) => (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-body transition-colors ${
                  activeTab === item.key
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Settings Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Platform Settings */}
          {activeTab === 'platform' && (
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <h3 className="text-lg font-display font-bold text-foreground mb-4">إعدادات عامة</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">اسم المنصة</label>
                  <input
                    type="text"
                    value={settings.platform?.name || ''}
                    onChange={(e) => updateField('platform', 'name', e.target.value)}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">وضع الصيانة</label>
                  <Toggle
                    defaultPressed={settings.platform?.maintenance || false}
                    onPressedChange={(v) => updateField('platform', 'maintenance', v)}
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">التسجيل مفتوح</label>
                  <Toggle
                    defaultPressed={settings.platform?.registration !== false}
                    onPressedChange={(v) => updateField('platform', 'registration', v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* AI Settings */}
          {activeTab === 'ai' && (
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <h3 className="text-lg font-display font-bold text-foreground mb-4">إعدادات الذكاء الاصطناعي</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">تفعيل الذكاء الاصطناعي</label>
                  <Toggle
                    defaultPressed={settings.ai?.enabled !== false}
                    onPressedChange={(v) => updateField('ai', 'enabled', v)}
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">الحد الأقصى للتوكنات</label>
                  <input
                    type="number"
                    value={settings.ai?.maxTokens || 4000}
                    onChange={(e) => updateField('ai', 'maxTokens', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">حد الاستخدام لكل مستخدم (يومي)</label>
                  <input
                    type="number"
                    value={settings.ai?.rateLimitPerUser || 100}
                    onChange={(e) => updateField('ai', 'rateLimitPerUser', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">حد التكلفة لكل مستخدم ($)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={settings.ai?.costLimitPerUser || 10}
                    onChange={(e) => updateField('ai', 'costLimitPerUser', parseFloat(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Security Settings */}
          {activeTab === 'security' && (
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <h3 className="text-lg font-display font-bold text-foreground mb-4">إعدادات الأمان</h3>
              <div className="space-y-4">
                {[
                  { key: 'require2FA', label: "المصادقة الثنائية (2FA)", description: "مطلوبة لجميع حسابات المديرين" },
                ].map((setting) => (
                  <div key={setting.key} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div>
                      <p className="text-sm font-body font-medium text-foreground">{setting.label}</p>
                      <p className="text-xs font-body text-muted-foreground">{setting.description}</p>
                    </div>
                    <Toggle
                      defaultPressed={settings.security?.[setting.key] || false}
                      onPressedChange={(v) => updateField('security', setting.key, v)}
                    />
                  </div>
                ))}
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">مهلة الجلسة (ساعات)</label>
                  <input
                    type="number"
                    value={settings.security?.sessionTimeout || 24}
                    onChange={(e) => updateField('security', 'sessionTimeout', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">الحد الأقصى لمحاولات تسجيل الدخول</label>
                  <input
                    type="number"
                    value={settings.security?.maxLoginAttempts || 5}
                    onChange={(e) => updateField('security', 'maxLoginAttempts', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">فترة احتفاظ السجلات (أيام)</label>
                  <input
                    type="number"
                    value={settings.security?.logRetention || 90}
                    onChange={(e) => updateField('security', 'logRetention', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Notification Settings */}
          {activeTab === 'notifications' && (
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <h3 className="text-lg font-display font-bold text-foreground mb-4">إعدادات الإشعارات</h3>
              <div className="space-y-4">
                {[
                  { key: 'emailEnabled', label: "إشعارات البريد الإلكتروني" },
                  { key: 'pushEnabled', label: "إشعارات الدفع" },
                  { key: 'smsEnabled', label: "إشعارات الرسائل النصية" },
                ].map((setting) => (
                  <div key={setting.key} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <p className="text-sm font-body font-medium text-foreground">{setting.label}</p>
                    <Toggle
                      defaultPressed={settings.notifications?.[setting.key] || false}
                      onPressedChange={(v) => updateField('notifications', setting.key, v)}
                    />
                  </div>
                ))}
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">تكرار الملخص</label>
                  <select
                    value={settings.notifications?.digestFrequency || 'daily'}
                    onChange={(e) => updateField('notifications', 'digestFrequency', e.target.value)}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  >
                    <option value="realtime">فوري</option>
                    <option value="daily">يومي</option>
                    <option value="weekly">أسبوعي</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Storage Settings */}
          {activeTab === 'storage' && (
            <div className="bg-card rounded-lg border border-border p-5 card-shadow">
              <h3 className="text-lg font-display font-bold text-foreground mb-4">إعدادات التخزين</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">الحد الأقصى لحجم الملف (MB)</label>
                  <input
                    type="number"
                    value={settings.storage?.maxFileSize || 10}
                    onChange={(e) => updateField('storage', 'maxFileSize', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
                <div>
                  <label className="text-sm font-body font-medium text-foreground block mb-1.5">فترة الاحتفاظ (أيام)</label>
                  <input
                    type="number"
                    value={settings.storage?.retentionDays || 365}
                    onChange={(e) => updateField('storage', 'retentionDays', parseInt(e.target.value))}
                    className="w-full bg-muted/50 border border-border rounded-lg px-4 py-2 text-sm font-body focus:outline-none focus:ring-2 focus:ring-ring/30"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Save */}
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-lg text-sm font-body font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              حفظ الإعدادات
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleSwitch({ defaultPressed, onChange }: { defaultPressed: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!defaultPressed)}
      className={`w-10 h-6 rounded-full flex items-center px-0.5 cursor-pointer transition-colors ${defaultPressed ? 'bg-primary justify-end' : 'bg-border justify-start'}`}
    >
      <div className="w-5 h-5 rounded-full bg-card shadow" />
    </button>
  );
}
