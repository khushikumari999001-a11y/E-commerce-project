import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
const firstImageUrl = (images) => {
  if (!Array.isArray(images) || images.length === 0) return "N/A";
  return images[0].url || images[0].secure_url || "N/A";
};

const PAYMENT_TYPES = ["Online", "Cash On Delivery"];
const ORDER_STATUSES = ["Processing", "Shipped", "Delivered", "Cancelled"];

const getOrderWithDetails = async (orderId) => {
  const orderResult = await database.query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  const order = orderResult.rows[0];
  if (!order) return null;

  const [items, shipping, payment] = await Promise.all([
    database.query(`SELECT * FROM order_items WHERE order_id = $1`, [orderId]),
    database.query(`SELECT * FROM shipping_info WHERE order_id = $1`, [orderId]),
    database.query(`SELECT * FROM payments WHERE order_id = $1`, [orderId]),
  ]);

  return {
    ...order,
    orderItems: items.rows,
    shippingInfo: shipping.rows[0] || null,
    paymentInfo: payment.rows[0] || null,
  };
};

const attachDetails = async (orders) => {
  return Promise.all(orders.map((order) => getOrderWithDetails(order.id)));
};

const restoreStock = async (client, orderId) => {
  const items = await client.query(
    `SELECT product_id, quantity FROM order_items WHERE order_id = $1`,
    [orderId]
  );
  for (const item of items.rows) {
    await client.query(`UPDATE products SET stock = stock + $1 WHERE id = $2`, [
      item.quantity,
      item.product_id,
    ]);
  }
};

