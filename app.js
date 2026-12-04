const API_URL = "https://script.google.com/macros/s/AKfycbziGhvpuP0QmvRBswNNjBFpSfVkP_97yXKwXjLGkIVlNq6DLZzZsc4mYM7E5BRd6FgN/exec";
const REPO_PAGES_BASE = "https://ruttapongtush.github.io/CTK-CUST1/";

let customersData = [];
let selectedCustomerId = null;
let activeFilterMode = "all";
let pendingBillUpload = { customerId: "", receiptNo: "", btnEl: null };

function setFilterMode(mode, btnEl) {
  activeFilterMode = mode || "all";
  document.querySelectorAll("#filterPills .filter-pill").forEach(btn => {
    btn.classList.remove("active");
  });
  if (btnEl) {
    btnEl.classList.add("active");
  }
  renderAll();
}

async function postAction(payload) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    redirect: "follow",
    body: JSON.stringify(payload)
  });

  const text = await res.text();
  let result = {};
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error("คำตอบจาก Apps Script ไม่ใช่ JSON: " + text.slice(0, 120));
  }

  if (result.status === "error") {
    throw new Error(result.message || "ดำเนินการไม่สำเร็จ");
  }
  return result;
}

function parseCleanDate(val) {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    let y = val.getFullYear();
    if (y > 2400) y -= 543;
    return new Date(y, val.getMonth(), val.getDate());
  }

  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    let y = Number(isoMatch[1]);
    if (y > 2400) y -= 543;
    return new Date(y, Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const slashParts = s.split("/").map(p => p.trim());
  if (slashParts.length === 3 && slashParts.every(p => /^\d+$/.test(p))) {
    let day, month, year;
    if (slashParts[0].length === 4) {
      year = Number(slashParts[0]);
      month = Number(slashParts[1]);
      day = Number(slashParts[2]);
    } else {
      day = Number(slashParts[0]);
      month = Number(slashParts[1]);
      year = Number(slashParts[2]);
    }
    if (year > 2400) year -= 543;
    return new Date(year, month - 1, day);
  }

  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) {
    let y = dt.getFullYear();
    if (y > 2400) y -= 543;
    return new Date(y, dt.getMonth(), dt.getDate());
  }
  return null;
}

function formatDateISO(val) {
  const dt = parseCleanDate(val);
  if (!dt) return "-";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateDMY(val) {
  const dt = parseCleanDate(val);
  if (!dt) return "-";
  const d = String(dt.getDate()).padStart(2, "0");
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const y = dt.getFullYear() + 543;
  return `${d}/${m}/${y}`;
}

function isWarrantyActive(endDateVal) {
  const target = parseCleanDate(endDateVal);
  if (!target) return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return target >= today;
}

function escapeAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/'/g, "&#39;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeCustFolder(customerId) {
  const clean = String(customerId || "").trim().toLowerCase();
  return clean || "common";
}

function resolveFiximageUrl(imgVal, customerId = "") {
  const s = String(imgVal || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;

  const cleaned = s.replace(/^(\.\/|\/)+/, "");
  if (/^Fiximage\//i.test(cleaned)) {
    const parts = cleaned.split("/");
    const encoded = parts.map((p, idx) => (idx === 0 ? "Fiximage" : encodeURIComponent(p))).join("/");
    return `${REPO_PAGES_BASE}${encoded}`;
  }

  const folder = normalizeCustFolder(customerId);
  const fileName = cleaned.split("/").pop();
  if (!fileName) return "";
  return `${REPO_PAGES_BASE}Fiximage/${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
}

function resolveDiagramUrl(diagVal, customerId = "") {
  const s = String(diagVal || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;

  const cleaned = s.replace(/^(\.\/|\/)+/, "");
  if (/^Diagram\//i.test(cleaned)) {
    const parts = cleaned.split("/");
    const encoded = parts.map((p, idx) => (idx === 0 ? "Diagram" : encodeURIComponent(p))).join("/");
    return `${REPO_PAGES_BASE}${encoded}`;
  }

  const folder = normalizeCustFolder(customerId);
  const fileName = cleaned.split("/").pop();
  if (!fileName) return "";
  return `${REPO_PAGES_BASE}Diagram/${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
}

function toEmbeddableUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";

  const driveMatch = s.match(/https?:\/\/drive\.google\.com\/file\/d\/([^/]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }

  const openIdMatch = s.match(/https?:\/\/drive\.google\.com\/open\?id=([^&]+)/);
  if (openIdMatch && openIdMatch[1]) {
    return `https://drive.google.com/file/d/${openIdMatch[1]}/preview`;
  }

  if (
    s.startsWith("data:") ||
    s.startsWith("http://") ||
    s.startsWith("https://") ||
    s.startsWith("blob:")
  ) {
    return s;
  }

  return s.replace(/^\/+/, "");
}

function getReceiptBillSrc(receipt) {
  if (!receipt) return "";
  const candidates = [
    receipt.billImage,
    receipt.scanFile,
    receipt.billUrl,
    receipt.receiptImage,
    receipt.receiptUrl,
    receipt.image,
    receipt.file,
    receipt.fileUrl,
    receipt.attachment
  ];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim() !== "") {
      return val.trim();
    }
  }
  return "";
}

