class ErrorHandler extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const errorMiddleware = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";

  if (err.code === "LIMIT_FILE_SIZE") {
    message = "File size is too large";
    statusCode = 400;
  }

  if (err.code === "23505") {
    message = "Duplicate field value entered";
    statusCode = 400;
  }

  if (err.code === "23503") {
    message = "Related record not found";
    statusCode = 400;
  }

  if (err.code === "23514") {
    message = "Invalid value for one of the fields";
    statusCode = 400;
  }

  if (err.code === "22P02") {
    message = "Invalid ID format";
    statusCode = 400;
  }

  if (err.name === "JsonWebTokenError") {
    message = "JSON Web Token is invalid. Try again";
    statusCode = 401;
  }

  if (err.name === "TokenExpiredError") {
    message = "JSON Web Token is expired. Try again";
    statusCode = 401;
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
};

export default ErrorHandler;