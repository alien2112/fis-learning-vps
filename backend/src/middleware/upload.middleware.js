const multer = require('multer');
const path = require('path');

// Allowed file types
const ALLOWED_FILE_TYPES = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'text/plain': ['.txt'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
};

// Maximum file size (50MB)
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB in bytes

/**
 * File filter function for multer
 */
/**
 * Sanitize filename to prevent path traversal and injection
 */
function sanitizeFilename(filename) {
  if (!filename) return 'unnamed';
  // Remove path traversal attempts
  let safe = filename.replace(/\.\.[/\\]/g, '').replace(/[/\\]/g, '_');
  // Remove null bytes
  safe = safe.replace(/\0/g, '');
  // Only allow safe characters
  safe = safe.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF\u0750-\u077F ]/g, '_');
  // Prevent double extensions that could be malicious
  const ext = path.extname(safe).toLowerCase();
  const base = path.basename(safe, ext).replace(/\./g, '_');
  return `${base}${ext}` || 'unnamed';
}

const fileFilter = (req, file, cb) => {
  // Sanitize filename first
  file.originalname = sanitizeFilename(file.originalname);

  // Check if file type is allowed
  const allowedExtensions = ALLOWED_FILE_TYPES[file.mimetype];

  if (!allowedExtensions) {
    return cb(
      new Error(
        `File type not allowed. Allowed types: PDF, PNG, JPG, JPEG, GIF, WEBP, TXT, DOC, DOCX`
      ),
      false
    );
  }

  // Check file extension
  const fileExtension = path.extname(file.originalname).toLowerCase();
  if (!allowedExtensions.includes(fileExtension)) {
    return cb(
      new Error(
        `File extension ${fileExtension} does not match MIME type ${file.mimetype}`
      ),
      false
    );
  }

  // File is valid
  cb(null, true);
};

/**
 * Configure multer for memory storage
 * Files will be stored in memory as Buffer objects
 */
const storage = multer.memoryStorage();

/**
 * Multer upload instance for single file
 */
const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1 // Only allow 1 file per request
  },
  fileFilter
});

/**
 * Multer upload instance for multiple files
 */
const uploadMulti = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 10 // Allow up to 10 files per request
  },
  fileFilter
});

/**
 * Middleware to handle single file upload
 */
const uploadSingle = upload.single('file');

/**
 * Middleware to handle multiple file uploads
 */
const uploadMultiple = uploadMulti.array('files', 10);

/**
 * Error handling wrapper for multer middleware
 */
const handleUpload = (req, res, next) => {
  uploadSingle(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      // Handle multer-specific errors
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'File too large',
          message: `Maximum file size is ${MAX_FILE_SIZE / (1024 * 1024)}MB`
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          error: 'Too many files',
          message: 'Only one file can be uploaded at a time'
        });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          error: 'Unexpected file field',
          message: 'File must be uploaded in the "file" field'
        });
      }
      return res.status(400).json({
        error: 'File upload error',
        message: err.message
      });
    } else if (err) {
      // Handle other errors (e.g., file filter errors)
      return res.status(400).json({
        error: 'File validation error',
        message: err.message
      });
    }

    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please provide a file to upload'
      });
    }

    // File upload successful, continue to next middleware
    next();
  });
};

/**
 * Validation middleware to check required fields
 */
const validateMaterialFields = (req, res, next) => {
  const { title } = req.body;

  if (!title || title.trim() === '') {
    return res.status(400).json({
      error: 'Validation error',
      message: 'Title is required'
    });
  }

  if (title.length > 255) {
    return res.status(400).json({
      error: 'Validation error',
      message: 'Title must not exceed 255 characters'
    });
  }

  // Optional: validate description length
  const { description } = req.body;
  if (description && description.length > 5000) {
    return res.status(400).json({
      error: 'Validation error',
      message: 'Description must not exceed 5000 characters'
    });
  }

  next();
};

/**
 * Error handling wrapper for multiple file uploads (files optional)
 */
const handleMultiUpload = (req, res, next) => {
  uploadMultiple(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      // Handle multer-specific errors
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'File too large',
          message: `Maximum file size is ${MAX_FILE_SIZE / (1024 * 1024)}MB`
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          error: 'Too many files',
          message: 'Maximum 10 files can be uploaded at a time'
        });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          error: 'Unexpected file field',
          message: 'Files must be uploaded in the "files" field'
        });
      }
      return res.status(400).json({
        error: 'File upload error',
        message: err.message
      });
    } else if (err) {
      // Handle other errors (e.g., file filter errors)
      return res.status(400).json({
        error: 'File validation error',
        message: err.message
      });
    }

    // Files are optional for this endpoint, continue to next middleware
    next();
  });
};

module.exports = {
  handleUpload,
  handleMultiUpload,
  validateMaterialFields,
  ALLOWED_FILE_TYPES,
  MAX_FILE_SIZE
};
