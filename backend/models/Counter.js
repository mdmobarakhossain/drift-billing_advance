// backend/models/Counter.js
import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    default: "bill",
    index: true
  },
  seq: {
    type: Number,
    default: 0
  },
  prefix: {
    type: String,
    default: "DRF"
  }
}, {
  timestamps: true
});

export const Counter = mongoose.model("Counter", counterSchema);
export default Counter;

