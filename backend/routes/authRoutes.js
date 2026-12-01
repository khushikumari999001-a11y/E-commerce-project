import express from "express";
import {
  register,
  login,
  logout,
  getUser,
  updatePassword,
  forgotPassword,
  resetPassword,
  updateProfile,
  getAllUsers,
  getSingleUser,
  updateUserRole,
  deleteUser,
} from "../controllers/authController.js";
import { getDashboardStats } from "../controllers/adminController.js";
import { isAuthenticated, authorizeRoles } from "../middlewares/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/logout", isAuthenticated, logout);
router.get("/me", isAuthenticated, getUser);
router.put("/password/update", isAuthenticated, updatePassword);
router.post("/password/forgot", forgotPassword);
router.put("/password/reset/:token", resetPassword);
router.put("/profile/update", isAuthenticated, updateProfile);

router.get("/admin/stats", isAuthenticated, authorizeRoles("Admin"), getDashboardStats);
router.get("/admin/users", isAuthenticated, authorizeRoles("Admin"), getAllUsers);
router.get("/admin/user/:id", isAuthenticated, authorizeRoles("Admin"), getSingleUser);
router.put("/admin/user/:id", isAuthenticated, authorizeRoles("Admin"), updateUserRole);
router.delete("/admin/user/:id", isAuthenticated, authorizeRoles("Admin"), deleteUser);

export default router;