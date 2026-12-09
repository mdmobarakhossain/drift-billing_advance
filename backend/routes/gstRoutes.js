// backend/routes/gstRoutes.js
import express from "express";
import {
  getGstSettings,
  updateGstSettings,
  getGstRates,
  createGstRate,
  updateGstRate,
  toggleGstRateStatus,
  calculateGst
} from "../controllers/gstController.js";
import { getGstReports } from "../controllers/gstReportsController.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

router.get("/settings", getGstSettings);
router.put("/settings", requireRole("Admin"), updateGstSettings);

router.get("/rates", getGstRates);
router.post("/rates", requireRole("Admin"), createGstRate);
router.put("/rates/:id", requireRole("Admin"), updateGstRate);
router.patch("/rates/:id/status", requireRole("Admin"), toggleGstRateStatus);

router.post("/calculate", calculateGst);
router.get("/reports", getGstReports);

export default router;
