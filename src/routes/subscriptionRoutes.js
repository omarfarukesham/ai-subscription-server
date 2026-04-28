const express = require("express");
const auth = require("../middleware/authMiddleware");
const {
  getMine,
  getStatus,
  cancelMine,
} = require("../controllers/subscriptionController");

const router = express.Router();

router.get("/me", auth, getMine);
router.get("/status", auth, getStatus);
router.post("/cancel", auth, cancelMine);

module.exports = router;
