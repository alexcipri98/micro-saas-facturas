/**
 * @fileoverview
 * Entry point for the backend application.
 * Initializes the Express server, applies middleware,
 * and registers API routes for PDF upload and text extraction.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const uploadRoutes = require('./routes/upload');
const authRoutes = require('./routes/auth');
const clientsRoutes = require('./routes/clients');
const invoicesRoutes = require('./routes/invoices');

const app = express();
app.use(cors());

// Routes
app.use('/upload', uploadRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/invoices', invoicesRoutes);

const PORT = 3001;
app.listen(PORT, () => console.log(`🚀 Backend running on port ${PORT}`));