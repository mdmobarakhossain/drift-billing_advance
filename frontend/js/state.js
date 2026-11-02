// state.js - Central reactive State Manager and Pub/Sub Event Bus

import {
  DEFAULT_SHOP,
  loadInitialData,
  apiGetBills,
  apiCreateBill,
  apiUpdateBill,
  apiDeleteBill,
  apiCreateProduct,
  apiUpdateProduct,
  apiDeleteProduct,
  apiUpdateShopProfile,
  apiGetCounter,
  apiUpdateSetting
} from "./store.js";

import {
  buildRatesMap,
  calculateStockMove,
  legacyPays,
  billDue,
  pk
} from "./billing.js";

export class EventEmitter {
  constructor() {
    this._listeners = new Map();
  }

  on(event, handler) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    if (this._listeners.has(event)) {
      this._listeners.get(event).delete(handler);
    }
  }

  emit(event, payload) {
    if (this._listeners.has(event)) {
      this._listeners.get(event).forEach(handler => {
        try {
          handler(payload);
        } catch (err) {
          console.error(`Error in event handler for "${event}":`, err);
        }
      });
    }
  }
}

class StateManager extends EventEmitter {
  constructor() {
    super();
    this.shop = { ...DEFAULT_SHOP };
    this.bills = [];
    this.counter = 0;
    this.products = [];
    this.rates = {};
    this.itemNames = [];

    this.activeTab = "bill";
    this.activeSubTab = "dash";
    this.filter = "all";

    this.editing = false;
    this.dirty = false;
    this.advMode = false;
    this.splitMode = false;
    this.rcvOn = false;
    this.pays = [];

    this.soundOn = true;
    this.darkMode = false;
    this.dRange = 7;
    this.cMode = "comb";
    this.vLang = "bn-IN";
    this.toured = false;
  }

  async init() {
    const data = await loadInitialData();
    this.shop = data.shop;
    this.bills = data.bills;
    this.counter = data.counter;
    this.products = data.products;
    this.soundOn = data.soundOn;
    this.darkMode = data.darkMode;
    this.cMode = data.cMode;
    this.toured = data.toured;

    this.rebuildRates();
    this.emit("state:ready", this);
  }

  rebuildRates() {
    const { rates, itemNames } = buildRatesMap(this.bills, this.products);
    this.rates = rates;
    this.itemNames = itemNames;
    this.emit("rates:updated", { rates, itemNames });
  }

  async setShop(shopData) {
    this.shop = { ...this.shop, ...shopData };
    try {
      await apiUpdateShopProfile(this.shop);
    } catch (err) {
      console.error("Failed to update shop profile:", err);
    }
    this.emit("shop:updated", this.shop);
  }

  setDirty(dirty) {
    this.dirty = dirty;
    this.emit("dirty:changed", { dirty: this.dirty, editing: this.editing });
  }

  setTab(tabName) {
    this.activeTab = tabName;
    this.emit("tab:changed", tabName);
  }

  setSubTab(subTabName) {
    this.activeSubTab = subTabName;
    this.emit("subtab:changed", subTabName);
  }

  setFilter(filterName) {
    this.filter = filterName;
    this.emit("filter:changed", filterName);
  }

  setSound(on) {
    this.soundOn = on;
    apiUpdateSetting("sound", on).catch(() => {});
    this.emit("sound:changed", on);
  }

  setDarkMode(on) {
    this.darkMode = on;
    apiUpdateSetting("dark", on).catch(() => {});
    this.emit("theme:changed", on);
  }

  setDRange(range) {
    this.dRange = range;
    this.emit("dash:range_changed", range);
  }

  setCMode(mode) {
    this.cMode = mode;
    apiUpdateSetting("cmode", mode).catch(() => {});
    this.emit("collect:mode_changed", mode);
  }

  setVLang(lang) {
    this.vLang = lang;
    this.emit("voice:lang_changed", lang);
  }

  setToured(toured) {
    this.toured = toured;
    apiUpdateSetting("toured", toured).catch(() => {});
  }

  async newBill() {
    this.editing = false;
    this.dirty = false;
    this.advMode = false;
    this.splitMode = false;
    this.rcvOn = false;
    this.pays = [];

    try {
      const res = await apiGetCounter();
      if (res && res.data && typeof res.data.seq === "number") {
        this.counter = res.data.seq;
      }
    } catch (e) {}

    this.emit("bill:new");
    this.setDirty(false);
  }

  loadBill(bill) {
    this.editing = true;
    this.dirty = false;
    this.advMode = false;
    this.splitMode = false;
    this.rcvOn = false;
    this.pays = Array.isArray(bill.payments) ? bill.payments.map(p => ({ ...p })) : legacyPays(bill);
    this.emit("bill:loaded", bill);
    this.setDirty(false);
  }

