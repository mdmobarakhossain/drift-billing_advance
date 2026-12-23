// ui.js - DOM interaction, rendering, audio synthesis, charts, dialogs, and event bindings

import {
  num,
  rupee,
  rupee0,
  sumPays,
  billDue,
  lowAt,
  pk
} from "./billing.js";

import { PAY_MODES } from "./store.js";

export const $ = id => document.getElementById(id);
export const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Toast notification
export function toast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove("show"), 2400);
}

// Page style for printing
const pageStyle = document.createElement("style");
pageStyle.id = "pageSize";
pageStyle.textContent = "@page{size:A4;margin:8mm}";
document.head.appendChild(pageStyle);

// SVGs and Icons
export const CAR_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
<path d="M4 27h13M1 33h14M6 39h11" stroke="#12b5e5" stroke-width="2.6" stroke-linecap="round" fill="none"/>
<g transform="translate(33 30) skewX(-10) translate(-33 -30)"><path fill-rule="evenodd" fill="#fff" d="M20 13h16c11 0 18 7 18 16s-7 16-18 16H20zM29 21v16h6c5.500 0 9-3 9-8s-3.500-8-9-8z"/></g>
<path d="M16 50c9 3.500 24 3.500 33 0" stroke="#ff4d2e" stroke-width="3.200" stroke-linecap="round" fill="none"/>
<circle cx="50" cy="50" r="1.800" fill="#ffc21a"/>
</svg>`;

export const ICON = {
  pin: `<span class="ic i-pin"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.500A2.500 2.500 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/></svg></span>`,
  wa: `<span class="ic i-wa"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-7.700 13.600L3 21l4.500-1.200A9 9 0 1 0 12 3z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M9.200 7.800c-.5.500-.8 1.300-.3 2.500.8 1.800 2.200 3.200 4 4 1.200.5 2 .2 2.500-.3l.5-.9-2-1-.8.7c-1-.4-2-1.400-2.400-2.400l.7-.8-1-2z" fill="#fff"/></svg></span>`,
  call: `<span class="ic i-call"><svg viewBox="0 0 24 24" fill="#fff"><path d="M6.600 10.800a15 15 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.25 11.400 11.400 0 0 0 3.600.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.300.2 2.500.6 3.600a1 1 0 0 1-.25 1z"/></svg></span>`,
  mail: `<span class="ic i-mail"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="M3.500 7l8.500 6.500L20.500 7"/></svg></span>`
};

export const DEFAULT_LOGO_URL = "assets/drift-logo.jpg";

export function setLogo(el, src) {
  if (!el) return;
  const imgSrc = src || DEFAULT_LOGO_URL;
  el.innerHTML = `<img alt="DRIFT Logo" src="${imgSrc}">`;
}

// Brand color theming
const hexHsl = h => {
  const r = parseInt(h.slice(1, 3), 16) / 255;
  const g = parseInt(h.slice(3, 5), 16) / 255;
  const b = parseInt(h.slice(5, 7), 16) / 255;
  const M = Math.max(r, g, b);
  const m = Math.min(r, g, b);
  const d = M - m;
  const l = (M + m) / 2;
  let H = 0;
  let S = 0;
  if (d) {
    S = d / (1 - Math.abs(2 * l - 1));
    H = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    H = Math.round(H * 60);
    if (H < 0) H += 360;
  }
  return [H, Math.round(S * 100), Math.round(l * 100)];
};

export function brandColor(c) {
  c = /^#[0-9a-f]{6}$/i.test(c || "") ? c : "#ff4d2e";
  const [h, s, l] = hexHsl(c);
  const st = document.documentElement.style;
  st.setProperty("--teal", c);
  st.setProperty("--teal-d", `hsl(${h} ${s}% ${Math.max(l - 10, 15)}%)`);
  st.setProperty("--mint", `hsl(${h} 100% 96%)`);
  st.setProperty("--g1", `linear-gradient(135deg,${c},hsl(${(h + 32) % 360} ${s}% ${l}%))`);
}

export function buildContact(shop) {
  const c = [];
  const digits = (shop.phone || "").replace(/\D/g, "");
  const wa = digits.length >= 10 ? "91" + digits.slice(-10) : digits;
  if (shop.address) {
    c.push(`<a class="cc cc-ad cc-wide" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}" title="Open in Google Maps">${ICON.pin}<span class="ct"><small>Visit us</small><b>${esc(shop.address)}</b></span></a>`);
  }
  if (shop.phone) {
    c.push(`<a class="cc cc-wa" target="_blank" rel="noopener" href="https://wa.me/${wa}" title="Chat on WhatsApp">${ICON.wa}<span class="ct"><small>WhatsApp</small><b>${esc(shop.phone)}</b></span></a>`);
    c.push(`<a class="cc cc-cl" href="tel:+${wa}" title="Call now">${ICON.call}<span class="ct"><small>Call us</small><b>${esc(shop.phone)}</b></span></a>`);
  }
  if (shop.email) {
    c.push(`<a class="cc cc-ml" href="mailto:${esc(shop.email)}" title="Send an email">${ICON.mail}<span class="ct"><small>Email</small><b>${esc(shop.email)}</b></span></a>`);
  }
  if (shop.gstin) {
    c.push(`<div class="cc cc-gs"><span class="ic i-gs"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 9h6M9 13h4"/></svg></span><span class="ct"><small>GSTIN</small><b>${esc(shop.gstin)}</b></span></div>`);
  }
  const el = $("contact");
  if (el) {
    el.classList.add("cards");
    el.innerHTML = c.map((x, i) => x.replace('class="cc ', `style="--i:${i}" class="cc `)).join("");
  }
}

