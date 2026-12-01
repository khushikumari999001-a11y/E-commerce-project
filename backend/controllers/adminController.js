import database from "../database/db.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";

export const getDashboardStats = catchAsyncErrors(async (req, res) => {
  const [users, products, orders, revenue, recentOrders] = await Promise.all([
    database.query(`SELECT COUNT(*)::int AS total FROM users`),
    database.query(`SELECT COUNT(*)::int AS total FROM products`),
    database.query(`SELECT COUNT(*)::int AS total FROM orders`),
    database.query(
      `SELECT COALESCE(SUM(total_price), 0)::numeric AS total
       FROM orders
       WHERE order_status != 'Cancelled'`
    ),
    database.query(
      `SELECT * FROM orders ORDER BY created_at DESC LIMIT 8`
    ),
  ]);

  const statusCounts = await database.query(
    `SELECT order_status, COUNT(*)::int AS total
     FROM orders
     GROUP BY order_status`
  );

  res.status(200).json({
    success: true,
    stats: {
      users: users.rows[0].total,
      products: products.rows[0].total,
      orders: orders.rows[0].total,
      totalAmount: Number(revenue.rows[0].total),
      ordersByStatus: statusCounts.rows,
      recentOrders: recentOrders.rows,
    },
  });
});