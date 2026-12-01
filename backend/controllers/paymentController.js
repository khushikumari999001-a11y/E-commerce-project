import Stripe from "stripe";
import database from "../database/db.js";
import ErrorHandler from "../middlewares/errorMiddleware.js";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";

const isStripeConfigured = () => {
  const key = process.env.STRIPE_SECRET_KEY || "";
  return key.startsWith("sk_");
};

const getStripe = () => {
  if (!isStripeConfigured()) {
    throw new ErrorHandler("Stripe is not configured. Set a real STRIPE_SECRET_KEY", 503);
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY);
};

export const processPayment = catchAsyncErrors(async (req, res, next) => {
  const { orderId } = req.body;
  if (!orderId) {
    return next(new ErrorHandler("Please provide orderId", 400));
  }

  const orderResult = await database.query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  const order = orderResult.rows[0];
  if (!order) {
    return next(new ErrorHandler("Order not found", 404));
  }
  if (order.buyer_id !== req.user.id) {
    return next(new ErrorHandler("Not allowed", 403));
  }
  if (order.order_status === "Cancelled") {
    return next(new ErrorHandler("Cannot pay for a cancelled order", 400));
  }

  const paymentResult = await database.query(`SELECT * FROM payments WHERE order_id = $1`, [
    orderId,
  ]);
  const payment = paymentResult.rows[0];
  if (!payment || payment.payment_type !== "Online") {
    return next(new ErrorHandler("This order is not an online payment order", 400));
  }
  if (payment.payment_status === "Paid") {
    return next(new ErrorHandler("Order is already paid", 400));
  }

  const stripe = getStripe();
  const paymentIntent = await stripe.paymentIntents.create({
    amount: Math.round(Number(order.total_price) * 100),
    currency: "inr",
    metadata: { orderId: order.id, userId: req.user.id },
    receipt_email: req.user.email,
  });

  await database.query(`UPDATE payments SET payment_intent_id = $1 WHERE order_id = $2`, [
    paymentIntent.id,
    orderId,
  ]);

  res.status(200).json({
    success: true,
    clientSecret: paymentIntent.client_secret,
  });
});

export const getStripeApiKey = catchAsyncErrors(async (req, res, next) => {
  const key = process.env.STRIPE_FRONTEND_KEY || "";
  if (!key.startsWith("pk_")) {
    return next(new ErrorHandler("Stripe publishable key is not configured", 503));
  }

  res.status(200).json({
    success: true,
    stripeApiKey: key,
  });
});

export const markOrderPaid = catchAsyncErrors(async (req, res, next) => {
  const { orderId, paymentIntentId } = req.body;

  if (!orderId || !paymentIntentId) {
    return next(new ErrorHandler("Please provide orderId and paymentIntentId", 400));
  }

  const orderResult = await database.query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  const order = orderResult.rows[0];
  if (!order) {
    return next(new ErrorHandler("Order not found", 404));
  }
  if (order.buyer_id !== req.user.id) {
    return next(new ErrorHandler("Not allowed", 403));
  }

  const stripe = getStripe();
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

  if (paymentIntent.status !== "succeeded") {
    return next(new ErrorHandler("Payment has not succeeded yet", 400));
  }
  if (paymentIntent.metadata?.orderId !== orderId) {
    return next(new ErrorHandler("Payment does not belong to this order", 400));
  }

  await database.query(`UPDATE orders SET paid_at = NOW() WHERE id = $1`, [orderId]);
  await database.query(
    `UPDATE payments SET payment_status = 'Paid', payment_intent_id = $1 WHERE order_id = $2`,
    [paymentIntent.id, orderId]
  );

  res.status(200).json({
    success: true,
    message: "Payment recorded successfully",
  });
});

export const stripeWebhook = catchAsyncErrors(async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!webhookSecret.startsWith("whsec_")) {
    return res.status(400).send("Webhook secret is not configured");
  }

  const stripe = getStripe();
  const sig = req.headers["stripe-signature"];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "payment_intent.succeeded") {
    const paymentIntent = event.data.object;
    const orderId = paymentIntent.metadata?.orderId;

    if (orderId) {
      await database.query(`UPDATE orders SET paid_at = NOW() WHERE id = $1`, [orderId]);
      await database.query(
        `UPDATE payments SET payment_status = 'Paid', payment_intent_id = $2 WHERE order_id = $1`,
        [orderId, paymentIntent.id]
      );
    }
  }

  res.status(200).json({ received: true });
});