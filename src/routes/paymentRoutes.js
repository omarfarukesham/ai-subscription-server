const express = require("express");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const {
  createPayment,
  getMyPayments,
  adminListPayments,
  adminVerifyPayment,
  adminRejectPayment,
} = require("../controllers/paymentController");

const router = express.Router();

router.post("/create", auth, createPayment);
router.get("/me", auth, getMyPayments);

router.get("/admin", auth, admin, adminListPayments);
router.patch("/admin/:paymentId/verify", auth, admin, adminVerifyPayment);
router.patch("/admin/:paymentId/reject", auth, admin, adminRejectPayment);

module.exports = router;
