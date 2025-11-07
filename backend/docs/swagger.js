// backend/docs/swagger.js
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Micro  SaaS Facturas API',
      version: '1.0.0',
      description: 'Documentación de la API para el backend de Micro SaaS Facturas',
    },
    servers: [
      {
        url:
          process.env.NODE_ENV === 'production'
            ? 'https://api.facturalix.com'
            : 'http://localhost:3001',
        description: 'Servidor API',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            email: { type: 'string' },
            role: { type: 'string' },
            clientId: { type: 'integer', nullable: true },
          },
        },
        Client: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string' },
            email: { type: 'string' },
            alias: { type: 'string' },
            domain: { type: 'string' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Invoice: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            clientId: { type: 'integer' },
            tipo: {                       // 👇 NUEVO CAMPO
              type: 'string',
              description: 'Tipo de factura: gasto o ingreso',
              enum: ['gasto', 'ingreso'],
              example: 'gasto'
            },
            proveedor: { type: 'string' },
            numeroFactura: { type: 'string' },
            fecha: { type: 'string', format: 'date' },
            importeTotal: { type: 'string' },
            iva: { type: 'string' },
            moneda: { type: 'string' },
            s3Url: { type: 'string' },
            extractedText: { type: 'string' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: [__dirname + '/../routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

function setupSwagger(app) {
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  console.log('📚 Swagger docs available at /api/docs');
}

module.exports = setupSwagger;