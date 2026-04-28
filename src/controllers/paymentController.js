const mongoose = require("mongoose");
const Payment = require("../models/Payment");
const Plan = require("../models/Plan");
const Subscription = require("../models/Subscription");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const subscriptionService = require("../services/subscriptionService");

const PAYMENT_METHODS = [
  "manual",
  "bkash",
  "nagad",
  "rocket",
  "sslcommerz",
  "stripe",
];

// POST /api/payments/create
// Creates a pending Payment + pending Subscription. Subscription is activated
// only after admin verification.
const createPayment = asyncHandler(async (req, res) => {
  const {
    planId,
    paymentMethod = "manual",
    transactionId,
    senderNumber,
    screenshotUrl,
  } = req.body || {};

  if (!planId || !mongoose.isValidObjectId(planId)) {
    throw new ApiError(400, "Valid planId is required");
  }
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new ApiError(400, "Invalid paymentMethod");
  }

  const plan = await Plan.findOne({ _id: planId, isActive: true });
  if (!plan) throw new ApiError(404, "Plan not found or inactive");

  // Block stacking another pending payment for the same plan
  const existingPending = await Payment.findOne({
    user: req.user._id,
    plan: plan._id,
    status: "pending",
  });
  if (existingPending) {
    throw new ApiError(
      409,
      "You already have a pending payment for this plan. Please wait for verification."
    );
  }

  const subscription = await Subscription.create({
    user: req.user._id,
    plan: plan._id,
    status: "pending",
    autoRenew: false,
  });

  const payment = await Payment.create({
    user: req.user._id,
    plan: plan._id,
    subscription: subscription._id,
    amount: plan.price,
    currency: plan.currency,
    status: "pending",
    paymentMethod,
    transactionId,
    senderNumber,
    screenshotUrl,
  });

  subscription.payment = payment._id;
  await subscription.save();

  res.status(201).json({
    success: true,
    message: "Payment submitted. Awaiting admin verification.",
    data: { payment, subscription },
  });
});

// GET /api/payments/me
const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ user: req.user._id })
    .populate("plan")
    .populate("subscription")
    .sort({ createdAt: -1 });
  res.json({ success: true, data: { payments } });
});

// GET /api/payments/admin
const adminListPayments = asyncHandler(async (req, res) => {
  const filter = {};
  const { status } = req.query;
  if (status) {
    if (!["pending", "verified", "rejected", "refunded"].includes(status)) {
      throw new ApiError(400, "Invalid status filter");
    }
    filter.status = status;
  }
  const payments = await Payment.find(filter)
    .populate("user", "name email role")
    .populate("plan")
    .populate("subscription")
    .sort({ createdAt: -1 });
  res.json({ success: true, data: { payments } });
});

// PATCH /api/payments/admin/:paymentId/verify
// Marks payment verified, then activates the linked subscription for 30 days.
// Any other active subscription on the same user is expired by the service.
const adminVerifyPayment = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new ApiError(400, "Invalid paymentId");
  }
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new ApiError(404, "Payment not found");
  if (payment.status !== "pending") {
    throw new ApiError(409, `Payment is already ${payment.status}`);
  }
  if (!payment.subscription) {
    throw new ApiError(500, "Payment has no linked subscription");
  }

  const activated = await subscriptionService.activateSubscription(
    payment.subscription,
    30
  );
  if (!activated) throw new ApiError(404, "Linked subscription not found");

  payment.status = "verified";
  payment.verifiedBy = req.user._id;
  payment.verifiedAt = new Date();
  await payment.save();

  res.json({
    success: true,
    message: "Payment verified and subscription activated",
    data: { payment, subscription: activated },
  });
});

// PATCH /api/payments/admin/:paymentId/reject
const adminRejectPayment = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const { adminNote } = req.body || {};
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new ApiError(400, "Invalid paymentId");
  }
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new ApiError(404, "Payment not found");
  if (payment.status !== "pending") {
    throw new ApiError(409, `Payment is already ${payment.status}`);
  }

  payment.status = "rejected";
  payment.adminNote = adminNote || "";
  payment.verifiedBy = req.user._id;
  payment.verifiedAt = new Date();
  await payment.save();

  // Cancel any pending subscription tied to this rejected payment
  if (payment.subscription) {
    await Subscription.findOneAndUpdate(
      { _id: payment.subscription, status: "pending" },
      { status: "cancelled", cancelledAt: new Date() }
    );
  }

  res.json({
    success: true,
    message: "Payment rejected",
    data: { payment },
  });
});

module.exports = {
  createPayment,
  getMyPayments,
  adminListPayments,
  adminVerifyPayment,
  adminRejectPayment,
};
