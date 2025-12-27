const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const fs = require("fs");

const s3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

async function uploadFileToS3({ filePath, fileName, mimeType }) {
  const fileStream = fs.createReadStream(filePath);

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_BUCKET,
    Key: `uploads/${fileName}`,
    Body: fileStream,
    ContentType: mimeType,
  });

  await s3.send(command);

  return `s3://${process.env.AWS_BUCKET}/uploads/${fileName}`;
}

module.exports = { uploadFileToS3 };