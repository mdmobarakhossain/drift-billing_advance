// backend/controllers/settingsController.js
import Setting from "../models/Setting.js";

// GET /api/settings - Fetch settings
export async function getSettings(req, res, next) {
  try {
    const settingsMap = await Setting.getAllMap();
    res.status(200).json({ success: true, data: settingsMap });
  } catch (error) {
    next(error);
  }
}

// PUT /api/settings - Update setting or bulk settings
export async function updateSettings(req, res, next) {
  try {
    const payload = req.body || {};

    if (payload.key !== undefined && payload.value !== undefined) {
      await Setting.set(payload.key, payload.value);
    } else {
      for (const [key, value] of Object.entries(payload)) {
        await Setting.set(key, value);
      }
    }

    const settingsMap = await Setting.getAllMap();
    res.status(200).json({ success: true, data: settingsMap });
  } catch (error) {
    next(error);
  }
}
