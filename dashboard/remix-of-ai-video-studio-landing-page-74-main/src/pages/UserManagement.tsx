import { useState } from "react";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { Search, Filter, MoreVertical, UserPlus, Download, Users, Eye, Ban, Trash2 } from "lucide-react";

const users = [
  { id: 1, name: "محمد أحمد", email: "m.ahmed@school.edu", role: "طالب", status: "active" as const, lastActive: "منذ 5 دقائق", organization: "مدرسة الفيصل" },
  { id: 2, name: "فاطمة الزهراء", email: "f.zahra@school.edu", role: "معلم", status: "active" as const, lastActive: "منذ ساعة", organization: "مدرسة الفيصل" },
  { id: 3, name: "خالد بن سعد", email: "k.saad@parent.edu", role: "ولي أمر", status: "active" as const, lastActive: "منذ 3 ساعات", organization: "مدرسة النور" },
  { id: 4, name: "نورة العلي", email: "n.ali@school.edu", role: "طالب", status: "suspended" as const, lastActive: "منذ يومين", organization: "مدرسة الفيصل" },
  { id: 5, name: "عبدالله المنصور", email: "a.mansour@admin.edu", role: "مدير", status: "active" as const, lastActive: "الآن", organization: "إدارة المنصة" },
  { id: 6, name: "سارة الحربي", email: "s.harbi@school.edu", role: "طالب", status: "inactive" as const, lastActive: "منذ أسبوع", organization: "مدرسة النور" },
  { id: 7, name: "يوسف القحطاني", email: "y.qahtani@school.edu", role: "معلم", status: "active" as const, lastActive: "منذ 30 دقيقة", organization: "مدرسة السلام" },
  { id: 8, name: "لمى الشريف", email: "l.sharif@parent.edu", role: "ولي أمر", status: "active" as const, lastActive: "منذ ساعتين", organization: "مدرسة السلام" },
];

const roleFilters = ["الكل", "طالب", "معلم", "ولي أمر", "مدير"];

export default function UserManagement() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState("الكل");
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);

  const filteredUsers = users.filter((user) => {
    const matchesSearch = user.name.includes(searchQuery) || user.email.includes(searchQuery);
    const matchesRole = selectedRole === "الكل" || user.role === selectedRole;
    return matchesSearch && matchesRole;
  });

  const toggleUserSelection = (id: number) => {
    setSelectedUsers((prev) =>
      prev.includes(id) ? prev.filter((uid) => uid !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader title="إدارة المستخدمين" subtitle="إدارة حسابات المستخدمين والأدوار والصلاحيات">
        <button className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-body font-medium hover:bg-primary/90 transition-colors">
          <UserPlus className="w-4 h-4" />
          إضافة مستخدم
        </button>
      </SectionHeader>

      {/* Filters Bar */}
      <div className="bg-card rounded-lg border border-border p-4 card-shadow">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="بحث بالاسم أو البريد..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-muted/50 border border-border rounded-lg pr-10 pl-4 py-2 text-sm font-body placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
          </div>
          <div className="flex items-center gap-2">
            {roleFilters.map((role) => (
              <button
                key={role}
                onClick={() => setSelectedRole(role)}
                className={`px-3 py-1.5 rounded-md text-xs font-body font-medium transition-colors ${
                  selectedRole === role
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-body text-muted-foreground border border-border hover:bg-muted transition-colors">
            <Filter className="w-3.5 h-3.5" />
            فلترة متقدمة
          </button>
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-body text-muted-foreground border border-border hover:bg-muted transition-colors">
            <Download className="w-3.5 h-3.5" />
            تصدير
          </button>
        </div>
      </div>

      {/* Bulk Actions */}
      {selectedUsers.length > 0 && (
        <div className="bg-navy/5 border border-navy/20 rounded-lg p-3 flex items-center justify-between">
          <span className="text-sm font-body text-navy">تم تحديد {selectedUsers.length} مستخدم</span>
          <div className="flex items-center gap-2">
            <button className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-body bg-warning/10 text-warning hover:bg-warning/20 transition-colors">
              <Ban className="w-3.5 h-3.5" />
              إيقاف
            </button>
            <button className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-body bg-danger/10 text-danger hover:bg-danger/20 transition-colors">
              <Trash2 className="w-3.5 h-3.5" />
              حذف
            </button>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-card rounded-lg border border-border card-shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground w-10">
                  <input
                    type="checkbox"
                    className="rounded border-border"
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedUsers(filteredUsers.map((u) => u.id));
                      } else {
                        setSelectedUsers([]);
                      }
                    }}
                  />
                </th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">المستخدم</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الدور</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">المؤسسة</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">الحالة</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground">آخر نشاط</th>
                <th className="text-right p-3 text-xs font-body font-medium text-muted-foreground w-10"></th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr key={user.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedUsers.includes(user.id)}
                      onChange={() => toggleUserSelection(user.id)}
                      className="rounded border-border"
                    />
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-body font-medium text-foreground">{user.name}</p>
                        <p className="text-xs text-muted-foreground font-body">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="text-sm font-body text-foreground">{user.role}</span>
                  </td>
                  <td className="p-3">
                    <span className="text-sm font-body text-muted-foreground">{user.organization}</span>
                  </td>
                  <td className="p-3">
                    <StatusBadge status={user.status} />
                  </td>
                  <td className="p-3">
                    <span className="text-xs font-body text-muted-foreground">{user.lastActive}</span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1">
                      <button className="p-1.5 rounded hover:bg-muted transition-colors">
                        <Eye className="w-4 h-4 text-muted-foreground" />
                      </button>
                      <button className="p-1.5 rounded hover:bg-muted transition-colors">
                        <MoreVertical className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        <div className="flex items-center justify-between p-3 border-t border-border bg-muted/20">
          <span className="text-xs font-body text-muted-foreground">عرض {filteredUsers.length} من {users.length} مستخدم</span>
          <div className="flex items-center gap-1">
            <button className="px-3 py-1 rounded text-xs font-body text-muted-foreground hover:bg-muted transition-colors">السابق</button>
            <button className="px-3 py-1 rounded text-xs font-body bg-primary text-primary-foreground">1</button>
            <button className="px-3 py-1 rounded text-xs font-body text-muted-foreground hover:bg-muted transition-colors">2</button>
            <button className="px-3 py-1 rounded text-xs font-body text-muted-foreground hover:bg-muted transition-colors">3</button>
            <button className="px-3 py-1 rounded text-xs font-body text-muted-foreground hover:bg-muted transition-colors">التالي</button>
          </div>
        </div>
      </div>
    </div>
  );
}
