const { PrismaClient } = require('@prisma/client');

// Use a global variable to reuse the Prisma client in development
// to avoid exhausting DB connections when modules are reloaded.
const prisma = global.__prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma = prisma;

module.exports = prisma;
