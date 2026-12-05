// backend/controllers/billsController.js
import Bill from "../models/Bill.js";
import Product from "../models/Product.js";
import ShopProfile from "../models/ShopProfile.js";
import Counter from "../models/Counter.js";

/**
 * Adjust product stock based on bill items differential
 */
async function adjustStock(oldItems = [], newItems = []) {
  const diffs = {};

  for (const item of oldItems) {
    const key = (item.name || "").trim().toLowerCase();
    if (key) {
      diffs[key] = (diffs[key] || 0) + (Number(item.qty) || 0);
    }
  }

  for (const item of newItems) {
    const key = (item.name || "").trim().toLowerCase();
    if (key) {
      diffs[key] = (diffs[key] || 0) - (Number(item.qty) || 0);
    }
  }

  for (const [nameKey, diff] of Object.entries(diffs)) {
    if (diff !== 0) {
      await Product.adjustStockByName(nameKey, diff);
    }
  }
}

// GET /api/bills - Fetch all bills
export async function getBills(req, res, next) {
  try {
    const { search, filter } = req.query;
    let bills = await Bill.findAll();

    if (search) {
      const q = search.trim().toLowerCase();
      bills = bills.filter(
        b =>
          b.billNo.toLowerCase().includes(q) ||
          b.customer.name.toLowerCase().includes(q) ||
          b.customer.phone.toLowerCase().includes(q) ||
          b.customer.carNo.toLowerCase().includes(q)
      );
    }

    if (filter === "due") {
      bills = bills.filter(b => b.due > 0.004);
    } else if (filter === "paid") {
      bills = bills.filter(b => b.due <= 0.004);
    }

    res.status(200).json({ success: true, count: bills.length, data: bills });
  } catch (error) {
    next(error);
  }
}

// GET /api/bills/:id - Fetch one bill
export async function getBillById(req, res, next) {
  try {
    const { id } = req.params;
    const bill = await Bill.findByIdOrNo(id);

    if (!bill) {
      return res.status(404).json({ success: false, message: "Bill not found" });
    }

    res.status(200).json({ success: true, data: bill });
  } catch (error) {
    next(error);
  }
}

// POST /api/bills - Create a bill
export async function createBill(req, res, next) {
  try {
    const billData = req.body;

    if (!billData.items || !billData.items.length) {
      return res.status(400).json({ success: false, message: "Bill must have at least one item" });
    }

    if (!billData.billNo || billData.autoSeq) {
      const shop = await ShopProfile.get();
      const prefix = billData.prefix || shop?.code || "DRF";
      const counter = await Counter.increment("bill", prefix);
      billData.billNo = `${prefix}-${String(counter.seq).padStart(5, "0")}`;
    } else {
      const existing = await Bill.findByIdOrNo(billData.billNo);
      if (existing) {
        return res.status(409).json({ success: false, message: "A bill with this number already exists" });
      }
      const parts = String(billData.billNo).split("-");
      const numPart = parseInt(parts.pop(), 10);
      if (!isNaN(numPart)) {
        await Counter.ensureMinSeq("bill", numPart);
      }
    }

    await adjustStock([], billData.items);
    const newBill = await Bill.create(billData);

    res.status(201).json({ success: true, data: newBill });
  } catch (error) {
    next(error);
  }
}

// PUT /api/bills/:id - Update an existing bill
export async function updateBill(req, res, next) {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const existing = await Bill.findByIdOrNo(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Bill not found to update" });
    }

    await adjustStock(existing.items, updateData.items || []);
    const updated = await Bill.updateByIdOrNo(id, updateData);

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/bills/:id - Delete a bill
export async function deleteBill(req, res, next) {
  try {
    const { id } = req.params;
    const bill = await Bill.findByIdOrNo(id);

    if (!bill) {
      return res.status(404).json({ success: false, message: "Bill not found" });
    }

    await adjustStock(bill.items, []);
    await Bill.deleteByIdOrNo(id);

    res.status(200).json({ success: true, message: "Bill deleted successfully", data: { billNo: bill.billNo } });
  } catch (error) {
    next(error);
  }
}
