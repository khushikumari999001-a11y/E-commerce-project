import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";

const updateProductRatings = async (productId) => {
  const stats = await database.query(
    `SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*)::int AS total
     FROM reviews WHERE product_id = $1`,
    [productId]
  );

  await database.query(
    `UPDATE products SET ratings = $1, num_of_reviews = $2 WHERE id = $3`,
    [Number(stats.rows[0].avg_rating).toFixed(2), stats.rows[0].total, productId]
  );
};

export const createReview = catchAsyncErrors(async (req, res, next) => {
  const { productId, rating, comment } = req.body;

  if (!productId || rating == null || !comment) {
    return next(new ErrorHandler("Please provide productId, rating and comment", 400));
  }

  const numericRating = Number(rating);
  if (numericRating < 0 || numericRating > 5) {
    return next(new ErrorHandler("Rating must be between 0 and 5", 400));
  }

  const product = await database.query(`SELECT id FROM products WHERE id = $1`, [productId]);
  if (!product.rows[0]) {
    return next(new ErrorHandler("Product not found", 404));
  }

  const existing = await database.query(
    `SELECT id FROM reviews WHERE product_id = $1 AND user_id = $2`,
    [productId, req.user.id]
  );

  let review;
  if (existing.rows[0]) {
    const updated = await database.query(
      `UPDATE reviews SET rating = $1, comment = $2 WHERE id = $3 RETURNING *`,
      [numericRating, comment, existing.rows[0].id]
    );
    review = updated.rows[0];
  } else {
    const created = await database.query(
      `INSERT INTO reviews (product_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [productId, req.user.id, numericRating, comment]
    );
    review = created.rows[0];
  }

  await updateProductRatings(productId);

  res.status(existing.rows[0] ? 200 : 201).json({
    success: true,
    review,
  });
});

export const getReviews = catchAsyncErrors(async (req, res, next) => {
  const { productId } = req.query;

  if (!productId) {
    return next(new ErrorHandler("Please provide productId query param", 400));
  }

  const result = await database.query(
    `SELECT r.*, u.name AS user_name, u.avtar AS user_avatar
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC`,
    [productId]
  );

  res.status(200).json({
    success: true,
    reviews: result.rows,
  });
});

export const deleteReview = catchAsyncErrors(async (req, res, next) => {
  const id = req.params.id || req.body.id;
  if (!id) {
    return next(new ErrorHandler("Please provide review id", 400));
  }

  const review = await database.query(`SELECT * FROM reviews WHERE id = $1`, [id]);
  if (!review.rows[0]) {
    return next(new ErrorHandler("Review not found", 404));
  }

  if (review.rows[0].user_id !== req.user.id && req.user.role !== "Admin") {
    return next(new ErrorHandler("Not allowed to delete this review", 403));
  }

  await database.query(`DELETE FROM reviews WHERE id = $1`, [id]);
  await updateProductRatings(review.rows[0].product_id);

  res.status(200).json({
    success: true,
    message: "Review deleted successfully",
  });
});