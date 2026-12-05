// backend/controllers/countersController.js
import Counter from "../models/Counter.js";
import ShopProfile from "../models/ShopProfile.js";
import Bill from "../models/Bill.js";

// GET /api/counters - Fetch current counter
export async function getCounter(req, res, next) {
  try {
    let counter = await Counter.findByName("bill");
    if (!counter) {
      const bills = await Bill.findAll();
      const highestBill = bills[0];
      let initSeq = 0;
      if (highestBill && highestBill.billNo) {
        const parts = String(highestBill.billNo).split("-");
        initSeq = parseInt(parts.pop(), 10) || 0;
      }
      counter = await Counter.setCounter("bill", initSeq, "DRF");
    }
    res.status(200).json({ success: true, data: counter });
  } catch (error) {
    next(error);
  }
}

// POST /api/counters/next - Atomically generate the next bill number
export async function getNextBillNo(req, res, next) {
  try {
    const shop = await ShopProfile.get();
    const prefix = req.body?.prefix || shop?.code || "DRF";

    const counter = await Counter.increment("bill", prefix);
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
