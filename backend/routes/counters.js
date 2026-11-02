// backend/routes/counters.js
import express from "express";
import {
  getCounter,
  getNextBillNo
} from "../controllers/countersController.js";

const router = express.Router();

router.get("/", getCounter);
router.post("/next", getNextBillNo);

export default router;

