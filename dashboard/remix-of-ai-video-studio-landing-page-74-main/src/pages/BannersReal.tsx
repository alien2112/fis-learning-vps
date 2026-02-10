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
  student: "bg-blue-100 text-blue-800",
  parent: "bg-green-100 text-green-800",
  teacher: "bg-purple-100 text-purple-800",
  all: "bg-gray-100 text-gray-800",
};

interface BannerFormData {
  title: string;
  description: string;
  imageUrl: string;
  actionUrl: string;
  actionType: "none" | "url" | "screen" | "course";
  targetRole: "student" | "parent" | "teacher" | "all";
  isActive: boolean;
  displayOrder: number;
  startsAt: string;
  endsAt: string;
}

export default function BannersReal() {
  const { activeSection, sectionLabel } = useSection();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedBanner, setSelectedBanner] = useState<Banner | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<BannerFormData>({
    title: "",
    description: "",
    imageUrl: "",
    actionUrl: "",
    actionType: "url",
    targetRole: "all", // ✅ Use "all" for better visibility
    isActive: true,
    displayOrder: 0,
    startsAt: new Date().toISOString().slice(0, 16),
    endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
  });

  const itemsPerPage = 10;

  // Fetch banners from API
  useEffect(() => {
    fetchBanners();
  }, []);

  const fetchBanners = async () => {
    try {
      setLoading(true);
      const data = await bannerService.getBanners();
      setBanners(data);
      setError(null);
    } catch (err) {
      setError("Failed to fetch banners");
      console.error("Error fetching banners:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredBanners = banners.filter((banner) => {
    const matchesSearch = banner.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         banner.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === "all" || banner.target_role === selectedRole;
    const matchesStatus = selectedStatus === "all" || 
                         (selectedStatus === "active" && banner.is_active) ||
                         (selectedStatus === "inactive" && !banner.is_active);
    
    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalPages = Math.ceil(filteredBanners.length / itemsPerPage);
  const paginatedBanners = filteredBanners.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleToggleStatus = async (bannerId: string) => {
    try {
      const banner = banners.find(b => b.id === bannerId);
      if (banner) {
        const updatedBanner = await bannerService.updateBanner(bannerId, {
          is_active: !banner.is_active
        });
        setBanners(prev => prev.map(b => 
          b.id === bannerId ? updatedBanner : b
        ));
      }
    } catch (err) {
      setError("Failed to toggle banner status");
      console.error("Error toggling status:", err);
    }
  };

  const handleDelete = async (bannerId: string) => {
    if (confirm("هل أنت متأكد من حذف هذا البانر؟")) {
      try {
        await bannerService.deleteBanner(bannerId);
        setBanners(prev => prev.filter(banner => banner.id !== bannerId));
      } catch (err) {
        setError("Failed to delete banner");
        console.error("Error deleting banner:", err);
      }
    }
  };

  const handleEdit = (banner: Banner) => {
    setSelectedBanner(banner);
    setFormData({
      title: banner.title,
      description: banner.description,
      imageUrl: banner.image_url,
      actionUrl: banner.action_url,
      actionType: banner.action_type,
      targetRole: banner.target_role,
      isActive: banner.is_active,
      displayOrder: banner.display_order,
      startsAt: new Date(banner.starts_at).toISOString().slice(0, 16),
      endsAt: new Date(banner.ends_at).toISOString().slice(0, 16),
    });
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const bannerData: CreateBannerData = {
        title: formData.title,
        description: formData.description,
        image_url: formData.imageUrl, // ✅ Add the image URL
        action_url: formData.actionUrl,
        action_type: formData.actionType,
        target_role: formData.targetRole,
        is_active: formData.isActive,
        display_order: formData.displayOrder,
        starts_at: formData.startsAt ? new Date(formData.startsAt).toISOString() : undefined,
        ends_at: formData.endsAt ? new Date(formData.endsAt).toISOString() : undefined,
      };

      if (showEditModal && selectedBanner) {
        // Update existing banner
        const updatedBanner = await bannerService.updateBanner(selectedBanner.id, bannerData);
        setBanners(prev => prev.map(banner => 
          banner.id === selectedBanner.id ? updatedBanner : banner
        ));
      } else {
        // Create new banner
        const newBanner = await bannerService.createBanner(bannerData);
        setBanners(prev => [...prev, newBanner]);
      }

      // Reset form
      setFormData({
        title: "",
        description: "",
        imageUrl: "",
        actionUrl: "",
        actionType: "url",
        targetRole: "all", // ✅ Use "all" for better visibility
        isActive: true,
        displayOrder: 0,
        startsAt: new Date().toISOString().slice(0, 16),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
      });
      setShowAddModal(false);
      setShowEditModal(false);
      setSelectedBanner(null);
    } catch (err) {
      setError(showEditModal ? "Failed to update banner" : "Failed to create banner");
      console.error("Error submitting banner:", err);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const uploadResult = await bannerService.uploadBannerImage(file);
        setFormData(prev => ({ ...prev, imageUrl: uploadResult.url }));
      } catch (err) {
        setError("Failed to upload image");
        console.error("Error uploading image:", err);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-md p-4">
        <div className="flex">
          <div className="ml-3">
            <h3 className="text-sm font-medium text-red-800">Error</h3>
            <div className="mt-2 text-sm text-red-700">
              <p>{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="إدارة البانرات"
        description="إدارة وإضافة البانرات الظاهرة في التطبيق"
        icon={ImageIcon}
      />

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="بحث في البانرات..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-10 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">كل الأدوار</option>
            <option value="student">الطلاب</option>
            <option value="parent">أولياء الأمور</option>
            <option value="teacher">المعلمون</option>
            <option value="admin">المسؤولون</option>
          </select>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">كل الحالات</option>
            <option value="active">نشط</option>
            <option value="inactive">غير نشط</option>
          </select>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            إضافة بانر
          </button>
        </div>
      </div>

      {/* Banners Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  البانر
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  النوع
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الحالة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الترتيب
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedBanners.map((banner) => (
                <tr key={banner.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <img
                        src={banner.image_url}
                        alt={banner.title}
                        className="w-16 h-10 object-cover rounded-lg ml-4"
                      />
                      <div>
                        <div className="text-sm font-medium text-gray-900">{banner.title}</div>
                        <div className="text-sm text-gray-500">{banner.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col gap-1">
                      <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${targetRoleColors[banner.target_role as keyof typeof targetRoleColors]}`}>
                        {targetRoleLabels[banner.target_role as keyof typeof targetRoleLabels]}
                      </span>
                      <span className="text-xs text-gray-500">
                        {actionTypeLabels[banner.action_type as keyof typeof actionTypeLabels]}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <StatusBadge
                      status={banner.is_active ? "active" : "inactive"}
                      labels={{ active: "نشط", inactive: "غير نشط" }}
                    />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {banner.display_order}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleStatus(banner.id)}
                        className={`p-1 rounded-lg transition-colors ${
                          banner.is_active
                            ? "text-green-600 hover:text-green-800"
                            : "text-gray-400 hover:text-gray-600"
                        }`}
                      >
                        {banner.is_active ? (
                          <ToggleRight className="w-5 h-5" />
                        ) : (
                          <ToggleLeft className="w-5 h-5" />
                        )}
                      </button>
                      <button
                        onClick={() => handleEdit(banner)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(banner.id)}
                        className="text-red-600 hover:text-red-800"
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
          <div className="bg-gray-50 px-6 py-3 flex items-center justify-between border-t border-gray-200">
            <div className="flex-1 flex justify-between sm:hidden">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                السابق
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                التالي
              </button>
            </div>
            <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-gray-700">
                  عرض <span className="font-medium">{(currentPage - 1) * itemsPerPage + 1}</span> إلى{" "}
                  <span className="font-medium">
                    {Math.min(currentPage * itemsPerPage, filteredBanners.length)}
                  </span>{" "}
                  من <span className="font-medium">{filteredBanners.length}</span> بانر
                </p>
              </div>
              <div>
                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-lg bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                {showEditModal ? "تعديل البانر" : "إضافة بانر جديد"}
              </h3>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    العنوان
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    الوصف
                  </label>
                  <textarea
                    required
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    rows={3}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    صورة البانر
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  {formData.imageUrl && (
                    <img
                      src={formData.imageUrl}
                      alt="Preview"
                      className="mt-2 w-full h-32 object-cover rounded-lg"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    نوع الإجراء
                  </label>
                  <select
                    value={formData.actionType}
                    onChange={(e) => setFormData(prev => ({ ...prev, actionType: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="none">لا شيء</option>
                    <option value="url">رابط خارجي</option>
                    <option value="screen">صفحة داخلية</option>
                    <option value="course">دورة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    رابط الإجراء
                  </label>
                  <input
                    type="text"
                    value={formData.actionUrl}
                    onChange={(e) => setFormData(prev => ({ ...prev, actionUrl: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    الجمهور المستهدف
                  </label>
                  <select
                    value={formData.targetRole}
                    onChange={(e) => setFormData(prev => ({ ...prev, targetRole: e.target.value as any }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="all">الجميع</option>
                    <option value="student">الطلاب</option>
                    <option value="parent">أولياء الأمور</option>
                    <option value="teacher">المعلمون</option>
                    <option value="admin">المسؤولون</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    الترتيب
                  </label>
                  <input
                    type="number"
                    value={formData.displayOrder}
                    onChange={(e) => setFormData(prev => ({ ...prev, displayOrder: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={formData.isActive}
                    onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))}
                    className="ml-2"
                  />
                  <label htmlFor="isActive" className="text-sm font-medium text-gray-700">
                    نشط
                  </label>
                </div>
                <div className="flex gap-2 pt-4">
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    {showEditModal ? "تحديث" : "إضافة"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddModal(false);
                      setShowEditModal(false);
                      setSelectedBanner(null);
                    }}
                    className="flex-1 px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
