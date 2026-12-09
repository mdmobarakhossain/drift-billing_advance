// backend/controllers/partiesController.js
import Customer from "../models/Customer.js";
import Supplier from "../models/Supplier.js";

// Customers
export async function getCustomers(req, res, next) {
  try {
    const customers = await Customer.findAll();
    res.status(200).json({ success: true, count: customers.length, data: customers });
  } catch (error) {
    next(error);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const created = await Customer.create(req.body || {});
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    const updated = await Customer.updateById(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: "Customer not found" });
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

export async function toggleCustomerStatus(req, res, next) {
  try {
    const { isActive } = req.body || {};
    const updated = await Customer.updateById(req.params.id, { isActive: Boolean(isActive) });
    if (!updated) {
      return res.status(404).json({ success: false, message: "Customer not found" });
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

// Suppliers
export async function getSuppliers(req, res, next) {
  try {
    const suppliers = await Supplier.findAll();
    res.status(200).json({ success: true, count: suppliers.length, data: suppliers });
  } catch (error) {
    next(error);
  }
}

export async function createSupplier(req, res, next) {
  try {
    const created = await Supplier.create(req.body || {});
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

export async function updateSupplier(req, res, next) {
  try {
    const updated = await Supplier.updateById(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: "Supplier not found" });
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

export async function toggleSupplierStatus(req, res, next) {
  try {
    const { isActive } = req.body || {};
    const updated = await Supplier.updateById(req.params.id, { isActive: Boolean(isActive) });
    if (!updated) {
      return res.status(404).json({ success: false, message: "Supplier not found" });
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}
