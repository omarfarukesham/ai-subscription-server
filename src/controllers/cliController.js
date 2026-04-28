const mongoose = require("mongoose");
const CliSession = require("../models/CliSession");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const tokenService = require("../services/tokenService");
const subscriptionService = require("../services/subscriptionService");
const usageService = require("../services/usageService");

// POST /api/cli/session
// Creates an active CLI session bound to a deviceId. The raw token is returned
// once and only the SHA-256 hash is persisted for future verification.
const createSession = asyncHandler(async (req, res) => {
  const { deviceId, deviceName } = req.body || {};
  if (!deviceId || typeof deviceId !== "string") {
    throw new ApiError(400, "deviceId is required");
  }

  const sub = await subscriptionService.getActiveSubscription(req.user._id);
  if (!sub) {
    throw new ApiError(403, "Active subscription required to create CLI session");
  }

  const activeCount = await CliSession.countDocuments({
    user: req.user._id,
    isActive: true,
  });

  // Allow re-binding the same device without consuming a new slot
  const existingForDevice = await CliSession.findOne({
    user: req.user._id,
    deviceId,
    isActive: true,
  });

  if (!existingForDevice && activeCount >= sub.plan.maxCliDevices) {
    throw new ApiError(
      403,
      `CLI device limit reached (${sub.plan.maxCliDevices}). Revoke an existing session first.`
    );
  }

  const rawToken = tokenService.generateCliToken();
  const tokenHash = tokenService.hashToken(rawToken);

  let session;
  if (existingForDevice) {
    existingForDevice.tokenHash = tokenHash;
    existingForDevice.deviceName = deviceName || existingForDevice.deviceName;
    existingForDevice.lastUsedAt = new Date();
    existingForDevice.revokedAt = undefined;
    existingForDevice.isActive = true;
    await existingForDevice.save();
    session = existingForDevice;
  } else {
    session = await CliSession.create({
      user: req.user._id,
      deviceId,
      deviceName,
      tokenHash,
      lastUsedAt: new Date(),
      isActive: true,
    });
  }

  res.status(201).json({
    success: true,
    message: "CLI session created. Save this token — it will not be shown again.",
    data: {
      sessionId: session._id,
      deviceId: session.deviceId,
      deviceName: session.deviceName,
      cliToken: rawToken,
      createdAt: session.createdAt,
    },
  });
});

// GET /api/cli/status
const getStatus = asyncHandler(async (req, res) => {
  const sub = await subscriptionService.getActiveSubscription(req.user._id);
  const sessions = await CliSession.find({
    user: req.user._id,
    isActive: true,
  }).select("-tokenHash");

  if (!sub) {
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
        sessions,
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
      subscription: sub,
      plan: sub.plan,
      usage: {
        dailyUsed,
        dailyLimit: sub.plan.dailyTokenLimit,
        monthlyUsed,
        monthlyLimit: sub.plan.monthlyTokenLimit,
      },
      sessions,
    },
  });
});

// DELETE /api/cli/session/:id
const revokeSession = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid session id");
  }
  const session = await CliSession.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!session) throw new ApiError(404, "CLI session not found");

  session.isActive = false;
  session.revokedAt = new Date();
  await session.save();

  res.json({
    success: true,
    message: "CLI session revoked",
    data: { sessionId: session._id },
  });
});

module.exports = { createSession, getStatus, revokeSession };
