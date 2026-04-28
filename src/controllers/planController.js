const mongoose = require("mongoose");
const Plan = require("../models/Plan");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

// GET /api/plans
const listPlans = asyncHandler(async (_req, res) => {
  const plans = await Plan.find({ isActive: true }).sort({
    sortOrder: 1,
    price: 1,
  });
  res.json({ success: true, data: { plans } });
});

// GET /api/plans/:slug
const getPlanBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").toLowerCase().trim();
  const plan = await Plan.findOne({ slug, isActive: true });
  if (!plan) throw new ApiError(404, "Plan not found");
  res.json({ success: true, data: { plan } });
});

// POST /api/plans (admin)
const createPlan = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.slug || body.price === undefined) {
    throw new ApiError(400, "name, slug and price are required");
  }
  const plan = await Plan.create(body);
  res.status(201).json({ success: true, data: { plan } });
});

// PATCH /api/plans/:id (admin)
const updatePlan = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid plan id");
  }
  const plan = await Plan.findByIdAndUpdate(req.params.id, req.body || {}, {
    new: true,
    runValidators: true,
  });
  if (!plan) throw new ApiError(404, "Plan not found");
  res.json({ success: true, data: { plan } });
});

// DELETE /api/plans/:id (admin) — soft delete
const deletePlan = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ApiError(400, "Invalid plan id");
  }
  const plan = await Plan.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );
  if (!plan) throw new ApiError(404, "Plan not found");
  res.json({ success: true, message: "Plan deactivated", data: { plan } });
});

module.exports = {
  listPlans,
  getPlanBySlug,
  createPlan,
  updatePlan,
  deletePlan,
};
