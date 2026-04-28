const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const subscriptionService = require("../services/subscriptionService");

// Ensures the authenticated user has an active, non-expired subscription.
// Attaches { subscription, plan } to req for downstream handlers.
const subscriptionMiddleware = asyncHandler(async (req, _res, next) => {
  if (!req.user) {
    throw new ApiError(401, "Authentication required");
  }

  const sub = await subscriptionService.getActiveSubscription(req.user._id);
  if (!sub) {
    throw new ApiError(403, "No active subscription. Please subscribe to continue.");
  }

  req.subscription = sub;
  req.plan = sub.plan;
  next();
});

module.exports = subscriptionMiddleware;