export function applyShop(shop) {
  const nm = [...(shop.name || "").trim()];
  $("shopName").innerHTML = nm.length ? `<span class="d">${esc(nm[0])}</span>${esc(nm.slice(1).join(""))}` : "";
  $("shopTag").textContent = shop.tagline || "";

  const chips = [];
  if (shop.address) chips.push(`<span class="chip2">${ICON.pin}${esc(shop.address)}</span>`);
  if (shop.phone) chips.push(`<span class="chip2">${ICON.wa}${ICON.call}${esc(shop.phone)}</span>`);
  if (shop.email) chips.push(`<span class="chip2">${ICON.mail}${esc(shop.email)}</span>`);
  if (shop.gstin) chips.push(`<span class="chip2 gstc">GSTIN: ${esc(shop.gstin)}</span>`);
  $("contact").innerHTML = chips.join("");

  setLogo($("logo"), shop.logo);
  $("notesList").innerHTML = (shop.notes || "").split("\n").filter(l => l.trim()).map(l => `<li>${esc(l)}</li>`).join("");
  $("thanks").textContent = shop.thanks || "";
  $("wmText").textContent = shop.name || "";
  $("paper").style.setProperty("--wmsize", Math.max(70, Math.min(190, 950 / Math.max(shop.name.length, 1))) + "px");
  document.title = (shop.name || "Drift") + " – Billing";

  brandColor(shop.brand);
  buildContact(shop);
}

// Audio synthesizer (Web Audio API)
let AC = null;
export function tone(f, t0, d, type = "sine", v = 0.12, f2) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
    const o = AC.createOscillator();
    const g = AC.createGain();
    const t = AC.currentTime + t0;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(AC.destination);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch (e) {}
}

export function ding(soundOn = true) {
  if (!soundOn) return;
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1318].forEach((f, i) => {
      const o = C.createOscillator();
      const g = C.createGain();
      const t = C.currentTime + i * 0.12;
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g);
      g.connect(C.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
  } catch (e) {}
}

export const SFX = {
  tick: () => tone(1250, 0, 0.05, "triangle", 0.07),
  pop: () => tone(480, 0, 0.13, "sine", 0.14, 920),
  add: () => {
    tone(660, 0, 0.08, "triangle", 0.1);
    tone(990, 0.07, 0.12, "triangle", 0.1);
  },
  save: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.22, "sine", 0.12)),
  coin: () => {
    tone(988, 0, 0.07, "square", 0.05);
    tone(1319, 0.07, 0.28, "square", 0.05);
  },
  del: () => tone(320, 0, 0.2, "sawtooth", 0.06, 110),
  tab: () => tone(420, 0, 0.16, "sine", 0.1, 840),
  toggle: () => {
    tone(700, 0, 0.06, "triangle", 0.1);
    tone(940, 0.06, 0.08, "triangle", 0.1);
  },
  open: () => tone(540, 0, 0.12, "sine", 0.1, 800),
  mic: () => {
    tone(820, 0, 0.08, "sine", 0.1);
    tone(1230, 0.09, 0.14, "sine", 0.1);
  }
};

export const SFX_MAP = [
  ["#saveBtn", "save"],
  ["#pAdd", "save"],
  ["#sSave", "save"],
  ["#payBtn", "coin"],
  ["#printBtn", "open"],
  ["[data-print]", "open"],
  ["#shareBtn", "open"],
  ["#newBtn", "pop"],
  ["#addRow", "add"],
  [".qc", "add"],
  ["#lgUse", "add"],
  ["[data-del]", "del"],
  [".x", "del"],
  [".tabs button", "tab"],
  ["#vtabs button", "tab"],
  ["#themeBtn", "toggle"],
  ["#soundBtn", "toggle"],
  ["#micBtn", "mic"],
  ["#micLang", "toggle"],
  ["#ptype button", "pop"],
  ["[data-open]", "open"],
  ["#setBtn", "open"],
  ["#prodBtn", "open"],
  ["#tourBtn", "pop"],
  ["#tNext", "tick"],
  [".filters button", "tick"],
  [".dseg button", "tick"],
  [".btn,button", "tick"]
];

// Helper to create element
export const mk = (tag, id, html, cls) => {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  document.body.appendChild(e);
  return e;
};

// Canvas confetti
const cv = mk("canvas", "confetti");
const cx = cv.getContext("2d");
export function celebrate(soundOn = true) {
  ding(soundOn);
  if (reduced) return;
  cv.width = innerWidth;
  cv.height = innerHeight;
  const cols = ["#ff4d2e", "#12b5e5", "#7b4dff", "#12a06b", "#ffc21a"];
  const ps = Array.from({ length: 130 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200,
    y: innerHeight * 0.6,
    vx: (Math.random() - 0.5) * 16,
    vy: -Math.random() * 16 - 6,
    s: Math.random() * 7 + 4,
    r: Math.random() * 6,
    vr: (Math.random() - 0.5) * 0.4,
    c: cols[(Math.random() * 5) | 0]
  }));
  const t0 = performance.now();
  (function f(t) {
    const k = (t - t0) / 2200;
    cx.clearRect(0, 0, cv.width, cv.height);
    if (k >= 1) return;
    ps.forEach(p => {
      p.vy += 0.35;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.99;
      p.r += p.vr;
      cx.save();
      cx.globalAlpha = 1 - k * k;
      cx.translate(p.x, p.y);
      cx.rotate(p.r);
      cx.fillStyle = p.c;
      cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      cx.restore();
    });
    requestAnimationFrame(f);
  })(t0);
}

// Table rows builder
export function makeRow() {
  const tr = document.createElement("tr");
  tr.className = "empty";
  tr.innerHTML = `<td class="sl"></td>
    <td><input class="name" list="prods" autocomplete="off" placeholder="Item name"></td>
    <td><input class="n qty" inputmode="decimal"></td>
    <td><input class="n rate" inputmode="decimal"></td>
    <td class="amt"></td>
    <td class="np"><span class="dg" title="Drag to reorder">⠿</span><button class="x" type="button" tabindex="-1" title="Remove row">×</button></td>`;
  return tr;
}

export function buildRows(n) {
  const tb = $("rows");
  if (!tb) return;
  tb.innerHTML = "";
  for (let i = 0; i < n; i++) tb.appendChild(makeRow());
}

export function addRow(focus = true) {
  const tr = makeRow();
  tr.classList.add("added");
  $("rows").appendChild(tr);
  if (focus) tr.querySelector(".name").focus();
  return tr;
}

