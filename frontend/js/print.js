// frontend/js/print.js - A4 1-page / 2-page Print & PDF pagination engine (Editorial Reference Layout)

import { $, esc } from "./ui.js";
import { num, rupee } from "./billing.js";

const PRINT_CONTAINER_ID = "printPages";

function getActiveItems() {
  const rows = [...document.querySelectorAll("#rows tr")];
  const active = [];
  rows.forEach(tr => {
    if (tr.classList.contains("empty")) return;
    const name = tr.querySelector(".name")?.value.trim() || "";
    const qty = num(tr.querySelector(".qty")?.value);
    const rate = num(tr.querySelector(".rate")?.value);
    if (!name && !qty && !rate) return;
    active.push({
      sl: active.length + 1,
      name: name || "—",
      qty,
      rate,
      amount: qty * rate
    });
  });
  return active;
}

function formatNum(n) {
  return Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatQty(q) {
  const v = Number(q || 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, "");
}

function extractContactInfo() {
  const cards = [...document.querySelectorAll("#contact .cc")];
  let address = "";
  let whatsapp = "";
  let phone = "";
  let extra = [];

  for (const cc of cards) {
    const label = cc.querySelector("small")?.textContent?.trim().toLowerCase() || "";
    const val = cc.querySelector("b")?.textContent?.trim() || "";
    if (!val) continue;
    if (label.includes("visit")) address = val;
    else if (label.includes("whatsapp")) whatsapp = val;
    else if (label.includes("call")) phone = val;
    else extra.push({ label: cc.querySelector("small")?.textContent?.trim() || "", val });
  }

  return { address, whatsapp, phone, extra };
}

function buildHeaderHTML() {
  const logoHtml = $("logo")?.innerHTML || "";
  const shopName = $("shopName")?.textContent || "DRIFT";
  const shopTag = $("shopTag")?.textContent || "";
  const { address, whatsapp, phone, extra } = extractContactInfo();

  const billNo = $("billNo")?.textContent || "";
  const billDate = $("billDate")?.textContent || "";
  const billTime = $("billTime")?.textContent || "";
  const rawStatus = $("status")?.textContent?.trim() || "Saved";
  const isSaved = rawStatus.toLowerCase().includes("saved");
  const statusLabel = isSaved ? "Saved" : rawStatus.replace("✓", "").trim();

  return `
    <header class="pp-masthead">
      <div class="pp-brand">
        <div class="pp-logo">${logoHtml}</div>
        <div class="pp-brand-txt">
          <h1>${esc(shopName)}</h1>
          <p class="pp-tag">${esc(shopTag)}</p>
        </div>
      </div>

      <div class="pp-mast-right">
        <span class="pp-doc-type">CASH MEMO</span>
        ${address ? `<p class="pp-addr">${esc(address)}</p>` : ""}
        <div class="pp-contact-line">
          ${whatsapp ? `<span class="pp-citem"><span class="pp-cico">💬</span><span class="pp-mono">${esc(whatsapp)}</span></span>` : ""}
          ${phone ? `<span class="pp-citem"><span class="pp-cico">📞</span><span class="pp-mono">${esc(phone)}</span></span>` : ""}
          ${extra.map(e => `<span class="pp-citem"><span class="pp-mono">${esc(e.val)}</span></span>`).join("")}
        </div>
      </div>
    </header>

    <section class="pp-meta">
      <div class="pp-mc">
        <span class="pp-lbl">BILL NO.</span>
        <span class="pp-mono pp-gold">${esc(billNo)}</span>
      </div>
      <div class="pp-mc">
        <span class="pp-lbl">DATE</span>
        <span class="pp-mono">${esc(billDate)}</span>
      </div>
      <div class="pp-mc">
        <span class="pp-lbl">TIME</span>
        <span class="pp-mono">${esc(billTime)}</span>
      </div>
      <div class="pp-mc">
        <span class="pp-lbl">STATUS</span>
        <span class="pp-status-badge ${isSaved ? "is-saved" : "is-draft"}">
          ${isSaved ? "✓ " : ""}${esc(statusLabel)}
        </span>
      </div>
    </section>
  `;
}

function buildCustomerHTML() {
  const cName = $("cName")?.value.trim() || "Walk-in Customer";
  const cPhone = $("cPhone")?.value.trim() || "—";
  const cAddr = $("cAddr")?.value.trim() || "—";
  const cCar = $("cCar")?.value.trim() || "—";

  return `
    <section class="pp-cust">
      <div class="pp-cf">
        <span class="pp-lbl">CUSTOMER NAME</span>
        <span class="pp-cval-name">${esc(cName)}</span>
      </div>
      <div class="pp-cf">
        <span class="pp-lbl">PHONE</span>
        <span class="pp-mono">${esc(cPhone)}</span>
      </div>
      <div class="pp-cf">
        <span class="pp-lbl">ADDRESS</span>
        <span class="pp-cval-addr">${esc(cAddr)}</span>
      </div>
      <div class="pp-cf">
        <span class="pp-lbl">CAR NUMBER</span>
        <div class="pp-plate">
          <span class="pp-plate-ind">IND</span>
          <span class="pp-mono">${esc(cCar)}</span>
        </div>
      </div>
    </section>
  `;
}

function buildPage2HeaderHTML() {
  const shopName = $("shopName")?.textContent || "DRIFT";
  const billNo = $("billNo")?.textContent || "";
  const billDate = $("billDate")?.textContent || "";

  return `
    <div class="pp-p2-head">
      <div class="pp-p2-left">
        <strong>${esc(shopName)}</strong>
        <span>CASH MEMO (CONTINUED)</span>
      </div>
      <div class="pp-p2-right">
        <span>BILL NO.: <b class="pp-mono pp-gold">${esc(billNo)}</b></span>
        <span>DATE: <b class="pp-mono">${esc(billDate)}</b></span>
        <span class="pp-pg-tag">Page 2 of 2</span>
      </div>
    </div>
  `;
}

function buildRowHTML(item, idx) {
  const zebra = idx % 2 === 1 ? "pp-row-alt" : "pp-row-base";
  return `
    <tr class="${zebra}">
      <td class="pp-sl">${item.sl}</td>
      <td class="pp-name">${esc(item.name)}</td>
      <td class="pp-qty">${formatQty(item.qty)}</td>
      <td class="pp-rate">${formatNum(item.rate)}</td>
      <td class="pp-amt">${formatNum(item.amount)}</td>
    </tr>
  `;
}

function buildTableHTML(items, showSummary = false) {
  const itemSum = $("itemSum")?.textContent || "";
  return `
    <section class="pp-items">
      <div class="pp-table-wrap">
        <table class="pp-it">
          <thead>
            <tr>
              <th class="pp-sl">SL</th>
              <th class="pp-name">ITEM / DESCRIPTION</th>
              <th class="pp-qty">QTY</th>
              <th class="pp-rate">RATE (₹)</th>
              <th class="pp-amt">AMOUNT (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((it, idx) => buildRowHTML(it, idx)).join("")}
          </tbody>
        </table>
      </div>
      ${showSummary && itemSum ? `<div class="pp-itemsum">${esc(itemSum)}</div>` : ""}
    </section>
  `;
}

function buildPaymentAndSummaryHTML() {
  const activePayBtn = document.querySelector("#ptype button.on")?.textContent?.trim() || "Full paid";
  const modeVal = $("mode")?.value || "Cash";
  const paidRaw = $("paid")?.value.trim();
  const balLabel = $("balLabel")?.textContent || "Status";
  const balVal = $("balance")?.textContent || "—";
  const isDue = balLabel.toLowerCase().includes("due") && !balVal.toLowerCase().includes("paid");
  const promiseVisible = $("promiseRow") && !$("promiseRow").hidden && $("promise")?.value;
  const promiseVal = promiseVisible ? $("promise").value : "";
  const payHistHtml = $("payHist")?.innerHTML?.trim() || "";

  const splitVisible = $("splitBox") && !$("splitBox").hidden;
  let splitDetails = "";
  if (splitVisible) {
    const lines = [...$("splitBox").querySelectorAll(".sline")].map(line => {
      const m = line.querySelector("select")?.value || "Cash";
      const a = line.querySelector("input")?.value || "0";
      return `${esc(m)}: ₹${esc(a)}`;
    });
    if (lines.length) splitDetails = lines.join(" • ");
  }

  const qrVisible = $("qrBox") && !$("qrBox").hidden && $("qrImg")?.innerHTML;
  const qrAmt = $("qrAmt")?.textContent || "";

  const subtotal = $("subtotal")?.textContent || "₹0.00";
  const discVal = num($("discount")?.value);
  const discUnit = $("discUnit")?.value || "₹";
  const discHint = $("discHint")?.textContent || "";
  const offerVal = num($("offer")?.value);
  const taxVal = num($("tax")?.value);
  const taxUnit = $("taxUnit")?.value || "₹";
  const taxHint = $("taxHint")?.textContent || "";
  const total = $("total")?.textContent || "₹0.00";

  return `
    <section class="pp-bottom">
      <article class="pp-card pp-card-filled">
        <div class="pp-card-top">
          <div class="pp-card-head">PAYMENT SETTLEMENT</div>
          <div class="pp-kv-list">
            <div class="pp-kv"><span>Payment mode</span><b>${esc(splitDetails || (activePayBtn === "Split pay" ? "Split" : modeVal))}</b></div>
            <div class="pp-kv"><span>Amount paid</span><b class="pp-mono">${paidRaw ? "₹ " + esc(paidRaw) : esc(activePayBtn)}</b></div>
            <div class="pp-kv"><span>${esc(balLabel)}</span><b class="pp-mono ${isDue ? "pp-err" : "pp-ok"}">${esc(balVal)}</b></div>
            ${promiseVal ? `<div class="pp-kv"><span>Promise date</span><b class="pp-mono">${esc(promiseVal)}</b></div>` : ""}
          </div>
        </div>

        ${payHistHtml ? `<div class="pp-hist">${payHistHtml}</div>` : ""}
        ${qrVisible ? `<div class="pp-qr"><div class="pp-qr-img" data-qr-clone="1"></div><div class="pp-qr-info"><small>Scan &amp; pay via UPI</small><b class="pp-mono">${esc(qrAmt)}</b></div></div>` : ""}
      </article>

      <article class="pp-card pp-card-outlined">
        <div class="pp-card-top">
          <div class="pp-card-head">BILL SUMMARY</div>
          <div class="pp-kv-list">
            <div class="pp-kv"><span>Subtotal</span><b class="pp-mono">${esc(subtotal)}</b></div>
            ${discVal > 0 ? `<div class="pp-kv"><span>Discount (${esc(String(discVal))}${esc(discUnit)})</span><b class="pp-mono">${esc(discHint || "− " + rupee(discVal))}</b></div>` : ""}
            ${offerVal > 0 ? `<div class="pp-kv"><span>Special Offer</span><b class="pp-mono">− ${esc(rupee(offerVal))}</b></div>` : ""}
            ${taxVal > 0 ? `<div class="pp-kv"><span>Tax (${esc(String(taxVal))}${esc(taxUnit)})</span><b class="pp-mono">${esc(taxHint || "+ " + rupee(taxVal))}</b></div>` : ""}
          </div>
        </div>

        <div class="pp-grand">
          <span>TOTAL AMOUNT</span>
          <b>${esc(total)}</b>
        </div>
      </article>
    </section>
  `;
}

function buildFooterHTML() {
  const notesHtml = $("notesList")?.innerHTML || "";

  return `
    <footer class="pp-footer">
      <div class="pp-notes">
        <span class="pp-lbl">NOTES &amp; TERMS</span>
        <ul>${notesHtml}</ul>
      </div>
      <div class="pp-sign">
        <div class="pp-sign-line"></div>
        <span class="pp-lbl">AUTHORIZED SIGNATURE</span>
      </div>
    </footer>
  `;
}

function cloneQRInto(container) {
  const src = $("qrImg");
  const target = container.querySelector("[data-qr-clone]");
  if (!src || !target) return;
  const srcCanvas = src.querySelector("canvas");
  const srcImg = src.querySelector("img");
  if (srcCanvas) {
    const img = document.createElement("img");
    img.src = srcCanvas.toDataURL("image/png");
    img.style.width = "50px";
    img.style.height = "50px";
    target.appendChild(img);
  } else if (srcImg) {
    const img = srcImg.cloneNode(true);
    img.style.width = "50px";
    img.style.height = "50px";
    target.appendChild(img);
  }
}

function measureA4SafeHeightPx() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;height:278mm;visibility:hidden;pointer-events:none;";
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h || 1045;
}

