import database from "../database/db.js";
import { createUserTable } from "../models/userTable.js";
import { createProductsTable } from "../models/productTable.js";
import { createOrdersTable } from "../models/ordersTable.js";
import { createOrderItemTable } from "../models/orderItemsTable.js";
import { createPaymentsTable } from "../models/paymentsTable.js";
import { createShippingInfoTable } from "../models/shippinginfoTable.js";
import { createProductReviewsTable } from "../models/productReviewsTable.js";
import { createCartTable } from "../models/cartTable.js";

async function applySchemaPatches() {
  await database.query(
    `ALTER TABLE products ADD COLUMN IF NOT EXISTS num_of_reviews INT DEFAULT 0`
  );
  await database.query(
    `CREATE UNIQUE INDEX IF NOT EXISTS reviews_product_user_unique ON reviews (product_id, user_id)`
  );
  await database.query(
    `CREATE INDEX IF NOT EXISTS idx_products_category ON products (category)`
  );
  await database.query(
    `CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders (buyer_id)`
  );
  await database.query(
    `CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id)`
  );
  await database.query(
    `CREATE INDEX IF NOT EXISTS idx_cart_user ON cart_items (user_id)`
  );
}

export async function createTable() {
  try {
    await database.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
  } catch {
    // Local Postgres often already has gen_random_uuid(); skip if not superuser.
  }

  await createUserTable();
  await createProductsTable();
  await createProductReviewsTable();
  await createOrdersTable();
  await createOrderItemTable();
  await createShippingInfoTable();
  await createPaymentsTable();
  await createCartTable();
  await applySchemaPatches();
  console.log("All tables created successfully.");
}