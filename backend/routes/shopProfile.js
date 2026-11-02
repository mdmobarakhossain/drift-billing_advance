// backend/routes/shopProfile.js
import express from "express";
import {
  getShopProfile,
  updateShopProfile
} from "../controllers/shopProfileController.js";

const router = express.Router();

router.route("/")
  .get(getShopProfile)
  .put(updateShopProfile);

export default router;

