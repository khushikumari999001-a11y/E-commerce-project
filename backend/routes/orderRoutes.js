import express from "express";
import {
  newOrder,
  getSingleOrder,
  myOrders,
  getAllOrders,
  updateOrder,
  cancelMyOrder,
} from "../controllers/orderController.js";
import { isAuthenticated, authorizeRoles } from "../middlewares/auth.js";

const router = express.Router();

router.post("/order/new", isAuthenticated, newOrder);
router.get("/order/:id", isAuthenticated, getSingleOrder);
router.put("/order/:id/cancel", isAuthenticated, cancelMyOrder);
router.get("/orders/me", isAuthenticated, myOrders);
router.get("/admin/orders", isAuthenticated, authorizeRoles("Admin"), getAllOrders);
router.put("/admin/order/:id", isAuthenticated, authorizeRoles("Admin"), updateOrder);

export default router;