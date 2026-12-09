// backend/routes/gstInvoicesRoutes.js
import express from "express";
import {
  getGstInvoices,
  getGstInvoiceById,
  createGstInvoice,
  updateGstInvoiceDraft,
  finalizeGstInvoice,
  recordGstInvoicePayment,
  cancelGstInvoice,
  blockFinalizedDelete
} from "../controllers/gstInvoicesController.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

router.get("/", getGstInvoices);
router.post("/", createGstInvoice);
router.get("/:id", getGstInvoiceById);
router.put("/:id", updateGstInvoiceDraft);
router.delete("/:id", blockFinalizedDelete);
router.post("/:id/finalize", finalizeGstInvoice);
router.post("/:id/payments", recordGstInvoicePayment);
router.post("/:id/cancel", requireRole("Admin"), cancelGstInvoice);

export default router;
