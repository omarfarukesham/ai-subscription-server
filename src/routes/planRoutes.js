const express = require("express");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const {
  listPlans,
  getPlanBySlug,
  createPlan,
  updatePlan,
  deletePlan,
} = require("../controllers/planController");

const router = express.Router();

router.get("/", listPlans);
router.get("/:slug", getPlanBySlug);

router.post("/", auth, admin, createPlan);
router.patch("/:id", auth, admin, updatePlan);
router.delete("/:id", auth, admin, deletePlan);

module.exports = router;
