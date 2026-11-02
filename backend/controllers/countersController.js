// backend/controllers/countersController.js
import Counter from "../models/Counter.js";
import ShopProfile from "../models/ShopProfile.js";
import Bill from "../models/Bill.js";

// GET /api/counters - Fetch current counter
export async function getCounter(req, res, next) {
  try {
    let counter = await Counter.findOne({ name: "bill" }).lean();
    if (!counter) {
      // Find highest existing bill number if any
      const highestBill = await Bill.findOne().sort({ createdAt: -1 }).lean();
      let initSeq = 0;
      if (highestBill && highestBill.billNo) {
        const parts = String(highestBill.billNo).split("-");
        initSeq = parseInt(parts.pop(), 10) || 0;
      }
      counter = await Counter.create({ name: "bill", seq: initSeq });
    }
    res.status(200).json({ success: true, data: counter });
  } catch (error) {
    next(error);
  }
}

// POST /api/counters/next - Atomically generate the next bill number
export async function getNextBillNo(req, res, next) {
  try {
    // Get shop code for prefix
    const shop = await ShopProfile.findOne().lean();
    const prefix = req.body?.prefix || shop?.code || "DRF";

    // Atomically increment counter
    const counter = await Counter.findOneAndUpdate(
      { name: "bill" },
      { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true }
    );

    const billNo = `${prefix}-${String(counter.seq).padStart(5, "0")}`;

    res.status(200).json({
      success: true,
      data: {
        billNo,
        seq: counter.seq,
        prefix
      }
    });
  } catch (error) {
    next(error);
  }
}
