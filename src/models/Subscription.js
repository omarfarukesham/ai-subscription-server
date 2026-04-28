const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "active", "expired", "cancelled", "suspended"],
      default: "pending",
      index: true,
    },
    startsAt: { type: Date },
    endsAt: { type: Date },
    cancelledAt: { type: Date },
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
    },
    autoRenew: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Returns true if the subscription is currently active and within its window
subscriptionSchema.methods.isCurrentlyActive = function () {
  if (this.status !== "active") return false;
  if (!this.endsAt) return false;
  return this.endsAt.getTime() > Date.now();
};

module.exports = mongoose.model("Subscription", subscriptionSchema);
