// backend/controllers/gstInvoicesController.js
import GSTInvoice from "../models/GSTInvoice.js";

export async function getGstInvoices(req, res, next) {
  try {
    const invoices = await GSTInvoice.findAll();
    res.status(200).json({ success: true, count: invoices.length, data: invoices });
  } catch (error) {
    next(error);
  }
}

export async function getGstInvoiceById(req, res, next) {
  try {
    const inv = await GSTInvoice.findById(req.params.id);
    if (!inv) {
      return res.status(404).json({ success: false, message: "GST invoice not found" });
    }
    res.status(200).json({ success: true, data: inv });
  } catch (error) {
    next(error);
  }
}

export async function createGstInvoice(req, res, next) {
  try {
    const finalize = Boolean(req.body?.finalize);
    const username = req.user?.username || "admin";
    const { invoice, deduplicated } = await GSTInvoice.save(req.body || {}, { finalize, username });
    res.status(deduplicated ? 200 : 201).json({ success: true, deduplicated, data: invoice });
  } catch (error) {
    next(error);
  }
}

export async function updateGstInvoiceDraft(req, res, next) {
  try {
    const finalize = Boolean(req.body?.finalize);
    const username = req.user?.username || "admin";
    const { invoice } = await GSTInvoice.save(req.body || {}, {
      existingId: req.params.id,
      finalize,
      username
    });
    res.status(200).json({ success: true, data: invoice });
  } catch (error) {
    next(error);
  }
}

export async function finalizeGstInvoice(req, res, next) {
  try {
    const username = req.user?.username || "admin";
    const { invoice } = await GSTInvoice.save(req.body || {}, {
      existingId: req.params.id,
      finalize: true,
      username
    });
    res.status(200).json({ success: true, data: invoice });
  } catch (error) {
    next(error);
  }
}

export async function recordGstInvoicePayment(req, res, next) {
  try {
    const updated = await GSTInvoice.recordPayment(req.params.id, req.body || {});
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

export async function cancelGstInvoice(req, res, next) {
  try {
    const updated = await GSTInvoice.cancel(req.params.id, req.body?.reason);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

export async function blockFinalizedDelete(req, res) {
  return res.status(409).json({
    success: false,
    message: "Finalized GST invoices cannot be deleted. Use authorized Cancellation or a Credit Note instead."
  });
}
