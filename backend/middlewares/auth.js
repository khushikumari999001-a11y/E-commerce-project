import jwt from "jsonwebtoken";
import database from "../database/db.js";
import ErrorHandler from "./errorMiddleware.js";
import { catchAsyncErrors } from "./catchAsyncError.js";

export const isAuthenticated = catchAsyncErrors(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const headerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;
  const token = req.cookies.token || headerToken;

  if (!token) {
    return next(new ErrorHandler("Please login to access this resource", 401));
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
  const result = await database.query(
    `SELECT id, name, email, role, avtar, created_at FROM users WHERE id = $1`,
    [decoded.id]
  );

  if (!result.rows[0]) {
    return next(new ErrorHandler("User not found", 401));
  }

  req.user = result.rows[0];
  next();
});

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(
        new ErrorHandler(`Role ${req.user.role} is not allowed to access this resource`, 403)
      );
    }
    next();
  };
};