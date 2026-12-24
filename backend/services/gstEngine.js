// backend/services/gstEngine.js
// Centralized, decimal-safe Indian GST Calculation Engine (integer paise arithmetic)
// Rounding policy: Half-away-from-zero at paise (0.01 INR) precision;
// Inclusive tax components reconcile so Taxable + CGST + SGST (or IGST) === Gross.

export function toPaise(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(n) * 100 + 1e-9);
}

export function fromPaise(paise) {
  return Math.round(Number(paise) || 0) / 100;
}

export function roundFloatToPaise(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(n) + 1e-9);
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen"
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eightieth" /* fixed below */];
TENS[8] = "Eighty";
TENS[9] = "Ninety";

function twoDigitsToWords(n) {
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function intToIndianWords(num) {
  if (num === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundred = Math.floor(num / 100);
  const rest = num % 100;

  if (crore) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));

  return parts.join(" ");
}

export function amountInWords(amount) {
  const paiseTotal = Math.max(0, toPaise(amount));
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  if (paise === 0) {
    return `Rupees ${intToIndianWords(rupees)} Only`;
  }
  return `Rupees ${intToIndianWords(rupees)} and ${twoDigitsToWords(paise)} Paise Only`;
}

export function calculateGstInvoice(input = {}, options = {}) {
  const {
    items = [],
    pricingMode = "exclusive", // "exclusive" | "inclusive"
    sellerStateCode = "19",
    placeOfSupplyCode = "19",
    supplyOverride = "", // optional "intra" | "inter"
    invoiceDiscount = { value: 0, unit: "₹" }, // unit: "₹" | "%"
    roundOffMode = "none", // "none" | "nearest" | "up" | "down"
    invoiceDate = new Date().toISOString().slice(0, 10),
    transactionType = "regular" // "regular" | "rcm" | "sez" | "export"
  } = input;

  const {
    gstRates = [],
    allowInactiveRates = false
  } = options;

  const errors = [];
  const flags = [];

  if (!Array.isArray(items) || items.length === 0) {
    errors.push("At least one item is required for GST calculation");
  }
  if (pricingMode !== "exclusive" && pricingMode !== "inclusive") {
    errors.push("Pricing mode must be 'exclusive' or 'inclusive'");
  }

  // Determine Intra-state vs Interstate
  let supplyNature = supplyOverride;
  const cleanSeller = String(sellerStateCode || "").trim();
  const cleanPos = String(placeOfSupplyCode || "").trim();

  if (!supplyNature) {
    if (!/^[0-9]{2}$/.test(cleanSeller) || !/^[0-9]{2}$/.test(cleanPos)) {
      flags.push("Missing or invalid Place of Supply / Seller State Code; tax treatment requires review.");
      supplyNature = "intra";
    } else {
      supplyNature = cleanSeller === cleanPos ? "intra" : "inter";
    }
  }

  if (transactionType !== "regular") {
    flags.push(`Special transaction type (${transactionType}) requires professional GST review.`);
  }

  // Step 1: Validate & compute line gross + line-level discount
  const preLines = [];
  let totalAfterLineDiscPaise = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const raw = items[idx] || {};
    const qty = Number(raw.qty ?? 1);
    const unitPrice = Number(raw.unitPrice ?? raw.rate ?? 0);

    if (!Number.isFinite(qty) || qty < 0) {
      errors.push(`Row ${idx + 1}: Quantity cannot be negative`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      errors.push(`Row ${idx + 1}: Unit price cannot be negative`);
    }

    // Resolve GST rate (either from preset ID or explicit rate)
    let totalRate = Number(raw.gstRate ?? 0);
    let cgstRate = raw.cgstRate !== undefined ? Number(raw.cgstRate) : totalRate / 2;
    let sgstRate = raw.sgstRate !== undefined ? Number(raw.sgstRate) : totalRate / 2;
    let igstRate = raw.igstRate !== undefined ? Number(raw.igstRate) : totalRate;
    let taxCategory = String(raw.taxCategory || "Taxable");

    if (raw.gstRateId && Array.isArray(gstRates) && gstRates.length > 0) {
      const preset = gstRates.find(r => r.id === raw.gstRateId);
      if (!preset) {
        errors.push(`Row ${idx + 1}: Referenced GST rate preset (${raw.gstRateId}) not found`);
      } else {
        if (!allowInactiveRates && !preset.isActive) {
          errors.push(`Row ${idx + 1}: GST rate preset "${preset.name}" is inactive`);
        }
        if (!allowInactiveRates && preset.effectiveFrom && invoiceDate < preset.effectiveFrom) {
          errors.push(`Row ${idx + 1}: GST rate preset "${preset.name}" is not effective until ${preset.effectiveFrom}`);
        }
        if (!allowInactiveRates && preset.effectiveTo && invoiceDate > preset.effectiveTo) {
          errors.push(`Row ${idx + 1}: GST rate preset "${preset.name}" expired on ${preset.effectiveTo}`);
        }
        totalRate = Number(preset.totalRate);
        cgstRate = Number(preset.cgstRate);
        sgstRate = Number(preset.sgstRate);
        igstRate = Number(preset.igstRate);
        taxCategory = preset.taxCategory;
      }
    }

    if (!Number.isFinite(totalRate) || totalRate < 0 || totalRate > 100) {
      errors.push(`Row ${idx + 1}: GST rate must be between 0 and 100`);
    }

    const linePricing = raw.pricingMode || raw.priceType || pricingMode;
    const grossPaise = roundFloatToPaise(qty * unitPrice * 100);

    const discVal = Number(raw.discountValue ?? 0);
    const discUnit = raw.discountUnit === "%" ? "%" : "₹";
    if (!Number.isFinite(discVal) || discVal < 0) {
      errors.push(`Row ${idx + 1}: Line discount cannot be negative`);
    }
    if (discUnit === "%" && discVal > 100) {
      errors.push(`Row ${idx + 1}: Percentage discount cannot exceed 100%`);
    }

    let lineDiscPaise =
      discUnit === "%"
        ? roundFloatToPaise((grossPaise * discVal) / 100)
        : toPaise(discVal);
    if (lineDiscPaise > grossPaise) lineDiscPaise = grossPaise;

    const afterLineDiscPaise = Math.max(0, grossPaise - lineDiscPaise);
    totalAfterLineDiscPaise += afterLineDiscPaise;

    preLines.push({
      index: idx,
      name: String(raw.name || `Item ${idx + 1}`).trim(),
      hsnCode: String(raw.hsnCode || "").trim(),
      unit: String(raw.unit || "PCS").trim(),
      qty,
      unitPrice,
      grossPaise,
      lineDiscPaise,
      afterLineDiscPaise,
      linePricing,
      taxCategory,
      totalRate,
      cgstRate,
      sgstRate,
      igstRate
    });
  }

  // Step 2: Invoice-level discount allocation (proportional across eligible lines)
  const invDiscVal = Number(invoiceDiscount?.value ?? 0);
  const invDiscUnit = invoiceDiscount?.unit === "%" ? "%" : "₹";
  if (!Number.isFinite(invDiscVal) || invDiscVal < 0) {
    errors.push("Invoice discount cannot be negative");
  }
  if (invDiscUnit === "%" && invDiscVal > 100) {
    errors.push("Invoice percentage discount cannot exceed 100%");
  }

  if (errors.length > 0) {
    return { valid: false, errors, flags };
  }

  let totalInvDiscPaise =
    invDiscUnit === "%"
      ? roundFloatToPaise((totalAfterLineDiscPaise * invDiscVal) / 100)
      : toPaise(invDiscVal);
  if (totalInvDiscPaise > totalAfterLineDiscPaise) {
    totalInvDiscPaise = totalAfterLineDiscPaise;
  }

  const eligibleIndices = preLines
    .filter(l => l.afterLineDiscPaise > 0)
    .map(l => l.index);

  const invAllocPaise = new Array(preLines.length).fill(0);
  if (totalInvDiscPaise > 0 && eligibleIndices.length > 0) {
    let allocated = 0;
    for (let j = 0; j < eligibleIndices.length; j++) {
      const idx = eligibleIndices[j];
      if (j === eligibleIndices.length - 1) {
        invAllocPaise[idx] = totalInvDiscPaise - allocated;
      } else {
        const share = Math.floor(
          (totalInvDiscPaise * preLines[idx].afterLineDiscPaise) / totalAfterLineDiscPaise
        );
        invAllocPaise[idx] = share;
        allocated += share;
      }
    }
  }

  // Step 3: Per-line tax calculation & rate-wise aggregation
  const computedLines = [];
  const rateBuckets = new Map();

  let sumGrossPaise = 0;
  let sumDiscountPaise = 0;
  let sumTaxablePaise = 0;
  let sumCgstPaise = 0;
  let sumSgstPaise = 0;
  let sumIgstPaise = 0;
  let sumTotalTaxPaise = 0;
  let sumRawTotalPaise = 0;

  for (let idx = 0; idx < preLines.length; idx++) {
    const l = preLines[idx];
    const totalLineDiscPaise = l.lineDiscPaise + invAllocPaise[idx];
    const discountedPaise = Math.max(0, l.afterLineDiscPaise - invAllocPaise[idx]);

    let taxablePaise = discountedPaise;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;
    let totalTaxPaise = 0;
    let lineTotalPaise = discountedPaise;

    if (l.taxCategory === "Taxable" && l.totalRate > 0) {
      if (l.linePricing === "exclusive") {
        taxablePaise = discountedPaise;
        if (supplyNature === "intra") {
          cgstPaise = roundFloatToPaise((taxablePaise * l.cgstRate) / 100);
          sgstPaise = roundFloatToPaise((taxablePaise * l.sgstRate) / 100);
          totalTaxPaise = cgstPaise + sgstPaise;
        } else {
          igstPaise = roundFloatToPaise((taxablePaise * l.igstRate) / 100);
          totalTaxPaise = igstPaise;
        }
        lineTotalPaise = taxablePaise + totalTaxPaise;
      } else {
        // GST-inclusive
        taxablePaise = roundFloatToPaise((discountedPaise * 100) / (100 + l.totalRate));
        totalTaxPaise = discountedPaise - taxablePaise;
        if (supplyNature === "intra") {
          cgstPaise = roundFloatToPaise(totalTaxPaise / 2);
          sgstPaise = totalTaxPaise - cgstPaise;
        } else {
          igstPaise = totalTaxPaise;
        }
        lineTotalPaise = discountedPaise;
      }
    }

    sumGrossPaise += l.grossPaise;
    sumDiscountPaise += totalLineDiscPaise;
    sumTaxablePaise += taxablePaise;
    sumCgstPaise += cgstPaise;
    sumSgstPaise += sgstPaise;
    sumIgstPaise += igstPaise;
    sumTotalTaxPaise += totalTaxPaise;
    sumRawTotalPaise += lineTotalPaise;

    computedLines.push({
      sl: idx + 1,
      name: l.name,
      hsnCode: l.hsnCode,
      unit: l.unit,
      qty: l.qty,
      unitPrice: l.unitPrice,
      pricingMode: l.linePricing,
      taxCategory: l.taxCategory,
      gstRate: l.totalRate,
      cgstRate: supplyNature === "intra" ? l.cgstRate : 0,
      sgstRate: supplyNature === "intra" ? l.sgstRate : 0,
      igstRate: supplyNature === "inter" ? l.igstRate : 0,
      grossAmount: fromPaise(l.grossPaise),
      discountAmount: fromPaise(totalLineDiscPaise),
      taxableValue: fromPaise(taxablePaise),
      cgstAmount: fromPaise(cgstPaise),
      sgstAmount: fromPaise(sgstPaise),
      igstAmount: fromPaise(igstPaise),
      totalTax: fromPaise(totalTaxPaise),
      lineTotal: fromPaise(lineTotalPaise)
    });

    const bucketKey = `${l.taxCategory}|${l.totalRate}`;
    if (!rateBuckets.has(bucketKey)) {
      rateBuckets.set(bucketKey, {
        taxCategory: l.taxCategory,
        gstRate: l.totalRate,
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        totalPaise: 0
      });
    }
    const b = rateBuckets.get(bucketKey);
    b.taxablePaise += taxablePaise;
    b.cgstPaise += cgstPaise;
    b.sgstPaise += sgstPaise;
    b.igstPaise += igstPaise;
    b.totalTaxPaise += totalTaxPaise;
    b.totalPaise += lineTotalPaise;
  }

  // Step 4: Round-off & Grand Total
  let grandTotalPaise = sumRawTotalPaise;
  if (roundOffMode === "nearest") {
    grandTotalPaise = Math.round(sumRawTotalPaise / 100) * 100;
  } else if (roundOffMode === "up") {
    grandTotalPaise = Math.ceil(sumRawTotalPaise / 100) * 100;
  } else if (roundOffMode === "down") {
    grandTotalPaise = Math.floor(sumRawTotalPaise / 100) * 100;
  }
  const roundOffPaise = grandTotalPaise - sumRawTotalPaise;

  const rateSummary = [...rateBuckets.values()]
    .sort((a, b) => a.gstRate - b.gstRate)
    .map(b => ({
      taxCategory: b.taxCategory,
      gstRate: b.gstRate,
      taxableValue: fromPaise(b.taxablePaise),
      cgstAmount: fromPaise(b.cgstPaise),
      sgstAmount: fromPaise(b.sgstPaise),
      igstAmount: fromPaise(b.igstPaise),
      totalTax: fromPaise(b.totalTaxPaise),
      totalAmount: fromPaise(b.totalPaise)
    }));

  const grandTotal = fromPaise(grandTotalPaise);

  return {
    valid: true,
    errors: [],
    flags,
    reviewRequired: flags.length > 0,
    supplyNature,
    pricingMode,
    roundOffMode,
    lines: computedLines,
    rateSummary,
    totals: {
      grossTotal: fromPaise(sumGrossPaise),
      discountTotal: fromPaise(sumDiscountPaise),
      taxableValue: fromPaise(sumTaxablePaise),
      cgstTotal: fromPaise(sumCgstPaise),
      sgstTotal: fromPaise(sumSgstPaise),
      igstTotal: fromPaise(sumIgstPaise),
      totalTax: fromPaise(sumTotalTaxPaise),
      rawTotal: fromPaise(sumRawTotalPaise),
      roundOff: fromPaise(roundOffPaise),
      grandTotal,
      amountInWords: amountInWords(grandTotal)
    }
  };
}

export default {
  toPaise,
  fromPaise,
  amountInWords,
  calculateGstInvoice
};