function openPdfViewer(rawPath, title = "Diagram (PDF)") {
  const cleanRaw = String(rawPath || "").trim();
  if (!cleanRaw) return;

  const embedSrc = toEmbeddableUrl(cleanRaw);
  const extHref = cleanRaw.startsWith("data:") || cleanRaw.startsWith("blob:")
    ? cleanRaw
    : (cleanRaw.startsWith("http://") || cleanRaw.startsWith("https://") ? cleanRaw : cleanRaw.replace(/^\/+/, ""));

  const modal = document.getElementById("pdfViewerModal");
  const iframe = document.getElementById("pdfIframe");
  const titleEl = document.getElementById("pdfViewerTitle");
  const extLink = document.getElementById("pdfExternalLink");

  if (titleEl) titleEl.textContent = title;
  if (extLink) extLink.href = extHref;
  if (iframe) iframe.src = embedSrc;
  if (modal) modal.showModal();
}

function closePdfViewer() {
  const modal = document.getElementById("pdfViewerModal");
  const iframe = document.getElementById("pdfIframe");
  if (iframe) iframe.src = "";
  if (modal) modal.close();
}

function openFiximageModal(customerId, logId, detail, currentImage) {
  const folder = normalizeCustFolder(customerId);
  document.getElementById("fixImgCustId").value = customerId || "";
  document.getElementById("fixImgLogId").value = logId || "";
  document.getElementById("fixImgDetail").value = detail || "";
  document.getElementById("fixImgTargetLabel").value = detail || "-";

  const rawClean = String(currentImage || "").trim().replace(/^(\.\/|\/)+/, "");
  let displayVal = `Fiximage/${folder}/`;
  if (rawClean) {
    if (/^https?:\/\//i.test(rawClean)) {
      const idx = rawClean.indexOf("Fiximage/");
      displayVal = idx !== -1 ? decodeURIComponent(rawClean.slice(idx)) : rawClean;
    } else if (/^Fiximage\//i.test(rawClean)) {
      displayVal = rawClean;
    } else {
      displayVal = `Fiximage/${folder}/${rawClean.split("/").pop()}`;
    }
  }
  document.getElementById("fixImgFileName").value = displayVal;
  document.getElementById("fiximageModal").showModal();
}

function closeFiximageModal() {
  document.getElementById("fiximageModal").close();
}

async function handleSaveFiximage(e) {
  e.preventDefault();
  const rawInput = document.getElementById("fixImgFileName").value.trim();
  const cleanImageVal = /^Fiximage\/[^/]+\/$/i.test(rawInput) ? "" : rawInput;

  const payload = {
    action: "updateMaintenanceImage",
    customerId: document.getElementById("fixImgCustId").value.trim(),
    logId: document.getElementById("fixImgLogId").value.trim(),
    detail: document.getElementById("fixImgDetail").value.trim(),
    image: cleanImageVal
  };

  try {
    await postAction(payload);
    closeFiximageModal();
    await fetchFromSheet();
  } catch (err) {
    alert("บันทึกรูปการซ่อมไม่สำเร็จ: " + err.message);
  }
}

function triggerBillScanUpload(customerId, receiptNo, btnEl) {
  pendingBillUpload = { customerId, receiptNo, btnEl };
  const input = document.getElementById("billImageInput");
  if (input) {
    input.value = "";
    input.click();
  }
}

