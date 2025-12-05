/**
 * @fileoverview
 * Entry point for the backend application.
 * Initializes the Express server, applies middleware,
 * sets up Swagger API documentation, and registers API routes.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const setupSwagger = require('./docs/swagger');

const uploadRoutes = require('./routes/upload');
const authRoutes = require('./routes/auth');
const clientsRoutes = require('./routes/clients');
const informesRoutes = require('./routes/informes');
const invoicesRoutes = require('./routes/invoices');

const app = express();

// -----------------------------
// 🔒 1. Seguridad general (Helmet)
// -----------------------------
app.use(
  helmet({
    contentSecurityPolicy: false, // Swagger necesita desactivar CSP
    crossOriginEmbedderPolicy: false,
  })
);

// -----------------------------
// 🌍 2. CORS — controla qué frontend puede llamar a la API
// -----------------------------
const allowedOrigins = process.env.NODE_ENV === 'production'
  ? ['https://api.facturalix.com', 'https://facturalix.com', 'https://www.facturalix.com']
  : [
      'http://localhost:5173',
      'http://localhost:3001',
      'http://localhost:3000',
      'http://localhost:5500',     // ✅ Live Server de VS Code
      'http://127.0.0.1:5500'      // ✅ Variante habitual en algunos entornos
    ];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
        return callback(null, true);
    } else {
        console.warn(`🚫 Bloqueado por CORS: ${origin}`);
        return callback(new Error('CORS no permitido desde este origen'), false);
    }
  },
  credentials: true,
}));

// -----------------------------
// ⚙️ 3. Rate limiting — evita abuso de peticiones
// -----------------------------
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minuto
  max: 100, // máximo de 100 requests por IP y minuto
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api', apiLimiter);

// -----------------------------
// 🧱 4. Body parser seguro (evita payloads enormes)
// -----------------------------
app.use(express.json({ limit: '200kb' }));

// 📚 Swagger Docs
setupSwagger(app); // <-- habilita /api/docs

// 🛠️ API Routes
app.use('/api/upload', uploadRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/informes', informesRoutes);
app.use('/api/invoices', invoicesRoutes);

// 🌐 Health check (opcional)
app.get('/', (req, res) => {
  res.send('✅ Micro SaaS Facturas API is running');
});

// ⚠️ Error handling middleware
app.use((err, req, res, next) => {
  if (err.message.includes('CORS')) {
    return res.status(403).json({ error: err.message });
  }
  next(err);
});

// 🚀 Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Backend running on port ${PORT}`);
  console.log(`📚 Swagger Docs available at http://localhost:${PORT}/api/docs`);
});