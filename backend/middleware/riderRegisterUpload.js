const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder:          'medistock/rider-docs',
    allowed_formats: ['jpg', 'jpeg', 'png', 'pdf'],
    public_id: (req, file) =>
      `rider-${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}`,
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|pdf/;
  const ext = file.originalname.split('.').pop().toLowerCase();
  const mime = file.mimetype || '';
  const mimeOk =
    mime.startsWith('image/') ||
    mime === 'application/pdf' ||
    mime === 'application/octet-stream';
  if (allowed.test(ext) && mimeOk) return cb(null, true);
  cb(new Error('Only JPEG, PNG, or PDF files are allowed.'));
};

const upload = multer({
  storage,
  limits:     { fileSize: 5 * 1024 * 1024 },
  fileFilter,
});

module.exports = upload;
