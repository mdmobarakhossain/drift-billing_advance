// backend/models/ShopProfile.js
import mongoose from "mongoose";

const shopProfileSchema = new mongoose.Schema({
  name: { type: String, default: "DRIFT", trim: true },
  code: { type: String, default: "DRF", uppercase: true, trim: true },
  tagline: { type: String, default: "Car Accessories • Premium Quality • Style Your Ride" },
  address: { type: String, default: "Jodthbhim, Newtown, Baligari, West Bengal - 700160" },
  phone: { type: String, default: "+91 81588 66716" },
  email: { type: String, default: "" },
  gstin: { type: String, default: "" },
  upi: { type: String, default: "" },
  brand: { type: String, default: "#ff4d2e" },
  logo: { type: String, default: "" },
  notes: {
    type: String,
    default: "Thank you for shopping with Drift!\nGoods once sold are subject to store policy.\nWarranty, if any, is as per the manufacturer's terms.\nPlease keep this bill for future reference."
  },
  thanks: { type: String, default: "Thank you • Drive safe • Visit again" }
}, {
  timestamps: true
});

export const ShopProfile = mongoose.model("ShopProfile", shopProfileSchema);
export default ShopProfile;