// Number animation for total
let shown = 0;
let raf = 0;
export let totalNow = 0;

export function animateTotal(to) {
  cancelAnimationFrame(raf);
  totalNow = to;
  if (reduced) {
    shown = to;
    $("total").textContent = rupee(to);
    return;
  }
  const from = shown;
  const t0 = performance.now();
  const dur = 380;
  (function step(t) {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    shown = from + (to - from) * e;
    $("total").textContent = rupee(shown);
    if (p < 1) raf = requestAnimationFrame(step);
    else shown = to;
  })(t0);
}

// Split payment constructor
export function makeSplit(el, getMax, onChange, stop) {
  const S = {
    lines: [],
    sum() {
      return Math.round(this.lines.reduce((s, l) => s + num(l.amt), 0) * 100) / 100;
    },
    alloc(max) {
      let left = max;
      return this.lines
        .map(l => {
          const a = Math.max(0, Math.min(num(l.amt), left));
          left -= a;
          return { mode: l.mode, amt: Math.round(a * 100) / 100 };
        })
        .filter(x => x.amt > 0);
    },
    reset() {
      this.lines = [
        { mode: "Cash", amt: "" },
        { mode: "UPI", amt: "" }
      ];
      this.render();
    },
    foot() {
      const f = el.querySelector(".sp-s");
      if (!f) return;
      const max = getMax();
      const s = this.sum();
      f.innerHTML =
        `Entered <b>${rupee(s)}</b> • ` +
        (s > max + 0.004
          ? `<span class="ov">Extra ${rupee(s - max)} (change)</span>`
          : `Remaining <b>${rupee(Math.max(0, max - s))}</b>`);
    },
    render() {
      el.innerHTML =
        this.lines
          .map(
            (l, i) => `<div class="sp-r"><select data-i="${i}">${PAY_MODES.map(
              m => `<option${m === l.mode ? " selected" : ""}>${m}</option>`
            ).join("")}</select><input class="n" data-i="${i}" inputmode="decimal" placeholder="Amount ₹" value="${esc(
              l.amt
            )}"><button type="button" class="x" data-x="${i}" title="Remove">×</button></div>`
          )
          .join("") +
        `<button type="button" class="linkbtn" data-add>＋ Add another way</button><div class="sp-s"></div>`;
      this.foot();
    }
  };

  el.addEventListener("input", e => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    S.lines[i][e.target.tagName === "SELECT" ? "mode" : "amt"] = e.target.value;
    S.foot();
    onChange();
  });

  el.addEventListener("change", e => {
    if (e.target.tagName === "SELECT") {
      const i = e.target.dataset.i;
      S.lines[i].mode = e.target.value;
      onChange();
    }
  });

  if (stop) {
    ["input", "change", "keyup"].forEach(ev => el.addEventListener(ev, e => e.stopPropagation()));
  }

  el.addEventListener("click", e => {
    const x = e.target.closest("[data-x]");
    const a = e.target.closest("[data-add]");
    if (x && S.lines.length > 1) {
      S.lines.splice(+x.dataset.x, 1);
      S.render();
      onChange();
    }
    if (a && S.lines.length < 6) {
      const rem = Math.max(0, Math.round((getMax() - S.sum()) * 100) / 100);
      const used = S.lines.map(l => l.mode);
      S.lines.push({ mode: PAY_MODES.find(m => !used.includes(m)) || "Cash", amt: rem ? String(rem) : "" });
      S.render();
      onChange();
    }
  });

  S.reset();
  return S;
}

// Mini preview dialog
export const mini = mk(
  "div",
  "mini",
  `<div class="mini-h"><span>PREVIEW</span><b id="miBill"></b></div><div id="miItems"></div><div class="mini-t"><span id="miLbl">Total</span><b id="miTot"></b></div>`,
  "mini"
);
mini.tabIndex = 0;
mini.title = "বড় করে দেখুন";

export const pdlg = mk(
  "dialog",
  "prevDlg",
  `<div class="rcpt" id="rcpt"></div><div class="df"><button class="btn soft" id="prevClose" type="button">Close</button></div>`
);

export const rowsNow = () =>
  [...document.querySelectorAll("#rows tr:not(.empty)")].map(tr => ({
    n: tr.querySelector(".name").value.trim() || "—",
    q: num(tr.querySelector(".qty").value),
    r: num(tr.querySelector(".rate").value)
  }));

export function miniUpdate(calcResult) {
  const it = rowsNow();
  $("miBill").textContent = $("billNo").textContent;
  $("miItems").innerHTML = it.length
    ? it.slice(0, 3).map(i => `<div class="mi-r"><span>${esc(i.n)}</span><span>${rupee0(i.q * i.r)}</span></div>`).join("") +
      (it.length > 3 ? `<div class="mi-m">+${it.length - 3} more…</div>` : "")
    : `<div class="mi-m">আইটেম যোগ করুন…</div>`;
  const isDue = calcResult.due > 0.004;
  $("miLbl").textContent = isDue ? "Due" : "Total";
  $("miTot").textContent = rupee0(isDue ? calcResult.due : calcResult.total);
  $("miTot").className = isDue ? "due" : "";
}

