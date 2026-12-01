import express from "express";
import {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cartController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.get("/cart", isAuthenticated, getCart);
router.post("/cart", isAuthenticated, addToCart);
router.put("/cart/:id", isAuthenticated, updateCartItem);
router.delete("/cart/:id", isAuthenticated, removeCartItem);
router.delete("/cart", isAuthenticated, clearCart);

export default router;