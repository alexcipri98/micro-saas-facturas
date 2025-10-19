const path = require('path');
const { convertPDFToImages } = require('../utils/pdfConverter');

describe('convertPDFToImages', () => {
  it('should return an array of image paths', async () => {
    const samplePDF = path.join(__dirname, 'sample.pdf'); // usa un mock
    const result = await convertPDFToImages(samplePDF);
    expect(Array.isArray(result)).toBe(true);
  });
});