function compressImageToDataUrl(file, maxWidth = 1400, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์ไม่ใช่รูปภาพที่รองรับ"));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleBillImageSelected(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const { customerId, receiptNo, btnEl } = pendingBillUpload;
  if (!customerId || !receiptNo) return;

  const prevHtml = btnEl ? btnEl.innerHTML : "";
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "กำลังอัปโหลด...";
  }

  try {
    const imageDataUrl = await compressImageToDataUrl(file);
    await postAction({
      action: "updateReceiptImage",
      customerId,
      receiptNo,
      billImage: imageDataUrl
    });
    await fetchFromSheet();
  } catch (err) {
    alert("อัปโหลดรูปบิลไม่สำเร็จ: " + err.message);
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = prevHtml;
    }
  }
}

function openBillViewer(customerId, receiptNo, billSrc) {
  if (!billSrc) {
    alert("บิลนี้ยังไม่มีรูปบิลหรือไฟล์แนบ กดปุ่ม Scan เพื่อเพิ่มรูปบิลได้เลยครับ");
    return;
  }
  openPdfViewer(billSrc, `บิล ${receiptNo || customerId}`);
}

function openAddInvoiceModal(customerId, customerName) {
  document.getElementById("addInvCustId").value = customerId;
  document.getElementById("addInvCustLabel").value = `${customerName} (${customerId})`;
  document.getElementById("addInvNo").value = "";
  document.getElementById("addInvJobName").value = "";
  document.getElementById("addInvJobType").value = "";
  document.getElementById("addInvDate").value = formatDateDMY(new Date());
  document.getElementById("addInvWarranty").value = "";
  document.getElementById("addInvNote").value = "";
  document.getElementById("addInvoiceModal").showModal();
}

function closeAddInvoiceModal() {
  document.getElementById("addInvoiceModal").close();
}

async function handleAddInvoice(e) {
  e.preventDefault();

  const rawDate = document.getElementById("addInvDate").value.trim();
  const isoDate = rawDate ? formatDateISO(rawDate) : "";

  const payload = {
    action: "addInvoice",
    customerId: document.getElementById("addInvCustId").value,
    receiptNo: document.getElementById("addInvNo").value.trim(),
    jobName: document.getElementById("addInvJobName").value.trim(),
    jobType: document.getElementById("addInvJobType").value.trim(),
    invoiceDate: isoDate !== "-" ? isoDate : "",
    warranty: document.getElementById("addInvWarranty").value.trim(),
    note: document.getElementById("addInvNote").value.trim()
  };

  if (!payload.receiptNo) return;

  try {
    await postAction(payload);
    closeAddInvoiceModal();
    await fetchFromSheet();
  } catch (err) {
    alert("เพิ่มบิลไม่สำเร็จ: " + err.message);
  }
}

function openAddItemModal(customerId, receiptNo) {
  document.getElementById("addItemCustId").value = customerId;
  document.getElementById("addItemReceiptNo").value = receiptNo;
  document.getElementById("addItemReceiptLabel").value = receiptNo;
  document.getElementById("addItemProductName").value = "";
  document.getElementById("addItemSerialNo").value = "";
  document.getElementById("addItemIp").value = "";
  document.getElementById("addItemWarranty").value = "";
  document.getElementById("addItemPrice").value = "0";
  document.getElementById("addItemDistributor").value = "";
  document.getElementById("addItemNote").value = "";
  document.getElementById("addItemModal").showModal();
}

function closeAddItemModal() {
  document.getElementById("addItemModal").close();
}

async function handleAddItem(e) {
  e.preventDefault();

  const payload = {
    action: "addInvoiceItem",
    customerId: document.getElementById("addItemCustId").value,
    receiptNo: document.getElementById("addItemReceiptNo").value,
    productName: document.getElementById("addItemProductName").value.trim(),
    serialNo: document.getElementById("addItemSerialNo").value.trim(),
    ip: document.getElementById("addItemIp").value.trim(),
    warranty: document.getElementById("addItemWarranty").value.trim(),
    price: Number(document.getElementById("addItemPrice").value) || 0,
    distributor: document.getElementById("addItemDistributor").value.trim(),
    remark: document.getElementById("addItemNote").value.trim()
  };

  if (!payload.productName) return;

  try {
    await postAction(payload);
    closeAddItemModal();
    await fetchFromSheet();
  } catch (err) {
    alert("เพิ่มรายการสินค้าไม่สำเร็จ: " + err.message);
  }
}

