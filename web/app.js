import {
  action, analysisView, batchProgress, batchResults, batchView, caseAnswerView, caseDetail, caseList, caseRef, connectionDetails, dialogView, esc,
  formActions, graphPlot, hubView, icon, linkReportView, linksView, overviewCaption, overviewView, pages, ref, reportList,
  reportPicker, reportText, settingsView, sourceView, sources, statusTabs, statuses, subject, workGroup, workList,
} from "./views.js";

const screen = document.querySelector("#screen");
const pane = screen.querySelector(".screen-pane");
const nav = document.querySelector("#navigation");
const switchCurrent = document.querySelector("#switch-current");
const switchOptions = document.querySelector("#switch-options");
const title = document.querySelector("#screen-title");
const topActions = document.querySelector("#screen-actions");
const dialog = document.querySelector("#dialog");
const hubPopover = document.querySelector("#hub-popover");
const toast = document.querySelector("#toast");
topActions.innerHTML = action("Tìm phản ánh", "hub-search", "search") + action("Gửi phản ánh", "send-report", "plus", "accent");
for (const trigger of topActions.children) {
  trigger.setAttribute("aria-controls", "hub-popover");
  trigger.setAttribute("aria-expanded", "false");
}
const searchTrigger = topActions.querySelector('[data-action="hub-search"]');
const LIMIT = 8;
const BATCH_LIMIT = 20;
const BATCH_KEY = "fraudbridge-analysis-batch";
let batchIds = (sessionStorage.getItem(BATCH_KEY) || "").split(",").filter((id) => /^[a-f0-9]{32}$/.test(id)).slice(0, BATCH_LIMIT);
let batch;
const QUICK_REPORTS = 4;
const preferences = {
  queueView: localStorage.getItem("fraudbridge-queue-view") === "cards" ? "cards" : "table",
  reduceMotion: localStorage.getItem("fraudbridge-reduce-motion") === "true",
};
document.documentElement.classList.toggle("reduce-motion", preferences.reduceMotion);
const hub = {
  q: "", days: 14, mode: "work", scope: "focus", view: preferences.queueView, offset: 0, status: "", source: "", priority: "",
  duplicates: false, review: false, filters: false, metricsOpen: false, selected: new Set(),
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
let navigationRequest, listRequest, chartRequest, intakeTimer;
let lastIntake, newIntakeReport, intakeRefreshPending;
let overview, listing, report, graph, caseRows, selectedCase, caseComparison;
let lastReport = "";
let caseFilter = "";
let selectedLink = "";
let highlighting = true;
let searchTimer, activityTimer, toastTimer, imageUrl;
let formKey = "";
let pendingAnalysis = "";
let linkPreviewRequest, linkPreviewOpener;
let previewObserver;
let reportCount;
let hubAnchor;
let renderedPage;
const previewUrls = [];
const checkedDrafts = new WeakMap();

function route() {
  const [name, id = "", context = "", linkType = ""] = location.hash.slice(1).split("/");
  if (!Object.hasOwn(pages, name)) return { name: "reports", id: "" };
  if (name === "analysis" && id === "batch" && batchIds.length) return { name, id };
  const peer = name === "links" && /^[a-f0-9]{32}$/.test(context) ? context : "";
  return {
    name, id: name !== "settings" && /^[a-f0-9]{32}$/.test(id) ? id : "",
    peer, linkType, fromBatch: batchIds.length > 0 && ((name === "analysis" && context === "batch") || Boolean(peer)),
  };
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
  if (response.status === 204) return null;
  return blob ? response.blob() : response.json();
}

const reportUrl = (id) => `/api/inbox/reports/${id}`;
const caseUrl = (id) => `/api/cases/${id}`;
const workUrl = "/api/inbox/work-queue";
const batchUrl = "/api/inbox/analysis-batch";
const batchStatusUrl = () => `${batchUrl}?${new URLSearchParams(batchIds.map((id) => ["report_ids", id]))}`;
const analysisPending = (state) => state === "queued" || state === "running";

function showToast(message, error = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.classList.add("visible");
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3600);
}

function expandSwitcher(expanded) {
  if (expanded) {
    if (switchOptions.dataset.section !== current.name) {
      switchOptions.dataset.section = current.name;
      switchOptions.innerHTML = Object.keys(pages).filter((name) => name !== current.name).map((name) =>
        `<a class="switch-option" data-section="${name}" href="#${name}">${switcherContent(name)}</a>`).join("");
    }
    for (const option of switchOptions.children) {
      const name = option.dataset.section;
      const id = ["analysis", "links"].includes(name) && lastReport ? `/${lastReport}` : "";
      option.href = `#${name}${id}`;
    }
    syncReportCount();
  }
  switchCurrent.setAttribute("aria-expanded", String(expanded));
  switchOptions.inert = !expanded;
}

function switcherContent(name) {
  const [label, graphic] = pages[name];
  const count = name === "reports" ? '<span class="switch-count" hidden></span>' : "";
  const text = name === "links" || name === "cases" ? label.split(" ").join("<br>") : label;
  return `<span class="switch-content">${icon(graphic)}<span class="switch-label">${text}</span></span>${count}`;
}

function syncReportCount(total) {
  if (Number.isSafeInteger(total)) reportCount = total;
  if (reportCount === undefined) return;
  for (const badge of nav.querySelectorAll(".switch-count")) {
    badge.textContent = reportCount > 99 ? "99+" : reportCount;
    badge.title = `${reportCount} phản ánh`;
    badge.parentElement.setAttribute("aria-label", `Report Hub, ${reportCount} phản ánh`);
    badge.hidden = false;
  }
}

