import express from "express";
import {
  getProducts,
  getProductDetails,
  getProductCategories,
  createProduct,
  updateProduct,
  deleteProduct,
  getAdminProducts,
} from "../controllers/productController.js";
import { isAuthenticated, authorizeRoles } from "../middlewares/auth.js";

const router = express.Router();

router.get("/products", getProducts);
router.get("/products/categories", getProductCategories);
router.get("/product/:id", getProductDetails);
router.get("/admin/products", isAuthenticated, authorizeRoles("Admin"), getAdminProducts);
router.post("/admin/product/new", isAuthenticated, authorizeRoles("Admin"), createProduct);
router.put("/admin/product/:id", isAuthenticated, authorizeRoles("Admin"), updateProduct);
router.delete("/admin/product/:id", isAuthenticated, authorizeRoles("Admin"), deleteProduct);

export default router;