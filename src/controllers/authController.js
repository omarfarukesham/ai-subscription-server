const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const generateToken = require("../utils/generateToken");
const subscriptionService = require("../services/subscriptionService");
const usageService = require("../services/usageService");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isEmailVerified: user.isEmailVerified,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
});

// Builds the subscription + usage block returned with login / me responses
// so the frontend can render the user's current plan in a single round trip.
const buildSubscriptionSummary = async (userId) => {
  const sub = await subscriptionService.getActiveSubscription(userId);
  if (!sub) {
    return {
      hasActiveSubscription: false,
      subscription: null,
      plan: null,
      usage: {
        dailyUsed: 0,
        dailyLimit: 0,
        monthlyUsed: 0,
        monthlyLimit: 0,
      },
    };
  }

  const [dailyUsed, monthlyUsed] = await Promise.all([
    usageService.getDailyUsage(userId),
    usageService.getMonthlyUsage(userId),
  ]);

  const daysRemaining = sub.endsAt
    ? Math.max(0, Math.ceil((sub.endsAt.getTime() - Date.now()) / MS_PER_DAY))
    : 0;

  return {
    hasActiveSubscription: true,
    subscription: {
      _id: sub._id,
      status: sub.status,
      startsAt: sub.startsAt,
      endsAt: sub.endsAt,
      autoRenew: sub.autoRenew,
      daysRemaining,
      isExpiringSoon: daysRemaining > 0 && daysRemaining <= 7,
    },
    plan: sub.plan,
    usage: {
      dailyUsed,
      dailyLimit: sub.plan.dailyTokenLimit,
      monthlyUsed,
      monthlyLimit: sub.plan.monthlyTokenLimit,
    },
  };
};

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name || !email || !password) {
    throw new ApiError(400, "name, email and password are required");
  }
  if (!isValidEmail(email)) {
    throw new ApiError(400, "Invalid email address");
  }
  if (password.length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters");
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, "Email is already registered");
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password,
  });

  const token = generateToken({ id: user._id, role: user.role });

  res.status(201).json({
    success: true,
    message: "Registration successful",
    data: {
      user: sanitizeUser(user),
      token,
      // Newly registered users have no subscription yet — return empty summary
      // so the frontend can render the upgrade prompt without a second request.
      subscriptionSummary: {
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
    },
  });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw new ApiError(400, "email and password are required");
  }

  const user = await User.findOne({
    email: String(email).toLowerCase().trim(),
  }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }
  if (!user.isActive) {
    throw new ApiError(403, "Account is inactive");
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = generateToken({ id: user._id, role: user.role });
  const subscriptionSummary = await buildSubscriptionSummary(user._id);

  res.json({
    success: true,
    message: "Login successful",
    data: {
      user: sanitizeUser(user),
      token,
      subscriptionSummary,
    },
  });
});

// GET /api/auth/me — current user + their plan in one call
const getMe = asyncHandler(async (req, res) => {
  const subscriptionSummary = await buildSubscriptionSummary(req.user._id);
  res.json({
    success: true,
    data: {
      user: sanitizeUser(req.user),
      subscriptionSummary,
    },
  });
});

module.exports = { register, login, getMe };
