// backend/middleware/errorHandler.js

export function errorHandler(err, req, res, next) {
  console.error("API Error:", err);

  const statusCode = err.statusCode || (res.statusCode === 200 ? 500 : res.statusCode);
  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal Server Error"
  });
}

export default errorHandler;
