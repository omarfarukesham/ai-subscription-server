const express = require("express");
const auth = require("../middleware/authMiddleware");
const {
  createSession,
  getStatus,
  revokeSession,
} = require("../controllers/cliController");

const router = express.Router();

router.post("/session", auth, createSession);
router.get("/status", auth, getStatus);
router.delete("/session/:id", auth, revokeSession);

module.exports = router;
