import jwt from "jsonwebtoken";

export const cookieOptions = (expires) => ({
  expires,
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV === "production",
});

export const sendToken = (user, statusCode, res) => {
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET_KEY, {
    expiresIn: process.env.JWT_EXPIRES_IN || "30d",
  });

  const cookieDays = Number(process.env.COOKIE_EXPIRES_IN) || 30;
  const options = cookieOptions(
    new Date(Date.now() + cookieDays * 24 * 60 * 60 * 1000)
  );

  const { password, reset_password_token, reset_password_expire, ...safeUser } =
    user;

  res.status(statusCode).cookie("token", token, options).json({
    success: true,
    user: safeUser,
    token,
  });
};