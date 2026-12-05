// backend/controllers/productsController.js
import Product from "../models/Product.js";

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
    const { name, price, cost, stock, min, id } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Product name is required" });
    }

    const newProduct = await Product.create({
      id: id || undefined,
      name: name.trim(),
      price: Number(price) || 0,
      cost: Number(cost) || 0,
      stock: stock === null || stock === "" || stock === undefined ? null : Number(stock),
      min: min === null || min === "" || min === undefined ? 3 : Number(min)
    });

    res.status(201).json({ success: true, data: newProduct });
  } catch (error) {
    next(error);
  }
}

// PUT /api/products/:id - Update product
export async function updateProduct(req, res, next) {
  try {
    const { id } = req.params;
    const { name, price, cost, stock, min } = req.body;

    const existing = await Product.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Product not found to update" });
    }

    const updated = await Product.updateById(id, {
      name: name ? name.trim() : existing.name,
      price: price !== undefined ? Number(price) : existing.price,
      cost: cost !== undefined ? Number(cost) : existing.cost,
      stock: stock !== undefined ? (stock === null || stock === "" ? null : Number(stock)) : existing.stock,
      min: min !== undefined ? (min === null || min === "" ? 3 : Number(min)) : existing.min
    });

    res.status(200).json({ success: true, data: updated });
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
