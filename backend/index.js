/**
 * @fileoverview
 * Entry point for the backend application.
 * Initializes the Express server, applies middleware,
 * sets up Swagger API documentation, and registers API routes.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const setupSwagger = require('./docs/swagger');

const uploadRoutes = require('./routes/upload');
const authRoutes = require('./routes/auth');
const clientsRoutes = require('./routes/clients');
const invoicesRoutes = require('./routes/invoices');

const app = express();

// 🧩 Middlewares
app.use(cors());
app.use(express.json()); // para procesar JSON en body

// 📚 Swagger Docs
setupSwagger(app); // <-- habilita /api/docs

// 🛠️ API Routes
app.use('/api/upload', uploadRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/invoices', invoicesRoutes);

// 🌐 Health check (opcional)
app.get('/', (req, res) => {
  res.send('✅ Micro SaaS Facturas API is running');
});

// 🚀 Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Backend running on port ${PORT}`);
  console.log(`📚 Swagger Docs available at http://localhost:${PORT}/api/docs`);
});