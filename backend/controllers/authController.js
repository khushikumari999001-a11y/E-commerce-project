import bcrypt from "bcrypt";
import crypto from "crypto";
import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import { sendToken, cookieOptions } from "../utils/jwtToken.js";
import { sendEmail } from "../utils/sendEmail.js";
import { uploadToCloudinary } from "../utils/cloudinary.js";

const USER_PUBLIC_FIELDS = "id, name, email, role, avtar, created_at";
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export const register = catchAsyncErrors(async (req, res, next) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return next(new ErrorHandler("Please provide name, email and password", 400));
  }

  if (name.length < 3) {
    return next(new ErrorHandler("Name must be at least 3 characters", 400));
  }

  if (!EMAIL_REGEX.test(email)) {
    return next(new ErrorHandler("Please provide a valid email", 400));
  }

  if (!password || password.length < 8) {
    return next(new ErrorHandler("Password must be at least 8 characters", 400));
  }

  const existing = await database.query(`SELECT id FROM users WHERE email = $1`, [
    email.toLowerCase(),
  ]);
  if (existing.rows[0]) {
    return next(new ErrorHandler("User already exists with this email", 400));
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await database.query(
    `INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING *`,
    [name, email.toLowerCase(), hashedPassword, "User"]
  );

  sendToken(result.rows[0], 201, res);
});

export const login = catchAsyncErrors(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new ErrorHandler("Please provide email and password", 400));
  }

  const result = await database.query(`SELECT * FROM users WHERE email = $1`, [
    email.toLowerCase(),
  ]);
  const user = result.rows[0];

  if (!user) {
    return next(new ErrorHandler("Invalid email or password", 401));
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return next(new ErrorHandler("Invalid email or password", 401));
  }

  sendToken(user, 200, res);
});

export const getUser = catchAsyncErrors(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
});

export const logout = catchAsyncErrors(async (req, res) => {
  res.cookie("token", "", cookieOptions(new Date(Date.now())));

  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
});

export const updatePassword = catchAsyncErrors(async (req, res, next) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    return next(new ErrorHandler("Please provide old and new password", 400));
  }

  if (newPassword.length < 8) {
    return next(new ErrorHandler("Password must be at least 8 characters", 400));
  }

  const result = await database.query(`SELECT * FROM users WHERE id = $1`, [req.user.id]);
  const user = result.rows[0];

  const isMatch = await bcrypt.compare(oldPassword, user.password);
  if (!isMatch) {
    return next(new ErrorHandler("Old password is incorrect", 400));
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await database.query(`UPDATE users SET password = $1 WHERE id = $2`, [
    hashedPassword,
    req.user.id,
  ]);

  sendToken({ ...user, password: hashedPassword }, 200, res);
});

export const forgotPassword = catchAsyncErrors(async (req, res, next) => {
  const { email } = req.body;
  if (!email) {
    return next(new ErrorHandler("Please provide email", 400));
  }

  const result = await database.query(`SELECT * FROM users WHERE email = $1`, [
    email.toLowerCase(),
  ]);
  const user = result.rows[0];

  if (!user) {
    return next(new ErrorHandler("User not found with this email", 404));
  }

  const resetToken = crypto.randomBytes(20).toString("hex");
  const resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex");
  const resetPasswordExpire = new Date(Date.now() + 15 * 60 * 1000);

  await database.query(
    `UPDATE users SET reset_password_token = $1, reset_password_expire = $2 WHERE id = $3`,
    [resetPasswordToken, resetPasswordExpire, user.id]
  );

  const resetUrl = `${process.env.FRONTEND_URL}/password/reset/${resetToken}`;

  try {
    await sendEmail({
      email: user.email,
      subject: "Password reset request",
      message: `Reset your password using this link (valid 15 minutes): ${resetUrl}`,
    });

    res.status(200).json({
      success: true,
      message: "Password reset email sent successfully",
    });
  } catch {
    await database.query(
      `UPDATE users SET reset_password_token = NULL, reset_password_expire = NULL WHERE id = $1`,
      [user.id]
    );
    return next(new ErrorHandler("Email could not be sent", 500));
  }
});

