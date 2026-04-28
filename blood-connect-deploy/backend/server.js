/**
 * server.js — BloodConnect v3
 * Production-ready entry point.
 */

require('dotenv').config();
const express   = require('express');
const cors      = require('cors');
const helmet    = require('helmet');
const rateLimit = require('express-rate-limit');
const db        = require('./db');

const app  = express();
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// ── CORS ──────────────────────────────────────────────────────────────────────
const devOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const prodOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : [];
const allowedOrigins = NODE_ENV === 'production' ? prodOrigins : devOrigins;

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, NODE_ENV !== 'production');
    if (allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin "${origin}" not allowed`));
  },
  credentials: true,
}));

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── Trust proxy (for Render / Railway / Fly.io) ───────────────────────────────
app.set('trust proxy', 1);

// ── Rate limiting ─────────────────────────────────────────────────────────────
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many auth attempts, please try again later.' },
});

app.use(generalLimiter);
app.use(express.json({ limit: '10mb' }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',       authLimiter, require('./routes/auth'));
app.use('/api/donors',     require('./routes/donors'));
app.use('/api/requests',   require('./routes/requests'));
app.use('/api/bloodbanks', require('./routes/bloodbanks'));

// ── Stats ─────────────────────────────────────────────────────────────────────
const { authenticate } = require('./middleware/auth');
app.get('/api/stats', authenticate, (req, res) => {
  try {
    res.json({
      totalDonors:      db.prepare('SELECT COUNT(*) as c FROM donors').get().c,
      availableDonors:  db.prepare('SELECT COUNT(*) as c FROM donors WHERE available=1').get().c,
      totalRequests:    db.prepare('SELECT COUNT(*) as c FROM requests').get().c,
      openRequests:     db.prepare("SELECT COUNT(*) as c FROM requests WHERE status='open'").get().c,
      emergencies:      db.prepare("SELECT COUNT(*) as c FROM requests WHERE is_emergency=1 AND status='open'").get().c,
      acceptedRequests: db.prepare("SELECT COUNT(*) as c FROM requests WHERE status='accepted'").get().c,
      byBloodGroup:     db.prepare('SELECT blood_group, COUNT(*) as count FROM donors GROUP BY blood_group ORDER BY count DESC').all(),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  try {
    res.json({
      status: 'ok',
      env: NODE_ENV,
      donors: db.prepare('SELECT COUNT(*) as c FROM donors').get().c,
      ts: new Date().toISOString(),
    });
  } catch (err) { res.status(500).json({ status: 'error', message: err.message }); }
});

app.get('/', (req, res) => res.json({ message: 'BloodConnect API v3' }));

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {  // eslint-disable-line no-unused-vars
  const isDev = NODE_ENV !== 'production';
  console.error('[Error]', err.message, isDev ? err.stack : '');
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(isDev && { stack: err.stack }),
  });
});

// ── Start server ──────────────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`\n🩸  BloodConnect v3 [${NODE_ENV}] running on port ${PORT}`);
  console.log(`💚  Health: http://localhost:${PORT}/api/health\n`);
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
function shutdown(signal) {
  console.log(`\n${signal} received — shutting down gracefully...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