function openEditInvoiceModal(customerId, receiptNo) {
  const cust = customersData.find(c => c.customerId === customerId);
  const rec = (cust?.receipts || []).find(r => r.receiptNo === receiptNo);
  if (!rec) return;

  const dmyDate = formatDateDMY(rec.issueDate);

  document.getElementById("editInvCustId").value = customerId;
  document.getElementById("editInvOrigNo").value = rec.receiptNo || "";
  document.getElementById("editInvNo").value = rec.receiptNo || "";
  document.getElementById("editInvJobName").value = rec.jobTitle || "";
  document.getElementById("editInvJobType").value = rec.jobType || "";
  document.getElementById("editInvDate").value = dmyDate !== "-" ? dmyDate : "";
  document.getElementById("editInvWarranty").value = rec.warrantyText || "";
  document.getElementById("editInvNote").value = rec.note || "";

  document.getElementById("editInvoiceModal").showModal();
}

function closeEditInvoiceModal() {
  document.getElementById("editInvoiceModal").close();
}

async function handleSaveInvoiceEdit(e) {
  e.preventDefault();

  const rawDate = document.getElementById("editInvDate").value.trim();
  const isoDate = rawDate ? formatDateISO(rawDate) : "";

  const payload = {
    action: "updateInvoice",
    customerId: document.getElementById("editInvCustId").value,
    origReceiptNo: document.getElementById("editInvOrigNo").value,
    receiptNo: document.getElementById("editInvNo").value.trim(),
    jobName: document.getElementById("editInvJobName").value.trim(),
    jobType: document.getElementById("editInvJobType").value.trim(),
    invoiceDate: isoDate !== "-" ? isoDate : "",
    warranty: document.getElementById("editInvWarranty").value.trim(),
    note: document.getElementById("editInvNote").value.trim()
  };

  try {
    await postAction(payload);
    closeEditInvoiceModal();
    await fetchFromSheet();
  } catch (err) {
    alert("แก้ไขบิลไม่สำเร็จ: " + err.message);
  }
}

async function deleteInvoice(customerId, receiptNo, btnEl) {
  const ok = confirm(`ยืนยันการลบบิล "${receiptNo}" ใช่หรือไม่? (ข้อมูลสินค้าในบิลนี้จะถูกลบด้วย)`);
  if (!ok) return;

  const prevText = btnEl ? btnEl.textContent : "";
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "กำลังลบ...";
  }

  try {
    await postAction({
      action: "deleteInvoice",
      customerId,
      receiptNo
    });
    await fetchFromSheet();
  } catch (err) {
    alert("ลบบิลไม่สำเร็จ: " + err.message);
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = prevText;
    }
  }
}

function openEditItemModal(customerId, receiptNo, itemIdx) {
  const cust = customersData.find(c => c.customerId === customerId);
  const rec = (cust?.receipts || []).find(r => r.receiptNo === receiptNo);
  const item = (rec?.items || [])[itemIdx];
  if (!item) return;

  const dmyWarranty = formatDateDMY(item.warrantyEnd);

  document.getElementById("editItemCustId").value = customerId;
  document.getElementById("editItemReceiptNo").value = receiptNo;
  document.getElementById("editItemIndex").value = String(itemIdx);
  document.getElementById("editItemOrigSerial").value = item.serialNo || "";
  document.getElementById("editItemOrigProd").value = item.productName || item.model || "";

  document.getElementById("editItemProductName").value = item.productName || item.model || "";
  document.getElementById("editItemSerialNo").value = item.serialNo || "";
  document.getElementById("editItemIp").value = item.ip || "";
  document.getElementById("editItemWarranty").value = item.warrantyText || (dmyWarranty !== "-" ? dmyWarranty : "");
  document.getElementById("editItemPrice").value = Number(item.price || 0);
  document.getElementById("editItemDistributor").value = item.distributor || "";
  document.getElementById("editItemNote").value = item.note || "";

  document.getElementById("editItemModal").showModal();
}

function closeEditItemModal() {
  document.getElementById("editItemModal").close();
}

async function handleSaveItemEdit(e) {
  e.preventDefault();

  const payload = {
    action: "updateInvoiceItem",
    customerId: document.getElementById("editItemCustId").value,
    receiptNo: document.getElementById("editItemReceiptNo").value,
    itemIndex: Number(document.getElementById("editItemIndex").value),
    origSerialNo: document.getElementById("editItemOrigSerial").value,
    origProductName: document.getElementById("editItemOrigProd").value,
    productName: document.getElementById("editItemProductName").value.trim(),
    serialNo: document.getElementById("editItemSerialNo").value.trim(),
    ip: document.getElementById("editItemIp").value.trim(),
    warranty: document.getElementById("editItemWarranty").value.trim(),
    price: Number(document.getElementById("editItemPrice").value) || 0,
    distributor: document.getElementById("editItemDistributor").value.trim(),
    remark: document.getElementById("editItemNote").value.trim()
  };

  try {
    await postAction(payload);
    closeEditItemModal();
    await fetchFromSheet();
  } catch (err) {
    alert("แก้ไขสินค้าไม่สำเร็จ: " + err.message);
  }
}

