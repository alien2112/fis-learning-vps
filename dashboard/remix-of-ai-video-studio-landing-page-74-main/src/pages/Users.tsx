import React, { useState, useEffect, useCallback } from 'react';
import { useUsers } from '@/hooks/useKPI';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { StatusBadge } from '@/components/dashboard/StatusBadge';
import {
  Search,
  Filter,
  Plus,
  Eye,
  Edit,
  Ban,
  RotateCcw,
  Trash2,
  Loader2,
  Users,
  Mail,
  Calendar,
} from 'lucide-react';
import { User } from '@/services/api';

export default function UsersPage() {
  const { hasPermission } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  // Debounce search term to prevent excessive API calls
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(1); // Reset to first page when searching
    }, 500); // 500ms delay

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch users with filters
  const { data: usersData, isLoading, error, refetch } = useUsers({
    page,
    limit: 20,
    role: roleFilter !== 'all' ? roleFilter : undefined,
    search: debouncedSearchTerm || undefined,
  });

  const users = usersData?.data?.users || [];
  const pagination = usersData?.data?.pagination;

  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  const handleRoleFilter = (value: string) => {
    setRoleFilter(value);
    setPage(1); // Reset to first page when filtering
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-emerald-100 text-emerald-800">نشط</Badge>;
      case 'suspended':
        return <Badge className="bg-amber-100 text-amber-800">موقوف</Badge>;
      case 'deleted':
        return <Badge className="bg-rose-100 text-rose-800">محذوف</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800">{status}</Badge>;
    }
  };

  // Action handlers
  const handleViewUser = (user: User) => {
    console.log('View user:', user);
    // TODO: Open user details modal
  };

  const handleEditUser = (user: User) => {
    console.log('Edit user:', user);
    // TODO: Open edit user modal
  };

  const handleSuspendUser = (user: User) => {
    console.log('Suspend user:', user);
    // TODO: Implement suspend user API call
  };

  const handleReactivateUser = (user: User) => {
    console.log('Reactivate user:', user);
    // TODO: Implement reactivate user API call
  };

  const handleDeleteUser = (user: User) => {
    console.log('Delete user:', user);
    // TODO: Implement delete user API call with confirmation
  };

  const getRoleBadge = (role: string) => {
    const colors = {
      admin: 'bg-red-100 text-red-800',
      teacher: 'bg-blue-100 text-blue-800',
      parent: 'bg-green-100 text-green-800',
      student: 'bg-yellow-100 text-yellow-800',
    };
    
    return (
      <Badge className={`${colors[role as keyof typeof colors] || 'bg-gray-100 text-gray-800'} font-body text-xs`}>
        {role}
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">المستخدمون</h1>
          <p className="text-sm text-muted-foreground font-body mt-1">
            إدارة حسابات المستخدمين والأدوار والصلاحيات
          </p>
        </div>
        {hasPermission('users.create') && (
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="font-body">
                <Plus className="w-4 h-4 ml-2" />
                إضافة مستخدم
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>إضافة مستخدم جديد</DialogTitle>
                <DialogDescription>
                  سيتم إرسال دعوة عبر البريد الإلكتروني للمستخدم الجديد
                </DialogDescription>
              </DialogHeader>
              {/* Create user form will go here */}
              <div className="py-4">
                <p className="text-sm text-muted-foreground">نموذج إنشاء المستخدم قيد التطوير...</p>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="card-shadow">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground font-body">إجمالي المستخدمين</p>
                <p className="text-2xl font-bold text-foreground font-display">
                  {pagination?.total?.toLocaleString() || '0'}
                </p>
              </div>
              <Users className="w-8 h-8 text-tile-blue" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="card-shadow">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground font-body">نشطون</p>
                <p className="text-2xl font-bold text-foreground font-display">
                  {users.filter(u => u.status === 'active').length}
                </p>
              </div>
              <div className="w-8 h-8 bg-emerald-100 rounded-full flex items-center justify-center">
                <div className="w-4 h-4 bg-emerald-500 rounded-full" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="card-shadow">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground font-body">موقوفون</p>
                <p className="text-2xl font-bold text-foreground font-display">
                  {users.filter(u => u.status === 'suspended').length}
                </p>
              </div>
              <Ban className="w-8 h-8 text-tile-rose" />
            </div>
          </CardContent>
        </Card>

        <Card className="card-shadow">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground font-body">مسؤولون</p>
                <p className="text-2xl font-bold text-foreground font-display">
                  {users.filter(u => u.role === 'admin').length}
                </p>
              </div>
              <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center">
                <div className="w-4 h-4 bg-slate-500 rounded-full" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="card-shadow">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="البحث بالاسم، البريد الإلكتروني، أو اسم المستخدم..."
                  value={searchTerm}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pr-10 font-body"
                />
              </div>
            </div>
            <Select value={roleFilter} onValueChange={handleRoleFilter}>
              <SelectTrigger className="w-full sm:w-48 font-body">
                <SelectValue placeholder="فلترة حسب الدور" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الأدوار</SelectItem>
                <SelectItem value="admin">مسؤول</SelectItem>
                <SelectItem value="teacher">معلم</SelectItem>
                <SelectItem value="parent">ولي أمر</SelectItem>
                <SelectItem value="student">طالب</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card className="card-shadow">
        <CardHeader>
          <CardTitle className="text-lg font-display font-bold text-foreground">
            قائمة المستخدمين
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="font-body text-right">المستخدم</TableHead>
                <TableHead className="font-body text-right">الدور</TableHead>
                <TableHead className="font-body text-right">الحالة</TableHead>
                <TableHead className="font-body text-right">آخر تسجيل دخول</TableHead>
                <TableHead className="font-body text-right">تاريخ الإنشاء</TableHead>
                <TableHead className="font-body text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-tile-blue rounded-full flex items-center justify-center relative">
                        <span className="text-white text-sm font-display font-bold">
                          {user.name?.charAt(0)?.toUpperCase() || 'U'}
                        </span>
                        {/* Online Status Indicator */}
                        <div className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                          user.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                        }`} />
                      </div>
                      <div>
                        <p className="font-medium text-foreground font-body">{user.name}</p>
                        <p className="text-sm text-muted-foreground font-body">{user.email}</p>
                        <p className="text-xs text-muted-foreground font-body">
                          {user.isOnline ? 'متصل الآن' : 'غير متصل'}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{getRoleBadge(user.role)}</TableCell>
                  <TableCell>{getStatusBadge(user.status)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground font-body">
                      <Calendar className="w-4 h-4" />
                      {user.lastLogin ? 
                        new Date(user.lastLogin).toLocaleDateString('ar-SA') : 
                        'لم يسجل دخول'
                      }
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground font-body">
                      <Calendar className="w-4 h-4" />
                      {new Date(user.createdAt).toLocaleDateString('ar-SA')}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => handleViewUser(user)}
                        title="عرض التفاصيل"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      {hasPermission('users.edit') && (
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => handleEditUser(user)}
                          title="تعديل المستخدم"
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                      )}
                      {hasPermission('users.suspend') && user.status === 'active' && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="text-warning"
                          onClick={() => handleSuspendUser(user)}
                          title="إيقاف المستخدم"
                        >
                          <Ban className="w-4 h-4" />
                        </Button>
                      )}
                      {hasPermission('users.reactivate') && user.status === 'suspended' && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="text-emerald"
                          onClick={() => handleReactivateUser(user)}
                          title="إعادة تفعيل المستخدم"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </Button>
                      )}
                      {hasPermission('users.delete') && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="text-danger"
                          onClick={() => handleDeleteUser(user)}
                          title="حذف المستخدم"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground font-body">
                عرض {((page - 1) * pagination.limit) + 1} - {Math.min(page * pagination.limit, pagination.total)} من {pagination.total} مستخدم
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page - 1)}
                  disabled={page === 1}
                >
                  السابق
                </Button>
                <span className="text-sm font-body text-muted-foreground">
                  صفحة {page} من {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page + 1)}
                  disabled={page === pagination.totalPages}
                >
                  التالي
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
