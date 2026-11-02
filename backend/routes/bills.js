// backend/routes/bills.js
import express from "express";
import {
  getBills,
  getBillById,
  createBill,
  updateBill,
  deleteBill
} from "../controllers/billsController.js";

const router = express.Router();

router.route("/")
  .get(getBills)
  .post(createBill);

router.route("/:id")
  .get(getBillById)
  .put(updateBill)
  .delete(deleteBill);

export default router;

