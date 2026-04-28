const express = require("express");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const {
  getDashboard,
  listUsers,
  getUserDetail,
  updateUser,
  listSubscriptions,
  getSubscriptionDetail,
} = require("../controllers/adminController");

const router = express.Router();

// Every route in this module requires admin
router.use(auth, admin);

router.get("/dashboard", getDashboard);

router.get("/users", listUsers);
router.get("/users/:id", getUserDetail);
router.patch("/users/:id", updateUser);

router.get("/subscriptions", listSubscriptions);
router.get("/subscriptions/:id", getSubscriptionDetail);

module.exports = router;
