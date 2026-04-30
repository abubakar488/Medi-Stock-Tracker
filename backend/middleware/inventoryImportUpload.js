const multer = require('multer');

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB — enough for large CSV / modest Excel

const allowedExt = new Set(['csv', 'xlsx', 'xls']);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = (file.originalname.split('.').pop() || '').toLowerCase();
  if (!allowedExt.has(ext)) {
    cb(new Error('Only CSV (.csv) or Excel (.xlsx, .xls) files are allowed.'));
    return;
  }
  cb(null, true);
};

/**
 * Multipart upload for bulk inventory import (field name: "file").
 * Uses memory storage — file is parsed in-process and not written to disk.
 */
const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter,
});

module.exports = upload.single('file');
