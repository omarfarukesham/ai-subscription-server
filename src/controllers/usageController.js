const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const usageService = require("../services/usageService");
const subscriptionService = require("../services/subscriptionService");

// GET /api/usage/me
const getMyUsage = asyncHandler(async (req, res) => {
  const sub = await subscriptionService.getActiveSubscription(req.user._id);
  const [dailyUsed, monthlyUsed] = await Promise.all([
    usageService.getDailyUsage(req.user._id),
    usageService.getMonthlyUsage(req.user._id),
  ]);

  res.json({
    success: true,
    data: {
      hasActiveSubscription: !!sub,
      usage: {
        dailyUsed,
        dailyLimit: sub?.plan?.dailyTokenLimit || 0,
        monthlyUsed,
        monthlyLimit: sub?.plan?.monthlyTokenLimit || 0,
      },
    },
  });
});

// POST /api/usage/check
const checkUsage = asyncHandler(async (req, res) => {
  const estimatedTokens = Number(req.body?.estimatedTokens) || 0;
  if (estimatedTokens < 0) {
    throw new ApiError(400, "estimatedTokens must be a non-negative number");
  }
  const result = await usageService.canUseTokens(req.user._id, estimatedTokens);
  res.json({ success: true, data: result });
});

// POST /api/usage/record
// Records actual token consumption. Service blocks if recording would
// push usage past daily/monthly plan limits.
const recordUsage = asyncHandler(async (req, res) => {
  const {
    inputTokens = 0,
    outputTokens = 0,
    model,
    metadata = {},
  } = req.body || {};

  if (
    typeof inputTokens !== "number" ||
    typeof outputTokens !== "number" ||
    inputTokens < 0 ||
    outputTokens < 0
  ) {
    throw new ApiError(400, "inputTokens and outputTokens must be >= 0");
  }

  const result = await usageService.recordUsage({
    userId: req.user._id,
    subscriptionId: req.subscription?._id,
    inputTokens,
    outputTokens,
    model,
    metadata,
  });

  if (!result.recorded) {
    return res.status(403).json({
      success: false,
      message: result.message || "Usage limit exceeded",
      errors: [{ reason: result.reason }],
      data: result.usage ? { usage: result.usage } : undefined,
    });
  }

  res.status(201).json({
    success: true,
    message: "Usage recorded",
    data: { event: result.event, usage: result.usage },
  });
});

module.exports = { getMyUsage, checkUsage, recordUsage };
