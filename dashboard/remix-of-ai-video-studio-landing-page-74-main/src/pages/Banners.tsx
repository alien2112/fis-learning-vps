import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useSection } from "@/contexts/SectionContext";
import bannerService, { Banner, CreateBannerData } from "@/services/bannerService";
import {
  Image as ImageIcon,
  Search,
  Filter,
  Plus,
  Eye,
  Edit,
  Trash2,
  ToggleLeft,
  ToggleRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Calendar,
  Target,
  ArrowUpDown,
  MoreHorizontal,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";

// Mock banner data
const mockBanners = [
  {
    id: "1",
    title: "Welcome to FIS Learning",
    description: "Start your educational journey with us",
    imageUrl: "https://picsum.photos/seed/banner1/800/400.jpg",
    actionUrl: "/home",
    actionType: "screen" as const,
    targetRole: "all" as const,
    isActive: true,
    displayOrder: 1,
    startsAt: "2024-01-01T00:00:00Z",
    endsAt: "2024-12-31T23:59:59Z",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    id: "2",
    title: "New Courses Available",
    description: "Check out our latest courses and programs",
    imageUrl: "https://picsum.photos/seed/banner2/800/400.jpg",
    actionUrl: "/courses",
    actionType: "screen" as const,
    targetRole: "student" as const,
    isActive: true,
    displayOrder: 2,
    startsAt: "2024-01-01T00:00:00Z",
    endsAt: "2024-12-31T23:59:59Z",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    id: "3",
    title: "Parent Dashboard",
    description: "Monitor your child's progress",
    imageUrl: "https://picsum.photos/seed/banner3/800/400.jpg",
    actionUrl: "/parent/dashboard",
    actionType: "screen" as const,
    targetRole: "parent" as const,
    isActive: false,
    displayOrder: 3,
    startsAt: "2024-01-01T00:00:00Z",
    endsAt: "2024-12-31T23:59:59Z",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
];

const actionTypeLabels = {
  none: "لا شيء",
  url: "رابط خارجي",
  screen: "صفحة داخلية",
  course: "دورة",
};

const targetRoleLabels = {
  student: "طالب",
  parent: "ولي أمر",
  teacher: "معلم",
  all: "الجميع",
};

const targetRoleColors = {
  student: "text-blue-600 bg-blue-50",
  parent: "text-green-600 bg-green-50",
  teacher: "text-purple-600 bg-purple-50",
  all: "text-gray-600 bg-gray-50",
};

interface BannerFormData {
  title: string;
  description: string;
  imageUrl: string;
  actionUrl: string;
  actionType: "url" | "screen" | "external";
  targetRole: "student" | "parent" | "teacher" | "all";
  isActive: boolean;
  displayOrder: number;
  startsAt: string;
  endsAt: string;
}

export default function Banners() {
  const { activeSection, sectionLabel } = useSection();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedBanner, setSelectedBanner] = useState<typeof mockBanners[0] | null>(null);
  const [banners, setBanners] = useState(mockBanners);
  const [formData, setFormData] = useState<BannerFormData>({
    title: "",
    description: "",
    imageUrl: "",
    actionUrl: "",
    actionType: "url",
    targetRole: "student",
    isActive: true,
    displayOrder: 0,
    startsAt: new Date().toISOString().slice(0, 16),
    endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
  });

  const itemsPerPage = 10;

  const filteredBanners = banners.filter((banner) => {
    const matchesSearch = banner.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         banner.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === "all" || banner.targetRole === selectedRole;
    const matchesStatus = selectedStatus === "all" || 
                         (selectedStatus === "active" && banner.isActive) ||
                         (selectedStatus === "inactive" && !banner.isActive);
    
    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalPages = Math.ceil(filteredBanners.length / itemsPerPage);
  const paginatedBanners = filteredBanners.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleToggleStatus = async (bannerId: string) => {
    setBanners(prev => prev.map(banner => 
      banner.id === bannerId 
        ? { ...banner, isActive: !banner.isActive, updatedAt: new Date().toISOString() }
        : banner
    ));
  };

  const handleDelete = async (bannerId: string) => {
    if (confirm("هل أنت متأكد من حذف هذا البانر؟")) {
      setBanners(prev => prev.filter(banner => banner.id !== bannerId));
    }
  };

  const handleEdit = (banner: typeof mockBanners[0]) => {
    setSelectedBanner(banner);
    setFormData({
      title: banner.title,
      description: banner.description,
      imageUrl: banner.imageUrl,
      actionUrl: banner.actionUrl,
      actionType: banner.actionType,
      targetRole: banner.targetRole,
      isActive: banner.isActive,
      displayOrder: banner.displayOrder,
      startsAt: new Date(banner.startsAt).toISOString().slice(0, 16),
      endsAt: new Date(banner.endsAt).toISOString().slice(0, 16),
    });
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (showEditModal && selectedBanner) {
      // Update existing banner
      setBanners(prev => prev.map(banner => 
        banner.id === selectedBanner.id 
          ? { 
              ...banner, 
              ...formData, 
              updatedAt: new Date().toISOString() 
            }
          : banner
      ));
    } else {
      // Create new banner
      const newBanner = {
        id: Date.now().toString(),
        ...formData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setBanners(prev => [...prev, newBanner]);
    }
    
    // Reset form and close modal
    setFormData({
      title: "",
      description: "",
      imageUrl: "",
      actionUrl: "",
      actionType: "url",
      targetRole: "student",
      isActive: true,
      displayOrder: 0,
      startsAt: new Date().toISOString().slice(0, 16),
      endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    });
    setShowAddModal(false);
    setShowEditModal(false);
    setSelectedBanner(null);
  };

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      imageUrl: "",
      actionUrl: "",
      actionType: "url",
      targetRole: "student",
      isActive: true,
      displayOrder: 0,
      startsAt: new Date().toISOString().slice(0, 16),
      endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="إدارة البانرات"
        subtitle="إدارة وإضافة وتعديل بانرات التطبيق"
        icon={ImageIcon}
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">إجمالي البانرات</p>
              <p className="text-2xl font-bold text-foreground">{banners.length}</p>
            </div>
            <ImageIcon className="w-8 h-8 text-primary/20" />
          </div>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">نشط</p>
              <p className="text-2xl font-bold text-green-600">{banners.filter(b => b.isActive).length}</p>
            </div>
            <ToggleRight className="w-8 h-8 text-green-600/20" />
          </div>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">غير نشط</p>
              <p className="text-2xl font-bold text-gray-600">{banners.filter(b => !b.isActive).length}</p>
            </div>
            <ToggleLeft className="w-8 h-8 text-gray-600/20" />
          </div>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">للطلاب</p>
              <p className="text-2xl font-bold text-blue-600">{banners.filter(b => b.targetRole === "student").length}</p>
            </div>
            <Target className="w-8 h-8 text-blue-600/20" />
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white rounded-lg border border-border p-4">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="البحث عن بانر..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-10 pl-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">كل الأدوار</option>
              <option value="student">طلاب</option>
              <option value="parent">أولياء الأمور</option>
              <option value="teacher">معلمين</option>
            </select>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
            </select>
            <button
              onClick={() => {
                resetForm();
                setShowAddModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              إضافة بانر
            </button>
          </div>
        </div>
      </div>

      {/* Banners Table */}
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="text-right p-4 font-medium text-muted-foreground">الصورة</th>
                <th className="text-right p-4 font-medium text-muted-foreground">العنوان</th>
                <th className="text-right p-4 font-medium text-muted-foreground">الوصف</th>
                <th className="text-right p-4 font-medium text-muted-foreground">نوع الإجراء</th>
                <th className="text-right p-4 font-medium text-muted-foreground">الجمهور المستهدف</th>
                <th className="text-right p-4 font-medium text-muted-foreground">الحالة</th>
                <th className="text-right p-4 font-medium text-muted-foreground">الترتيب</th>
                <th className="text-right p-4 font-medium text-muted-foreground">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {paginatedBanners.map((banner) => (
                <tr key={banner.id} className="border-b border-border hover:bg-gray-50">
                  <td className="p-4">
                    <img
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="w-16 h-12 object-cover rounded"
                    />
                  </td>
                  <td className="p-4">
                    <div className="font-medium">{banner.title}</div>
                  </td>
                  <td className="p-4">
                    <div className="text-sm text-muted-foreground truncate max-w-xs">
                      {banner.description}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">{actionTypeLabels[banner.actionType]}</span>
                      {banner.actionUrl && (
                        <ExternalLink className="w-3 h-3 text-muted-foreground" />
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${targetRoleColors[banner.targetRole]}`}>
                      {targetRoleLabels[banner.targetRole]}
                    </span>
                  </td>
                  <td className="p-4">
                    <button
                      onClick={() => handleToggleStatus(banner.id)}
                      className="flex items-center gap-2"
                    >
                      {banner.isActive ? (
                        <ToggleRight className="w-5 h-5 text-green-600" />
                      ) : (
                        <ToggleLeft className="w-5 h-5 text-gray-400" />
                      )}
                      <span className={`text-sm ${banner.isActive ? 'text-green-600' : 'text-gray-400'}`}>
                        {banner.isActive ? 'نشط' : 'غير نشط'}
                      </span>
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">{banner.displayOrder}</span>
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(banner)}
                        className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(banner.id)}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-border">
            <div className="text-sm text-muted-foreground">
              عرض {((currentPage - 1) * itemsPerPage) + 1} إلى {Math.min(currentPage * itemsPerPage, filteredBanners.length)} من {filteredBanners.length}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-sm">
                {currentPage} من {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto m-4">
            <div className="p-6 border-b border-border">
              <h2 className="text-xl font-bold">
                {showEditModal ? "تعديل البانر" : "إضافة بانر جديد"}
              </h2>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">العنوان *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">الوصف</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">رابط الصورة *</label>
                <input
                  type="url"
                  required
                  value={formData.imageUrl}
                  onChange={(e) => setFormData(prev => ({ ...prev, imageUrl: e.target.value }))}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {formData.imageUrl && (
                  <img
                    src={formData.imageUrl}
                    alt="Preview"
                    className="mt-2 w-full h-32 object-cover rounded"
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">رابط الإجراء</label>
                <input
                  type="text"
                  value={formData.actionUrl}
                  onChange={(e) => setFormData(prev => ({ ...prev, actionUrl: e.target.value }))}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">نوع الإجراء</label>
                  <select
                    value={formData.actionType}
                    onChange={(e) => setFormData(prev => ({ ...prev, actionType: e.target.value as any }))}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="url">رابط خارجي</option>
                    <option value="screen">صفحة داخلية</option>
                    <option value="external">تطبيق خارجي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">الجمهور المستهدف</label>
                  <select
                    value={formData.targetRole}
                    onChange={(e) => setFormData(prev => ({ ...prev, targetRole: e.target.value as any }))}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="student">طالب</option>
                    <option value="parent">ولي أمر</option>
                    <option value="teacher">معلم</option>
                    <option value="all">الجميع</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">الترتيب</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.displayOrder}
                    onChange={(e) => setFormData(prev => ({ ...prev, displayOrder: parseInt(e.target.value) || 0 }))}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={formData.isActive}
                    onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))}
                    className="mr-2"
                  />
                  <label htmlFor="isActive" className="text-sm font-medium">نشط</label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">تاريخ البدء</label>
                  <input
                    type="datetime-local"
                    value={formData.startsAt}
                    onChange={(e) => setFormData(prev => ({ ...prev, startsAt: e.target.value }))}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">تاريخ الانتهاء</label>
                  <input
                    type="datetime-local"
                    value={formData.endsAt}
                    onChange={(e) => setFormData(prev => ({ ...prev, endsAt: e.target.value }))}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                    resetForm();
                    setSelectedBanner(null);
                  }}
                  className="px-4 py-2 border border-border rounded-lg hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  {showEditModal ? "تحديث" : "إضافة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
