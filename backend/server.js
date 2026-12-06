const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from project root .env or backend/.env
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const { ensureAdminProvisioned } = require('./utils/adminSeed');
const { UPLOAD_DIR } = require('./middleware/uploadMiddleware');
const { protect } = require('./middleware/authMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const publicRoutes = require('./routes/publicRoutes');
const assistantRoutes = require('./routes/assistantRoutes');
const { Complaint } = require('./models/Complaint');

const app = express();
const PORT = process.env.PORT || 5000;

const isProd = process.env.NODE_ENV === 'production';
const allowedOrigins = isProd
  ? []
  : [
    'http://127.0.0.1:8080',
    'http://localhost:8080',
    'http://127.0.0.1:5500',
    'http://localhost:5500',
  ];
if (process.env.CORS_ORIGIN) {
  process.env.CORS_ORIGIN.split(',').forEach((origin) => {
    const trimmed = origin.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

// Security headers (allow cross-origin image display from /uploads)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no Origin header (e.g., curl, Postman, same-origin)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // In development, allow any localhost or 127.0.0.1 port
      if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// General API rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Controlled, authenticated route for uploaded complaint images (owner or admin only)
app.get('/uploads/:filename', protect, async (req, res, next) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    const fullPath = path.resolve(UPLOAD_DIR, safeName);

    if (!safeName || !fullPath.startsWith(UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ success: false, message: 'Invalid attachment path.' });
    }

    const complaint = await Complaint.findOne({ imageUrl: `/uploads/${safeName}` })
      .select('userId')
      .lean();

    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Attachment not found.' });
    }

    const isOwner = String(complaint.userId) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this attachment.',
      });
    }

    return res.sendFile(fullPath, (err) => {
      if (err && !res.headersSent) {
        return res.status(404).json({ success: false, message: 'Attachment file missing.' });
      }
    });
  } catch (error) {
    next(error);
  }
});

// Health-check endpoint
app.get('/api/health', (req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    success: true,
    service: 'CivicLens AI Backend',
    phase: 'CivicLens AI 3.0 - Production Ready',
    status: 'running',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

// Public landing statistics endpoint (real DB counts only)
app.get('/api/public/stats', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(200).json({
      success: true,
      connected: false,
      data: { total: 0, resolved: 0, active: 0 },
    });
  }

  try {
    const [total, resolved] = await Promise.all([
      Complaint.countDocuments(),
      Complaint.countDocuments({ status: 'Resolved' }),
    ]);

    return res.status(200).json({
      success: true,
      connected: true,
      data: {
        total,
        resolved,
        active: Math.max(0, total - resolved),
      },
    });
  } catch (error) {
    return res.status(200).json({
      success: true,
      connected: false,
      data: { total: 0, resolved: 0, active: 0 },
    });
  }
});

// Guard against Mongoose buffering timeouts if DB drops
const requireDbConnected = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database connection is not active. Please check MongoDB Atlas connectivity.',
    });
  }
  next();
};

// Phase 2-5 API routes
app.use('/api/public', requireDbConnected, publicRoutes);
app.use('/api/auth', requireDbConnected, authRoutes);
app.use('/api/complaints', requireDbConnected, complaintRoutes);
app.use('/api/admin', requireDbConnected, adminRoutes);
app.use('/api/notifications', requireDbConnected, notificationRoutes);
app.use('/api/assistant', requireDbConnected, assistantRoutes);

// Central error handling
app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  const dbStatus = await connectDB();
  if (!dbStatus.connected) {
    console.error(
      `[Server] Startup aborted because MongoDB Atlas failed to connect: ${dbStatus.message}`
    );
    process.exit(1);
  }

  await ensureAdminProvisioned();

  const server = app.listen(PORT, () => {
    console.log(
      `[Server] CivicLens AI backend running on http://127.0.0.1:${PORT} (${process.env.NODE_ENV || 'development'})`
    );
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[Server] Port ${PORT} is already in use. Stop the existing process or change PORT in .env.`
      );
      process.exit(1);
    }
    throw err;
  });
};

startServer();

module.exports = app;
