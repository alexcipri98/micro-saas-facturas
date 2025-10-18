require('dotenv').config();
const express = require('express');
const cors = require('cors');

const uploadRoutes = require('./routes/upload');

const app = express();
app.use(cors());

// Rutas
app.use('/upload', uploadRoutes);

const PORT = 3001;
app.listen(PORT, () => console.log(`Backend corriendo en puerto ${PORT}`));