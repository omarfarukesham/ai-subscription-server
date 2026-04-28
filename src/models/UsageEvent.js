const mongoose = require("mongoose");

const usageEventSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subscription",
    },
    eventType: {
      type: String,
      enum: ["ai_request", "cli_login", "cli_command", "token_adjustment"],
      default: "ai_request",
      index: true,
    },
    inputTokens: { type: Number, default: 0, min: 0 },
    outputTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    model: { type: String, trim: true },
    metadata: { type: Object, default: {} },
  },
  { timestamps: true }
);

// Compound index makes daily/monthly aggregations cheap on the hot path
usageEventSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("UsageEvent", usageEventSchema);
