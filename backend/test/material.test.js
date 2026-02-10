const request = require('supertest');
const app = require('../src/index');
const { supabaseAdmin } = require('../src/config/supabase');
const fs = require('fs');
const path = require('path');

describe('Materials API Tests', () => {
  let authToken;
  let userId;
  let materialId;
  let testFilePath;

  // Setup: Create test user and login
  beforeAll(async () => {
    // Create a test PDF file
    testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

    // Ensure fixtures directory exists
    const fixturesDir = path.join(__dirname, 'fixtures');
    if (!fs.existsSync(fixturesDir)) {
      fs.mkdirSync(fixturesDir, { recursive: true });
    }

    // Create a dummy PDF file for testing
    if (!fs.existsSync(testFilePath)) {
      const pdfContent = Buffer.from('%PDF-1.4\n1 0 obj\n<<\n/Type /Catalog\n/Pages 2 0 R\n>>\nendobj\n2 0 obj\n<<\n/Type /Pages\n/Kids [3 0 R]\n/Count 1\n>>\nendobj\n3 0 obj\n<<\n/Type /Page\n/Parent 2 0 R\n/Resources <<\n/Font <<\n/F1 4 0 R\n>>\n>>\n/MediaBox [0 0 612 792]\n/Contents 5 0 R\n>>\nendobj\n4 0 obj\n<<\n/Type /Font\n/Subtype /Type1\n/BaseFont /Helvetica\n>>\nendobj\n5 0 obj\n<<\n/Length 44\n>>\nstream\nBT\n/F1 12 Tf\n100 700 Td\n(Test PDF) Tj\nET\nendstream\nendobj\nxref\n0 6\n0000000000 65535 f\n0000000015 00000 n\n0000000068 00000 n\n0000000125 00000 n\n0000000257 00000 n\n0000000337 00000 n\ntrailer\n<<\n/Size 6\n/Root 1 0 R\n>>\nstartxref\n422\n%%EOF');
      fs.writeFileSync(testFilePath, pdfContent);
    }

    // Register and login a test user
    const testEmail = `test-materials-${Date.now()}@example.com`;
    const testPassword = 'TestPassword123!';

    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: testEmail,
        password: testPassword,
        name: 'Test Materials User',
        username: `testmat${Date.now()}`,
        role: 'student'
      });

    if (registerRes.status === 201 || registerRes.status === 200) {
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: testPassword
        });

      authToken = loginRes.body.session?.access_token;
      userId = loginRes.body.user?.id;
    }
  });

  // Cleanup: Delete test user and materials
  afterAll(async () => {
    // Delete test materials
    if (userId) {
      await supabaseAdmin
        .from('materials')
        .delete()
        .eq('user_id', userId);
    }

    // Delete test file
    if (fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath);
    }
  });

  describe('POST /api/v1/materials/upload', () => {
    it('should upload a material successfully', async () => {
      const res = await request(app)
        .post('/api/v1/materials/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .field('title', 'Test Material')
        .field('description', 'This is a test material')
        .attach('file', testFilePath);

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('message', 'Material uploaded successfully');
      expect(res.body.material).toHaveProperty('id');
      expect(res.body.material).toHaveProperty('title', 'Test Material');
      expect(res.body.material).toHaveProperty('file_url');
      expect(res.body.material).toHaveProperty('file_type');

      // Save material ID for later tests
      materialId = res.body.material.id;
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .post('/api/v1/materials/upload')
        .field('title', 'Test Material')
        .attach('file', testFilePath);

      expect(res.status).toBe(401);
      expect(res.body).toHaveProperty('error');
    });

    it('should fail without required title', async () => {
      const res = await request(app)
        .post('/api/v1/materials/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath);

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('error');
    });

    it('should fail without file', async () => {
      const res = await request(app)
        .post('/api/v1/materials/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .field('title', 'Test Material');

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('error');
    });
  });

  describe('GET /api/v1/materials', () => {
    it('should get all user materials', async () => {
      const res = await request(app)
        .get('/api/v1/materials')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('materials');
      expect(res.body).toHaveProperty('pagination');
      expect(Array.isArray(res.body.materials)).toBe(true);
    });

    it('should support pagination', async () => {
      const res = await request(app)
        .get('/api/v1/materials?page=1&limit=5')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.pagination).toHaveProperty('page', 1);
      expect(res.body.pagination).toHaveProperty('limit', 5);
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .get('/api/v1/materials');

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/v1/materials/:id', () => {
    it('should get a specific material by ID', async () => {
      const res = await request(app)
        .get(`/api/v1/materials/${materialId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body.material).toHaveProperty('id', materialId);
      expect(res.body.material).toHaveProperty('title');
    });

    it('should fail for non-existent material', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .get(`/api/v1/materials/${fakeId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(404);
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .get(`/api/v1/materials/${materialId}`);

      expect(res.status).toBe(401);
    });
  });

  describe('PATCH /api/v1/materials/:id', () => {
    it('should update material metadata', async () => {
      const res = await request(app)
        .patch(`/api/v1/materials/${materialId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Updated Test Material',
          description: 'Updated description'
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body.material).toHaveProperty('title', 'Updated Test Material');
      expect(res.body.material).toHaveProperty('description', 'Updated description');
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .patch(`/api/v1/materials/${materialId}`)
        .send({
          title: 'Updated Title'
        });

      expect(res.status).toBe(401);
    });

    it('should fail with empty title', async () => {
      const res = await request(app)
        .patch(`/api/v1/materials/${materialId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: ''
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/materials/search', () => {
    it('should search materials by query', async () => {
      const res = await request(app)
        .get('/api/v1/materials/search?q=test')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('query', 'test');
      expect(res.body).toHaveProperty('materials');
      expect(Array.isArray(res.body.materials)).toBe(true);
    });

    it('should fail without search query', async () => {
      const res = await request(app)
        .get('/api/v1/materials/search')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(400);
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .get('/api/v1/materials/search?q=test');

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/v1/materials/stats', () => {
    it('should get storage statistics', async () => {
      const res = await request(app)
        .get('/api/v1/materials/stats')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body.stats).toHaveProperty('totalFiles');
      expect(res.body.stats).toHaveProperty('totalSize');
      expect(res.body.stats).toHaveProperty('totalSizeMB');
      expect(res.body.stats).toHaveProperty('fileTypeCounts');
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .get('/api/v1/materials/stats');

      expect(res.status).toBe(401);
    });
  });

  describe('DELETE /api/v1/materials/:id', () => {
    it('should delete a material', async () => {
      const res = await request(app)
        .delete(`/api/v1/materials/${materialId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('message', 'Material deleted successfully');
    });

    it('should fail for already deleted material', async () => {
      const res = await request(app)
        .delete(`/api/v1/materials/${materialId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(404);
    });

    it('should fail without authentication', async () => {
      const res = await request(app)
        .delete(`/api/v1/materials/${materialId}`);

      expect(res.status).toBe(401);
    });
  });
});
