import express from "express";
import {
  processPayment,
  getStripeApiKey,
  markOrderPaid,
} from "../controllers/paymentController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.post("/payment/process", isAuthenticated, processPayment);
router.get("/stripeapikey", getStripeApiKey);
router.post("/payment/confirm", isAuthenticated, markOrderPaid);

export default router;