export function openPreview(calcResult, shop, editing, pays) {
  const it = rowsNow();
  const raw = $("paid").value.trim();
  const paid = raw === "" ? (editing ? sumPays(pays) : calcResult.total) : Math.min(num(raw), calcResult.total);
  const cn = $("cName").value.trim() || "Walk-in Customer";
  const car = $("cCar").value.trim();

  $("rcpt").innerHTML = `<h3>${esc(shop.name)}</h3><div class="rs">${esc(shop.address)}<br>${esc(shop.phone)}</div>
    <div class="tt"><span><b>${esc($("billNo").textContent)}</b></span><span>${esc($("billDate").textContent)}</span></div>
    <div class="tt"><span>${esc(cn)}</span><span>${esc(car)}</span></div>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${
      it.map(i => `<tr><td>${esc(i.n)}</td><td class="r">${i.q}</td><td class="r">${i.r}</td><td class="r">${(i.q * i.r).toLocaleString("en-IN")}</td></tr>`).join("") ||
      `<tr><td colspan="4" style="text-align:center;color:var(--muted)">No items yet</td></tr>`
    }</tbody></table>
    <div class="tt"><span>Subtotal</span><span>${rupee(calcResult.sub)}</span></div>
    ${calcResult.discAmt ? `<div class="tt"><span>Discount</span><span>− ${rupee(calcResult.discAmt)}</span></div>` : ""}
    ${calcResult.offer ? `<div class="tt"><span>Offer</span><span>− ${rupee(calcResult.offer)}</span></div>` : ""}
    ${calcResult.taxAmt ? `<div class="tt"><span>Tax</span><span>+ ${rupee(calcResult.taxAmt)}</span></div>` : ""}
    <div class="tt gt"><span>TOTAL</span><span>${rupee(calcResult.total)}</span></div>
    <div class="tt"><span>Paid</span><span>${rupee(paid)}</span></div>
    <div class="tt" style="font-weight:800;color:${calcResult.due > 0.004 ? "var(--danger)" : "var(--green)"}"><span>${
      calcResult.due > 0.004 ? "Due" : "Status"
    }</span><span>${calcResult.due > 0.004 ? rupee(calcResult.due) : "Fully paid ✓"}</span></div>`;
  pdlg.showModal();
}

