import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";

export const getCart = catchAsyncErrors(async (req, res) => {
  const result = await database.query(
    `SELECT c.id, c.quantity, c.product_id, p.name, p.price, p.stock, p.images, p.category
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = $1
     ORDER BY c.created_at DESC`,
    [req.user.id]
  );

  const items = result.rows;
  const itemsPrice = items.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );

  res.status(200).json({
    success: true,
    cartItems: items,
    itemsPrice: Number(itemsPrice.toFixed(2)),
    itemCount: items.reduce((sum, item) => sum + Number(item.quantity), 0),
  });
});

export const addToCart = catchAsyncErrors(async (req, res, next) => {
  const productId = req.body.productId || req.body.product;
  const quantity = Number(req.body.quantity || 1);

  if (!productId) {
    return next(new ErrorHandler("Please provide productId", 400));
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return next(new ErrorHandler("Quantity must be a positive integer", 400));
  }

  const product = await database.query(`SELECT id, stock FROM products WHERE id = $1`, [
    productId,
  ]);
  if (!product.rows[0]) {
    return next(new ErrorHandler("Product not found", 404));
  }

  const existing = await database.query(
    `SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2`,
    [req.user.id, productId]
  );

  const nextQty = existing.rows[0]
    ? existing.rows[0].quantity + quantity
    : quantity;

  if (nextQty > product.rows[0].stock) {
    return next(new ErrorHandler("Not enough stock for this quantity", 400));
  }

  if (existing.rows[0]) {
    await database.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
      nextQty,
      existing.rows[0].id,
    ]);
  } else {
    await database.query(
      `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)`,
      [req.user.id, productId, quantity]
    );
  }

  const cart = await database.query(
    `SELECT c.id, c.quantity, c.product_id, p.name, p.price, p.stock, p.images, p.category
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = $1
     ORDER BY c.created_at DESC`,
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    cartItems: cart.rows,
  });
});

export const updateCartItem = catchAsyncErrors(async (req, res, next) => {
  const { quantity } = req.body;
  const qty = Number(quantity);

  if (!Number.isInteger(qty) || qty < 1) {
    return next(new ErrorHandler("Quantity must be a positive integer", 400));
  }

  const item = await database.query(
    `SELECT c.*, p.stock FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.id = $1 AND c.user_id = $2`,
    [req.params.id, req.user.id]
  );

  if (!item.rows[0]) {
    return next(new ErrorHandler("Cart item not found", 404));
  }
  if (qty > item.rows[0].stock) {
    return next(new ErrorHandler("Not enough stock for this quantity", 400));
  }

  await database.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
    qty,
    req.params.id,
  ]);

  res.status(200).json({
    success: true,
    message: "Cart updated",
  });
});

export const removeCartItem = catchAsyncErrors(async (req, res, next) => {
  const result = await database.query(
    `DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING id`,
    [req.params.id, req.user.id]
  );

  if (!result.rows[0]) {
    return next(new ErrorHandler("Cart item not found", 404));
  }

  res.status(200).json({
    success: true,
    message: "Item removed from cart",
  });
});

export const clearCart = catchAsyncErrors(async (req, res) => {
  await database.query(`DELETE FROM cart_items WHERE user_id = $1`, [req.user.id]);

  res.status(200).json({
    success: true,
    message: "Cart cleared",
  });
});