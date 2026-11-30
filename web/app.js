import {
  action, analysisView, caseDetail, caseList, caseRef, connectionDetails, dialogView, empty, esc,
  formActions, hubView, icon, linksView, overviewCaption, overviewView, pages, ref, reportList, reportPicker,
  reportText, statusTabs, statuses, subject,
} from "./views.js";

const screen = document.querySelector("#screen");
const nav = document.querySelector("#navigation");
const title = document.querySelector("#screen-title");
const topActions = document.querySelector("#screen-actions");
const dialog = document.querySelector("#dialog");
const toast = document.querySelector("#toast");
const LIMIT = 8;
const hub = {
  q: "", days: 14, view: "table", offset: 0, status: "", source: "", priority: "",
  duplicates: false, filters: false, metricsOpen: false,
};
const messages = {
  "Report not found.": "Không tìm thấy phản ánh hoặc mã tra cứu.",
  "This evidence request is no longer open.": "Yêu cầu này đã thay đổi. Tra cứu lại để tiếp tục.",
  "Expected a valid JPEG, PNG, or WebP image.": "Chọn ảnh JPEG, PNG hoặc WebP hợp lệ.",
  "Evidence storage is temporarily unavailable.": "Chưa thể mở hoặc lưu ảnh lúc này. Hãy thử lại.",
  "A selected report belongs to another case.": "Một phản ánh đã nằm trong hồ sơ khác.",
  "Case is already closed.": "Hồ sơ đã được chốt.",
};

let current = { name: "reports", id: "" };
let navigationRequest, listRequest, chartRequest;
let overview, listing, report, graph, caseRows, selectedCase;
let lastReport = "";
let caseFilter = "";
let selectedLink = "";
let zoom = 1;
let highlighting = true;
let searchTimer, toastTimer, imageUrl;
let formKey = "";

function route() {
  const [name, id = ""] = location.hash.slice(1).split("/");
  if (!Object.hasOwn(pages, name)) return { name: "reports", id: "" };
  return { name, id: /^[a-f0-9]{32}$/.test(id) ? id : "" };
}

async function api(url, options = {}) {
  const { json, blob, ...request } = options;
  const headers = new Headers(request.headers);
  headers.set("X-FraudBridge-Demo", "1");
  if (json) {
    headers.set("Content-Type", "application/json");
    request.body = JSON.stringify(json);
  }
  let response;
  try {
    response = await fetch(url, { ...request, headers, cache: "no-store" });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Chưa kết nối được với máy chủ local.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload.detail;
    const message = typeof detail === "string" ? (messages[detail] || detail) : "Kiểm tra lại thông tin vừa nhập.";
    throw new Error(message);
  }
  return blob ? response.blob() : response.json();
}

const reportUrl = (id) => `/api/inbox/reports/${id}`;
const caseUrl = (id) => `/api/cases/${id}`;

function showToast(message, error = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.classList.add("visible");
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3600);
}

function navigation() {
  nav.innerHTML = Object.entries(pages).map(([name, [label, graphic]]) => {
    const id = ["analysis", "links"].includes(name) && lastReport ? `/${lastReport}` : "";
    return `<a class="nav-link" href="#${name}${id}" ${current.name === name ? 'aria-current="page"' : ""}>
      ${icon(graphic)}<span>${label}</span></a>`;
  }).join("");
  const [label, graphic] = pages[current.name];
  title.innerHTML = `<span class="page-icon">${icon(graphic)}</span><h1>${label}</h1>`;
  topActions.innerHTML = current.name === "reports"
    ? action("Tra cứu", "lookup", "search") + action("Gửi phản ánh", "send-report", "plus", "accent") : "";
  document.title = `${label} · FraudBridge AI`;
}

function inboxUrl() {
  const params = new URLSearchParams({ limit: LIMIT, offset: hub.offset });
  for (const key of ["status", "source", "priority"]) {
    if (hub[key]) params.set(key, hub[key]);
  }
  if (hub.duplicates) params.set("duplicates_only", "true");
  if (hub.q.trim()) {
    const query = hub.q.trim();
    params.set("q", /^FB-[a-f0-9]{8}$/i.test(query) ? query.slice(3) : query);
  }
  return `/api/inbox/reports?${params}`;
}