async function fetchFromSheet() {
  const panel = document.getElementById("customerDetailPanel");
  if (panel) {
    panel.innerHTML = `<div class="card empty-state">กำลังโหลดข้อมูลจาก Google Sheets...</div>`;
  }

  try {
    const res = await fetch(`${API_URL}?t=${Date.now()}`, {
      method: "GET",
      redirect: "follow"
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("Google Apps Script ส่งค่ากลับมาไม่ใช่ JSON (ตรวจสิทธิ์ Who has access เป็น Anyone และชื่อแท็บใน Sheet)");
    }

    if (!Array.isArray(data)) {
      throw new Error(data.message || "รูปแบบข้อมูลจาก Google Sheets ไม่ถูกต้อง");
    }

    customersData = data;
    if (!selectedCustomerId && customersData.length > 0) {
      selectedCustomerId = customersData[0].customerId;
    }
    renderAll();
  } catch (err) {
    if (panel) {
      panel.innerHTML = `
        <div class="card" style="color:#b91c1c;">
          <strong>เชื่อมต่อ Google Sheets ไม่สำเร็จ:</strong> ${err.message}
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="fetchFromSheet()">ลองใหม่</button>
          </div>
        </div>
      `;
    }
  }
}

function selectCustomer(customerId) {
  selectedCustomerId = customerId;
  renderAll();
}

function getCustomerMaintenanceLogs(customer) {
  const all = [];
  const seen = new Set();

  const pushUnique = (m) => {
    if (!m) return;
    const cleanDetail = String(m.detail || "").trim();
    if (!cleanDetail || cleanDetail === "-") return;
    if (/GMT[+-]\d+|Indochina Time/i.test(cleanDetail)) return;
    const cleanDate = formatDateISO(m.date);
    const key = `${cleanDate}|${cleanDetail}`;
    if (!seen.has(key)) {
      seen.add(key);
      all.push({
        logId: String(m.logId || "").trim(),
        date: cleanDate,
        detail: cleanDetail,
        image: String(m.image || "").trim()
      });
    }
  };

  if (Array.isArray(customer.maintenance)) {
    customer.maintenance.forEach(pushUnique);
  }
  (customer.receipts || []).forEach(r => {
    if (Array.isArray(r.maintenance)) {
      r.maintenance.forEach(pushUnique);
    }
    (r.items || []).forEach(item => {
      if (Array.isArray(item.maintenance)) {
        item.maintenance.forEach(pushUnique);
      }
    });
  });

  return all.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function customerMatchesMode(c, mode) {
  if (!mode || mode === "all") return true;
  if (mode === "has_fiximage") {
    return getCustomerMaintenanceLogs(c).some(m => String(m.image || "").trim() !== "");
  }
  if (mode === "expired_warranty") {
    return (c.receipts || []).some(r =>
      (r.items || []).some(item => item.warrantyEnd && !isWarrantyActive(item.warrantyEnd))
    );
  }
  return true;
}

function getFilteredCustomers() {
  const kw = (document.getElementById("globalSearch")?.value || "").trim().toLowerCase();

  return customersData.filter(c => {
    if (!customerMatchesMode(c, activeFilterMode)) return false;
    if (!kw) return true;

    const hitCustomer =
      String(c.customerId || "").toLowerCase().includes(kw) ||
      String(c.customerName || "").toLowerCase().includes(kw) ||
      String(c.address || "").toLowerCase().includes(kw) ||
      String(c.phone || "").toLowerCase().includes(kw) ||
      String(c.note || "").toLowerCase().includes(kw);

    const hitInvoiceOrItem = (c.receipts || []).some(r =>
      String(r.receiptNo || "").toLowerCase().includes(kw) ||
      String(r.jobTitle || "").toLowerCase().includes(kw) ||
      String(r.note || "").toLowerCase().includes(kw) ||
      (r.items || []).some(item =>
        String(item.productName || "").toLowerCase().includes(kw) ||
        String(item.model || "").toLowerCase().includes(kw) ||
        String(item.serialNo || "").toLowerCase().includes(kw) ||
        String(item.ip || "").toLowerCase().includes(kw) ||
        String(item.distributor || "").toLowerCase().includes(kw) ||
        String(item.note || "").toLowerCase().includes(kw)
      )
    );

    return hitCustomer || hitInvoiceOrItem;
  });
}

function renderCustomerList(filtered) {
  const listEl = document.getElementById("customerList");
  const countEl = document.getElementById("customerCount");
  if (countEl) countEl.textContent = String(filtered.length);
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">ไม่พบลูกค้าที่ตรงกับคำค้นหาหรือตัวกรอง</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const activeClass = c.customerId === selectedCustomerId ? "active" : "";
    const invCount = (c.receipts || []).length;
    return `
      <button type="button" class="customer-item ${activeClass}" onclick="selectCustomer('${escapeAttr(c.customerId)}')">
        <div class="customer-item-name">${escapeAttr(c.customerName || "-")}</div>
        <div class="customer-item-meta">${escapeAttr(c.customerId || "")} · ${invCount} บิล · ${escapeAttr(c.address || "-")}</div>
      </button>
    `;
  }).join("");
}

