const mongoose = require("mongoose");
const User = require("../models/User");
const Plan = require("../models/Plan");
const Subscription = require("../models/Subscription");
const Payment = require("../models/Payment");
const UsageEvent = require("../models/UsageEvent");
const CliSession = require("../models/CliSession");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const usageService = require("../services/usageService");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Returns null-safe summary fields for a subscription used in admin lists.
const summarizeSubscription = (sub) => {
  if (!sub) return null;
  const now = Date.now();
  const endsAt = sub.endsAt ? new Date(sub.endsAt).getTime() : null;
  const daysRemaining =
    endsAt && sub.status === "active"
      ? Math.max(0, Math.ceil((endsAt - now) / MS_PER_DAY))
      : 0;

  return {
    _id: sub._id,
    status: sub.status,
    startsAt: sub.startsAt,
    endsAt: sub.endsAt,
    cancelledAt: sub.cancelledAt,
    autoRenew: sub.autoRenew,
    daysRemaining,
    isExpiringSoon: daysRemaining > 0 && daysRemaining <= 7,
    plan: sub.plan
      ? {
          _id: sub.plan._id,
          name: sub.plan.name,
          slug: sub.plan.slug,
          price: sub.plan.price,
          currency: sub.plan.currency,
          billingCycle: sub.plan.billingCycle,
        }
      : null,
  };
};

// GET /api/admin/dashboard — high-level counts + revenue snapshot
const getDashboard = asyncHandler(async (_req, res) => {
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [
    totalUsers,
    activeUsers,
    adminUsers,
    totalPlans,
    activeSubs,
    pendingSubs,
    expiredSubs,
    cancelledSubs,
    pendingPayments,
    verifiedPaymentsThisMonth,
    revenueAgg,
    activeCliSessions,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ role: "admin" }),
    Plan.countDocuments({ isActive: true }),
    Subscription.countDocuments({ status: "active" }),
    Subscription.countDocuments({ status: "pending" }),
    Subscription.countDocuments({ status: "expired" }),
    Subscription.countDocuments({ status: "cancelled" }),
    Payment.countDocuments({ status: "pending" }),
    Payment.countDocuments({
      status: "verified",
      verifiedAt: { $gte: startOfMonth },
    }),
    Payment.aggregate([
      { $match: { status: "verified", verifiedAt: { $gte: startOfMonth } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    CliSession.countDocuments({ isActive: true }),
  ]);

  res.json({
    success: true,
    data: {
      users: { total: totalUsers, active: activeUsers, admins: adminUsers },
      plans: { active: totalPlans },
      subscriptions: {
        active: activeSubs,
        pending: pendingSubs,
        expired: expiredSubs,
        cancelled: cancelledSubs,
      },
      payments: {
        pending: pendingPayments,
        verifiedThisMonth: verifiedPaymentsThisMonth,
      },
      revenue: {
        thisMonth: revenueAgg[0]?.total || 0,
        currency: "BDT",
      },
      cli: { activeSessions: activeCliSessions },
    },
  });
});

// GET /api/admin/users — paginated user list with subscription summary
// Query: page, limit, role, isActive, subscriptionStatus, search
const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined)
    filter.isActive = req.query.isActive === "true";
  if (req.query.search) {
    const re = new RegExp(String(req.query.search).trim(), "i");
    filter.$or = [{ name: re }, { email: re }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  // Pull the most recent subscription for each user in a single query
  const userIds = users.map((u) => u._id);
  const subs = await Subscription.find({ user: { $in: userIds } })
    .sort({ createdAt: -1 })
    .populate("plan");

  const latestByUser = new Map();
  for (const s of subs) {
    const key = String(s.user);
    if (!latestByUser.has(key)) latestByUser.set(key, s);
  }

  // Optional filter by subscription status
  const subStatusFilter = req.query.subscriptionStatus;

  const enriched = users
    .map((u) => {
      const latest = latestByUser.get(String(u._id));
      return {
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        isEmailVerified: u.isEmailVerified,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        subscription: summarizeSubscription(latest),
      };
    })
    .filter((u) =>
      subStatusFilter
        ? u.subscription && u.subscription.status === subStatusFilter
        : true
    );

  res.json({
    success: true,
    data: {
      users: enriched,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

// GET /api/admin/users/:id — full picture of one user
const getUserDetail = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid user id");
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, "User not found");

  const [subscriptions, payments, cliSessions, dailyUsed, monthlyUsed, totalPaidAgg] =
    await Promise.all([
      Subscription.find({ user: user._id })
        .populate("plan")
        .sort({ createdAt: -1 }),
      Payment.find({ user: user._id })
        .populate("plan")
        .populate("subscription")
        .sort({ createdAt: -1 }),
      CliSession.find({ user: user._id }).sort({ createdAt: -1 }),
      usageService.getDailyUsage(user._id),
      usageService.getMonthlyUsage(user._id),
      Payment.aggregate([
        {
          $match: {
            user: new mongoose.Types.ObjectId(user._id),
            status: "verified",
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
    ]);

  const activeSub = subscriptions.find(
    (s) => s.status === "active" && s.endsAt && s.endsAt.getTime() > Date.now()
  );

  res.json({
    success: true,
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        isEmailVerified: user.isEmailVerified,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      currentSubscription: summarizeSubscription(activeSub),
      subscriptions: subscriptions.map((s) => ({
        ...summarizeSubscription(s),
        createdAt: s.createdAt,
      })),
      payments,
      cliSessions,
      usage: {
        dailyUsed,
        dailyLimit: activeSub?.plan?.dailyTokenLimit || 0,
        monthlyUsed,
        monthlyLimit: activeSub?.plan?.monthlyTokenLimit || 0,
      },
      financials: {
        totalPaid: totalPaidAgg[0]?.total || 0,
        currency: "BDT",
      },
    },
  });
});

// PATCH /api/admin/users/:id — toggle isActive or change role
const updateUser = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid user id");
  }

  const { isActive, role } = req.body || {};
  const update = {};
  if (typeof isActive === "boolean") update.isActive = isActive;
  if (role) {
    if (!["user", "admin"].includes(role)) {
      throw new ApiError(400, "role must be 'user' or 'admin'");
    }
    update.role = role;
  }
  if (Object.keys(update).length === 0) {
    throw new ApiError(400, "Provide isActive and/or role to update");
  }

  // Don't let an admin demote/deactivate themselves and lock out
  if (String(req.params.id) === String(req.user._id)) {
    if (update.role === "user" || update.isActive === false) {
      throw new ApiError(400, "You cannot demote or deactivate your own admin account");
    }
  }

  const user = await User.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  });
  if (!user) throw new ApiError(404, "User not found");

  res.json({
    success: true,
    message: "User updated",
    data: { user },
  });
});