function render(content) {
  screen.innerHTML = `<div class="screen-pane">${content}</div>`;
  screen.setAttribute("aria-busy", "false");
}

async function renderPage(scroll = true) {
  navigationRequest?.abort();
  listRequest?.abort();
  chartRequest?.abort();
  clearTimeout(searchTimer);
  navigationRequest = new AbortController();
  const { signal } = navigationRequest;
  current = route();
  const { name, id } = current;
  if (id && (name === "analysis" || name === "links")) lastReport = id;
  navigation();
  screen.setAttribute("aria-busy", "true");
  screen.innerHTML = '<div class="loading" aria-label="Đang tải"><div class="skeleton"></div><div class="skeleton"></div></div>';
  if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
  try {
    let content;
    if (name === "reports") {
      const data = await Promise.all([api(`/api/workspace/overview?days=${hub.days}`, { signal }), api(inboxUrl(), { signal })]);
      if (signal.aborted) return;
      [overview, listing] = data;
      content = hubView(overview, listing, hub);
    } else if ((name === "analysis" || name === "links") && !id) {
      const items = await api("/api/inbox/reports?limit=30", { signal });
      content = reportPicker(items.items, name);
    } else if (name === "analysis") {
      const item = await api(reportUrl(id), { signal });
      if (signal.aborted) return;
      report = item;
      content = analysisView(report, highlighting);
    } else if (name === "links") {
      const data = await Promise.all([api(reportUrl(id), { signal }), api(`${reportUrl(id)}/graph`, { signal })]);
      if (signal.aborted) return;
      [report, graph] = data;
      selectedLink = graph.links[0]?.id || "";
      zoom = 1;
      content = linksView(report, graph, selectedLink, zoom);
    } else if (id) {
      const item = await api(caseUrl(id), { signal });
      if (signal.aborted) return;
      selectedCase = item;
      content = caseDetail(item);
    } else {
      const data = await api("/api/cases?limit=100", { signal });
      if (signal.aborted) return;
      caseRows = data.items;
      content = caseList(caseRows, caseFilter);
    }
    if (!signal.aborted) render(content);
  } catch (error) {
    if (signal.aborted) return;
    render(`<section class="panel error-state"><strong>Chưa tải được dữ liệu</strong><p>${esc(error.message)}</p>
      ${action("Thử lại", "reload", "refresh")}<a class="button ghost" href="#reports">Về Report Hub</a></section>`);
  }
}

async function refreshList() {
  const target = document.querySelector("#report-list");
  if (!target) return;
  listRequest?.abort();
  listRequest = new AbortController();
  const { signal } = listRequest;
  target.setAttribute("aria-busy", "true");
  try {
    const data = await api(inboxUrl(), { signal });
    if (signal.aborted) return;
    listing = data;
    target.innerHTML = reportList(listing, hub.view);
  } catch (error) {
    if (!signal.aborted) showToast(error.message, true);
  } finally {
    if (!signal.aborted) target.setAttribute("aria-busy", "false");
  }
}

async function refreshChart() {
  chartRequest?.abort();
  chartRequest = new AbortController();
  const { signal } = chartRequest;
  try {
    const data = await api(`/api/workspace/overview?days=${hub.days}`, { signal });
    if (signal.aborted) return;
    overview = data;
    const holdingPeriod = document.activeElement?.id === "period";
    document.querySelector("#overview").innerHTML = overviewView(data, hub.days);
    document.querySelector("#metrics-caption").textContent = overviewCaption(data, hub.days);
    document.querySelector("#status-tabs").innerHTML = statusTabs(data, hub.status);
    if (holdingPeriod) document.querySelector("#period").focus({ preventScroll: true });
  } catch (error) {
    if (!signal.aborted) showToast(error.message, true);
  }
}

function changePage() {
  hub.offset = 0;
  clearTimeout(searchTimer);
  refreshList();
}

function revokeImage() {
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = undefined;
}

function openDialog(label, body, kind = "") {
  revokeImage();
  dialog.className = kind;
  dialog.innerHTML = dialogView(label, body);
  if (!dialog.open) dialog.showModal();
  dialog.querySelector("input:not([type=hidden]), textarea, select, .button")?.focus();
}

