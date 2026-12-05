// backend/controllers/shopProfileController.js
import ShopProfile from "../models/ShopProfile.js";

// GET /api/shop-profile - Fetch profile
export async function getShopProfile(req, res, next) {
  try {
    const profile = await ShopProfile.get();
    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}

// PUT /api/shop-profile - Update profile
export async function updateShopProfile(req, res, next) {
  try {
    const profile = await ShopProfile.save(req.body || {});
    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}
