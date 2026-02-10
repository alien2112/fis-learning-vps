// Banner API Service
const API_BASE_URL = 'http://localhost:3000/api/v1';

export interface Banner {
  id: string;
  title: string;
  description: string;
  image_url: string;
  action_url: string;
  action_type: 'none' | 'url' | 'screen' | 'course';
  target_role: 'all' | 'student' | 'parent' | 'teacher' | 'admin';
  is_active: boolean;
  display_order: number;
  starts_at: string;
  ends_at: string;
  created_at: string;
  updated_at: string;
}

export interface CreateBannerData {
  title: string;
  description: string;
  image_url: string; // ✅ Add image_url field
  action_url: string;
  action_type: 'none' | 'url' | 'screen' | 'course';
  target_role: 'all' | 'student' | 'parent' | 'teacher' | 'admin';
  is_active: boolean;
  display_order: number;
  starts_at?: string;
  ends_at?: string;
}

class BannerService {
  private getAuthHeaders() {
    const token = localStorage.getItem('admin_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  }

  async getBanners(): Promise<Banner[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/banners`, {
        headers: this.getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch banners: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data || [];
    } catch (error) {
      console.error('Error fetching banners:', error);
      throw error;
    }
  }

  async createBanner(bannerData: CreateBannerData): Promise<Banner> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/banners`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(bannerData),
      });

      if (!response.ok) {
        throw new Error(`Failed to create banner: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data;
    } catch (error) {
      console.error('Error creating banner:', error);
      throw error;
    }
  }

  async updateBanner(id: string, bannerData: Partial<CreateBannerData>): Promise<Banner> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/banners/${id}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(bannerData),
      });

      if (!response.ok) {
        throw new Error(`Failed to update banner: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data;
    } catch (error) {
      console.error('Error updating banner:', error);
      throw error;
    }
  }

  async deleteBanner(id: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/banners/${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Failed to delete banner: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting banner:', error);
      throw error;
    }
  }

  async uploadBannerImage(file: File): Promise<{ url: string; path: string }> {
    try {
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch(`${API_BASE_URL}/admin/banners/upload-only`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`,
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Failed to upload image: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data;
    } catch (error) {
      console.error('Error uploading banner image:', error);
      throw error;
    }
  }
}

export default new BannerService();
