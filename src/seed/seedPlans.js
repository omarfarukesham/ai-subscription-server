require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Plan = require("../models/Plan");

const PLANS = [
  {
    name: "Starter",
    slug: "starter",
    description: "Entry-level plan for individual developers",
    price: 990,
    currency: "BDT",
    billingCycle: "monthly",
    dailyTokenLimit: 600000,
    monthlyTokenLimit: 10000000,
    requestsPerMinute: 10,
    maxCliDevices: 1,
    features: [
      "Claude-powered coding assistant",
      "Local payment support",
      "Terminal CLI access",
      "Daily fair-use limit",
      "Community support",
    ],
    isPopular: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    name: "Pro",
    slug: "pro",
    description: "Higher limits and faster rates for professional developers",
    price: 1530,
    currency: "BDT",
    billingCycle: "monthly",
    dailyTokenLimit: 3000000,
    monthlyTokenLimit: 50000000,
    requestsPerMinute: 30,
    maxCliDevices: 2,
    features: [
      "Higher daily token limit",
      "Faster rate limits",
      "Priority support",
      "Terminal CLI access",
      "Better for professional developers",
    ],
    isPopular: true,
    isActive: true,
    sortOrder: 2,
  },
];

const run = async () => {
  try {
    await connectDB();
    console.log("Seeding plans...");

    for (const def of PLANS) {
      const existing = await Plan.findOne({ slug: def.slug });
      if (existing) {
        await Plan.updateOne({ slug: def.slug }, { $set: def });
        console.log(`  updated: ${def.slug}`);
      } else {
        await Plan.create(def);
        console.log(`  created: ${def.slug}`);
      }
    }

    console.log("Done.");
  } catch (err) {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
