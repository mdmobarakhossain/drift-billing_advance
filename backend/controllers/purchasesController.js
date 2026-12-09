// backend/controllers/purchasesController.js
import Purchase from "../models/Purchase.js";

export async function getPurchases(req, res, next) {
  try {
    const purchases = await Purchase.findAll();
    res.status(200).json({ success: true, count: purchases.length, data: purchases });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseById(req, res, next) {
  try {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ success: false, message: "Purchase invoice not found" });
    }
    res.status(200).json({ success: true, data: purchase });
  } catch (error) {
    next(error);
  }
}

export async function createPurchase(req, res, next) {
  try {
    const createdBy = req.user?.username || "admin";
    const created = await Purchase.create(req.body || {}, createdBy);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}
