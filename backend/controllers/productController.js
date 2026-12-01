import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import { uploadToCloudinary } from "../utils/cloudinary.js";

const uploadProductImages = async (files) => {
  if (!files?.images) return [];

  const list = Array.isArray(files.images) ? files.images : [files.images];
  const uploaded = [];

  for (const file of list) {
    const image = await uploadToCloudinary(file.tempFilePath, "products");
    uploaded.push(image);
  }

  return uploaded;
};

export const getProducts = catchAsyncErrors(async (req, res) => {
  const {
    keyword,
    category,
    page = 1,
    limit = 12,
    minPrice,
    maxPrice,
    ratings,
    sort,
  } = req.query;

  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (keyword) {
    conditions.push(`(name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`);
    values.push(`%${keyword}%`);
    paramIndex++;
  }

  if (category) {
    conditions.push(`category = $${paramIndex}`);
    values.push(category);
    paramIndex++;
  }

  if (minPrice != null && minPrice !== "") {
    conditions.push(`price >= $${paramIndex}`);
    values.push(Number(minPrice));
    paramIndex++;
  }

  if (maxPrice != null && maxPrice !== "") {
    conditions.push(`price <= $${paramIndex}`);
    values.push(Number(maxPrice));
    paramIndex++;
  }

  if (ratings != null && ratings !== "") {
    conditions.push(`ratings >= $${paramIndex}`);
    values.push(Number(ratings));
    paramIndex++;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  let orderBy = "created_at DESC";
  if (sort === "price_asc") orderBy = "price ASC";
  if (sort === "price_desc") orderBy = "price DESC";
  if (sort === "rating") orderBy = "ratings DESC";

  const countResult = await database.query(
    `SELECT COUNT(*)::int AS total FROM products ${whereClause}`,
    values
  );
  const total = countResult.rows[0].total;

  values.push(safeLimit, offset);
  const productsResult = await database.query(
    `SELECT * FROM products ${whereClause} ORDER BY ${orderBy} LIMIT $${paramIndex} OFFSET $${
      paramIndex + 1
    }`,
    values
  );

  res.status(200).json({
    success: true,
    products: productsResult.rows,
    productsCount: total,
    resultPerPage: safeLimit,
    currentPage: safePage,
    totalPages: Math.ceil(total / safeLimit) || 1,
  });
});

export const getProductCategories = catchAsyncErrors(async (req, res) => {
  const result = await database.query(
    `SELECT DISTINCT category FROM products ORDER BY category ASC`
  );

  res.status(200).json({
    success: true,
    categories: result.rows.map((row) => row.category),
  });
});

export const getProductDetails = catchAsyncErrors(async (req, res, next) => {
  const result = await database.query(`SELECT * FROM products WHERE id = $1`, [
    req.params.id,
  ]);

  if (!result.rows[0]) {
    return next(new ErrorHandler("Product not found", 404));
  }

  const reviews = await database.query(
    `SELECT r.*, u.name AS user_name, u.avtar AS user_avatar
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC`,
    [req.params.id]
  );

  res.status(200).json({
    success: true,
    product: { ...result.rows[0], reviews: reviews.rows },
  });
});

export const createProduct = catchAsyncErrors(async (req, res, next) => {
  const { name, description, price, category, stock } = req.body;

  if (!name || !description || price == null || !category || stock == null) {
    return next(
      new ErrorHandler("Please provide name, description, price, category and stock", 400)
    );
  }

  if (Number(price) < 0 || Number(stock) < 0) {
    return next(new ErrorHandler("Price and stock cannot be negative", 400));
  }

  const images = await uploadProductImages(req.files);

  const result = await database.query(
    `INSERT INTO products (name, description, price, category, stock, images, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) RETURNING *`,
    [
      name,
      description,
      Number(price),
      category,
      Number(stock),
      JSON.stringify(images),
      req.user.id,
    ]
  );

  res.status(201).json({
    success: true,
    product: result.rows[0],
  });
});

export const updateProduct = catchAsyncErrors(async (req, res, next) => {
  const existing = await database.query(`SELECT * FROM products WHERE id = $1`, [
    req.params.id,
  ]);

  if (!existing.rows[0]) {
    return next(new ErrorHandler("Product not found", 404));
  }

  const product = existing.rows[0];
  const images = req.files?.images
    ? await uploadProductImages(req.files)
    : product.images;

  const result = await database.query(
    `UPDATE products SET
      name = COALESCE($1, name),
      description = COALESCE($2, description),
      price = COALESCE($3, price),
      category = COALESCE($4, category),
      stock = COALESCE($5, stock),
      images = $6::jsonb
     WHERE id = $7 RETURNING *`,
    [
      req.body.name ?? null,
      req.body.description ?? null,
      req.body.price != null ? Number(req.body.price) : null,
      req.body.category ?? null,
      req.body.stock != null ? Number(req.body.stock) : null,
      JSON.stringify(images),
      req.params.id,
    ]
  );

  res.status(200).json({
    success: true,
    product: result.rows[0],
  });
});

export const deleteProduct = catchAsyncErrors(async (req, res, next) => {
  const ordered = await database.query(
    `SELECT id FROM order_items WHERE product_id = $1 LIMIT 1`,
    [req.params.id]
  );

  if (ordered.rows[0]) {
    return next(
      new ErrorHandler("Cannot delete a product that already exists in orders", 400)
    );
  }

  const result = await database.query(`DELETE FROM products WHERE id = $1 RETURNING id`, [
    req.params.id,
  ]);

  if (!result.rows[0]) {
    return next(new ErrorHandler("Product not found", 404));
  }

  res.status(200).json({
    success: true,
    message: "Product deleted successfully",
  });
});

export const getAdminProducts = catchAsyncErrors(async (req, res) => {
  const result = await database.query(`SELECT * FROM products ORDER BY created_at DESC`);

  res.status(200).json({
    success: true,
    products: result.rows,
  });
});