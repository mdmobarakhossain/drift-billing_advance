// backend/controllers/settingsController.js
import Setting from "../models/Setting.js";

// GET /api/settings - Fetch settings
export async function getSettings(req, res, next) {
  try {
    const settingsList = await Setting.find().lean();
    const settingsMap = {};
    for (const item of settingsList) {
      settingsMap[item.key] = item.value;
    }
    res.status(200).json({ success: true, data: settingsMap });
  } catch (error) {
    next(error);
  }
}

// PUT /api/settings - Update setting or bulk settings
export async function updateSettings(req, res, next) {
  try {
    const payload = req.body;

    // Handle single { key, value } or map of { key1: val1, key2: val2 }
    if (payload.key !== undefined && payload.value !== undefined) {
      await Setting.findOneAndUpdate(
        { key: payload.key },
        { value: payload.value },
        { upsert: true, returnDocument: "after" }
      );
    } else {
      for (const [key, value] of Object.entries(payload)) {
        await Setting.findOneAndUpdate(
          { key },
          { value },
          { upsert: true, returnDocument: "after" }
        );
      }
    }

    const updated = await Setting.find().lean();
    const settingsMap = {};
    for (const item of updated) {
      settingsMap[item.key] = item.value;
    }

    res.status(200).json({ success: true, data: settingsMap });
  } catch (error) {
    next(error);
  }
}
