const express = require("express");
const auth = require("../middleware/authMiddleware");
const subscriptionGuard = require("../middleware/subscriptionMiddleware");
const {
  getMyUsage,
  checkUsage,
  recordUsage,
} = require("../controllers/usageController");

const router = express.Router();

router.get("/me", auth, getMyUsage);
router.post("/check", auth, subscriptionGuard, checkUsage);
router.post("/record", auth, subscriptionGuard, recordUsage);

module.exports = router;
