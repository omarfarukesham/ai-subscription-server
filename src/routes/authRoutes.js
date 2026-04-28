const express = require("express");
const auth = require("../middleware/authMiddleware");
const rateLimit = require("../middleware/rateLimitMiddleware");
const { register, login, getMe } = require("../controllers/authController");

const router = express.Router();

// Tighter limit for auth endpoints to slow down credential-stuffing attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many auth attempts. Please try again later.",
});

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.get("/me", auth, getMe);

module.exports = router;
