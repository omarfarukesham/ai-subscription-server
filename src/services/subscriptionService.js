const Subscription = require("../models/Subscription");

// Returns the user's currently active subscription (with populated plan), or null.
// Auto-expires the record if endsAt has passed but status is still "active".
const getActiveSubscription = async (userId) => {
  const sub = await Subscription.findOne({
    user: userId,
    status: "active",
  }).populate("plan");

  if (!sub) return null;

  if (sub.endsAt && sub.endsAt.getTime() < Date.now()) {
    sub.status = "expired";
    await sub.save();
    return null;
  }

  return sub;
};

// Returns the user's most recent subscription (any status) with the plan populated.
const getLatestSubscription = async (userId) => {
  return Subscription.findOne({ user: userId })
    .sort({ createdAt: -1 })
    .populate("plan");
};

// Activates the given subscription for `days` days from now,
// expiring/cancelling any other active subscription on the same user.
const activateSubscription = async (subscriptionId, days = 30) => {
  const sub = await Subscription.findById(subscriptionId);
  if (!sub) return null;

  // Cancel any other active subscriptions for this user before activating
  await Subscription.updateMany(
    {
      user: sub.user,
      _id: { $ne: sub._id },
      status: "active",
    },
    {
      $set: { status: "expired", cancelledAt: new Date() },
    }
  );

  const now = new Date();
  const endsAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  sub.status = "active";
  sub.startsAt = now;
  sub.endsAt = endsAt;
  sub.cancelledAt = undefined;
  await sub.save();

  return sub;
};

const cancelSubscription = async (subscriptionId) => {
  const sub = await Subscription.findById(subscriptionId);
  if (!sub) return null;
  sub.status = "cancelled";
  sub.cancelledAt = new Date();
  await sub.save();
  return sub;
};

module.exports = {
  getActiveSubscription,
  getLatestSubscription,
  activateSubscription,
  cancelSubscription,
};
