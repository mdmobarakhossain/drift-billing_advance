// backend/controllers/gstController.js
import GSTSettings, { validateGSTSettings } from "../models/GSTSettings.js";
import GSTRate from "../models/GSTRate.js";
import Counter, { formatGstInvoiceNo } from "../models/Counter.js";
import { calculateGstInvoice } from "../services/gstEngine.js";

// GET /api/gst/settings
export async function getGstSettings(req, res, next) {
  try {
    const settings = await GSTSettings.getAll();
    const gstCounterName = `gst_${settings.financialYear}`;
    const counter = await Counter.findByName(gstCounterName);
    const nextSeq = (counter?.seq || 0) + 1;
    const nextInvoicePreview = formatGstInvoiceNo(
      settings.gstInvoicePrefix,
      settings.financialYear,
      nextSeq
    );

    res.status(200).json({
      success: true,
      data: {
        ...settings,
        nextInvoicePreview,
        currentSeq: counter?.seq || 0
      }
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/gst/settings (Admin only)
export async function updateGstSettings(req, res, next) {
  try {
    const existing = await GSTSettings.getAll();
    const check = validateGSTSettings({ ...existing, ...(req.body || {}) });
    if (!check.valid) {
      return res.status(400).json({
        success: false,
        message: check.errors.join("; "),
        errors: check.errors
      });
    }

    const updatedBy = req.user?.username || "admin";
    const saved = await GSTSettings.saveAll(check.data, updatedBy);
    const gstCounterName = `gst_${saved.financialYear}`;
    const counter = await Counter.findByName(gstCounterName);
    const nextInvoicePreview = formatGstInvoiceNo(
      saved.gstInvoicePrefix,
      saved.financialYear,
      (counter?.seq || 0) + 1
    );

    res.status(200).json({
      success: true,
      data: {
        ...saved,
        nextInvoicePreview,
        currentSeq: counter?.seq || 0
      }
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/gst/rates
export async function getGstRates(req, res, next) {
  try {
    const rates = await GSTRate.findAll();
    res.status(200).json({ success: true, count: rates.length, data: rates });
  } catch (error) {
    next(error);
  }
}

// POST /api/gst/rates (Admin only)
export async function createGstRate(req, res, next) {
  try {
    const created = await GSTRate.create(req.body || {});
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

// PUT /api/gst/rates/:id (Admin only - future-effective presets only)
export async function updateGstRate(req, res, next) {
  try {
    const updated = await GSTRate.updateFuturePreset(req.params.id, req.body || {});
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/gst/rates/:id/status (Admin only)
export async function toggleGstRateStatus(req, res, next) {
  try {
    const { isActive } = req.body || {};
    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive boolean field is required"
      });
    }
    const updated = await GSTRate.setActive(req.params.id, isActive);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

// POST /api/gst/calculate - Authoritative server-side GST calculation
export async function calculateGst(req, res, next) {
  try {
    let gstRates = [];
    try {
      gstRates = await GSTRate.findAll();
    } catch {
      gstRates = [];
    }

    const result = calculateGstInvoice(req.body || {}, {
      gstRates,
      allowInactiveRates: Boolean(req.body?.allowInactiveRates)
    });

    if (!result.valid) {
      return res.status(400).json({
        success: false,
        message: result.errors.join("; "),
        errors: result.errors
      });
    }

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
