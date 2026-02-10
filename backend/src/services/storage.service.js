const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

class StorageService {
  constructor() {
    this.bucketName = process.env.STORAGE_BUCKET_NAME || 'study-materials';
    this.avatarBucketName = process.env.AVATAR_BUCKET_NAME || 'avatars';
    this.bannerBucketName = process.env.BANNER_BUCKET_NAME || '245a2eb5-8fd7-4ef4-862c-e3ea9d231009'; // Use actual bucket ID
  }

  /**
   * Upload file to Supabase Storage
   * @param {string} userId - User ID for organizing files
   * @param {Buffer} fileBuffer - File buffer
   * @param {string} fileName - Original file name
   * @param {string} mimeType - MIME type of the file
   * @returns {Promise<Object>} - Upload result with file path and public URL
   */
  async uploadFile(userId, fileBuffer, fileName, mimeType) {
    try {
      // Generate unique file name to avoid conflicts
      const fileExtension = path.extname(fileName);
      const uniqueFileName = `${uuidv4()}${fileExtension}`;

      // Organize files by user ID
      const filePath = `${userId}/${uniqueFileName}`;

      logger.info('Uploading file to Supabase Storage', {
        userId,
        fileName,
        filePath,
        size: fileBuffer.length
      });

      // Upload to Supabase Storage
      const { data, error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .upload(filePath, fileBuffer, {
          contentType: mimeType,
          upsert: false,
          cacheControl: '3600'
        });

      if (error) {
        logger.error('Supabase Storage upload error:', error);
        throw new Error(`File upload failed: ${error.message}`);
      }

      // Get public URL for the uploaded file
      const publicUrl = this.getPublicUrl(filePath);

      logger.info('File uploaded successfully', {
        userId,
        filePath,
        publicUrl
      });

      return {
        path: filePath,
        url: publicUrl,
        originalName: fileName,
        size: fileBuffer.length
      };
    } catch (error) {
      logger.error('File upload error:', error);
      throw error;
    }
  }

  /**
   * Download file from Supabase Storage
   * @param {string} filePath - File path in storage
   * @returns {Promise<Buffer>} - File buffer
   */
  async downloadFile(filePath) {
    try {
      logger.info('Downloading file from Supabase Storage', { filePath });

      const { data, error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .download(filePath);

      if (error) {
        logger.error('Supabase Storage download error:', error);
        throw new Error(`File download failed: ${error.message}`);
      }

      // Convert Blob to Buffer
      const buffer = Buffer.from(await data.arrayBuffer());

      logger.info('File downloaded successfully', { filePath, size: buffer.length });

      return buffer;
    } catch (error) {
      logger.error('File download error:', error);
      throw error;
    }
  }

  /**
   * Delete file from Supabase Storage
   * @param {string} filePath - File path in storage
   * @returns {Promise<void>}
   */
  async deleteFile(filePath) {
    try {
      logger.info('Deleting file from Supabase Storage', { filePath });

      const { error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .remove([filePath]);

      if (error) {
        logger.error('Supabase Storage delete error:', error);
        throw new Error(`File deletion failed: ${error.message}`);
      }

      logger.info('File deleted successfully', { filePath });
    } catch (error) {
      logger.error('File deletion error:', error);
      throw error;
    }
  }

  /**
   * Get public URL for a file
   * @param {string} filePath - File path in storage
   * @returns {string} - Public URL
   */
  getPublicUrl(filePath) {
    const { data } = supabaseAdmin.storage
      .from(this.bucketName)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  /**
   * Get signed URL for a file (for private access)
   * @param {string} filePath - File path in storage
   * @param {number} expiresIn - Expiration time in seconds (default: 1 hour)
   * @returns {Promise<string>} - Signed URL
   */
  async getSignedUrl(filePath, expiresIn = 3600) {
    try {
      const { data, error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .createSignedUrl(filePath, expiresIn);

      if (error) {
        logger.error('Supabase Storage signed URL error:', error);
        throw new Error(`Failed to generate signed URL: ${error.message}`);
      }

      return data.signedUrl;
    } catch (error) {
      logger.error('Signed URL generation error:', error);
      throw error;
    }
  }

  /**
   * Upload avatar to Supabase Storage
   * @param {string} userId - User ID for organizing files
   * @param {Buffer} fileBuffer - File buffer
   * @param {string} fileName - Original file name
   * @param {string} mimeType - MIME type of the file
   * @returns {Promise<Object>} - Upload result with file path and public URL
   */
  async uploadAvatar(userId, fileBuffer, fileName, mimeType) {
    try {
      // Generate unique file name to avoid conflicts
      const fileExtension = path.extname(fileName);
      const uniqueFileName = `avatar${fileExtension}`;

      // Organize avatars by user ID
      const filePath = `${userId}/${uniqueFileName}`;

      logger.info('Uploading avatar to Supabase Storage', {
        userId,
        fileName,
        filePath,
        size: fileBuffer.length
      });

      // Upload to avatars bucket with upsert to replace existing avatar
      const { data, error } = await supabaseAdmin.storage
        .from(this.avatarBucketName)
        .upload(filePath, fileBuffer, {
          contentType: mimeType,
          upsert: true, // Allow overwriting existing avatar
          cacheControl: '86400' // Cache for 24 hours
        });

      if (error) {
        logger.error('Supabase Storage avatar upload error:', error);
        throw new Error(`Avatar upload failed: ${error.message}`);
      }

      // Get public URL for the uploaded avatar
      const publicUrl = this.getAvatarPublicUrl(filePath);

      logger.info('Avatar uploaded successfully', {
        userId,
        filePath,
        publicUrl
      });

      return {
        path: filePath,
        url: publicUrl,
        originalName: fileName,
        size: fileBuffer.length
      };
    } catch (error) {
      logger.error('Avatar upload error:', error);
      throw error;
    }
  }

  /**
   * Get public URL for an avatar file
   * @param {string} filePath - File path in storage
   * @returns {string} - Public URL
   */
  getAvatarPublicUrl(filePath) {
    const { data } = supabaseAdmin.storage
      .from(this.avatarBucketName)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  /**
   * Delete file from specific bucket
   * @param {string} filePath - File path in storage
   * @param {string} bucketName - Bucket name (optional, defaults to main bucket)
   * @returns {Promise<void>}
   */
  async deleteFile(filePath, bucketName = null) {
    try {
      const targetBucket = bucketName || this.bucketName;
      
      logger.info('Deleting file from Supabase Storage', { filePath, bucket: targetBucket });

      const { error } = await supabaseAdmin.storage
        .from(targetBucket)
        .remove([filePath]);

      if (error) {
        logger.error('Supabase Storage delete error:', error);
        throw new Error(`File deletion failed: ${error.message}`);
      }

      logger.info('File deleted successfully', { filePath, bucket: targetBucket });
    } catch (error) {
      logger.error('File deletion error:', error);
      throw error;
    }
  }

  /**
   * Upload banner to Supabase Storage
   * @param {string} userId - User ID for organizing files
   * @param {Buffer} fileBuffer - File buffer
   * @param {string} fileName - Original file name
   * @param {string} mimeType - MIME type of the file
   * @returns {Promise<Object>} - Upload result with file path and public URL
   */
  async uploadBanner(userId, fileBuffer, fileName, mimeType) {
    try {
      // Generate unique file name to avoid conflicts
      const fileExtension = path.extname(fileName);
      const uniqueFileName = `banner_${Date.now()}_${uuidv4()}${fileExtension}`;

      // Organize banners by user ID
      const filePath = `${userId}/${uniqueFileName}`;

      logger.info('Uploading banner to Supabase Storage', {
        userId,
        fileName,
        filePath,
        size: fileBuffer.length
      });

      // Ensure banner bucket exists
      await this.ensureBannerBucketExists();

      // Upload to banners bucket
      const { data, error } = await supabaseAdmin.storage
        .from(this.bannerBucketName)
        .upload(filePath, fileBuffer, {
          contentType: mimeType,
          upsert: false,
          cacheControl: '3600'
        });

      if (error) {
        logger.error('Supabase Storage banner upload error:', error);
        throw new Error(`Banner upload failed: ${error.message}`);
      }

      // Get public URL for the uploaded banner
      const publicUrl = this.getBannerPublicUrl(filePath);

      logger.info('Banner uploaded successfully', {
        userId,
        filePath,
        publicUrl
      });

      return {
        path: filePath,
        url: publicUrl,
        originalName: fileName,
        size: fileBuffer.length
      };
    } catch (error) {
      logger.error('Banner upload error:', error);
      throw error;
    }
  }

  /**
   * Get public URL for a banner file
   * @param {string} filePath - File path in storage
   * @returns {string} - Public URL
   */
  getBannerPublicUrl(filePath) {
    const { data } = supabaseAdmin.storage
      .from(this.bannerBucketName)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  /**
   * Ensure banner bucket exists and has proper policies
   * @returns {Promise<void>}
   */
  async ensureBannerBucketExists() {
    try {
      // List buckets to check if banners bucket exists
      const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();

      if (listError) {
        logger.error('Error listing buckets:', listError);
        throw new Error(`Failed to list buckets: ${listError.message}`);
      }

      const bucketExists = buckets.some(bucket => bucket.id === this.bannerBucketName);

      logger.info(`Looking for bucket with ID: "${this.bannerBucketName}"`);
      logger.info(`Bucket exists: ${bucketExists}`);
      logger.info('Available buckets:', buckets.map(b => ({ id: b.id, name: b.name })));

      if (!bucketExists) {
        logger.info(`Banner bucket '${this.bannerBucketName}' does not exist. Creating...`);

        // Create banner bucket with public access
        const { error: createError } = await supabaseAdmin.storage.createBucket(this.bannerBucketName, {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: [
            'image/png',
            'image/jpeg',
            'image/jpg',
            'image/webp',
            'image/gif'
          ]
        });

        if (createError) {
          logger.error('Error creating banner bucket:', createError);
          throw new Error(`Failed to create banner bucket: ${createError.message}`);
        }

        logger.info(`Banner bucket '${this.bannerBucketName}' created successfully`);
        
        // Set up RLS policies for the bucket
        await this.setupBannerBucketPolicies();
      } else {
        logger.info(`Banner bucket '${this.bannerBucketName}' already exists`);
        
        // Check if policies exist, if not, set them up
        await this.setupBannerBucketPolicies();
      }
    } catch (error) {
      logger.error('Banner bucket setup error:', error);
      throw error;
    }
  }

  /**
   * Set up RLS policies for banner bucket
   * @returns {Promise<void>}
   */
  async setupBannerBucketPolicies() {
    try {
      logger.info('Setting up RLS policies for banner bucket...');
      
      // Skip policy setup for now - assume they're set up manually
      logger.info('RLS policies setup skipped - assuming manual setup');
      
    } catch (error) {
      logger.error('Failed to setup banner bucket policies:', error);
      // Don't throw error - let upload continue even if policies fail
    }
  }

  /**
   * Ensure avatar bucket exists and has proper policies
   * @returns {Promise<void>}
   */
  async ensureAvatarBucketExists() {
    try {
      // List buckets to check if avatars bucket exists
      const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();

      if (listError) {
        logger.error('Error listing buckets:', listError);
        throw new Error(`Failed to list buckets: ${listError.message}`);
      }

      const bucketExists = buckets.some(bucket => bucket.name === this.avatarBucketName);

      if (!bucketExists) {
        logger.info(`Avatar bucket '${this.avatarBucketName}' does not exist. Creating...`);

        // Create avatar bucket with public access
        const { error: createError } = await supabaseAdmin.storage.createBucket(this.avatarBucketName, {
          public: true,
          fileSizeLimit: 5242880, // 5MB
          allowedMimeTypes: [
            'image/png',
            'image/jpeg',
            'image/jpg',
            'image/webp',
            'image/gif'
          ]
        });

        if (createError) {
          logger.error('Error creating avatar bucket:', createError);
          throw new Error(`Failed to create avatar bucket: ${createError.message}`);
        }

        logger.info(`Avatar bucket '${this.avatarBucketName}' created successfully`);
        
        // Set up RLS policies for the bucket
        await this.setupAvatarBucketPolicies();
      } else {
        logger.info(`Avatar bucket '${this.avatarBucketName}' already exists`);
        
        // Check if policies exist, if not, set them up
        await this.setupAvatarBucketPolicies();
      }
    } catch (error) {
      logger.error('Avatar bucket setup error:', error);
      throw error;
    }
  }

  /**
   * Set up RLS policies for avatar bucket
   * @returns {Promise<void>}
   */
  async setupAvatarBucketPolicies() {
    try {
      logger.info('Setting up RLS policies for avatar bucket...');
      
      // Enable RLS on storage.objects if not already enabled
      await supabaseAdmin.rpc('exec', {
        sql: 'ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;'
      }).catch(() => {
        // Ignore error if RLS is already enabled
        logger.info('RLS already enabled on storage.objects');
      });

      // Create policies for public read access
      const policies = [
        {
          name: 'Allow public read access to avatars',
          definition: `
            CREATE POLICY "Allow public read access to avatars" ON storage.objects
            FOR SELECT USING (bucket_id = 'avatars')
          `
        },
        {
          name: 'Allow authenticated users to upload avatars',
          definition: `
            CREATE POLICY "Allow authenticated users to upload avatars" ON storage.objects
            FOR INSERT WITH CHECK (
              bucket_id = 'avatars' AND 
              auth.role() != 'anon'
            )
          `
        },
        {
          name: 'Allow authenticated users to update avatars',
          definition: `
            CREATE POLICY "Allow authenticated users to update avatars" ON storage.objects
            FOR UPDATE USING (
              bucket_id = 'avatars' AND 
              auth.role() != 'anon'
            )
          `
        },
        {
          name: 'Allow authenticated users to delete avatars',
          definition: `
            CREATE POLICY "Allow authenticated users to delete avatars" ON storage.objects
            FOR DELETE USING (
              bucket_id = 'avatars' AND 
              auth.role() != 'anon'
            )
          `
        }
      ];

      for (const policy of policies) {
        try {
          // Drop existing policy if it exists
          await supabaseAdmin.rpc('exec', {
            sql: `DROP POLICY IF EXISTS "${policy.name}" ON storage.objects;`
          }).catch(() => {});
          
          // Create new policy
          await supabaseAdmin.rpc('exec', {
            sql: policy.definition
          });
          
          logger.info(`Created policy: ${policy.name}`);
        } catch (policyError) {
          logger.warn(`Failed to create policy ${policy.name}:`, policyError.message);
        }
      }
      
      logger.info('Avatar bucket policies setup complete');
    } catch (error) {
      logger.error('Failed to setup avatar bucket policies:', error);
      // Don't throw error here, as bucket creation might still work
    }
  }

  /**
   * Check if bucket exists, create if not
   * @returns {Promise<void>}
   */
  async ensureBucketExists() {
    try {
      // List buckets to check if our bucket exists
      const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();

      if (listError) {
        logger.error('Error listing buckets:', listError);
        throw new Error(`Failed to list buckets: ${listError.message}`);
      }

      const bucketExists = buckets.some(bucket => bucket.name === this.bucketName);

      if (!bucketExists) {
        logger.info(`Bucket '${this.bucketName}' does not exist. Creating...`);

        // Create bucket with public access
        const { error: createError } = await supabaseAdmin.storage.createBucket(this.bucketName, {
          public: true,
          fileSizeLimit: 52428800, // 50MB
          allowedMimeTypes: [
            'application/pdf',
            'image/png',
            'image/jpeg',
            'image/jpg',
            'image/gif',
            'image/webp',
            'text/plain',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          ]
        });

        if (createError) {
          logger.error('Error creating bucket:', createError);
          throw new Error(`Failed to create bucket: ${createError.message}`);
        }

        logger.info(`Bucket '${this.bucketName}' created successfully`);
      } else {
        logger.info(`Bucket '${this.bucketName}' already exists`);
      }
    } catch (error) {
      logger.error('Bucket setup error:', error);
      throw error;
    }
  }

  /**
   * List files for a user
   * @param {string} userId - User ID
   * @returns {Promise<Array>} - List of files
   */
  async listUserFiles(userId) {
    try {
      const { data, error } = await supabaseAdmin.storage
        .from(this.bucketName)
        .list(userId);

      if (error) {
        logger.error('Error listing user files:', error);
        throw new Error(`Failed to list files: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      logger.error('File listing error:', error);
      throw error;
    }
  }
}

module.exports = new StorageService();