export const newOrder = catchAsyncErrors(async (req, res, next) => {
  const { shippingInfo, orderItems, paymentInfo } = req.body;

  if (!shippingInfo || !orderItems?.length || !paymentInfo?.type) {
    return next(
      new ErrorHandler("Please provide shippingInfo, orderItems and paymentInfo.type", 400)
    );
  }

  if (!PAYMENT_TYPES.includes(paymentInfo.type)) {
    return next(new ErrorHandler("paymentInfo.type must be Online or Cash On Delivery", 400));
  }

  const { fullName, state, city, country, address, pincode, phone } = shippingInfo;
  if (!fullName || !state || !city || !country || !address || !pincode || !phone) {
    return next(new ErrorHandler("Please provide complete shipping information", 400));
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");

    let itemsPrice = 0;
    const resolvedItems = [];

    for (const item of orderItems) {
      const productId = item.product || item.productId;
      const quantity = Number(item.quantity);

      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        throw new ErrorHandler("Each item needs a valid product id and quantity", 400);
      }

      const stockResult = await client.query(
        `SELECT id, name, price, stock, images FROM products WHERE id = $1 FOR UPDATE`,
        [productId]
      );
      const product = stockResult.rows[0];
      if (!product) {
        throw new ErrorHandler("Product not found", 404);
      }
      if (product.stock < quantity) {
        throw new ErrorHandler(`Insufficient stock for ${product.name}`, 400);
      }

      const unitPrice = Number(product.price);
      itemsPrice += unitPrice * quantity;
      resolvedItems.push({
        productId: product.id,
        quantity,
        price: unitPrice,
        image: firstImageUrl(product.images),
        title: product.name,
      });
    }

    const taxPrice = Number((itemsPrice * 0.18).toFixed(2));
    const shippingPrice = itemsPrice > 4000 ? 0 : 200;
    const totalPrice = Number((itemsPrice + taxPrice + shippingPrice).toFixed(2));

    const orderResult = await client.query(
      `INSERT INTO orders (buyer_id, total_price, tax_price, shipping_price, paid_at)
       VALUES ($1, $2, $3, $4, NULL) RETURNING *`,
      [req.user.id, totalPrice, taxPrice, shippingPrice]
    );
    const order = orderResult.rows[0];

    for (const item of resolvedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price, image, title)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, item.productId, item.quantity, item.price, item.image, item.title]
      );
      await client.query(`UPDATE products SET stock = stock - $1 WHERE id = $2`, [
        item.quantity,
        item.productId,
      ]);
    }

    await client.query(
      `INSERT INTO shipping_info (order_id, full_name, state, city, country, address, pincode, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [order.id, fullName, state, city, country, address, pincode, phone]
    );

    await client.query(
      `INSERT INTO payments (order_id, payment_type, payment_status)
       VALUES ($1, $2, 'Pending')`,
      [order.id, paymentInfo.type]
    );

    await client.query(
      `DELETE FROM cart_items WHERE user_id = $1 AND product_id = ANY($2::uuid[])`,
      [req.user.id, resolvedItems.map((item) => item.productId)]
    );

    await client.query("COMMIT");

    const fullOrder = await getOrderWithDetails(order.id);
    res.status(201).json({
      success: true,
      order: fullOrder,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw error;
  } finally {
    client.release();
  }
});

export const getSingleOrder = catchAsyncErrors(async (req, res, next) => {
  const order = await getOrderWithDetails(req.params.id);

  if (!order) {
    return next(new ErrorHandler("Order not found", 404));
  }

  if (order.buyer_id !== req.user.id && req.user.role !== "Admin") {
    return next(new ErrorHandler("Not allowed to view this order", 403));
  }

  res.status(200).json({
    success: true,
    order,
  });
});

export const myOrders = catchAsyncErrors(async (req, res) => {
  const result = await database.query(
    `SELECT * FROM orders WHERE buyer_id = $1 ORDER BY created_at DESC`,
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    orders: await attachDetails(result.rows),
  });
});

export const getAllOrders = catchAsyncErrors(async (req, res) => {
  const result = await database.query(`SELECT * FROM orders ORDER BY created_at DESC`);

  res.status(200).json({
    success: true,
    orders: await attachDetails(result.rows),
  });
});

export const updateOrder = catchAsyncErrors(async (req, res, next) => {
  const { status } = req.body;

  if (!status) {
    return next(new ErrorHandler("Please provide order status", 400));
  }
  if (!ORDER_STATUSES.includes(status)) {
    return next(new ErrorHandler("Invalid order status", 400));
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");

    const current = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    const order = current.rows[0];
    if (!order) {
      throw new ErrorHandler("Order not found", 404);
    }
    if (order.order_status === "Delivered") {
      throw new ErrorHandler("Delivered orders cannot be updated", 400);
    }
    if (order.order_status === "Cancelled") {
      throw new ErrorHandler("Cancelled orders cannot be updated", 400);
    }

    const payment = await client.query(`SELECT * FROM payments WHERE order_id = $1`, [
      req.params.id,
    ]);
    const paymentInfo = payment.rows[0];

    if (status === "Shipped" || status === "Delivered") {
      if (paymentInfo?.payment_type === "Online" && paymentInfo.payment_status !== "Paid") {
        throw new ErrorHandler("Cannot ship an unpaid online order", 400);
      }
    }

    if (status === "Cancelled" && order.order_status !== "Cancelled") {
      await restoreStock(client, order.id);
    }

    if (status === "Delivered" && paymentInfo?.payment_type === "Cash On Delivery") {
      await client.query(
        `UPDATE payments SET payment_status = 'Paid' WHERE order_id = $1`,
        [order.id]
      );
      await client.query(`UPDATE orders SET paid_at = NOW() WHERE id = $1`, [order.id]);
    }

    const result = await client.query(
      `UPDATE orders SET order_status = $1 WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );

    await client.query("COMMIT");

    res.status(200).json({
      success: true,
      order: result.rows[0],
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  } finally {
    client.release();
  }
});

export const cancelMyOrder = catchAsyncErrors(async (req, res, next) => {
  const client = await database.connect();
  try {
    await client.query("BEGIN");

    const current = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [
      req.params.id,
    ]);
    const order = current.rows[0];
    if (!order) {
      throw new ErrorHandler("Order not found", 404);
    }
    if (order.buyer_id !== req.user.id) {
      throw new ErrorHandler("Not allowed to cancel this order", 403);
    }
    if (order.order_status !== "Processing") {
      throw new ErrorHandler("Only processing orders can be cancelled", 400);
    }

    await restoreStock(client, order.id);
    const result = await client.query(
      `UPDATE orders SET order_status = 'Cancelled' WHERE id = $1 RETURNING *`,
      [order.id]
    );

    await client.query("COMMIT");
    res.status(200).json({
      success: true,
      order: result.rows[0],
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  } finally {
    client.release();
  }
});