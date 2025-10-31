const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

/**
 * @api {get} /api/clients List all clients
 * @apiDescription Retrieves a list of all clients in the database
 * @apiExample {curl} Example usage:
 *     curl http://localhost:3001/api/clients
 * @apiSuccess {Object[]} clients List of clients
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     [
 *       {
 *         "id": 1,
 *         "name": "ACME Ltd",
 *         "email": "acme@example.com",
 *         "alias": "acme",
 *         "domain": "acme.com",
 *         "createdAt": "2025-10-29T10:00:00.000Z"
 *       }
 *     ]
 */
router.get('/', async (req, res) => {
  try {
    const clients = await prisma.client.findMany();
    res.json(clients);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

/**
 * @api {get} /api/clients/:id Get client by ID
 * @apiDescription Retrieve a single client by their ID
 * @apiParam {Number} id Client's unique ID
 * @apiExample {curl} Example usage:
 *     curl http://localhost:3001/api/clients/1
 * @apiSuccess {Object} client Client's data
 * @apiError {Object} 404 Client not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *       "id": 1,
 *       "name": "ACME Ltd",
 *       "email": "acme@example.com",
 *       "alias": "acme",
 *       "domain": "acme.com",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const client = await prisma.client.findUnique({ where: { id } });
    if (!client) return res.status(404).json({ error: 'Client not found' });
    res.json(client);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch client' });
  }
});

/**
 * @api {post} /api/clients Create new client
 * @apiDescription Create a new client in the database
 * @apiBody {String} name Client's company name
 * @apiBody {String} email Client's unique email address
 * @apiBody {String} alias Client's unique alias for the system
 * @apiBody {String} [domain] Client's domain name (optional)
 * @apiExample {curl} Example usage:
 *     curl -X POST http://localhost:3001/api/clients \
 *       -H "Content-Type: application/json" \
 *       -d '{
 *         "name": "ACME Ltd",
 *         "email": "acme@example.com",
 *         "alias": "acme",
 *         "domain": "acme.com"
 *       }'
 * @apiSuccess {Object} client Created client data
 * @apiError {Object} 400 Validation error or duplicate email/alias
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 201 Created
 *     {
 *       "id": 1,
 *       "name": "ACME Ltd",
 *       "email": "acme@example.com",
 *       "alias": "acme",
 *       "domain": "acme.com",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.post('/', express.json(), async (req, res) => {
  const { name, email, alias, domain } = req.body;
  try {
    const client = await prisma.client.create({ data: { name, email, alias, domain } });
    res.status(201).json(client);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @api {put} /api/clients/:id Update client
 * @apiDescription Update an existing client's information
 * @apiParam {Number} id Client's unique ID
 * @apiBody {String} [name] Client's company name
 * @apiBody {String} [email] Client's email address
 * @apiBody {String} [alias] Client's system alias
 * @apiBody {String} [domain] Client's domain name
 * @apiExample {curl} Example usage:
 *     curl -X PUT http://localhost:3001/api/clients/1 \
 *       -H "Content-Type: application/json" \
 *       -d '{
 *         "name": "ACME Corporation",
 *         "domain": "acmecorp.com"
 *       }'
 * @apiSuccess {Object} client Updated client data
 * @apiError {Object} 400 Validation error or duplicate email/alias
 * @apiError {Object} 404 Client not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *       "id": 1,
 *       "name": "ACME Corporation",
 *       "email": "acme@example.com",
 *       "alias": "acme",
 *       "domain": "acmecorp.com",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.put('/:id', express.json(), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const client = await prisma.client.update({ where: { id }, data: req.body });
    res.json(client);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @api {delete} /api/clients/:id Delete client
 * @apiDescription Delete a client and all their associated data
 * @apiParam {Number} id Client's unique ID
 * @apiExample {curl} Example usage:
 *     curl -X DELETE http://localhost:3001/api/clients/1
 * @apiSuccess {null} null No content
 * @apiError {Object} 400 Error if client has associated invoices
 * @apiError {Object} 404 Client not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 204 No Content
 */
router.delete('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    await prisma.client.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
