// backend/routes/purchasesRoutes.js
import express from "express";
import { getPurchases, getPurchaseById, createPurchase } from "../controllers/purchasesController.js";

const router = express.Router();
router.get("/", getPurchases);
router.get("/:id", getPurchaseById);
router.post("/", createPurchase);

export default router;
