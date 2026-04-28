const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const subscriptionService = require("../services/subscriptionService");
const usageService = require("../services/usageService");

// GET /api/subscriptions/me
const getMine = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.getLatestSubscription(
    req.user._id
  );
  res.json({ success: true, data: { subscription } });
});

// GET /api/subscriptions/status
const getStatus = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.getActiveSubscription(
    req.user._id
  );

  if (!subscription) {
    return res.json({
      success: true,
      data: {
        hasActiveSubscription: false,
        subscription: null,
        plan: null,
        usage: {
          dailyUsed: 0,
          dailyLimit: 0,
          monthlyUsed: 0,
          monthlyLimit: 0,
        },
      },
    });
  }

  const [dailyUsed, monthlyUsed] = await Promise.all([
    usageService.getDailyUsage(req.user._id),
    usageService.getMonthlyUsage(req.user._id),
  ]);

  res.json({
    success: true,
    data: {
      hasActiveSubscription: true,
      subscription,
      plan: subscription.plan,
      usage: {
        dailyUsed,
        dailyLimit: subscription.plan.dailyTokenLimit,
        monthlyUsed,
        monthlyLimit: subscription.plan.monthlyTokenLimit,
      },
    },
  });
});

// POST /api/subscriptions/cancel
const cancelMine = asyncHandler(async (req, res) => {
  const sub = await subscriptionService.getActiveSubscription(req.user._id);
  if (!sub) throw new ApiError(404, "No active subscription to cancel");
  const cancelled = await subscriptionService.cancelSubscription(sub._id);
  res.json({
    success: true,
    message: "Subscription cancelled",
    data: { subscription: cancelled },
  });
});

module.exports = { getMine, getStatus, cancelMine };
