const request = require('supertest');
const express = require('express');
const uploadRouter = require('../routes/upload');

const app = express();
app.use('/upload', uploadRouter);

describe('POST /upload', () => {
  it('should return 400 if no file is sent', async () => {
    const res = await request(app).post('/upload');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('File not received.');
  });
});