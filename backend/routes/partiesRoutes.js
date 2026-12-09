// backend/routes/partiesRoutes.js
import express from "express";
import {
  getCustomers,
  createCustomer,
  updateCustomer,
  toggleCustomerStatus,
  getSuppliers,
  createSupplier,
  updateSupplier,
  toggleSupplierStatus
} from "../controllers/partiesController.js";

export const customersRouter = express.Router();
customersRouter.get("/", getCustomers);
customersRouter.post("/", createCustomer);
customersRouter.put("/:id", updateCustomer);
customersRouter.patch("/:id/status", toggleCustomerStatus);

export const suppliersRouter = express.Router();
suppliersRouter.get("/", getSuppliers);
suppliersRouter.post("/", createSupplier);
suppliersRouter.put("/:id", updateSupplier);
suppliersRouter.patch("/:id/status", toggleSupplierStatus);
