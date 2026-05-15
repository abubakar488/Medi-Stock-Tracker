require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const morgan       = require('morgan');
const path         = require('path');
const connectDB    = require('./config/database');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// ─── Connect to Central MongoDB ───────────────────────────────────────────────
connectDB();

// ─── Global Middleware ────────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin:       process.env.CORS_ORIGIN || '*',
  credentials:  true,
  methods:      ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
// Large enough for independent-rider JSON registration (two base64 documents).
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── All API Routes (single source of truth — routes/index.js) ───────────────
app.use('/api', require('./routes/index'));

// Medicines Master autocomplete (separate — used by pharmacy dashboard)
app.use('/api/medicines-master', require('./routes/medicinesMaster'));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status:    'ok',
    service:   'MediStock Tracker API',
    timestamp: new Date().toISOString(),
    uptime:    process.uptime(),
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found.` });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const os = require('os');
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

function firstLanIPv4() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const v4 = net && (net.family === 'IPv4' || net.family === 4);
      if (v4 && !net.internal) return net.address;
    }
  }
  return null;
}

const http = require('http');
const { initSocket } = require('./socket');

const httpServer = http.createServer(app);
initSocket(httpServer, app);

httpServer.listen(PORT, HOST, () => {
  const lan = firstLanIPv4();
  console.log(`server is running on port ${PORT}`);
  if (lan) console.log(`LAN: http://${lan}:${PORT}`);
});

process.on('SIGTERM', () => {
  httpServer.close(() => process.exit(0));
});

module.exports = app;