function renderOnePage(items, densityClass) {
  const page = document.createElement("div");
  page.className = `print-page print-single ${densityClass}`.trim();
  page.innerHTML =
    buildHeaderHTML() +
    buildCustomerHTML() +
    buildTableHTML(items, true) +
    buildPaymentAndSummaryHTML() +
    buildFooterHTML();
  cloneQRInto(page);
  return page;
}

function renderTwoPages(items, splitAt, densityClass) {
  const page1Items = items.slice(0, splitAt);
  const page2Items = items.slice(splitAt);

  const page1 = document.createElement("div");
  page1.className = `print-page print-page-1 ${densityClass}`.trim();
  page1.innerHTML =
    buildHeaderHTML() +
    buildCustomerHTML() +
    buildTableHTML(page1Items, false) +
    `<div class="pp-cont-note">Continued on Page 2…</div>`;

  const page2 = document.createElement("div");
  page2.className = `print-page print-page-2 ${densityClass}`.trim();
  page2.innerHTML =
    buildPage2HeaderHTML() +
    buildTableHTML(page2Items, true) +
    buildPaymentAndSummaryHTML() +
    buildFooterHTML();
  cloneQRInto(page2);

  return [page1, page2];
}

function measureElement(el) {
  const host = document.createElement("div");
  host.className = "print-measure-host";
  host.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;visibility:hidden;pointer-events:none;";
  host.appendChild(el);
  document.body.appendChild(host);
  const h = el.getBoundingClientRect().height;
  host.remove();
  return h;
}

