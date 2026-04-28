const UsageEvent = require("../models/UsageEvent");
const subscriptionService = require("./subscriptionService");

const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const startOfMonth = (d = new Date()) => {
  const x = new Date(d);
  x.setDate(1);
  x.setHours(0, 0, 0, 0);
  return x;
};

const sumTokens = async (userId, since) => {
  const result = await UsageEvent.aggregate([
    {
      $match: {
        user: typeof userId === "string"
          ? new (require("mongoose").Types.ObjectId)(userId)
          : userId,
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$totalTokens" },
      },
    },
  ]);
  return result[0]?.total || 0;
};

const getDailyUsage = (userId) => sumTokens(userId, startOfDay());
const getMonthlyUsage = (userId) => sumTokens(userId, startOfMonth());

// Gatekeeper: returns { allowed, reason, usage }.
// Used both proactively (before an AI call) and inside recordUsage to enforce limits.
const canUseTokens = async (userId, estimatedTokens = 0) => {
  const sub = await subscriptionService.getActiveSubscription(userId);
  if (!sub) {
    return {
      allowed: false,
      reason: "no_active_subscription",
      message: "No active subscription",
    };
  }

  const plan = sub.plan;
  const [dailyUsed, monthlyUsed] = await Promise.all([
    getDailyUsage(userId),
    getMonthlyUsage(userId),
  ]);

  const projectedDaily = dailyUsed + estimatedTokens;
  const projectedMonthly = monthlyUsed + estimatedTokens;

  if (projectedDaily > plan.dailyTokenLimit) {
    return {
      allowed: false,
      reason: "daily_limit_exceeded",
      message: "Daily token limit would be exceeded",
      usage: {
        dailyUsed,
        dailyLimit: plan.dailyTokenLimit,
        monthlyUsed,
        monthlyLimit: plan.monthlyTokenLimit,
      },
    };
  }

  if (projectedMonthly > plan.monthlyTokenLimit) {
    return {
      allowed: false,
      reason: "monthly_limit_exceeded",
      message: "Monthly token limit would be exceeded",
      usage: {
        dailyUsed,
        dailyLimit: plan.dailyTokenLimit,
        monthlyUsed,
        monthlyLimit: plan.monthlyTokenLimit,
      },
    };
  }

  return {
    allowed: true,
    subscription: sub,
    plan,
    usage: {
      dailyUsed,
      dailyLimit: plan.dailyTokenLimit,
      monthlyUsed,
      monthlyLimit: plan.monthlyTokenLimit,
    },
  };
};

// Records a usage event after an AI call completes.
// Re-checks the limit using the actual total to avoid recording overflow.
const recordUsage = async ({
  userId,
  subscriptionId,
  inputTokens = 0,
  outputTokens = 0,
  model,
  metadata = {},
}) => {
  const totalTokens = (inputTokens || 0) + (outputTokens || 0);

  const check = await canUseTokens(userId, totalTokens);
  if (!check.allowed) {
    return { recorded: false, ...check };
  }

  const event = await UsageEvent.create({
    user: userId,
    subscription: subscriptionId || check.subscription?._id,
    eventType: "ai_request",
    inputTokens,
    outputTokens,
    totalTokens,
    model,
    metadata,
  });

  return {
    recorded: true,
    event,
    usage: {
      dailyUsed: check.usage.dailyUsed + totalTokens,
      dailyLimit: check.usage.dailyLimit,
      monthlyUsed: check.usage.monthlyUsed + totalTokens,
      monthlyLimit: check.usage.monthlyLimit,
    },
  };
};

module.exports = {
  getDailyUsage,
  getMonthlyUsage,
  canUseTokens,
  recordUsage,
};