function navigation() {
  if (switchCurrent.dataset.section !== current.name) {
    if (switchOptions.contains(document.activeElement)) switchCurrent.focus();
    expandSwitcher(false);
    switchCurrent.dataset.section = current.name;
    switchCurrent.removeAttribute("aria-label");
    switchCurrent.innerHTML = switcherContent(current.name);
    const [label, graphic] = pages[current.name];
    title.innerHTML = `<span class="page-icon">${icon(graphic)}</span><h1>${label}</h1>`;
    document.title = `${label} · FraudBridge AI`;
  }
  syncReportCount();
  topActions.hidden = current.name !== "reports" || Boolean(current.id);
}

function inboxUrl() {
  const params = new URLSearchParams({ limit: LIMIT, offset: hub.offset });
  for (const key of ["source", "priority"]) {
    if (hub[key]) params.set(key, hub[key]);
  }
  if (hub.mode === "reports" && hub.status) params.set("status", hub.status);
  if (hub.mode === "work") params.set("scope", hub.scope);
  if (hub.mode === "work" && hub.review) params.set("review_only", "true");
  if (hub.duplicates) params.set("duplicates_only", "true");
  if (hub.q.trim()) {
    const query = hub.q.trim();
    params.set("q", /^FB-[a-f0-9]{8}$/i.test(query) ? query.slice(3) : query);
  }
  return `${hub.mode === "work" ? workUrl : "/api/inbox/reports"}?${params}`;
}

async function loadHubListing(signal) {
  try {
    return await api(inboxUrl(), { signal });
  } catch (error) {
    if (signal.aborted || hub.mode !== "work") throw error;
    hub.mode = "reports";
    hub.offset = 0;
    const reports = await api(inboxUrl(), { signal });
    if (!signal.aborted) showToast("Chưa tải được vụ việc. Đang hiển thị từng phản ánh.");
    return reports;
  }
}

function render(content) {
  const sectionChanged = renderedPage && renderedPage !== current.name;
  clearPreviews();
  pane.innerHTML = content;
  if (sectionChanged && !preferences.reduceMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    pane.getAnimations().forEach((animation) => animation.cancel());
    pane.animate([{ opacity: .86, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }],
      { duration: 175, easing: "ease-out" });
  }
  renderedPage = current.name;
  screen.setAttribute("aria-busy", "false");
  if (current.name === "reports" && current.id) loadPreviews(current.id, navigationRequest.signal);
}

function clearPreviews() {
  previewObserver?.disconnect();
  for (const url of previewUrls.splice(0)) URL.revokeObjectURL(url);
}

function loadPreviews(reportId, signal, container = screen) {
  const cards = container.querySelectorAll(".attachment-preview");
  if (!cards.length) return;
  previewObserver = new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      const preview = target.querySelector("[data-preview]");
      api(`${reportUrl(reportId)}/evidence/${preview.dataset.preview}?preview=1`, { blob: true, signal }).then((image) => {
        if (!target.isConnected || signal.aborted) return;
        const url = URL.createObjectURL(image);
        previewUrls.push(url);
        preview.src = url;
        preview.hidden = false;
      }).catch(() => {});
    }
  }, { rootMargin: "100px" });
  for (const card of cards) previewObserver.observe(card);
}

async function renderPage(scroll = true) {
  navigationRequest?.abort();
  listRequest?.abort();
  chartRequest?.abort();
  clearTimeout(searchTimer);
  clearTimeout(activityTimer);
  clearTimeout(intakeTimer);
  if (scroll && hubPopover.matches(":popover-open")) hubPopover.hidePopover();
  navigationRequest = new AbortController();
  const { signal } = navigationRequest;
  current = route();
  const { name, id } = current;
  if (id && id !== "batch" && ["reports", "analysis", "links"].includes(name)) lastReport = id;
  screen.setAttribute("aria-busy", "true");
  pane.inert = true;
  if (name !== "reports" && reportCount === undefined) {
    api("/api/inbox/reports?limit=1", { signal }).then((data) => {
      if (!signal.aborted) syncReportCount(data.total);
    }).catch(() => {});
  }
  try {
    let content;
    if (name === "reports" && id) {
      const [item, queue] = await Promise.all([api(reportUrl(id), { signal }),
        api(`/api/inbox/reports?limit=${QUICK_REPORTS + 1}`, { signal }).catch(() => null)]);
      if (signal.aborted) return;
      report = item;
      syncReportCount(queue?.total);
      const others = queue?.items.filter((item) => item.id !== report.id).slice(0, QUICK_REPORTS) || [];
      content = sourceView(report, others);
    } else if (name === "reports") {
      const stats = api(`/api/workspace/overview?days=${hub.days}`, { signal }).catch(() => null);
      const data = await Promise.all([stats, loadHubListing(signal)]);
      if (signal.aborted) return;
      [overview, listing] = data;
      syncReportCount(overview ? Object.values(overview.statuses).reduce((total, count) => total + count, 0) : undefined);
      content = hubView(overview, listing, hub);
    } else if (name === "settings") {
      content = settingsView(preferences);
    } else if ((name === "analysis" || name === "links") && !id) {
      const items = await api("/api/inbox/reports?limit=30", { signal });
      content = reportPicker(items.items, name);
    } else if (name === "analysis" && id === "batch") {
      batch = await api(batchStatusUrl(), { signal });
      content = batchView(batch);
    } else if (name === "analysis") {
      const item = await api(reportUrl(id), { signal });
      if (signal.aborted) return;
      report = item;
      if (pendingAnalysis === id) {
        pendingAnalysis = "";
        if (report.status !== "resolved" && !report.analysis && !report.analysis_state) {
          try {
            const job = await api(`${reportUrl(id)}/analysis-job`, { method: "POST", signal });
            if (signal.aborted) return;
            report.analysis_state = job.state;
          } catch (error) {
            if (signal.aborted) return;
            showToast(error.message, true);
          }
        }
      }
      content = analysisView(report, highlighting, current.fromBatch);
    } else if (name === "links") {
      const data = await Promise.all([api(reportUrl(id), { signal }), api(`${reportUrl(id)}/graph`, { signal })]);
      if (signal.aborted) return;
      [report, graph] = data;
      const pair = current.peer ? graph.links.find((entry) =>
        entry.link_type === current.linkType && [entry.left_report_id, entry.right_report_id].includes(current.peer),
      ) : graph.links[0];
      selectedLink = pair?.id || "";
      if (current.peer && !pair) showToast("Liên kết này đã thay đổi.");
      content = linksView(report, graph, selectedLink, current.fromBatch);
    } else if (id) {
      const data = await Promise.all([api(caseUrl(id), { signal }), api(`${caseUrl(id)}/comparison`, { signal })]);
      if (signal.aborted) return;
      [selectedCase, caseComparison] = data;
      content = caseDetail(selectedCase, caseComparison);
    } else {
      const data = await api("/api/cases?limit=100", { signal });
      if (signal.aborted) return;
      caseRows = data.items;
      content = caseList(caseRows, caseFilter);
    }
    if (!signal.aborted) {
      navigation();
      closeLinkReport();
      render(content);
      if (scroll && (window.scrollY || window.scrollX)) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      if (name === "reports" && !id) {
        syncBatchSelection();
        watchWork();
        showNewIntake();
        watchIntake(signal);
      }
      if (name === "analysis" && id === "batch") watchBatch(signal);
      else if (name === "analysis" && id) watchAnalysis(id, signal);
    }
  } catch (error) {
    if (signal.aborted) return;
    navigation();
    render(`<section class="panel error-state"><strong>Chưa tải được dữ liệu</strong><p>${esc(error.message)}</p>
      ${action("Thử lại", "reload", "refresh")}<a class="button ghost" href="#reports">Về Report Hub</a></section>`);
  } finally {
    if (!signal.aborted) pane.inert = false;
  }
}