function chooseTwoPageSplit(items, safeHeightPx, densityClass) {
  const host = document.createElement("div");
  host.className = "print-measure-host";
  host.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;visibility:hidden;pointer-events:none;";

  const p1Shell = document.createElement("div");
  p1Shell.className = `print-page print-page-1 ${densityClass}`.trim();
  p1Shell.innerHTML =
    buildHeaderHTML() +
    buildCustomerHTML() +
    buildTableHTML(items, false) +
    `<div class="pp-cont-note">Continued on Page 2…</div>`;

  const p2Shell = document.createElement("div");
  p2Shell.className = `print-page print-page-2 ${densityClass}`.trim();
  p2Shell.innerHTML =
    buildPage2HeaderHTML() +
    buildTableHTML([], true) +
    buildPaymentAndSummaryHTML() +
    buildFooterHTML();

  host.appendChild(p1Shell);
  host.appendChild(p2Shell);
  document.body.appendChild(host);

  const rowEls = [...p1Shell.querySelectorAll("tbody tr")];
  const rowHeights = rowEls.map(r => r.getBoundingClientRect().height);
  const totalRowsH = rowHeights.reduce((a, b) => a + b, 0);

  const p1Overhead = p1Shell.getBoundingClientRect().height - totalRowsH;
  const p2Overhead = p2Shell.getBoundingClientRect().height;

  host.remove();

  let acc1 = 0;
  let maxSplitP1 = 1;
  for (let i = 0; i < items.length - 1; i++) {
    acc1 += rowHeights[i];
    if (p1Overhead + acc1 <= safeHeightPx) {
      maxSplitP1 = i + 1;
    } else {
      break;
    }
  }

  let acc2 = 0;
  for (let i = maxSplitP1; i < items.length; i++) {
    acc2 += rowHeights[i];
  }

  return {
    splitAt: maxSplitP1,
    p1Fits: p1Overhead + rowHeights.slice(0, maxSplitP1).reduce((a, b) => a + b, 0) <= safeHeightPx,
    p2Fits: p2Overhead + acc2 <= safeHeightPx
  };
}

