import express from "express";
import { createReview, getReviews, deleteReview } from "../controllers/reviewController.js";
import { isAuthenticated } from "../middlewares/auth.js";

const router = express.Router();

router.put("/review", isAuthenticated, createReview);
router.post("/review", isAuthenticated, createReview);
router.get("/reviews", getReviews);
router.delete("/review/:id", isAuthenticated, deleteReview);

export default router;