function sendReport() {
  formKey = crypto.randomUUID();
  openDialog("Gửi phản ánh", `<form class="form" data-form="send-report">
    <label class="field">Nội dung<textarea name="description" required maxlength="12000"
      placeholder="Bạn đã gặp chuyện gì?"></textarea></label>
    <div class="field-pair">
      <label class="field">Mã giao dịch<input class="input" name="transaction_ref" maxlength="160" placeholder="Nếu có"></label>
      <label class="field">Số tiền (VND)<input class="input" name="amount_vnd" type="number" min="0" max="1000000000000000"
        step="1" placeholder="Nếu có"></label>
    </div>
    <label class="field">Ảnh bằng chứng<input class="input" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple>
      <small>Tối đa 5 ảnh, mỗi ảnh tối đa 5 MiB</small></label>
    ${formActions("Gửi phản ánh")}
  </form>`);
}

function lookupDialog() {
  openDialog("Tra cứu phản ánh", `<form class="form" data-form="lookup">
    <label class="field">Mã tra cứu<input class="input" name="lookup_code" required minlength="24" maxlength="64"
      autocomplete="off" value="${esc(sessionStorage.getItem("fraudbridge-lookup"))}"></label>
    ${formActions("Tra cứu")}
  </form>`);
}

function showTracking(item, sent = false) {
  sessionStorage.setItem("fraudbridge-lookup", item.lookup_code);
  openDialog(sent ? "Đã nhận phản ánh" : "Trạng thái phản ánh", `
    <ol class="status-steps" aria-label="Tiến độ">${Object.values(statuses).map(([label], index) =>
      `<li class="${index + 1 === item.step ? "active" : ""}" ${index + 1 === item.step ? 'aria-current="step"' : ""}>${label}</li>`).join("")}</ol>
    <p class="lookup-code">${esc(item.lookup_code)}</p>
    ${item.evidence_request ? `<p class="detail-message">${esc(item.evidence_request)}</p>
      <form class="form supplement-form" data-form="supplement">
        <input type="hidden" name="lookup_code" value="${esc(item.lookup_code)}">
        <input type="hidden" name="evidence_request_id" value="${esc(item.evidence_request_id)}">
        <label class="field">Ảnh bổ sung<input class="input" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple required></label>
        ${formActions("Gửi ảnh")}
      </form>` : `<div class="dialog-actions">
        ${action("Sao chép mã", "copy-code", "copy")}
        ${sent && item.id ? action("Mở Analysis", "open-analysis", "spark", "accent", item.id) : action("Xong", "close-dialog", "check", "accent")}
        </div>`}`);
}

function changeSelection(id) {
  if (!id || !graph.links.some((pair) => pair.id === id)) return;
  selectedLink = id;
  document.querySelector("#connection-details").innerHTML = connectionDetails(report, graph, id);
  for (const control of document.querySelectorAll('[data-action="connection"]')) {
    control.setAttribute("aria-pressed", String(control.dataset.id === id));
  }
  for (const edge of document.querySelectorAll(".graph-plot [data-links]")) {
    edge.classList.toggle("active", edge.dataset.links.split(" ").includes(id));
  }
}

async function openEvidence(id) {
  const owner = report.id;
  const blob = await api(`${reportUrl(owner)}/evidence/${id}`, { blob: true });
  if (current.name !== "analysis" || current.id !== owner) return;
  const url = URL.createObjectURL(blob);
  openDialog("Ảnh bằng chứng", `<img class="evidence-image" src="${url}" alt="Ảnh bằng chứng trong phản ánh ${esc(ref(report))}">`, "evidence-dialog");
  imageUrl = url;
}

async function focusEntity(id) {
  const item = report.entities.find((entity) => entity.id === id);
  if (!item) return;
  document.querySelector("#entity-quote").textContent = `“${item.quote}”`;
  if (item.attachment_id) {
    await openEvidence(item.attachment_id);
    return;
  }
  highlighting = true;
  document.querySelector("#highlight").checked = true;
  document.querySelector("#report-text").innerHTML = reportText(report, true);
  const mark = document.getElementById(`anchor-${id}`);
  if (mark) {
    mark.classList.add("active");
    mark.focus({ preventScroll: true });
    mark.scrollIntoView({ block: "nearest" });
  }
}