function openDiagramModal(scope, customerId, customerName, receiptNo = "", currentPdf = "") {
  const folder = normalizeCustFolder(customerId);
  document.getElementById("diagScope").value = scope;
  document.getElementById("diagCustomerId").value = customerId;
  document.getElementById("diagReceiptNo").value = receiptNo;
  document.getElementById("diagTargetLabel").value = `${customerName} (ผังรวมลูกค้า)`;

  const cleanPdf = String(currentPdf || "").trim().replace(/^(\.\/|\/)+/, "");
  document.getElementById("diagPdfUrl").value = cleanPdf || `Diagram/${folder}/`;
  document.getElementById("diagramModal").showModal();
}

function closeDiagramModal() {
  document.getElementById("diagramModal").close();
}

async function handleSaveDiagram(e) {
  e.preventDefault();
  const scope = document.getElementById("diagScope").value;
  const customerId = document.getElementById("diagCustomerId").value;
  const receiptNo = document.getElementById("diagReceiptNo").value;
  const rawInput = document.getElementById("diagPdfUrl").value.trim().replace(/^(\.\/|\/)+/, "");
  if (!rawInput || /^Diagram\/[^/]+\/$/i.test(rawInput)) return;

  const folder = normalizeCustFolder(customerId);
  const diagramPdf = /^https?:\/\//i.test(rawInput) || /^Diagram\//i.test(rawInput)
    ? rawInput
    : `Diagram/${folder}/${rawInput.split("/").pop()}`;

  try {
    await postAction({
      action: scope === "receipt" ? "updateReceiptDiagram" : "updateCustomerDiagram",
      customerId,
      receiptNo,
      diagramPdf
    });
    closeDiagramModal();
    await fetchFromSheet();
  } catch (err) {
    alert("บันทึก Diagram ไม่สำเร็จ: " + err.message);
  }
}

async function addCustomerMaintenance(customerId, btnEl) {
  const dateEl = document.getElementById(`custMDate_${customerId}`);
  const detailEl = document.getElementById(`custMDetail_${customerId}`);
  const dateVal = dateEl ? formatDateISO(dateEl.value) : "";
  const detailVal = detailEl ? detailEl.value.trim() : "";

  if (!dateVal || dateVal === "-" || !detailVal) {
    alert("กรุณากรอกวันที่ (ว/ด/พ.ศ.) และรายละเอียดการซ่อมบำรุง");
    return;
  }

  const prevLabel = btnEl.textContent;
  btnEl.disabled = true;
  btnEl.textContent = "กำลังบันทึก...";

  try {
    await postAction({
      action: "addMaintenance",
      customerId,
      receiptNo: "",
      itemId: "",
      productName: "",
      serialNo: "",
      ip: "",
      date: dateVal,
      detail: detailVal
    });

    if (detailEl) detailEl.value = "";
    await fetchFromSheet();
  } catch (err) {
    alert("บันทึกไม่สำเร็จ: " + err.message);
    btnEl.disabled = false;
    btnEl.textContent = prevLabel;
  }
}

