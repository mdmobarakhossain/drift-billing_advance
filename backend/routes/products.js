// backend/routes/products.js
import express from "express";
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  bulkUpdateProductsGst,
  deleteProduct
} from "../controllers/productsController.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

router.route("/")
  .get(getProducts)
  .post(createProduct);

router.post("/bulk-gst", requireRole("Admin"), bulkUpdateProductsGst);

router.route("/:id")
  .get(getProductById)
  .put(updateProduct)
  .delete(deleteProduct);

export default router;
