// backend/controllers/productsController.js
import Product, { HSN_REGEX, PRODUCT_PRICE_TYPES } from "../models/Product.js";
import GSTRate from "../models/GSTRate.js";

async function loadRatesSafe() {
  try {
    return await GSTRate.findAll();
  } catch {
    return [];
  }
}

// GET /api/products - Fetch products
export async function getProducts(req, res, next) {
  try {
    const products = await Product.findAll();
    res.status(200).json({ success: true, count: products.length, data: products });
  } catch (error) {
    next(error);
  }
}

// GET /api/products/:id - Fetch single product
export async function getProductById(req, res, next) {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
}

// POST /api/products - Create product
export async function createProduct(req, res, next) {
  try {
    const rates = await loadRatesSafe();
    const newProduct = await Product.create(req.body || {}, rates);
    res.status(201).json({ success: true, data: newProduct });
  } catch (error) {
    next(error);
  }
}

// PUT /api/products/:id - Update product
export async function updateProduct(req, res, next) {
  try {
    const { id } = req.params;
    const rates = await loadRatesSafe();
    const updated = await Product.updateById(id, req.body || {}, rates);

    if (!updated) {
      return res.status(404).json({ success: false, message: "Product not found to update" });
    }

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

// POST /api/products/bulk-gst - Owner-controlled bulk GST assignment (Admin only)
export async function bulkUpdateProductsGst(req, res, next) {
  try {
    const { productIds, gstRateId, gstPriceType, hsnCode, unit } = req.body || {};

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ success: false, message: "Select at least one product to update" });
    }
    if (!gstRateId) {
      return res.status(400).json({ success: false, message: "A verified GST rate preset is required" });
    }
    const cleanPriceType = String(gstPriceType || "").toLowerCase();
    if (!PRODUCT_PRICE_TYPES.includes(cleanPriceType)) {
      return res.status(400).json({ success: false, message: "GST price type must be 'exclusive' or 'inclusive'" });
    }
    if (hsnCode && !HSN_REGEX.test(String(hsnCode).trim())) {
      return res.status(400).json({ success: false, message: "HSN/SAC code must be 4, 6, or 8 digits" });
    }

    const rates = await GSTRate.findAll();
    const preset = rates.find(r => r.id === gstRateId);
    if (!preset) {
      return res.status(400).json({ success: false, message: "Selected GST rate preset was not found" });
    }

    const updatedProducts = [];
    for (const id of productIds) {
      const patch = {
        gstRateId: preset.id,
        gstRate: preset.totalRate,
        taxCategory: preset.taxCategory,
        gstPriceType: cleanPriceType
      };
      if (hsnCode !== undefined && String(hsnCode).trim() !== "") {
        patch.hsnCode = String(hsnCode).trim();
      }
      if (unit !== undefined && String(unit).trim() !== "") {
        patch.unit = String(unit).trim().toUpperCase();
      }

      const updated = await Product.updateById(id, patch, rates);
      if (updated) updatedProducts.push(updated);
    }

    res.status(200).json({
      success: true,
      count: updatedProducts.length,
      data: updatedProducts
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/products/:id - Delete product
export async function deleteProduct(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await Product.deleteById(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    res.status(200).json({ success: true, message: "Product deleted", data: { id: deleted.id } });
  } catch (error) {
    next(error);
  }
}