// GET /api/admin/subscriptions — list all subscriptions
// Query: status, page, limit, expiringInDays
const listSubscriptions = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) {
    if (
      !["pending", "active", "expired", "cancelled", "suspended"].includes(
        req.query.status
      )
    ) {
      throw new ApiError(400, "Invalid status filter");
    }
    filter.status = req.query.status;
  }

  if (req.query.expiringInDays) {
    const days = parseInt(req.query.expiringInDays, 10);
    if (!Number.isNaN(days) && days > 0) {
      const upper = new Date(Date.now() + days * MS_PER_DAY);
      filter.status = "active";
      filter.endsAt = { $lte: upper, $gte: new Date() };
    }
  }

  const [subs, total] = await Promise.all([
    Subscription.find(filter)
      .populate("user", "name email role isActive")
      .populate("plan")
      .populate("payment")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Subscription.countDocuments(filter),
  ]);

  const data = subs.map((s) => {
    const summary = summarizeSubscription(s);
    return {
      ...summary,
      createdAt: s.createdAt,
      user: s.user,
      payment: s.payment,
    };
  });

  res.json({
    success: true,
    data: {
      subscriptions: data,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

// GET /api/admin/subscriptions/:id — one subscription with full payment history
const getSubscriptionDetail = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid subscription id");
  }

  const sub = await Subscription.findById(req.params.id)
    .populate("user", "name email role isActive lastLoginAt createdAt")
    .populate("plan")
    .populate("payment");
  if (!sub) throw new ApiError(404, "Subscription not found");

  const payments = await Payment.find({ subscription: sub._id }).sort({
    createdAt: -1,
  });

  res.json({
    success: true,
    data: {
      subscription: {
        ...summarizeSubscription(sub),
        createdAt: sub.createdAt,
        updatedAt: sub.updatedAt,
        user: sub.user,
        payment: sub.payment,
      },
      payments,
    },
  });
});

module.exports = {
  getDashboard,
  listUsers,
  getUserDetail,
  updateUser,
  listSubscriptions,
  getSubscriptionDetail,
};