  async saveBill(bill, silent = false) {
    if (!bill.items || !bill.items.length) {
      return { success: false, reason: "NO_ITEMS" };
    }

    const wasFresh = this.dirty || !this.editing;
    const existingIndex = this.bills.findIndex(x => x.billNo === bill.billNo);
    const oldBill = existingIndex >= 0 ? this.bills[existingIndex] : null;
    const isNew = existingIndex < 0;

    // Stock move calculation
    const oldItems = oldBill ? oldBill.items : [];
    const { updatedProducts, lowAlerts } = calculateStockMove(oldItems, bill.items, this.products);
    this.products = updatedProducts;

    let savedBill = null;
    try {
      if (isNew) {
        const res = await apiCreateBill(bill);
        savedBill = res.data || bill;
        if (savedBill.billNo) {
          bill.billNo = savedBill.billNo;
          bill._id = savedBill._id;
        }
        this.bills.unshift(savedBill);
        const parts = String(bill.billNo).split("-");
        const seq = parseInt(parts.pop(), 10);
        if (!isNaN(seq) && seq > this.counter) {
          this.counter = seq;
        }
      } else {
        bill.ts = this.bills[existingIndex].ts;
        const res = await apiUpdateBill(bill.billNo, bill);
        savedBill = res.data || bill;
        this.bills[existingIndex] = savedBill;
      }
    } catch (err) {
      console.error("Failed to persist bill in MongoDB Atlas:", err);
      return { success: false, reason: "SERVER_ERROR", message: err.message };
    }

    this.editing = true;
    this.dirty = false;
    this.pays = bill.payments || [];

    this.rebuildRates();

    const isDue = billDue(bill) > 0.004;
    const isCleared = !isDue && bill.total > 0 && wasFresh;

    this.emit("bill:saved", {
      bill: savedBill || bill,
      isNew,
      oldBill,
      isCleared,
      lowAlerts,
      silent
    });

    this.setDirty(false);

    return { success: true, bill: savedBill || bill, isNew, isCleared, lowAlerts };
  }

  async deleteBill(billNo) {
    const target = this.bills.find(x => x.billNo === billNo);
    if (!target) return false;

    try {
      await apiDeleteBill(billNo);
    } catch (err) {
      console.error("Failed to delete bill from MongoDB Atlas:", err);
      return false;
    }

    // Restore stock
    const { updatedProducts } = calculateStockMove(target.items, [], this.products);
    this.products = updatedProducts;

    this.bills = this.bills.filter(x => x.billNo !== billNo);
    this.rebuildRates();
    this.emit("bill:deleted", { billNo, bill: target });
    return true;
  }

  async saveProduct(prodData, editId = null) {
    let p = this.products.find(x => x.id === editId) || this.products.find(x => pk(x.name) === pk(prodData.name));
    try {
      if (p) {
        Object.assign(p, prodData);
        const res = await apiUpdateProduct(p.id || p._id, p);
        if (res && res.data) Object.assign(p, res.data);
      } else {
        const tempId = Date.now().toString(36);
        const res = await apiCreateProduct({ id: tempId, ...prodData });
        p = res?.data || { id: tempId, ...prodData };
        this.products.push(p);
      }
    } catch (err) {
      console.error("Failed to persist product to MongoDB Atlas:", err);
    }

    this.rebuildRates();
    this.emit("products:updated", this.products);
    return p;
  }

  async deleteProduct(id) {
    try {
      await apiDeleteProduct(id);
    } catch (err) {
      console.error("Failed to delete product from MongoDB Atlas:", err);
    }
    this.products = this.products.filter(p => p.id !== id && p._id !== id);
    this.rebuildRates();
    this.emit("products:updated", this.products);
    return true;
  }

  async refreshBills() {
    try {
      const res = await apiGetBills();
      if (res && Array.isArray(res.data)) {
        this.bills = res.data;
        this.rebuildRates();
        this.emit("bills:refreshed", this.bills);
      }
    } catch (err) {
      console.error("Failed to refresh bills:", err);
    }
  }

  async restoreBackup(d) {
    const map = new Map(this.bills.map(b => [b.billNo, b]));
    d.bills.forEach(b => map.set(b.billNo, b));
    this.bills = [...map.values()].sort((a, b) => b.ts - a.ts);

    this.counter = Math.max(
      this.counter,
      d.counter || 0,
      ...this.bills.map(b => parseInt(String(b.billNo).split("-").pop(), 10) || 0)
    );

    if (d.shop) {
      this.shop = Object.assign({}, DEFAULT_SHOP, d.shop);
      await apiUpdateShopProfile(this.shop).catch(() => {});
    }

    // Bulk sync to MongoDB
    for (const b of d.bills) {
      try {
        await apiCreateBill(b).catch(() => apiUpdateBill(b.billNo, b));
      } catch (e) {}
    }

    this.rebuildRates();
    this.emit("backup:restored", { bills: this.bills, counter: this.counter, shop: this.shop });
    return true;
  }
}

export const state = new StateManager();
