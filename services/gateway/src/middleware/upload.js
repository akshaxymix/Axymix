const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const UPLOAD_DIR = path.join(__dirname, '../../uploads');
const BLOCKED_EXTS = new Set(['.exe', '.bat', '.sh', '.cmd', '.ps1', '.msi', '.dll', '.vbs', '.jar']);

const makeStorage = (subdir) => multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(UPLOAD_DIR, subdir);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (BLOCKED_EXTS.has(ext)) return cb(new Error(`File type ${ext} not allowed`), false);
  cb(null, true);
};

const taskUpload = multer({
  storage: makeStorage('tasks'),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter,
});

const chatUpload = multer({
  storage: makeStorage('chat'),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter,
});

module.exports = { taskUpload, chatUpload, UPLOAD_DIR };