async function newCase(otherId) {
  const parent = report;
  const other = await api(reportUrl(otherId));
  if (current.name !== "links" || current.id !== parent.id) return;
  if (other.case_id || other.status === "resolved") {
    showToast("Phản ánh liên quan đã được đưa vào hồ sơ.", true);
    return;
  }
  openDialog("Tạo hồ sơ", `<form class="form" data-form="create-case">
    <label class="field">Tên hồ sơ<input class="input" name="title" required maxlength="160" value="Rà soát ${esc(ref(parent))}"></label>
    <input type="hidden" name="report_ids" value="${esc(parent.id)}"><input type="hidden" name="report_ids" value="${esc(otherId)}">
    <p class="section-note">${esc(ref(parent))} · ${esc(ref(other))}</p>
    ${formActions("Tạo hồ sơ")}
  </form>`);
}

function closeCase() {
  openDialog("Chốt hồ sơ", `<form class="form" data-form="close-case" data-id="${selectedCase.id}">
    <label class="field">Kết luận<select class="select" name="outcome" required>
      <option value="inconclusive">Chưa đủ căn cứ</option><option value="no_fraud">Không phát hiện gian lận</option>
      <option value="confirmed_fraud">Xác nhận gian lận</option></select></label>
    <label class="field">Nội dung xử lý<textarea name="resolution" required maxlength="2000"></textarea></label>
    ${formActions("Chốt hồ sơ")}
  </form>`);
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const actions = {
  "send-report": sendReport,
  lookup: lookupDialog,
  "close-dialog": () => dialog.close(),
  "open-analysis": (id) => { dialog.close(); location.hash = `analysis/${id}`; },
  "copy-code": async () => {
    await navigator.clipboard.writeText(dialog.querySelector(".lookup-code").textContent);
    showToast("Đã sao chép mã tra cứu.");
  },
  filters: (_, button) => {
    hub.filters = !hub.filters;
    button.setAttribute("aria-expanded", String(hub.filters));
    document.querySelector("#filters").hidden = !hub.filters;
  },
  "clear-filters": () => {
    hub.source = hub.priority = "";
    hub.duplicates = false;
    document.querySelector("#source-filter").value = "";
    document.querySelector("#priority-filter").value = "";
    document.querySelector("#duplicate-filter").checked = false;
    changePage();
  },
  refresh: () => renderPage(false),
  reload: () => renderPage(false),
  status: (id, button) => {
    hub.status = id || "";
    for (const tab of document.querySelectorAll('[data-action="status"]')) tab.setAttribute("aria-pressed", String(tab === button));
    changePage();
  },
  table: () => setView("table"),
  cards: () => setView("cards"),
  previous: () => { hub.offset = Math.max(0, hub.offset - LIMIT); refreshList(); },
  next: () => { hub.offset += LIMIT; refreshList(); },
  entity: focusEntity,
  "open-image": openEvidence,
  "request-evidence": () => openDialog("Yêu cầu bổ sung ảnh", `<form class="form" data-form="request-evidence" data-id="${report.id}">
    <label class="field">Lời nhắn cho khách<textarea name="message" required maxlength="600"
      placeholder="Ví dụ, vui lòng gửi ảnh tin nhắn có đường dẫn."></textarea></label>
    ${formActions("Gửi yêu cầu")}</form>`),
  triage: async () => {
    await api(`${reportUrl(report.id)}/triage`, { method: "PATCH", json: { urgent: report.urgent } });
    showToast("Đã chuyển sang Đang xử lý.");
    await renderPage(false);
  },
  extract: async () => {
    const result = await api(`/api/workspace/reports/${report.id}/extract`, { method: "POST" });
    showToast(result.items.length ? `Đã ghi ${result.items.length} định danh từ lời kể.` : "Chưa tìm thấy số điện thoại, tài khoản hoặc đường dẫn.");
    await renderPage(false);
  },
  connection: changeSelection,
  "graph-reset": () => updateZoom(1),
  "graph-out": () => updateZoom(Math.max(.7, zoom - .15)),
  "graph-in": () => updateZoom(Math.min(1.45, zoom + .15)),
  "case-filter": (id) => { caseFilter = id || ""; render(caseList(caseRows, caseFilter)); },
  "create-case": newCase,
  "close-case": closeCase,
  export: async () => {
    const item = selectedCase;
    const file = await api(`${caseUrl(item.id)}/export`, { blob: true });
    download(file, `FraudBridge-${caseRef(item)}.xlsx`);
    showToast("Đã xuất hồ sơ Excel.");
  },
};

function setView(view) {
  hub.view = view;
  for (const button of document.querySelectorAll(".view-toggle button")) {
    button.setAttribute("aria-pressed", String(button.dataset.action === view));
  }
  document.querySelector("#report-list").innerHTML = reportList(listing, view);
}

function updateZoom(value) {
  zoom = value;
  document.querySelector("#graph-plot").style.setProperty("--zoom", zoom);
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const handler = actions[button.dataset.action];
  if (!handler) return;
  try {
    const result = handler(button.dataset.id, button);
    if (result?.then) {
      button.disabled = true;
      await result;
    }
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener("change", (event) => {
  const { id, value, checked } = event.target;
  if (id === "period") { hub.days = Number(value); refreshChart(); }
  if (id === "highlight") {
    highlighting = checked;
    document.querySelector("#report-text").innerHTML = reportText(report, highlighting);
  }
  if (id === "source-filter") { hub.source = value; changePage(); }
  if (id === "priority-filter") { hub.priority = value; changePage(); }
  if (id === "duplicate-filter") { hub.duplicates = checked; changePage(); }
});

document.addEventListener("input", (event) => {
  if (event.target.id !== "report-search") return;
  hub.q = event.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(changePage, 200);
});

function verifyFiles(form) {
  const files = form.getAll("images").filter((file) => file.size > 0);
  if (files.length > 5 || files.some((file) => file.size > 5 * 1024 * 1024)) {
    throw new Error("Chọn tối đa 5 ảnh, mỗi ảnh không quá 5 MiB.");
  }
  form.delete("images");
  for (const file of files) form.append("images", file);
}

const forms = {
  "choose-report": (data) => { location.hash = `${current.name}/${data.get("report_id")}`; },
  "send-report": async (data) => {
    verifyFiles(data);
    for (const key of ["amount_vnd", "transaction_ref"]) {
      if (!data.get(key)?.trim()) data.delete(key);
    }
    const item = await api("/api/customer/reports", { method: "POST", body: data, headers: { "Idempotency-Key": formKey } });
    hub.offset = 0;
    showTracking(item, true);
    if (current.name === "reports") await renderPage(false);
  },
  lookup: async (data) => showTracking(await api("/api/customer/reports/status", {
    method: "POST", json: { lookup_code: data.get("lookup_code").trim() },
  })),
  supplement: async (data) => {
    verifyFiles(data);
    const item = await api("/api/customer/reports/evidence", { method: "POST", body: data });
    showTracking(item);
    showToast("Đã lưu ảnh bổ sung.");
  },
  "request-evidence": async (data, id) => {
    await api(`${reportUrl(id)}/request-evidence`, { method: "POST", json: { message: data.get("message").trim() } });
    dialog.close();
    showToast("Khách sẽ thấy yêu cầu khi tra cứu.");
    await renderPage(false);
  },
  "create-case": async (data) => {
    const item = await api("/api/cases", {
      method: "POST", json: { title: data.get("title").trim(), report_ids: data.getAll("report_ids") },
    });
    dialog.close();
    showToast("Đã tạo hồ sơ.");
    location.hash = `cases/${item.id}`;
  },
  "close-case": async (data, id) => {
    await api(`${caseUrl(id)}/close`, {
      method: "POST", json: { outcome: data.get("outcome"), resolution: data.get("resolution").trim() },
    });
    dialog.close();
    showToast("Đã chốt hồ sơ.");
    await renderPage(false);
  },
};

document.addEventListener("submit", async (event) => {
  const form = event.target;
  const handler = forms[form.dataset.form];
  if (!handler) return;
  event.preventDefault();
  const button = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector(".form-error");
  if (button.disabled) return;
  button.disabled = true;
  if (errorBox) errorBox.hidden = true;
  try {
    await handler(new FormData(form), form.dataset.id);
  } catch (error) {
    if (errorBox) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } else {
      showToast(error.message, true);
    }
  } finally {
    button.disabled = false;
  }
});

document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#workspace-content").focus();
});
dialog.addEventListener("close", () => { if (!dialog.open) revokeImage(); });
screen.addEventListener("toggle", (event) => {
  if (event.target.id === "metrics-panel") hub.metricsOpen = event.target.open;
}, true);
window.addEventListener("hashchange", () => renderPage());
renderPage();
