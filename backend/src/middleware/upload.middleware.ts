import multer from 'multer';

export const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  fileFilter: (_request, file, callback) => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.mimetype)) {
      callback(new Error('Only PNG, JPEG, WebP images, and PDF documents are accepted.'));
      return;
    }
    callback(null, true);
  },
}).single('file');