function renderCustomerDetail(filtered) {
  const panel = document.getElementById("customerDetailPanel");
  if (!panel) return;

  if (filtered.length === 0) {
    panel.innerHTML = `<div class="card empty-state">ไม่พบข้อมูลลูกค้าหรือบิลที่ค้นหา</div>`;
    return;
  }

  const current =
    filtered.find(c => c.customerId === selectedCustomerId) || filtered[0];
  selectedCustomerId = current.customerId;

  const receipts = current.receipts || [];
  const safeCustId = escapeAttr(current.customerId);
  const safeCustName = escapeAttr(current.customerName || "");
  const custLogs = getCustomerMaintenanceLogs(current);
  const todayBuddhistStr = formatDateDMY(new Date());
  const resolvedMasterDiag = resolveDiagramUrl(current.masterDiagramPdf, current.customerId);

  panel.innerHTML = `
    <div class="card">
      <div class="cust-header">
        <div>
          <h2 style="margin:0;color:var(--accent);">${safeCustName || "-"}</h2>
          <div class="cust-meta-grid">
            <div><strong>รหัสลูกค้า:</strong> ${escapeAttr(current.customerId || "-")}</div>
            <div><strong>เลขภาษี:</strong> ${escapeAttr(current.taxId || "-")}</div>
            <div><strong>โทร:</strong> ${escapeAttr(current.phone || "-")}</div>
            <div><strong>ที่อยู่:</strong> ${escapeAttr(current.address || "-")}</div>
          </div>
          ${current.note ? `<div style="margin-top:6px;font-size:13px;color:var(--muted);"><strong>หมายเหตุ:</strong> ${escapeAttr(current.note)}</div>` : ""}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm"
            onclick="openAddInvoiceModal('${safeCustId}', '${safeCustName}')">
            + เพิ่มบิล
          </button>
          <button type="button" class="btn btn-primary btn-sm"
            onclick="openDiagramModal('customer', '${safeCustId}', '${safeCustName}', '', '${escapeAttr(current.masterDiagramPdf || "")}')">
            + เพิ่ม/แก้ Diagram (PDF)
          </button>
          ${resolvedMasterDiag
            ? `<button type="button" class="btn btn-success btn-sm"
                onclick="openPdfViewer('${escapeAttr(resolvedMasterDiag)}', '${safeCustName} — ผังลูกค้า (PDF)')">
                เปิดผังลูกค้า (PDF)
              </button>`
            : `<span class="pill">ยังไม่มี Diagram ลูกค้า</span>`}
        </div>
      </div>

      <div class="invoice-box" style="margin-bottom:16px;background:var(--surface-subtle);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="color:var(--accent);">บันทึกและประวัติการซ่อมบำรุงของลูกค้า (${custLogs.length} รายการ)</strong>
        </div>

        <div class="maint-form" style="margin-bottom:10px;">
          <input type="text" id="custMDate_${safeCustId}" style="width:130px;" value="${escapeAttr(todayBuddhistStr)}" placeholder="ว/ด/พ.ศ." />
          <input type="text" id="custMDetail_${safeCustId}" style="flex:1;min-width:240px;" placeholder="พิมพ์รายละเอียดการซ่อม / เปลี่ยนอุปกรณ์ / อาการเสีย..." />
          <button type="button" class="btn btn-primary btn-sm"
            onclick="addCustomerMaintenance('${safeCustId}', this)">
            + บันทึกซ่อม
          </button>
        </div>

        ${custLogs.length === 0
          ? `<div style="font-size:13px;color:var(--muted);">ยังไม่มีประวัติการซ่อมบำรุงสำหรับลูกค้ารายนี้</div>`
          : `<ul class="maint-list" style="margin:6px 0 0;font-size:13px;line-height:1.6;">
              ${custLogs.map(m => {
                const fixImgUrl = resolveFiximageUrl(m.image, current.customerId);
                const safeDate = escapeAttr(formatDateDMY(m.date));
                const safeDetail = escapeAttr(m.detail);
                const safeLogId = escapeAttr(m.logId || "");
                const safeRawImg = escapeAttr(m.image || "");
                return `
                  <li style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--line);">
                    <div><b>${safeDate}:</b> ${safeDetail}</div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      ${fixImgUrl
                        ? `<button type="button" class="btn btn-secondary btn-sm"
                            onclick="openPdfViewer('${escapeAttr(fixImgUrl)}', 'รูปซ่อมบำรุง — ${safeDate}')">
                            ดูรูป
                          </button>
                          <img src="${escapeAttr(fixImgUrl)}" alt="Fiximage"
                            style="height:32px;width:auto;border-radius:4px;object-fit:cover;cursor:pointer;"
                            onclick="openPdfViewer('${escapeAttr(fixImgUrl)}', 'รูปซ่อมบำรุง — ${safeDate}')"
                            onerror="this.style.display='none'" />`
                        : `<span class="text-muted" style="font-size:12px;">ยังไม่มีรูป</span>`}
                      <button type="button" class="btn btn-ghost btn-sm"
                        onclick="openFiximageModal('${safeCustId}', '${safeLogId}', '${safeDetail}', '${safeRawImg}')">
                        ${fixImgUrl ? "เปลี่ยนรูป" : "+ เพิ่มรูป"}
                      </button>
                    </div>
                  </li>
                `;
              }).join("")}
            </ul>`}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin:0 0 12px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;">Invoices / งานติดตั้ง (${receipts.length} บิล)</h3>
        <button type="button" class="btn btn-primary btn-sm"
          onclick="openAddInvoiceModal('${safeCustId}', '${safeCustName}')">
          + เพิ่มบิล
        </button>
      </div>

      ${receipts.length === 0
        ? `<div class="empty-state">ยังไม่มีรายการบิลสำหรับลูกค้ารายนี้</div>`
        : receipts.map(r => {
          const billSrc = getReceiptBillSrc(r);
          const safeRecNo = escapeAttr(r.receiptNo || "");
          return `
          <div class="invoice-box">
            <div class="invoice-head">
              <div>
                <strong>เลขที่บิล: ${safeRecNo || "-"}</strong>
                ${r.jobTitle ? `— <span>${escapeAttr(r.jobTitle)}</span>` : ""}
                ${r.issueDate ? `<span class="pill" style="margin-left:6px;">วันที่: ${formatDateDMY(r.issueDate)}</span>` : ""}
              </div>

              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn btn-primary btn-sm"
                  onclick="openAddItemModal('${safeCustId}', '${safeRecNo}')">
                  + เพิ่มสินค้า
                </button>
                <button type="button"
                  class="btn ${billSrc ? "btn-primary" : "btn-secondary"} btn-sm"
                  onclick="openBillViewer('${safeCustId}', '${safeRecNo}', '${escapeAttr(billSrc)}')">
                  ดูบิล
                </button>
                <button type="button" class="btn btn-secondary btn-sm"
                  onclick="openEditInvoiceModal('${safeCustId}', '${safeRecNo}')">
                  แก้ไขบิล
                </button>
                <button type="button" class="btn btn-sm" style="background:#dc2626;color:#ffffff;"
                  onclick="deleteInvoice('${safeCustId}', '${safeRecNo}', this)">
                  ลบบิล
                </button>
                <button type="button" class="btn btn-sm" style="background:#0f766e;color:#ffffff;"
                  onclick="triggerBillScanUpload('${safeCustId}', '${safeRecNo}', this)">
                  📎 Scan
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>จัดการ</th>
                    <th>สินค้า</th>
                    <th>Model</th>
                    <th>S/N</th>
                    <th>IP</th>
                    <th>วันหมดประกัน & สถานะ</th>
                    <th>ราคา</th>
                    <th>Distributor</th>
                    <th>หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  ${(r.items || []).map((item, idx) => {
                    const active = isWarrantyActive(item.warrantyEnd);
                    const badge = active
                      ? `<span class="badge-ok">ยังไม่หมดประกัน</span>`
                      : `<span class="badge-warn">หมดประกัน</span>`;
                    const prodLabel = item.productName || item.productType || item.model || "-";

                    return `
                      <tr>
                        <td>
                          <button type="button" class="btn btn-secondary btn-sm"
                            onclick="openEditItemModal('${safeCustId}', '${safeRecNo}', ${idx})">
                            แก้ไข
                          </button>
                        </td>
                        <td>${escapeAttr(prodLabel)}</td>
                        <td>${escapeAttr(item.model || "-")}</td>
                        <td>${escapeAttr(item.serialNo || "-")}</td>
                        <td><code>${escapeAttr(item.ip || "-")}</code></td>
                        <td>${formatDateDMY(item.warrantyEnd)}<br/>${badge}</td>
                        <td>${Number(item.price || 0).toLocaleString("th-TH")}</td>
                        <td>${escapeAttr(item.distributor || "-")}</td>
                        <td>${escapeAttr(item.note || "-")}</td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
        }).join("")}
    </div>
  `;
}

function renderAll() {
  const filtered = getFilteredCustomers();
  renderCustomerList(filtered);
  renderCustomerDetail(filtered);
}

fetchFromSheet();
