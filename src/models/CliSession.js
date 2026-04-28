const mongoose = require("mongoose");

const cliSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deviceName: { type: String, trim: true },
    deviceId: { type: String, required: true, trim: true },
    // Stores only the hash of the CLI token; the raw token is shown to the user once
    tokenHash: { type: String, required: true, select: false },
    lastUsedAt: { type: Date },
    revokedAt: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

cliSessionSchema.index({ user: 1, deviceId: 1 });

module.exports = mongoose.model("CliSession", cliSessionSchema);
