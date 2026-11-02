// backend/controllers/shopProfileController.js
import ShopProfile from "../models/ShopProfile.js";

// GET /api/shop-profile - Fetch profile
export async function getShopProfile(req, res, next) {
  try {
    let profile = await ShopProfile.findOne().lean();
    if (!profile) {
      profile = await ShopProfile.create({});
    }
    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}

// PUT /api/shop-profile - Update profile
export async function updateShopProfile(req, res, next) {
  try {
    const updateData = req.body;
    let profile = await ShopProfile.findOne();

    if (!profile) {
      profile = await ShopProfile.create(updateData);
    } else {
      Object.assign(profile, updateData);
      await profile.save();
    }

    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}

