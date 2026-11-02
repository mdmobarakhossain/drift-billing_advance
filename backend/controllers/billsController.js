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

  // Add back old quantities
  for (const item of oldItems) {
    const key = (item.name || "").trim().toLowerCase();
    if (key) {
      diffs[key] = (diffs[key] || 0) + (Number(item.qty) || 0);
    }
  }

  // Deduct new quantities
  for (const item of newItems) {
    const key = (item.name || "").trim().toLowerCase();
    if (key) {
      diffs[key] = (diffs[key] || 0) - (Number(item.qty) || 0);
    }
  }

  // Apply to DB
  for (const [nameKey, diff] of Object.entries(diffs)) {
    if (diff !== 0) {
      await Product.findOneAndUpdate(
        { name: { $regex: new RegExp(`^${nameKey}$`, "i") }, stock: { $ne: null } },
        { $inc: { stock: diff } }
      );
    }
  }
}

// GET /api/bills - Fetch all bills
export async function getBills(req, res, next) {
  try {
    const { search, filter } = req.query;
    const query = {};

    if (search) {
      const regex = new RegExp(search.trim(), "i");
      query.$or = [
        { billNo: regex },
        { "customer.name": regex },
        { "customer.phone": regex },
        { "customer.carNo": regex }
      ];
    }

    if (filter === "due") {
      query.due = { $gt: 0.004 };
    } else if (filter === "paid") {
      query.due = { $lte: 0.004 };
    }

    const bills = await Bill.find(query).sort({ ts: -1 }).lean();
    res.status(200).json({ success: true, count: bills.length, data: bills });
  } catch (error) {
    next(error);
  }
}

// GET /api/bills/:id - Fetch one bill
export async function getBillById(req, res, next) {
  try {
    const { id } = req.params;
    const bill = await Bill.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { billNo: id }]
    }).lean();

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

    // Atomic bill number assignment if not provided or requested
    if (!billData.billNo || billData.autoSeq) {
      const shop = await ShopProfile.findOne().lean();
      const prefix = billData.prefix || shop?.code || "DRF";
      const counter = await Counter.findOneAndUpdate(
        { name: "bill" },
        { $inc: { seq: 1 } },
        { returnDocument: "after", upsert: true }
      );
      billData.billNo = `${prefix}-${String(counter.seq).padStart(5, "0")}`;
    } else {
      const existing = await Bill.findOne({ billNo: billData.billNo });
      if (existing) {
        return res.status(409).json({ success: false, message: "A bill with this number already exists" });
      }
      // Keep counter at least as high as any manual bill number seq
      const parts = String(billData.billNo).split("-");
      const numPart = parseInt(parts.pop(), 10);
      if (!isNaN(numPart)) {
        await Counter.findOneAndUpdate(
          { name: "bill", seq: { $lt: numPart } },
          { $set: { seq: numPart } },
          { upsert: true }
        );
      }
    }

    // Adjust product stock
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

    const existing = await Bill.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { billNo: id }]
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Bill not found to update" });
    }

    // Adjust product stock based on diff
    await adjustStock(existing.items, updateData.items || []);

    Object.assign(existing, updateData);
    await existing.save();

    res.status(200).json({ success: true, data: existing });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/bills/:id - Delete a bill
export async function deleteBill(req, res, next) {
  try {
    const { id } = req.params;

    const bill = await Bill.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { billNo: id }]
    });

    if (!bill) {
      return res.status(404).json({ success: false, message: "Bill not found" });
    }

    // Restore stock
    await adjustStock(bill.items, []);

    await Bill.deleteOne({ _id: bill._id });

    res.status(200).json({ success: true, message: "Bill deleted successfully", data: { billNo: bill.billNo } });
  } catch (error) {
    next(error);
  }
}
