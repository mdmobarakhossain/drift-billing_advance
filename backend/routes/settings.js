// backend/routes/settings.js
import express from "express";
import {
  getSettings,
  updateSettings
} from "../controllers/settingsController.js";

const router = express.Router();

router.route("/")
  .get(getSettings)
  .put(updateSettings);

export default router;