// UPI QR Code
let qrLast = "";
export function qrUpdate(calcResult, shop) {
  const box = $("qrBox");
  const upi = (shop.upi || "").trim();
  const show = !!upi && calcResult.due > 0.004 && window.QRCode;
  box.hidden = !show;
  if (!show) {
    qrLast = "";
    return;
  }
  const url = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(shop.name)}&am=${calcResult.due.toFixed(
    2
  )}&cu=INR&tn=${encodeURIComponent($("billNo").textContent)}`;
  $("qrAmt").textContent = rupee(calcResult.due);
  if (url !== qrLast) {
    qrLast = url;
    $("qrImg").innerHTML = "";
    new QRCode($("qrImg"), { text: url, width: 92, height: 92, correctLevel: QRCode.CorrectLevel.M });
  }
}

// Product dialog and Quick Add
export const prodDlg = mk(
  "dialog",
  "prodDlg",
  `<div class="dh">📦 Products, Stock &amp; GST Setup</div>
  <div class="db">
    <label class="full">Product name<input id="pName" placeholder="e.g., Car Seat Cover"></label>
    <label>Regular selling price ₹<input id="pPrice" inputmode="decimal" placeholder="0"></label>
    <label>Purchase / cost price ₹<input id="pCost" inputmode="decimal" placeholder="0"></label>
    <label>Stock qty (blank = don't track)<input id="pStock" inputmode="decimal"></label>
    <label>Low-stock alert at<input id="pMin" inputmode="decimal" placeholder="3"></label>
    <label>SKU (optional)<input id="pSku" placeholder="e.g., DRF-SC01" style="text-transform:uppercase"></label>
    <label>Unit of measurement
      <select id="pUnit">
        <option value="PCS">PCS (Pieces)</option>
        <option value="NOS">NOS (Numbers)</option>
        <option value="SET">SET</option>
        <option value="PAIR">PAIR</option>
        <option value="BOX">BOX</option>
        <option value="KG">KG</option>
        <option value="LTR">LTR</option>
        <option value="MTR">MTR</option>
      </select>
    </label>

    <div class="full p-gst-box">
      <div class="p-gst-head">
        <b>GST Configuration (Optional for Regular, Required for GST Billing)</b>
        <span class="gst-status-pill off" id="pGstStatusBadge">Needs GST Setup</span>
      </div>
      <div class="p-gst-grid">
        <label>HSN / SAC code<input id="pHsn" maxlength="8" inputmode="numeric" placeholder="4, 6, or 8 digits"></label>
        <label>GST rate preset
          <select id="pGstRateId"><option value="">— Not configured —</option></select>
        </label>
        <label>Tax category
          <select id="pTaxCat">
            <option value="">— Not configured —</option>
            <option value="Taxable">Taxable</option>
            <option value="Exempt">Exempt</option>
            <option value="Nil">Nil</option>
            <option value="Zero">Zero</option>
            <option value="Non-GST">Non-GST</option>
          </select>
        </label>
        <label>GST price type
          <select id="pGstPriceType">
            <option value="">— Not set —</option>
            <option value="exclusive">Exclusive of GST</option>
            <option value="inclusive">Inclusive of GST</option>
          </select>
        </label>
        <label>GST selling price override ₹ (opt)<input id="pGstPriceOverride" inputmode="decimal" placeholder="Blank = reuse regular price"></label>
      </div>
      <div class="p-gst-preview" id="pGstPreview" hidden></div>
    </div>
  </div>
  <div class="df" style="justify-content:space-between"><button class="btn soft" id="pClear" type="button">Clear</button><button class="btn primary" id="pAdd" type="button">Add product</button></div>

  <div class="p-filter-bar">
    <input type="search" id="pSearch" placeholder="Search name, SKU, or HSN…">
    <select id="pFilterRate"><option value="">All GST rates</option></select>
    <select id="pFilterStatus">
      <option value="all">All status</option>
      <option value="configured">GST Configured</option>
      <option value="unconfigured">Needs GST Setup</option>
    </select>
  </div>

  <div class="p-bulk-bar" id="pBulkBar" hidden>
    <div class="p-bulk-top">
      <b id="pBulkCount">0 selected</b>
      <div class="p-bulk-controls">
        <select id="pBulkRateId"><option value="">Select GST rate…</option></select>
        <select id="pBulkPriceType">
          <option value="exclusive">Exclusive</option>
          <option value="inclusive">Inclusive</option>
        </select>
        <input id="pBulkHsn" maxlength="8" inputmode="numeric" placeholder="HSN (opt)">
        <button type="button" class="btn soft small" id="pBulkPreviewBtn">Preview</button>
        <button type="button" class="btn primary small" id="pBulkApplyBtn">Apply to Selected</button>
      </div>
    </div>
    <div class="p-bulk-preview" id="pBulkPreviewBox" hidden></div>
  </div>

  <div class="plist" id="pList"></div>
  <div class="df"><button class="btn soft" id="pClose" type="button">Close</button></div>`
);
prodDlg.classList.add("dlg-wide");

export function renderProducts(products, opts = {}) {
  const search = String(opts.search ?? $("pSearch")?.value ?? "").trim().toLowerCase();
  const rateFilter = String(opts.rateFilter ?? $("pFilterRate")?.value ?? "");
  const statusFilter = String(opts.statusFilter ?? $("pFilterStatus")?.value ?? "all");
  const selectedIds = opts.selectedIds || new Set();

  const filtered = (products || []).filter(p => {
    if (search) {
      const matchName = (p.name || "").toLowerCase().includes(search);
      const matchSku = (p.sku || "").toLowerCase().includes(search);
      const matchHsn = (p.hsnCode || "").toLowerCase().includes(search);
      if (!matchName && !matchSku && !matchHsn) return false;
    }
    if (rateFilter !== "") {
      if (!p.gstConfigured || String(p.gstRate) !== rateFilter) return false;
    }
    if (statusFilter === "configured" && !p.gstConfigured) return false;
    if (statusFilter === "unconfigured" && p.gstConfigured) return false;
    return true;
  });

  $("pList").innerHTML = filtered.length
    ? `<table><thead><tr>
        <th style="width:28px"><input type="checkbox" id="pSelectAll" title="Select all visible"></th>
        <th>Product / SKU / HSN</th>
        <th class="r">Price</th>
        <th class="r">Cost</th>
        <th class="r">Stock</th>
        <th>GST Status</th>
        <th></th>
      </tr></thead><tbody>${filtered
        .map(p => {
          const checked = selectedIds.has(p.id) ? "checked" : "";
          const metaParts = [p.unit || "PCS"];
          if (p.sku) metaParts.push(`SKU: ${esc(p.sku)}`);
          if (p.hsnCode) metaParts.push(`HSN: ${esc(p.hsnCode)}`);
          const gstLabel = p.gstConfigured
            ? `<span class="gst-status-pill on">${p.gstRate}% ${p.gstPriceType === "inclusive" ? "Incl." : "Excl."}</span>`
            : `<span class="gst-status-pill off">Needs GST Setup</span>`;
          return `<tr>
            <td><input type="checkbox" class="p-chk" data-pid="${esc(p.id)}" ${checked}></td>
            <td>
              <b>${esc(p.name)}</b>
              <div style="font-size:11px;color:var(--muted)">${metaParts.join(" • ")}</div>
            </td>
            <td class="r">${rupee0(p.price)}</td>
            <td class="r">${p.cost ? rupee0(p.cost) : "—"}</td>
            <td class="r">${p.stock == null ? "—" : `<span class="sb${lowAt(p) ? " low" : ""}">${p.stock}</span>`}</td>
            <td>${gstLabel}</td>
            <td class="r"><button class="btn small soft" data-pe="${esc(p.id)}" type="button">Edit</button> <button class="btn small danger" data-pd="${esc(p.id)}" type="button">×</button></td>
          </tr>`;
        })
        .join("")}</tbody></table>`
    : `<div class="dmuted">${products.length ? "No products match the current filter." : "No products yet. Add your first one above."}</div>`;
  const n = products.filter(lowAt).length;
  const bd = $("lowBadge");
  bd.hidden = !n;
  bd.textContent = n;
}

export function renderQuick(products, bills) {
  const q = $("quick");
  q.hidden = false;
  if (!products.length) {
    q.innerHTML = `<div class="q-empty">📦 Add your products once for one-tap billing and stock tracking. <button type="button" class="linkbtn" data-open>Add products</button></div>`;
    return;
  }
  const sold = {};
  bills.forEach(b =>
    (b.items || []).forEach(i => {
      const k = pk(i.name);
      sold[k] = (sold[k] || 0) + (i.qty || 0);
    })
  );
  const list = [...products].sort(
    (a, b) => (sold[pk(b.name)] || 0) - (sold[pk(a.name)] || 0) || a.name.localeCompare(b.name)
  );
  q.innerHTML = `<div class="q-h"><b>⚡ Quick add</b><small>best sellers first</small><button type="button" class="linkbtn" data-open>Manage products</button></div><div class="q-row">${list
    .map(
      p =>
        `<button type="button" class="qc${lowAt(p) ? " lowc" : ""}" data-p="${p.id}"><b>${esc(p.name)}</b><span>${rupee0(
          p.price
        )}</span>${p.stock != null ? `<small>${p.stock <= 0 ? "Out of stock" : p.stock + " left"}</small>` : ""}</button>`
    )
    .join("")}</div>`;
}

// Sparklines and count-up animations for dashboard
const dayKey = d => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
};

export function series(n, bills) {
  const t = dayKey(Date.now());
  const a = Array(n).fill(0);
  bills.forEach(b => {
    const i = Math.round((t - dayKey(b.ts)) / 864e5);
    if (i >= 0 && i < n) a[n - 1 - i] += b.total;
  });
  return a;
}

export function statExtras(bills) {
  const s7 = series(7, bills);
  const s30 = series(30, bills);
  const cum = s30.reduce((a, v, i) => (a.push((a[i - 1] || 0) + v), a), []);
  const tod = s7[6];
  const yes = s7[5];
  if (yes > 0) {
    const p = Math.round(((tod - yes) / yes) * 100);
    $("stTodayN").innerHTML += ` <span class="tr">${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% vs yesterday</span>`;
  } else if (tod > 0) {
    $("stTodayN").innerHTML += ` <span class="tr">▲ new</span>`;
  }
  [["stToday", s7], ["stMonth", s30], ["stAll", cum]].forEach(([id, a]) => {
    const st = $(id).closest(".stat");
    const old = st.querySelector(".spark");
    if (old) old.remove();
    const mx = Math.max(...a, 1);
    const pts = a
      .map((v, i) => `${((i / (a.length - 1)) * 100).toFixed(1)},${(26 - (v / mx) * 24).toFixed(1)}`)
      .join(" ");
    st.insertAdjacentHTML(
      "beforeend",
      `<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`
    );
  });
}

export function countUp() {
  ["stToday", "stMonth", "stAll", "stDue"].forEach(id => {
    const el = $(id);
    const to = num(el.textContent.replace(/[₹,]/g, ""));
    const t0 = performance.now();
    (function f(t) {
      const p = Math.min(1, (t - t0) / 800);
      el.textContent = rupee0(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(f);
    })(t0);
  });
}

// Chips for Due and Profit
export function dueChip(b, due) {
  let x = `<span class="chip due">DUE ${rupee(due)}</span>`;
  if (b.promise) {
    const d = new Date(b.promise + "T00:00:00");
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    const days = Math.round((t - d) / 864e5);
    x +=
      days > 0
        ? ` <span class="chip od">Overdue ${days}d</span>`
        : days === 0
          ? ` <span class="chip td">Pays today</span>`
          : ` <span class="chip pm">By ${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span>`;
  }
  return x;
}

export const profitLine = b => (b.hasCost ? `<br><small class="pf">Profit ${rupee0(b.profit)}</small>` : "");

export function extraCards(bills, products) {
  const now = new Date();
  let pT = 0;
  let pM = 0;
  bills.forEach(b => {
    if (!b.hasCost) return;
    const d = new Date(b.ts);
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
      pM += b.profit;
      if (d.getDate() === now.getDate()) pT += b.profit;
    }
  });

  const profit = bills.some(b => b.hasCost)
    ? `<div class="cbig">${rupee0(pT)}</div><small class="dmuted2">today</small><div class="pm2">This month <b>${rupee0(pM)}</b></div>`
    : `<div class="dmuted">Add cost prices in <b>📦 Products</b> to see profit.</div>`;

  const low = products.filter(lowAt).slice(0, 5);
  const stock = low.length
    ? low.map(p => `<div class="lw"><span>${esc(p.name)}</span><b class="sb low">${p.stock}</b></div>`).join("")
    : `<div class="dmuted">${products.length ? "All stocked ✓" : "No products yet"}</div>`;

  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const fu = bills
    .filter(b => billDue(b) > 0.004)
    .map(b => ({
      b,
      d: b.promise ? Math.round((t0 - new Date(b.promise + "T00:00:00")) / 864e5) : null
    }))
    .sort((a, c) => (c.d ?? -999) - (a.d ?? -999));

  const fuH = fu.length
    ? fu
        .slice(0, 4)
        .map(
          ({ b, d }) =>
            `<div class="fu"><span>${esc(b.customer.name)}<small>${esc(b.billNo)}</small></span><b>${rupee0(
              billDue(b)
            )}</b><em class="tg ${d > 0 ? "od" : d === 0 ? "td" : ""}">${
              d == null ? "no date" : d > 0 ? "Overdue " + d + "d" : d === 0 ? "Today" : "In " + -d + "d"
            }</em></div>`
        )
        .join("") + (fu.length > 4 ? `<div class="dmuted">+${fu.length - 4} more in View Bills → Due</div>` : "")
    : `<div class="dmuted">No pending dues 🎉</div>`;

  return `<div class="dcard c-profit"><h4>PROFIT</h4>${profit}</div><div class="dcard c-stock"><h4>LOW STOCK</h4>${stock}</div><div class="dcard c-follow"><h4>COLLECT / FOLLOW-UP</h4>${fuH}</div>`;
}

// Guided Tour
export const TOUR = [
  { tab: "bill", s: ".cust", t: "১. এখানে কাস্টমারের নাম, ফোন আর গাড়ির নম্বর লিখুন। পুরোনো কাস্টমার হলে ফোন নম্বর লিখলেই তার হিস্ট্রি দেখাবে।" },
  { tab: "bill", s: ".items", t: "২. এখানে আইটেমের নাম, পরিমাণ আর দাম লিখুন। Enter চাপলে পরের ঘরে যাবে। 🎤 দিয়ে বলেও যোগ করা যায়, আর ⠿ ধরে টেনে সিরিয়াল বদলানো যায়।" },
  { tab: "bill", s: ".pay", t: "৩. পুরো টাকা, অ্যাডভান্স, নাকি বাকি—এখান থেকে বেছে নিন।" },
  { tab: "bill", s: ".sum", t: "৪. ডিসকাউন্ট, অফার আর ট্যাক্স দিলে টোটাল নিজে থেকে বদলে যাবে।" },
  { tab: "bill", s: "#saveBtn", t: "৫. সব ঠিক থাকলে Save চাপুন। তারপর Print / PDF বা Share দিয়ে কাস্টমারকে বিল দিন।" },
  { tab: "bill", s: ".tabs", t: "৬. Saved Bills-এ পুরোনো বিল, বাকির তালিকা আর বিক্রির চার্ট পাবেন।" }
];

export const TOUR_GST = [
  { tab: "gst", s: "#giSellerBox", t: "১/১৭ (GST Billing • Seller): এটি আপনার দোকানের নাম, GSTIN ও State (⚙ Shop Settings থেকে অটো-আসে)। এই State-এর সাথে ক্রেতার State মিললে CGST+SGST, আলাদা হলে IGST হবে।" },
  { tab: "gst", s: "#giDocType", t: "২/১৭ (GST Billing • Invoice Details): Invoice No (Finalize করলে স্থায়ী নম্বর হবে), Date, Financial Year এবং Document Type (Tax Invoice বা Bill of Supply) এখান থেকে ঠিক করুন।" },
  { tab: "gst", s: "#giPosState", t: "৩/১৭ (GST Billing • Place of Supply ও RCM): ক্রেতা কোন রাজ্যের তা বেছে নিন (Code অটো-আপডেট হবে)। পাশে Default Pricing Mode (Excl./Incl.), Payment Terms এবং কেবল আইনগত RCM হলে Reverse Charge টিক দিন।" },
  { tab: "gst", s: "#giCustomerPick", t: "৪/১৭ (GST Billing • Saved Customer): Parties ট্যাবে সেভ করা কাস্টমার এখান থেকে বেছে নিলে নিচের সব ঘর অটোমেটিক ভরে যাবে।" },
  { tab: "gst", s: "#giBuyerName", t: "৫/১৭ (GST Billing • Buyer Details): নতুন কাস্টমার হলে নাম, ফোন, B2B হলে ১৫ ডিজিটের GSTIN ও Reg Type, গাড়ির নম্বর, Billing এবং Shipping Address (একই হলে ফাঁকা) লিখুন।" },
  { tab: "gst", s: "#giRows", t: "৬/১৭ (GST Billing • Items Table): প্রোডাক্ট বেছে নিলে HSN, Unit (PCS/SET/PAIR/MTR/LTR/JOB), দাম ও GST% আসবে। Qty, Unit Price, Price Type (Excl./Incl.), Discount (₹/%), ও GST% দিন—Taxable, CGST, SGST, IGST অটো-হিসাব হবে।" },
  { tab: "gst", s: "#giPayType", t: "৭/১৭ (GST Billing • Payment Settlement): ক্রেতা Full Paid, Advance, Due না Split Pay (Cash+UPI) করছে তা বেছে নিন।" },
  { tab: "gst", s: "#giInvDisc", t: "৮/১৭ (GST Billing • Summary ও Charges): পুরো বিলের উপর Invoice Discount (₹/%), Additional Charges এবং Round-Off দিলে Grand Total ও Amount in Words অটো-আপডেট হবে।" },
  { tab: "gst", s: "#giFinalizeBtn", t: "৯/১৭ (GST Billing • Save & Export): পরে এডিট করতে চাইলে 'Save Draft', পাকা বিল নম্বর তৈরি করতে 'Finalize GST Invoice' চাপুন। এরপর Preview, Print বা Download PDF করতে পারবেন।" },
  { tab: "calc", s: "#gcModeSeg", t: "১০/২৬ (GST Calc • Mode): একটি অঙ্কের দ্রুত হিসাবের জন্য Single Amount, আর একাধিক প্রোডাক্ট একসাথে যোগ করতে Multiple Products বেছে নিন।" },
  { tab: "calc", s: "#gcPriceSeg", t: "১১/২৬ (GST Calc • Pricing): Exclusive-এ দামের উপর আলাদা GST যোগ হবে; Inclusive-এ মোট দামের ভেতর থেকে Taxable ও GST আলাদা করে দেখাবে।" },
  { tab: "calc", s: "#gcSupplySeg", t: "১২/২৬ (GST Calc • Supply Type): একই রাজ্যে বিক্রি হলে Intra-state (CGST+SGST) এবং অন্য রাজ্যে হলে Interstate (IGST) বেছে নিন।" },
  { tab: "calc", s: "#gcInvDisc", t: "১৩/২৬ (GST Calc • Discount ও Round-Off): পুরো হিসাবের উপর Invoice Discount (₹/%) দিন এবং পয়সা রাখতে Exact Paise বা পূর্ণসংখ্যা করতে Nearest ₹1 বেছে নিন।" },
  { tab: "calc", s: "#gcRows", t: "১৪/২৬ (GST Calc • Item Table): Item নাম, Qty, Unit Price (₹), Line Discount (₹/%) ও GST Rate দিন—Taxable ও Line Total সাথে সাথেই আপডেট হবে। Multiple মোডে + Add Product Row পাবেন।" },
  { tab: "calc", s: "#gcOutGrand", t: "১৫/২৬ (GST Calc • Tax Breakdown): এখানে Gross Amount, Total Discount, Taxable Value, CGST/SGST (বা IGST), Total GST, Round-Off, GRAND TOTAL এবং কথায় মোট টাকা দেখায়।" },
  { tab: "calc", s: "#gcRateSummary", t: "১৬/২৬ (GST Calc • Rate-Wise Summary): আলাদা আলাদা GST% (যেমন 5% ও 18%) অনুযায়ী মোট Taxable ও ট্যাক্সের ভাগ এখানে দেখায়।" },
  { tab: "calc", s: "#gcCopyBtn", t: "১৭/২৬ (GST Calc • Copy ও Reset): ফলাফল কপি করে কাস্টমারকে পাঠাতে Copy Result, আর সব মুছে নতুন হিসাব শুরু করতে Reset চাপুন (এটি কোনো বিল সেভ করে না)।" },
  { tab: "parties", ptab: "cust", s: "#cuName", t: "১৮/২৬ (Parties • Customer পরিচিতি): ক্রেতার Customer name *, Business name, Phone, Email এবং Car registration no. লিখুন—Regular ও GST বিলে অটো-বসবে।" },
  { tab: "parties", ptab: "cust", s: "#cuGstin", t: "১৯/২৬ (Parties • Customer GST ও ঠিকানা): B2B হলে ১৫ ডিজিটের GSTIN ও Reg type (Regular/Composition), State/Code, PIN, Billing ও Shipping address এবং Notes লিখুন।" },
  { tab: "parties", ptab: "cust", s: "#cuSaveBtn", t: "২০/২৬ (Parties • Save Customer): Save Customer চাপুন (বা Clear দিয়ে ফর্ম খালি করুন)। সেভ করা কাস্টমার সরাসরি বিলের ড্রপডাউনে চলে আসবে।" },
  { tab: "parties", ptab: "cust", s: "#cuSearch", t: "২১/২৬ (Parties • Customer Search ও History): নাম/ফোন/গাড়ি/GSTIN দিয়ে খুঁজুন। নিচের টেবিলে প্রতিটি কাস্টমারের মোট Bills, Due (বাকি), Status এবং History/Edit/Deactivate পাবেন।" },
  { tab: "parties", ptab: "sup", s: "#suLegal", t: "২২/২৬ (Parties • Supplier তথ্য): যে হোলসেলার/ডিলার থেকে মাল কেনেন তাদের Legal business name *, Trade name, Contact person, Phone, Email, GSTIN ও State/Code লিখুন।" },
  { tab: "parties", ptab: "sup", s: "#suBank", t: "২৩/২৬ (Parties • Supplier Bank ও Save): সাপ্লায়ারের Address, Bank details (ব্যাংক/A/C/IFSC) ও Notes দিয়ে Save Supplier চাপুন।" },
  { tab: "parties", ptab: "pur", s: "#puSupplier", t: "২৪/২৬ (Parties • Purchase Header): Supplier *, Supplier invoice no. *, Invoice date এবং Place of supply state/code দিন (দোকানের স্টেটের সাথে মিললে CGST+SGST, আলাদা হলে IGST)।" },
  { tab: "parties", ptab: "pur", s: "#puPricing", t: "২৫/২৬ (Parties • Pricing, Payment ও ITC): Pricing mode (Excl./Incl.), Payment status (Paid/Partial/Due), Paid amount এবং ITC eligibility (Under Review/Eligible/Partial/Ineligible) বেছে নিন।" },
  { tab: "parties", ptab: "pur", s: "#puRows", t: "২৬/২৬ (Parties • Purchase Items ও Record): Product, HSN, Qty, Purchase Price, Discount (₹/%) ও GST% দিয়ে + Add Purchased Item করুন, তারপর Record Purchase Invoice চাপুন।" }
];

export const tour = mk(
  "div",
  "tour",
  `<div class="hole"></div><div class="tip"><div class="tt"></div><div class="tb"><small></small><span><button class="btn soft small" id="tSkip" type="button">Skip</button> <button class="btn small" id="tNext" type="button">Next</button></span></div></div>`
);
tour.hidden = true;
let ti = 0;
let activeTourSteps = TOUR;
let tourTabSwitcher = null;

export function tourShow() {
  const st = activeTourSteps[ti];
  if (!st) return;
  if (st.tab && tourTabSwitcher) {
    tourTabSwitcher(st.tab);
  }
  if (st.ptab) {
    document.querySelector(`#ptabs button[data-pt="${st.ptab}"]`)?.click();
  }
  requestAnimationFrame(() => {
    const el = document.querySelector(st.s);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const hole = tour.querySelector(".hole");
    const tip = tour.querySelector(".tip");
    Object.assign(hole.style, {
      left: r.left - 6 + "px",
      top: r.top - 6 + "px",
      width: r.width + 12 + "px",
      height: r.height + 12 + "px"
    });
    tip.querySelector(".tt").textContent = st.t;
    tip.querySelector("small").textContent = `${ti + 1} / ${activeTourSteps.length}`;
    $("tNext").textContent = ti === activeTourSteps.length - 1 ? "Done ✓" : "Next →";
    const below = r.bottom + 190 < innerHeight;
    tip.style.top = (below ? r.bottom + 14 : Math.max(10, r.top - 190)) + "px";
    tip.style.left = Math.max(10, Math.min(innerWidth - 310, r.left)) + "px";
  });
}

export function tourStart(onSetTab, mode = "regular") {
  tourTabSwitcher = onSetTab || null;
  if (mode === "gst") {
    activeTourSteps = TOUR_GST;
  } else if (mode === "gst-only") {
    activeTourSteps = TOUR_GST.filter(s => s.tab === "gst");
  } else if (mode === "calc-only") {
    activeTourSteps = TOUR_GST.filter(s => s.tab === "calc");
  } else if (mode === "parties-only") {
    activeTourSteps = TOUR_GST.filter(s => s.tab === "parties");
  } else {
    activeTourSteps = TOUR;
  }
  if (onSetTab) onSetTab(activeTourSteps[0]?.tab || "bill");
  window.scrollTo(0, 0);
  ti = 0;
  tour.hidden = false;
  tourShow();
}

export function openHelpGuide(onSetTab) {
  const dlg = $("helpGuideDlg");
  if (!dlg) return tourStart(onSetTab, "gst");
  const close = () => dlg.close();
  const tourBtnLabels = {
    gst: "🚀 GST Billing লাইভ ট্যুর (৯ ধাপ)",
    calc: "🚀 GST Calc লাইভ ট্যুর (৮ ধাপ)",
    parties: "🚀 Parties লাইভ ট্যুর (৯ ধাপ)"
  };
  const tourModes = {
    gst: "gst-only",
    calc: "calc-only",
    parties: "parties-only"
  };

  if (!dlg.dataset.bound) {
    dlg.dataset.bound = "1";
    dlg.dataset.activeHgTab = "gst";
    const hgPanels = {
      gst: $("hgPanelGst"),
      calc: $("hgPanelCalc"),
      parties: $("hgPanelParties")
    };
    $("hgTabs")?.addEventListener("click", e => {
      const btn = e.target.closest("button[data-hgtab]");
      if (!btn) return;
      const key = btn.dataset.hgtab;
      dlg.dataset.activeHgTab = key;
      $("hgTabs").querySelectorAll("button").forEach(b => b.classList.toggle("on", b === btn));
      Object.entries(hgPanels).forEach(([k, panel]) => {
        if (panel) panel.hidden = k !== key;
      });
      if ($("hgStartSectionTour")) {
        $("hgStartSectionTour").textContent = tourBtnLabels[key] || tourBtnLabels.gst;
      }
    });
    $("hgCloseX")?.addEventListener("click", close);
    $("hgCloseBtn")?.addEventListener("click", close);
    $("hgStartSectionTour")?.addEventListener("click", () => {
      const activeKey = dlg.dataset.activeHgTab || "gst";
      close();
      tourStart(onSetTab, tourModes[activeKey] || "gst-only");
    });
    $("hgStartGstTour")?.addEventListener("click", () => {
      close();
      tourStart(onSetTab, "gst");
    });
    $("hgStartRegTour")?.addEventListener("click", () => {
      close();
      tourStart(onSetTab, "regular");
    });
  }
  dlg.showModal();
}

export function tourNext(onTourEnd) {
  if (ti >= activeTourSteps.length - 1) {
    tourEnd(onTourEnd);
  } else {
    ti++;
    tourShow();
  }
}

export function tourEnd(onTourEnd) {
  tour.hidden = true;
  if (onTourEnd) onTourEnd();
}