function watchWork() {
  clearTimeout(activityTimer);
  if (!intakeRefreshPending && (hub.mode !== "work" || !listing.pending_analysis)) return;
  activityTimer = setTimeout(() => {
    const interaction = dialog.open || hubPopover.matches(":popover-open")
      || document.activeElement?.closest("#report-list .work-item, #report-list [data-report-id], #report-list .pager");
    if (document.hidden || interaction) watchWork();
    else refreshList(true);
  }, 2200);
}

function showNewIntake() {
  const notice = document.querySelector("#customer-intake");
  notice.hidden = !newIntakeReport;
  notice.querySelector("a").href = newIntakeReport ? `#reports/${newIntakeReport}` : "#reports";
}

async function watchIntake(signal) {
  if (signal.aborted) return;
  try {
    if (!document.hidden) {
      const incoming = await api("/api/workspace/customer-intake", { signal });
      if (signal.aborted) return;
      if (lastIntake !== undefined && incoming.event_id > lastIntake) {
        newIntakeReport = incoming.report_id;
        intakeRefreshPending = true;
        showNewIntake();
        watchWork();
        await refreshChart();
      }
      lastIntake = incoming.event_id;
    }
  } catch (error) {
    if (signal.aborted) return;
  }
  if (!signal.aborted) intakeTimer = setTimeout(() => watchIntake(signal), 2500);
}

function syncBatchSelection() {
  const bar = document.querySelector("#selection-bar");
  if (!bar) return;
  bar.hidden = hub.mode !== "reports" || hub.view !== "table";
  const available = [...document.querySelectorAll("[data-select-report]")].filter((input) => !input.disabled);
  for (const input of available) input.checked = hub.selected.has(input.dataset.selectReport);
  const page = document.querySelector("#select-report-page");
  if (page) {
    const checked = available.filter((input) => input.checked).length;
    page.checked = available.length > 0 && checked === available.length;
    page.indeterminate = checked > 0 && checked < available.length;
    page.disabled = available.length === 0;
  }
  for (const item of listing.items) {
    if (item.status === "resolved") hub.selected.delete(item.id);
  }
  const count = hub.selected.size;
  bar.querySelector("#selection-count").textContent = count ? `Đã chọn ${count} phản ánh` : "";
  bar.querySelector('[data-action="clear-selection"]').hidden = !count;
  bar.querySelector('[data-action="analyze-selected"]').disabled = !count;
}

function selectReports(inputs, checked) {
  for (const input of inputs) {
    const id = input.dataset.selectReport;
    if (!checked) hub.selected.delete(id);
    else if (hub.selected.size < BATCH_LIMIT) hub.selected.add(id);
    else if (!hub.selected.has(id)) {
      showToast(`Mỗi lượt chọn tối đa ${BATCH_LIMIT} phản ánh.`);
      break;
    }
  }
  syncBatchSelection();
}

function watchBatch(signal) {
  clearTimeout(activityTimer);
  if (signal.aborted || !batch.items.some(({ state }) => analysisPending(state))) return;
  activityTimer = setTimeout(async () => {
    try {
      const latest = await api(batchStatusUrl(), { signal });
      if (signal.aborted) return;
      if (JSON.stringify(batch) !== JSON.stringify(latest)) {
        const target = document.querySelector("#batch-results");
        const focused = target.contains(document.activeElement) ? document.activeElement : null;
        const previousProgress = batchProgress(batch);
        batch = latest;
        target.innerHTML = batchResults(batch);
        const progress = batchProgress(batch);
        if (progress !== previousProgress) document.querySelector("#batch-progress").innerHTML = progress;
        if (focused) {
          [...target.querySelectorAll("a, button")].find((control) =>
            control.tagName === focused.tagName && control.getAttribute("href") === focused.getAttribute("href")
              && control.dataset.action === focused.dataset.action,
          )?.focus({ preventScroll: true });
        }
      }
    } catch (error) {
      if (signal.aborted) return;
    }
    watchBatch(signal);
  }, 1200);
}

