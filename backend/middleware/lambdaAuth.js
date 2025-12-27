module.exports = function lambdaAuth(req, res, next) {
  const key = req.headers["x-lambda-key"];

  if (!key || key !== process.env.LAMBDA_API_KEY) {
    return res.status(401).json({ error: "Unauthorized Lambda" });
  }

  next();
};