export const resetPassword = catchAsyncErrors(async (req, res, next) => {
  const resetPasswordToken = crypto
    .createHash("sha256")
    .update(req.params.token)
    .digest("hex");

  const result = await database.query(
    `SELECT * FROM users WHERE reset_password_token = $1 AND reset_password_expire > NOW()`,
    [resetPasswordToken]
  );
  const user = result.rows[0];

  if (!user) {
    return next(new ErrorHandler("Reset token is invalid or expired", 400));
  }

  if (!req.body.password || req.body.password.length < 8) {
    return next(new ErrorHandler("Password must be at least 8 characters", 400));
  }

  const hashedPassword = await bcrypt.hash(req.body.password, 10);
  await database.query(
    `UPDATE users SET password = $1, reset_password_token = NULL, reset_password_expire = NULL WHERE id = $2`,
    [hashedPassword, user.id]
  );

  sendToken({ ...user, password: hashedPassword }, 200, res);
});

export const updateProfile = catchAsyncErrors(async (req, res, next) => {
  const { name, email } = req.body;
  const fields = [];
  const values = [];
  let idx = 1;

  if (name) {
    if (name.length < 3) {
      return next(new ErrorHandler("Name must be at least 3 characters", 400));
    }
    fields.push(`name = $${idx++}`);
    values.push(name);
  }

  if (email) {
    if (!EMAIL_REGEX.test(email)) {
      return next(new ErrorHandler("Please provide a valid email", 400));
    }
    fields.push(`email = $${idx++}`);
    values.push(email.toLowerCase());
  }

  if (req.files?.avatar) {
    const image = await uploadToCloudinary(req.files.avatar.tempFilePath, "avatars");
    fields.push(`avtar = $${idx++}::jsonb`);
    values.push(JSON.stringify(image));
  }

  if (fields.length === 0) {
    return next(new ErrorHandler("Nothing to update", 400));
  }

  values.push(req.user.id);
  const result = await database.query(
    `UPDATE users SET ${fields.join(", ")} WHERE id = $${idx} RETURNING ${USER_PUBLIC_FIELDS}`,
    values
  );

  res.status(200).json({
    success: true,
    user: result.rows[0],
  });
});

export const getAllUsers = catchAsyncErrors(async (req, res) => {
  const result = await database.query(
    `SELECT ${USER_PUBLIC_FIELDS} FROM users ORDER BY created_at DESC`
  );

  res.status(200).json({
    success: true,
    users: result.rows,
  });
});

export const getSingleUser = catchAsyncErrors(async (req, res, next) => {
  const result = await database.query(
    `SELECT ${USER_PUBLIC_FIELDS} FROM users WHERE id = $1`,
    [req.params.id]
  );

  if (!result.rows[0]) {
    return next(new ErrorHandler("User not found", 404));
  }

  res.status(200).json({
    success: true,
    user: result.rows[0],
  });
});

export const updateUserRole = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.body;
  if (!role || !["User", "Admin"].includes(role)) {
    return next(new ErrorHandler("Role must be User or Admin", 400));
  }

  const result = await database.query(
    `UPDATE users SET role = $1 WHERE id = $2 RETURNING ${USER_PUBLIC_FIELDS}`,
    [role, req.params.id]
  );

  if (!result.rows[0]) {
    return next(new ErrorHandler("User not found", 404));
  }

  res.status(200).json({
    success: true,
    user: result.rows[0],
  });
});

export const deleteUser = catchAsyncErrors(async (req, res, next) => {
  if (req.params.id === req.user.id) {
    return next(new ErrorHandler("You cannot delete your own account from admin panel", 400));
  }

  const result = await database.query(`DELETE FROM users WHERE id = $1 RETURNING id`, [
    req.params.id,
  ]);

  if (!result.rows[0]) {
    return next(new ErrorHandler("User not found", 404));
  }

  res.status(200).json({
    success: true,
    message: "User deleted successfully",
  });
});