function watchAnalysis(id, signal) {
  clearTimeout(activityTimer);
  if (!analysisPending(report.analysis_state) || signal.aborted) return;
  activityTimer = setTimeout(async () => {
    try {
      const job = await api(`${reportUrl(id)}/analysis-job`, { signal });
      if (signal.aborted) return;
      if (!analysisPending(job.state)) {
        await renderPage(false);
        return;
      }
      if (report.analysis_state !== job.state) {
        report.analysis_state = job.state;
        const notice = document.querySelector(".analysis-progress");
        if (notice) notice.textContent = job.state === "running" ? "Đang đọc lời kể và ảnh" : "Đang chờ phân tích";
      }
    } catch (error) {
      if (signal.aborted) return;
    }
    watchAnalysis(id, signal);
  }, 750);
}

async function refreshList(quiet = false) {
  const target = document.querySelector("#report-list");
  if (!target) return;
  clearTimeout(activityTimer);
  listRequest?.abort();
  listRequest = new AbortController();
  const { signal } = listRequest;
  if (!quiet) target.setAttribute("aria-busy", "true");
  try {
    const data = await api(inboxUrl(), { signal });
    if (signal.aborted) return;
    if (!data.items.length && hub.offset > 0) {
      hub.offset = Math.max(0, Math.floor((data.total - 1) / LIMIT) * LIMIT);
      await refreshList(quiet);
      return;
    }
    listing = data;
    intakeRefreshPending = false;
    const focusedScope = document.activeElement?.closest(".triage-filter")?.dataset.id;
    target.innerHTML = hub.mode === "work" ? workList(listing, hub.scope) : reportList(listing, hub.view, hub.selected);
    if (focusedScope) target.querySelector(`.triage-filter[data-id="${focusedScope}"]`)?.focus({ preventScroll: true });
    syncBatchSelection();
  } catch (error) {
    if (!signal.aborted && !quiet) showToast(error.message, true);
  } finally {
    if (!signal.aborted) {
      target.setAttribute("aria-busy", "false");
      watchWork();
    }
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
    syncReportCount(Object.values(data.statuses).reduce((total, count) => total + count, 0));
    const holdingPeriod = document.activeElement?.id === "period";
    const chart = document.querySelector("#overview");
    if (chart) {
      chart.innerHTML = overviewView(data, hub.days);
      document.querySelector("#metrics-caption").textContent = overviewCaption(data, hub.days);
    }
    const tabs = document.querySelector("#status-tabs");
    if (tabs) tabs.innerHTML = statusTabs(data, hub.status);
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

function positionHubPopover() {
  if (!hubAnchor) return;
  const button = hubAnchor.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const right = Math.min(width - button.right, width - Math.min(460, width - 16) - 8);
  hubPopover.style.setProperty("--popover-top", `${Math.max(8, button.bottom + 8)}px`);
  hubPopover.style.setProperty("--popover-right", `${Math.max(8, right)}px`);
}

function showHubPopover(label, body, kind, anchor = hubAnchor) {
  hubAnchor = anchor;
  hubPopover.dataset.kind = kind;
  hubPopover.innerHTML = dialogView(label, body, "hub-popover-title");
  positionHubPopover();
  if (!hubPopover.matches(":popover-open")) hubPopover.showPopover({ source: anchor });
  syncHubTriggers();
  (hubPopover.querySelector("input:not([type=hidden]), select, textarea") || hubPopover.querySelector(".icon-button"))?.focus();
}

function syncHubTriggers() {
  for (const trigger of topActions.children) {
    trigger.setAttribute("aria-expanded", String(trigger === hubAnchor && hubPopover.matches(":popover-open")));
  }
  searchTrigger.classList.toggle("has-query", Boolean(hub.q.trim()));
  searchTrigger.title = hub.q.trim() ? `Đang tìm ${hub.q.trim()}` : "Tìm hoặc tra cứu phản ánh";
}

function searchPopover(mode = "queue", anchor) {
  const tracking = mode === "tracking";
  const fields = tracking
    ? `<label class="field">Mã tra cứu<input class="input" name="lookup_code" required minlength="24" maxlength="64"
        autocomplete="off" value="${esc(sessionStorage.getItem("fraudbridge-lookup"))}"></label>`
    : `<label class="field">Tìm trong hàng chờ<input class="input" id="report-search" name="query" type="search" maxlength="160"
        placeholder="Mã phản ánh, giao dịch hoặc nội dung" autocomplete="off" value="${esc(hub.q)}"></label>`;
  showHubPopover("Tìm phản ánh", `
    <div class="tabs hub-search-modes" role="group" aria-label="Cách tìm phản ánh">
      <button type="button" class="tab" data-action="search-mode" data-id="queue" aria-pressed="${!tracking}">Hàng chờ</button>
      <button type="button" class="tab" data-action="search-mode" data-id="tracking" aria-pressed="${tracking}">Tra cứu bằng mã</button>
    </div>
    <form class="form" data-form="${tracking ? "lookup" : "search-queue"}">
      ${fields}${formActions(tracking ? "Tra cứu" : "Tìm phản ánh")}
    </form>`, "search", anchor);
}

function sendReport(anchor) {
  formKey = crypto.randomUUID();
  showHubPopover("Gửi phản ánh", `<form class="form" data-form="send-report">
    <label class="field">Kênh gửi<select class="select" name="source" id="intake-source">${Object.entries(sources).map(
      ([key, [label]]) => `<option value="${key}">${label}</option>`,
    ).join("")}</select></label>
    <div class="field-pair" id="import-fields" hidden>
      <label class="field">Mã tại kênh<input class="input" name="source_ref" maxlength="160"></label>
      <label class="field">Mã nguồn gốc<input class="input" name="origin_ref" maxlength="160" placeholder="Nếu là bản chuyển tiếp"></label>
    </div>
    <label class="field">Nội dung<textarea name="description" required maxlength="12000"
      placeholder="Bạn đã gặp chuyện gì?"></textarea></label>
    <div class="field-pair">
      <label class="field">Mã giao dịch<input class="input" name="transaction_ref" maxlength="160" placeholder="Nếu có"></label>
      <label class="field">Số tiền (VND)<input class="input" name="amount_vnd" type="number" min="0" max="1000000000000000"
        step="1" placeholder="Nếu có"></label>
    </div>
    <label class="field">Ảnh bằng chứng<input class="input" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple>
      <small>Tối đa 5 ảnh, mỗi ảnh tối đa 5 MiB</small></label>
    <p class="detail-message" data-precheck role="status" hidden></p>
    ${formActions("Gửi phản ánh")}
  </form>`, "send", anchor);
}

function showTracking(item, sent = false) {
  sessionStorage.setItem("fraudbridge-lookup", item.lookup_code);
  showHubPopover(sent ? "Đã nhận phản ánh" : "Trạng thái phản ánh", `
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
        ${sent && item.id ? action("Mở phản ánh", "open-report", "file", "accent", item.id) : action("Xong", "close-dialog", "check", "accent")}
        </div>`}`, "tracking");
}

function changeSelection(id) {
  if (!id || !graph.links.some((pair) => pair.id === id)) return;
  closeLinkReport();
  selectedLink = id;
  document.querySelector("#connection-graph").innerHTML = graphPlot(report, graph, id);
  document.querySelector("#connection-details").innerHTML = connectionDetails(report, graph, id);
}

function closeLinkReport(restoreFocus = false) {
  linkPreviewRequest?.abort();
  const target = document.querySelector("#link-report-preview");
  if (target && !target.hidden) {
    target.hidden = true;
    target.replaceChildren();
    clearPreviews();
    for (const button of screen.querySelectorAll('[data-action="view-link-report"]')) button.setAttribute("aria-pressed", "false");
  }
  if (restoreFocus && linkPreviewOpener?.isConnected) linkPreviewOpener.focus();
  linkPreviewOpener = undefined;
}

async function openLinkReport(id, opener) {
  const target = document.querySelector("#link-report-preview");
  if (!target) return;
  closeLinkReport();
  linkPreviewOpener = opener;
  linkPreviewRequest = new AbortController();
  const { signal } = linkPreviewRequest;
  for (const button of screen.querySelectorAll('[data-action="view-link-report"]')) {
    button.setAttribute("aria-pressed", String(button.dataset.id === id));
  }
  target.hidden = false;
  target.setAttribute("aria-busy", "true");
  target.innerHTML = '<div class="panel panel-body" role="status">Đang mở phản ánh…</div>';
  try {
    const item = id === report.id ? report : await api(reportUrl(id), { signal });
    if (signal.aborted || !target.isConnected) return;
    target.innerHTML = linkReportView(item);
    loadPreviews(id, signal, target);
  } catch (error) {
    if (signal.aborted) return;
    target.innerHTML = `<div class="panel panel-body"><p role="alert">${esc(error.message)}</p>
      ${action("Đóng xem trước", "close-link-report", "cross", "small")}</div>`;
  }
  target.setAttribute("aria-busy", "false");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}

function openWorkItem(id) {
  const item = listing.items.find((entry) => entry.id === id);
  if (!item) return;
  openDialog(item.kind === "duplicate" ? "Kiểm tra các bản gửi lại" : "Rà soát cụm phản ánh", workGroup(item), "work-dialog");
}

async function setMode(mode) {
  if (hub.mode === mode) return;
  hub.mode = mode;
  hub.offset = 0;
  await renderPage(false);
  document.querySelector(`.queue-modes [aria-pressed="true"]`)?.focus();
}

async function openEvidence(id, owner = report.id, item = null) {
  const page = current;
  const blob = await api(`${reportUrl(owner)}/evidence/${id}`, { blob: true });
  if (current !== page) return;
  const url = URL.createObjectURL(blob);
  const verify = item && !item.verified && report.status !== "resolved"
    ? action("Xác nhận đúng trên ảnh", "verify-image", "check", "accent", item.id) : "";
  openDialog("Ảnh bằng chứng", `<img class="evidence-image" src="${url}" alt="Ảnh bằng chứng gốc">
    ${item ? `<blockquote class="evidence-quote">${esc(item.quote)}</blockquote>` : ""}
    ${verify ? `<div class="dialog-actions">${verify}</div>` : ""}`, "evidence-dialog");
  imageUrl = url;
}

async function focusEntity(id) {
  const item = report.entities.find((entity) => entity.id === id);
  if (!item) return;
  const quote = document.querySelector("#entity-quote");
  quote.textContent = `“${item.quote}”`;
  quote.hidden = false;
  if (item.attachment_id) {
    await openEvidence(item.attachment_id, report.id, item);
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
  const page = current;
  const relationship = page.name === "links" ? graph : await api(`${reportUrl(parent.id)}/graph`);
  const peers = new Set(relationship.links.filter((link) => link.link_type === "evidence_backed").map((link) =>
    link.left_report_id === parent.id ? link.right_report_id : link.left_report_id));
  const others = await Promise.all([...peers].slice(0, 20).map((id) => api(reportUrl(id))));
  if (current !== page) return;
  const eligible = others.filter((item) => !item.case_id && item.status !== "resolved");
  openDialog("Tạo hồ sơ", `<form class="form" data-form="create-case">
    <label class="field">Tên hồ sơ<input class="input" name="title" required maxlength="160" value="Rà soát ${esc(ref(parent))}"></label>
    <input type="hidden" name="report_ids" value="${esc(parent.id)}">
    ${eligible.length ? `<fieldset class="choice-list"><legend>Phản ánh có bằng chứng chung với ${esc(ref(parent))}</legend>
      ${eligible.map((item) => `<label class="check-choice">
        <input type="checkbox" name="report_ids" value="${esc(item.id)}" ${item.id === otherId ? "checked" : ""}>
        <span><strong>${esc(ref(item))}</strong> · ${esc(subject(item))}</span></label>`).join("")}
    </fieldset>` : ""}
    ${formActions("Tạo hồ sơ")}
  </form>`);
}

function closeCase() {
  const eligible = caseComparison.groups.flatMap((group) => {
    if (group.role !== "suspect" || (group.kind === "bank_account" && !group.issuer)) return [];
    const source = group.sources.find((item) => item.verified && item.entity_id);
    return source ? [{ id: source.entity_id, value: group.value, issuer: group.issuer }] : [];
  });
  openResolution("close-case", selectedCase, eligible);
}

function closeReport() {
  const eligible = new Map();
  for (const item of report.entities) {
    if (!item.verified || item.role !== "suspect" || (item.kind === "bank_account" && !item.issuer)) continue;
    const key = JSON.stringify([item.kind, item.normalized_value, item.issuer]);
    if (!eligible.has(key)) eligible.set(key, { id: item.id, value: item.normalized_value, issuer: item.issuer });
  }
  openResolution("close-report", report, [...eligible.values()]);
}

function openResolution(kind, item, eligible) {
  const single = kind === "close-report";
  const title = single ? "Chốt phản ánh" : "Chốt hồ sơ";
  openDialog(title, `<form class="form" data-form="${kind}" data-id="${item.id}">
    ${single ? `<p class="section-note">${esc(ref(item))} · ${esc(subject(item))}</p>` : ""}
    ${single && item.evidence_request ? '<p class="detail-message">Phản ánh đang chờ ảnh. Chốt sẽ kết thúc yêu cầu bổ sung.</p>' : ""}
    <label class="field">Kết luận<select class="select" name="outcome" id="case-outcome" required>
      ${single ? '<option value="" disabled selected>Chọn kết luận</option>' : ""}
      <option value="inconclusive">Chưa đủ căn cứ</option><option value="no_fraud">Không phát hiện gian lận</option>
      <option value="confirmed_fraud">Xác nhận gian lận</option></select></label>
    <label class="field">Nội dung xử lý<textarea name="resolution" required maxlength="2000"></textarea></label>
    ${eligible.length ? `<fieldset class="choice-list" id="blacklist-choices" hidden disabled>
      <legend>Thêm vào danh sách theo dõi</legend>${eligible.map(({ id, value, issuer }) =>
        `<label class="check-choice"><input type="checkbox" name="blacklist_entity_ids" value="${esc(id)}">
          <span>${esc(value)}${issuer ? ` · ${esc(issuer)}` : ""}</span></label>`).join("")}</fieldset>` : ""}
    ${formActions(single ? "Xác nhận chốt" : title)}
  </form>`);
}

async function saveResolution(url, data, message) {
  await api(url, {
    method: "POST", json: {
      outcome: data.get("outcome"), resolution: data.get("resolution").trim(),
      blacklist_entity_ids: data.getAll("blacklist_entity_ids"),
    },
  });
  dialog.close();
  showToast(message);
  await renderPage(false);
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
  "send-report": (_, button) => {
    if (hubAnchor === button && hubPopover.matches(":popover-open")) hubPopover.hidePopover();
    else sendReport(button);
  },
  "hub-search": (_, button) => {
    if (hubAnchor === button && hubPopover.matches(":popover-open")) hubPopover.hidePopover();
    else searchPopover("queue", button);
  },
  "search-mode": (mode) => searchPopover(mode),
  "close-dialog": (_, button) => {
    if (hubPopover.contains(button)) hubPopover.hidePopover();
    else dialog.close();
  },
  "open-report": (id) => {
    if (hubPopover.matches(":popover-open")) hubPopover.hidePopover();
    if (dialog.open) dialog.close();
    location.hash = `reports/${id}`;
  },
  "start-analysis": (id) => { pendingAnalysis = id; location.hash = `analysis/${id}`; },
  "clear-selection": () => { hub.selected.clear(); syncBatchSelection(); },
  "analyze-selected": async () => {
    const ids = [...hub.selected];
    await api(batchUrl, { method: "POST", json: { report_ids: ids } });
    batchIds = ids;
    sessionStorage.setItem(BATCH_KEY, ids.join(","));
    for (const id of ids) hub.selected.delete(id);
    location.hash = "analysis/batch";
  },
  "retry-batch": async () => {
    const ids = batch.items.filter(({ state }) => state === "failed").map(({ id }) => id);
    if (!ids.length) return;
    await api(batchUrl, { method: "POST", json: { report_ids: ids } });
    if (route().id === "batch") await renderPage(false);
  },
  "view-work": () => setMode("work"),
  "view-reports": () => setMode("reports"),
  "work-scope": (scope) => {
    hub.scope = scope;
    hub.offset = 0;
    return refreshList();
  },
  "open-work": openWorkItem,
  "split-work": async (value) => {
    const [work_id, report_id] = value.split("/");
    await api(`${workUrl}/split`, { method: "POST", json: { work_id, report_id } });
    dialog.close();
    showToast("Đã tách phản ánh khỏi cụm.");
    await refreshList();
  },
  "view-link-report": openLinkReport,
  "close-link-report": () => closeLinkReport(true),
  "copy-code": async () => {
    await navigator.clipboard.writeText(hubPopover.querySelector(".lookup-code").textContent);
    showToast("Đã sao chép mã tra cứu.");
  },
  filters: (_, button) => {
    hub.filters = !hub.filters;
    button.setAttribute("aria-expanded", String(hub.filters));
    document.querySelector("#filters").hidden = !hub.filters;
  },
  "clear-filters": () => {
    hub.source = hub.priority = "";
    hub.duplicates = hub.review = false;
    document.querySelector("#source-filter").value = "";
    document.querySelector("#priority-filter").value = "";
    document.querySelector("#duplicate-filter").checked = false;
    document.querySelector("#review-filter").checked = false;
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
  "open-image": (id) => openEvidence(id),
  "proof-image": (value) => {
    const [owner, id] = value.split("/");
    return openEvidence(id, owner);
  },
  "verify-image": async (id) => {
    await api(`${reportUrl(report.id)}/entities/${id}/verify-image`, { method: "POST" });
    dialog.close();
    showToast("Đã xác nhận đoạn trên ảnh.");
    await renderPage(false);
  },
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
    const id = report.id;
    const { signal } = navigationRequest;
    const job = await api(`${reportUrl(id)}/analysis-job`, { method: "POST", signal });
    if (signal.aborted) return;
    report.analysis_state = job.state;
    render(analysisView(report, highlighting, current.fromBatch));
    watchAnalysis(id, signal);
  },
  "find-similar": async (_, button) => {
    const page = current;
    const original = button.innerHTML;
    button.textContent = "Đang đối chiếu…";
    try {
      const result = await api(`${reportUrl(report.id)}/similarities`, { method: "POST" });
      if (current !== page) return;
      graph = result;
      const similar = graph.links.find((pair) => pair.method === "embedding");
      selectedLink = similar?.id || graph.links[0]?.id || "";
      closeLinkReport();
      render(linksView(report, graph, selectedLink, current.fromBatch));
      showToast(similar ? "Đã tìm được gợi ý theo thủ đoạn." : "Chưa tìm được gợi ý phù hợp.");
    } finally {
      button.innerHTML = original;
    }
  },
  "case-filter": (id) => { caseFilter = id || ""; render(caseList(caseRows, caseFilter)); },
  "create-case": newCase,
  "close-case": closeCase,
  "close-report": closeReport,
  "suggest-question": (question, button) => {
    const form = button.closest("form");
    form.elements.question.value = question;
    form.requestSubmit();
  },
  "export-report": async () => {
    const item = report;
    const file = await api(`${reportUrl(item.id)}/export`, { blob: true });
    download(file, `FraudBridge-report-${item.id.slice(0, 8)}.xlsx`);
    showToast("Đã xuất phản ánh ra Excel.");
  },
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
  document.querySelector("#report-list").innerHTML = reportList(listing, view, hub.selected);
  syncBatchSelection();
}

document.addEventListener("click", async (event) => {
  if (event.target.closest("#customer-intake a")) newIntakeReport = undefined;
  const button = event.target.closest("[data-action]");
  if (!event.target.closest("a, button, input, select, textarea")) {
    const row = event.target.closest("[data-report-id]");
    if (row && !window.getSelection()?.toString()) location.hash = `reports/${row.dataset.reportId}`;
  }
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
  if (id === "select-report-page") selectReports(document.querySelectorAll("[data-select-report]:enabled"), checked);
  if (event.target.dataset.selectReport) selectReports([event.target], checked);
  if (id === "default-queue-view") {
    preferences.queueView = hub.view = value;
    localStorage.setItem("fraudbridge-queue-view", value);
  }
  if (id === "reduce-motion") {
    preferences.reduceMotion = checked;
    localStorage.setItem("fraudbridge-reduce-motion", String(checked));
    document.documentElement.classList.toggle("reduce-motion", checked);
  }
  if (id === "connection-selector") changeSelection(value);
  if (id === "intake-source") {
    const importer = value !== "in_app";
    document.querySelector("#import-fields").hidden = !importer;
    event.target.form.elements.source_ref.required = importer;
  }
  if (id === "case-outcome") {
    const choices = document.querySelector("#blacklist-choices");
    if (choices) choices.hidden = choices.disabled = value !== "confirmed_fraud";
  }
  if (id === "period") { hub.days = Number(value); refreshChart(); }
  if (id === "highlight") {
    highlighting = checked;
    document.querySelector("#report-text").innerHTML = reportText(report, highlighting);
  }
  if (id === "source-filter") { hub.source = value; changePage(); }
  if (id === "priority-filter") { hub.priority = value; changePage(); }
  if (id === "duplicate-filter") { hub.duplicates = checked; changePage(); }
  if (id === "review-filter") { hub.review = checked; changePage(); }
});

document.addEventListener("input", (event) => {
  if (event.target.id !== "report-search") return;
  hub.q = event.target.value;
  if (hub.q.trim() && hub.mode === "work") hub.scope = "all";
  syncHubTriggers();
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
  "choose-report": (data) => {
    const id = data.get("report_id");
    if (current.name === "analysis") pendingAnalysis = id;
    location.hash = `${current.name}/${id}`;
  },
  "search-queue": (data) => {
    hub.q = data.get("query");
    if (hub.q.trim() && hub.mode === "work") hub.scope = "all";
    syncHubTriggers();
    changePage();
    hubPopover.hidePopover();
  },
  "send-report": async (data, _, form) => {
    verifyFiles(data);
    const imported = data.get("source") !== "in_app";
    const key = formKey;
    if (!imported) for (const key of ["source", "source_ref", "origin_ref"]) data.delete(key);
    for (const key of ["amount_vnd", "transaction_ref", "origin_ref"]) {
      if (!data.get(key)?.trim()) data.delete(key);
    }
    if (!imported) {
      const draft = {
        description: data.get("description"), has_transaction: data.has("transaction_ref"),
        has_amount: data.has("amount_vnd"), has_images: data.has("images"),
      };
      const signature = JSON.stringify(draft);
      if (checkedDrafts.get(form) !== signature) {
        const result = await api("/api/customer/reports/pre-check", { method: "POST", json: draft }).catch(() => null);
        if (!form.isConnected || !hubPopover.matches(":popover-open")) return;
        const hint = form.querySelector("[data-precheck]");
        checkedDrafts.set(form, signature);
        if (result?.missing_prompts?.length) {
          hint.textContent = result.missing_prompts.join(" ");
          hint.hidden = false;
          form.querySelector('[type="submit"]').textContent = "Vẫn gửi phản ánh";
          return;
        }
        hint.hidden = true;
      }
    }
    const endpoint = imported ? "/api/inbox/reports" : "/api/customer/reports";
    const item = await api(endpoint, { method: "POST", body: data, headers: { "Idempotency-Key": key } });
    hub.offset = 0;
    if (form.isConnected && hubPopover.matches(":popover-open")) showTracking(item, true);
    else {
      sessionStorage.setItem("fraudbridge-lookup", item.lookup_code);
      showToast("Đã nhận phản ánh. Mã tra cứu đã được lưu.");
    }
    if (current.name === "reports" && !current.id) await Promise.all([refreshList(), refreshChart()]);
  },
  lookup: async (data, _, form) => {
    const item = await api("/api/customer/reports/status", {
      method: "POST", json: { lookup_code: data.get("lookup_code").trim() },
    });
    if (form.isConnected && hubPopover.matches(":popover-open")) showTracking(item);
  },
  supplement: async (data, _, form) => {
    verifyFiles(data);
    const item = await api("/api/customer/reports/evidence", { method: "POST", body: data });
    if (form.isConnected && hubPopover.matches(":popover-open")) showTracking(item);
    showToast("Đã lưu ảnh bổ sung.");
  },
  "request-evidence": async (data, id) => {
    await api(`${reportUrl(id)}/request-evidence`, { method: "POST", json: { message: data.get("message").trim() } });
    dialog.close();
    showToast("Khách sẽ thấy yêu cầu khi tra cứu.");
    await renderPage(false);
  },
  "create-case": async (data) => {
    const reports = data.getAll("report_ids");
    const item = await api("/api/cases", {
      method: "POST", json: { title: data.get("title").trim(), report_ids: reports },
    });
    dialog.close();
    showToast("Đã tạo hồ sơ.");
    location.hash = `cases/${item.id}`;
  },
  "approve-work": async (data, work_id) => {
    const report_ids = data.getAll("report_ids");
    if (!report_ids.length) throw new Error("Chọn các phản ánh cần gom vào hồ sơ.");
    const item = await api(`${workUrl}/case`, {
      method: "POST", json: { work_id, title: data.get("title").trim(), report_ids },
    });
    dialog.close();
    showToast("Đã gom các phản ánh vào hồ sơ.");
    location.hash = `cases/${item.id}`;
  },
  "close-case": (data, id) => saveResolution(`${caseUrl(id)}/close`, data, "Đã chốt hồ sơ."),
  "close-report": (data, id) => saveResolution(`${reportUrl(id)}/close`, data, "Đã chốt phản ánh."),
  "ask-case": async (data, id) => {
    const answer = document.querySelector("#case-answer");
    answer.hidden = false;
    answer.textContent = "Đang tìm đoạn nguồn trong hồ sơ…";
    try {
      const result = await api(`${caseUrl(id)}/ask`, { method: "POST", json: { question: data.get("question").trim() } });
      if (answer.isConnected) answer.innerHTML = caseAnswerView(result);
    } catch (error) {
      answer.hidden = true;
      throw error;
    }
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
    await handler(new FormData(form), form.dataset.id, form);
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
switchCurrent.addEventListener("click", () => expandSwitcher(switchOptions.inert));
switchOptions.addEventListener("click", (event) => {
  if (event.target.closest(".switch-option") && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    expandSwitcher(false);
    switchCurrent.focus({ preventScroll: true });
  }
});
document.addEventListener("click", (event) => {
  if (!nav.contains(event.target)) expandSwitcher(false);
  const options = document.querySelector(".analysis-options[open]");
  if (options && (!options.contains(event.target) || event.target.closest(".analysis-options-list button"))) {
    options.open = false;
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !dialog.open) {
    const options = document.querySelector(".analysis-options[open]");
    if (options) {
      const focused = options.contains(document.activeElement);
      options.open = false;
      if (focused) options.querySelector("summary").focus();
    }
  }
  if (event.key === "Escape" && !switchOptions.inert) {
    expandSwitcher(false);
    switchCurrent.focus();
  }
});
dialog.addEventListener("close", () => { if (!dialog.open) revokeImage(); });
hubPopover.addEventListener("toggle", syncHubTriggers);
window.addEventListener("resize", () => {
  if (hubPopover.matches(":popover-open")) positionHubPopover();
});
window.addEventListener("scroll", () => {
  if (hubPopover.matches(":popover-open")) positionHubPopover();
}, { passive: true });
screen.addEventListener("toggle", (event) => {
  if (event.target.id === "metrics-panel") hub.metricsOpen = event.target.open;
}, true);
window.addEventListener("hashchange", () => renderPage());
renderPage();