export function preparePrintPages() {
  cleanupPrintPages();

  const sizeVal = $("size")?.value || "A4";
  if (sizeVal !== "A4") return;

  const items = getActiveItems();
  if (!items.length) return;

  const container = document.createElement("div");
  container.id = PRINT_CONTAINER_ID;

  const safeHeightPx = measureA4SafeHeightPx();
  const densities = ["", "print-compact", "print-ultra"];

  if (items.length <= 12) {
    let chosenPage = null;
    for (const d of densities) {
      const candidate = renderOnePage(items, d);
      const h = measureElement(candidate);
      chosenPage = candidate;
      if (h <= safeHeightPx) break;
    }
    container.appendChild(chosenPage);
  } else {
    let chosenSplit = Math.min(items.length - 1, 18);
    let chosenDensity = "print-ultra";

    for (const d of densities) {
      const res = chooseTwoPageSplit(items, safeHeightPx, d);
      chosenSplit = res.splitAt;
      chosenDensity = d;
      if (res.p1Fits && res.p2Fits) break;
    }

    const [p1, p2] = renderTwoPages(items, chosenSplit, chosenDensity);
    container.appendChild(p1);
    container.appendChild(p2);
  }

  document.body.appendChild(container);
  document.body.classList.add("has-print-pages");
}

export function cleanupPrintPages() {
  document.body.classList.remove("has-print-pages");
  const existing = document.getElementById(PRINT_CONTAINER_ID);
  if (existing) existing.remove();
}
