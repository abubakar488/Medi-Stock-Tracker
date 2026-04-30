const multer     = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// ─── Cloudinary Config ────────────────────────────────────────────────────────
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// ─── Cloudinary Storage ───────────────────────────────────────────────────────
// NOTE: Do NOT add transformation here — it causes Invalid Signature error
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder:          'medistock/licenses',
    allowed_formats: ['jpg', 'jpeg', 'png', 'pdf'],
    public_id: (req, file) =>
      `license-${Date.now()}-${Math.round(Math.random() * 1e9)}`,
  },
});

// ─── File Filter ──────────────────────────────────────────────────────────────
const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|pdf/;
  const ext  = file.originalname.split('.').pop().toLowerCase();
  const mime = file.mimetype;
  if (allowed.test(ext) && (mime.startsWith('image/') || mime === 'application/pdf')) {
    return cb(null, true);
  }
  cb(new Error('Only JPEG, PNG, or PDF files are allowed.'));
};

const upload = multer({
  storage,
  limits:     { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter,
});

module.exports = upload;
