// backend/models/Bill.js
import mongoose from "mongoose";

const paymentItemSchema = new mongoose.Schema({
  amt: { type: Number, required: true },
  mode: { type: String, default: "Cash" },
  kind: { type: String, default: "Payment" },
  ts: { type: Number, default: () => Date.now() },
  date: { type: String },
  time: { type: String }
}, { _id: false });

const billItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  qty: { type: Number, required: true, default: 1 },
  rate: { type: Number, required: true, default: 0 },
  amount: { type: Number, required: true, default: 0 },
  cost: { type: Number, default: 0 }
}, { _id: false });

const billSchema = new mongoose.Schema({
  billNo: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  date: {
    type: String,
    default: () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
  },
  time: {
    type: String,
    default: () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
  },
  ts: { type: Number, default: () => Date.now(), index: true },
  customer: {
    name: { type: String, default: "Walk-in Customer", trim: true, index: true },
    phone: { type: String, default: "", trim: true, index: true },
    address: { type: String, default: "", trim: true },
    carNo: { type: String, default: "", uppercase: true, trim: true }
  },
  items: {
    type: [billItemSchema],
    validate: [v => Array.isArray(v) && v.length > 0, "Bill must contain at least one item"]
  },
  subtotal: { type: Number, required: true, default: 0 },
  discount: { type: Number, default: 0 },
  offer: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true, default: 0 },
  discountRaw: {
    v: { type: Number, default: 0 },
    u: { type: String, default: "₹" }
  },
  taxRaw: {
    v: { type: Number, default: 0 },
    u: { type: String, default: "₹" }
  },
  mode: { type: String, default: "Cash" },
  paid: { type: Number, default: 0 },
  due: { type: Number, default: 0 },
  payments: { type: [paymentItemSchema], default: [] },
  promise: { type: String, default: "" },
  hasCost: { type: Boolean, default: false },
  cost: { type: Number, default: 0 },
  profit: { type: Number, default: 0 }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

billSchema.index({ "customer.phone": 1, ts: -1 });
billSchema.index({ createdAt: -1 });

export const Bill = mongoose.model("Bill", billSchema);
export default Bill;
