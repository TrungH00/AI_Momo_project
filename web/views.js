const icons = {
  inbox: '<path d="M4 5h16l2 11v3H2v-3z"/><path d="M2 15h6l2 2h4l2-2h6"/>',
  spark: '<path d="M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1z"/><path d="M19 3v4m-2-2h4"/>',
  links: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="m6.4 6.4 3.5 3.5m4.2 0 3.5-3.5m-3.5 7.7 3.5 3.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--switch-fill, white)"/><circle cx="15" cy="12" r="2" fill="var(--switch-fill, white)"/><circle cx="10" cy="18" r="2" fill="var(--switch-fill, white)"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6m-6 4h6"/>',
  chart: '<path d="M3 3v17h18M7 15l4-5 4 2 5-6"/>',
  pie: '<path d="M11 3a9 9 0 1 0 10 10H11z"/><path d="M14 3v7h7a8 8 0 0 0-7-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/>',
  filter: '<path d="M3 5h18l-7 8v5l-4 2v-7z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.1 6M20 4v7h-7"/>',
  list: '<path d="M7 6h13M7 12h13M7 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  paperclip: '<path d="M8 13l5-5a2 2 0 0 1 3 3l-6 6a4 4 0 0 1-6-6l7-7a5 5 0 0 1 7 7l-7 7"/>',
  phone: '<path d="M7 4H4v4c0 6 6 12 12 12h4v-3l-4-2-2 2a13 13 0 0 1-7-7l2-2z"/>',
  bank_account: '<path d="m3 9 9-5 9 5zM4 19h16M7 9v7m5-7v7m5-7v7"/>',
  url: '<path d="M13 8l3-3a3 3 0 0 1 4 4l-3 3a3 3 0 0 1-4 0m-2 4-3 3a3 3 0 0 1-4-4l3-3a3 3 0 0 1 4 0m-2 3 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 8V4H4v11h4"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5"/>',
};

export const pages = {
  reports: ["Report Hub", "inbox"],
  analysis: ["AI Analysis", "spark"],
  links: ["Link Intelligence", "links"],
  cases: ["Case Workspace", "folder"],
  settings: ["Settings", "settings"],
};
export const sources = {
  in_app: ["Trong ứng dụng", "#9eff1f"],
  email: ["Email", "#708b5e"],
  cs: ["Hỗ trợ", "#253329"],
  partner: ["Đối tác", "#cbd8bf"],
};
export const statuses = {
  received: ["Đã nhận", "blue"],
  in_review: ["Đang xử lý", "amber"],
  resolved: ["Đã xử lý", "green"],
};
const caseStatuses = { open: ["Đang xử lý", "amber"], closed: ["Đã chốt", "green"] };
const priorities = { "01": ["01 · Cao", "red"], "02": ["02 · Vừa", "amber"], "03": ["03 · Thấp", "neutral"] };
const kinds = { phone: "Số điện thoại", bank_account: "Tài khoản", url: "Đường dẫn" };
const roles = { suspect: "Đối tượng nghi vấn", victim: "Người báo cáo", hotline: "Tổng đài", unknown: "Chưa rõ vai trò" };
const outcomes = { confirmed_fraud: "Xác nhận gian lận", no_fraud: "Không phát hiện gian lận", inconclusive: "Chưa đủ căn cứ" };
const auditLabels = {
  report_received: "Tiếp nhận phản ánh", case_created: "Tạo hồ sơ", reports_grouped: "Gom phản ánh",
  case_closed: "Chốt hồ sơ", report_triaged: "Phân loại", entities_updated: "Lưu định danh",
  evidence_requested: "Yêu cầu bổ sung ảnh", evidence_submitted: "Nhận ảnh bổ sung", image_evidence_verified: "Xác minh ảnh",
  report_analyzed: "Phân tích phản ánh", work_cluster_split: "Tách khỏi cụm rà soát",
};
const chars = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const dateTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
});
const receivedTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
});
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const numbers = new Intl.NumberFormat("vi-VN");
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => chars[char]);
export const date = (value) => value ? dateTime.format(new Date(value)) : "—";
export const money = (value) => value == null ? "—" : currency.format(value);
export const sourceLabel = (source) => sources[source]?.[0] || source || "—";
export const ref = (report) => report.source_ref || `FB-${report.id.slice(0, 8).toUpperCase()}`;
export const caseRef = (item) => `CS-${item.id.slice(0, 6).toUpperCase()}`;
export function subject(report) {
  const line = report.description.trim().split("\n")[0];
  return line.length > 84 ? `${line.slice(0, 81).trim()}…` : line;
}

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.file}</svg>`;
}

export function action(label, name, graphic, style = "", id = "") {
  return `<button class="button ${style}" type="button" data-action="${name}"${id ? ` data-id="${esc(id)}"` : ""}>
    ${graphic ? icon(graphic) : ""}${esc(label)}</button>`;
}

function iconAction(label, name, graphic, attr = "") {
  return `<button class="icon-button" type="button" data-action="${name}" title="${label}" aria-label="${label}" ${attr}>${icon(graphic)}</button>`;
}

function link(label, href, graphic, style = "") {
  return `<a class="button ${style}" href="${esc(href)}">${graphic ? icon(graphic) : ""}${esc(label)}</a>`;
}

function panelHead(title, graphic, extra = "") {
  return `<div class="panel-head"><h2>${graphic ? icon(graphic) : ""}${esc(title)}</h2>${extra}</div>`;
}

function badge(value, labels = statuses) {
  const [text, tone] = labels[value] || [value || "—", "neutral"];
  return `<span class="badge ${tone}">${esc(text)}</span>`;
}

export function empty(title, hint, graphic = "inbox") {
  return `<div class="empty"><span class="entity-icon">${icon(graphic)}</span><strong>${esc(title)}</strong>
    <p class="section-note">${esc(hint)}</p></div>`;
}

function trendChart(points) {
  const base = 139;
  const max = Math.max(2, ...points.map((point) => point.total));
  const width = 606;
  const x = (index) => 38 + index * width / Math.max(points.length - 1, 1);
  const y = (value) => base - (value / max) * 115;
  const tick = [...new Set([0, Math.ceil(max / 2), max])];
  const steps = new Set([0, Math.round((points.length - 1) / 3), Math.round((points.length - 1) * 2 / 3), points.length - 1]);
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)} ${y(point.total)}`).join(" ");
  const dots = points.map((point, index) => `<circle cx="${x(index)}" cy="${y(point.total)}" r="3">
    <title>${point.date.split("-").slice(1).reverse().join("/")} · ${point.total} phản ánh</title></circle>`).join("");
  return `<svg class="trend-svg" viewBox="0 0 666 166" role="img" aria-label="Số phản ánh theo ngày">
    <defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#b0f374" stop-opacity=".42"/><stop offset="1" stop-color="#b0f374" stop-opacity=".025"/>
    </linearGradient></defs>
    ${tick.map((value) => `<line class="line-grid" x1="30" x2="651" y1="${y(value)}" y2="${y(value)}"/>
      <text x="21" y="${y(value) + 4}" text-anchor="end">${value}</text>`).join("")}
    <g class="trend-bars">${points.map((point, index) => {
      const barWidth = Math.min(21, width / points.length * .6);
      return `<rect x="${x(index) - barWidth / 2}" y="${y(point.total)}" width="${barWidth}" height="${base - y(point.total)}"
        style="animation-delay:${index * 13}ms"/>`;
    }).join("")}</g>
    <path class="trend-fill" d="${line} L${x(points.length - 1)} ${base} L${x(0)} ${base}Z" fill="url(#chart-fill)"/>
    <path class="trend-line" pathLength="1" d="${line}"/>
    <g class="trend-dots">${dots}</g>
    ${points.map((point, index) => steps.has(index) ? `<text x="${x(index)}" y="160" text-anchor="middle">${point.date.split("-").slice(1).reverse().join("/")}</text>` : "").join("")}
  </svg>`;
}

function periodTotal(data) {
  return Object.values(data.sources).reduce((sum, count) => sum + count, 0);
}

export function overviewCaption(data, days) {
  return `${numbers.format(periodTotal(data))} phản ánh · ${days} ngày`;
}

export function overviewView(data, days) {
  const total = periodTotal(data);
  let angle = 0;
  const slices = Object.entries(sources).map(([key, [, color]]) => {
    const start = angle;
    angle += (data.sources[key] || 0) * 100 / (total || 1);
    return `${color} ${start}% ${angle}%`;
  });
  const period = `<select class="select" id="period" aria-label="Khoảng thời gian">${[7, 14, 30]
    .map((n) => `<option value="${n}" ${n === days ? "selected" : ""}>${n} ngày gần đây</option>`).join("")}</select>`;
  return `<section>
    ${panelHead("Xu hướng tiếp nhận", "chart", period)}
    <div class="chart">${trendChart(data.trend)}</div>
    </section><section>
    ${panelHead("Nguồn phản ánh", "pie")}
    <div class="source-summary">
      <div class="ring" style="background:${total ? `conic-gradient(${slices.join(",")})` : "#edf1e9"}">
        <div class="ring-center"><strong class="numbers">${numbers.format(total)}</strong><small>phản ánh</small></div>
      </div>
      <div class="legend">${Object.entries(sources).map(([key, [label, color]]) =>
        `<div class="legend-row"><i class="dot" style="--dot:${color}"></i><span>${label}</span>
        <b class="numbers">${numbers.format(data.sources[key] || 0)}</b></div>`).join("")}</div>
    </div></section>`;
}

export function statusTabs(data, active) {
  const counts = data?.statuses || {};
  const tabs = [["", "Tất cả", Object.values(counts).reduce((sum, n) => sum + n, 0)],
    ...Object.entries(statuses).map(([status, [label]]) => [status, label, counts[status] || 0])];
  return tabs.map(([value, label, count]) => `<button type="button" class="tab" data-action="status" data-id="${value}"
    aria-pressed="${value === active}">${label}${data ? `<span class="pill-count numbers">${count}</span>` : ""}</button>`).join("");
}

function reportTable(items, selected) {
  return `<div class="table-scroll"><table class="table queue-table" aria-label="Phản ánh trong hàng chờ">
    <colgroup><col class="queue-select"><col><col class="queue-origin"><col class="queue-priority"><col class="queue-state"><col class="queue-action"></colgroup>
    <thead><tr><th scope="col" class="selection-cell"><input id="select-report-page" type="checkbox" aria-label="Chọn phản ánh trên trang này"></th>
    <th scope="col">Phản ánh</th><th scope="col" class="record-origin">Tiếp nhận</th>
    <th scope="col">Ưu tiên</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead><tbody>
    ${items.map((report) => {
      const [status, tone] = statuses[report.status];
      return `<tr data-report-id="${esc(report.id)}">
        <td class="selection-cell"><input type="checkbox" data-select-report="${esc(report.id)}"
          aria-label="Chọn ${esc(ref(report))}" ${selected.has(report.id) ? "checked" : ""} ${report.status === "resolved" ? "disabled" : ""}></td>
        <td><a href="#reports/${esc(report.id)}" class="subject list-entry">${esc(subject(report))}</a>
          <div class="report-meta"><span>${esc(ref(report))}</span>
          ${report.attachments.length ? `${icon("paperclip")}${report.attachments.length}` : ""}
          ${report.possible_duplicate ? '<span>· Có thể trùng</span>' : ""}</div></td>
        <td class="record-origin"><span>${esc(sourceLabel(report.source))}</span>
          <time class="record-date numbers" datetime="${esc(report.created_at)}">${esc(date(report.created_at))}</time></td>
        <td>${badge(report.priority, priorities)}</td>
        <td><span class="queue-status ${tone}">${status}</span></td>
        <td>${link("Mở", `#reports/${report.id}`, "", "small queue-open")}</td></tr>`;
    }).join("")}
    </tbody></table></div>`;
}

function reportCards(items) {
    return `<div class="report-cards">${items.map((report) => `<a href="#reports/${esc(report.id)}" class="report-card">
    <div class="card-row"><span class="micro muted">${esc(ref(report))}</span>${badge(report.priority, priorities)}</div>
    <strong class="card-title">${esc(subject(report))}</strong>
    <p class="micro muted">${esc(sourceLabel(report.source))} · ${esc(date(report.created_at))}
      ${report.attachments.length ? ` · ${report.attachments.length} ảnh` : ""}</p>
    <div class="card-row">${badge(report.status)}<span class="card-open">Mở phản ánh</span></div>
    </a>`).join("")}</div>`;
}

export function reportList(data, view, selected) {
  if (!data.items.length) return empty("Không tìm thấy phản ánh", "Thử đổi bộ lọc hoặc tìm theo một từ khác.");
  return `${view === "cards" ? reportCards(data.items) : reportTable(data.items, selected)}${pagination(data, "phản ánh")}`;
}

const evidenceList = new Intl.ListFormat("vi");

export function batchProgress(batch) {
  const total = batch.items.length;
  const done = batch.items.filter(({ state }) => state === "done").length;
  const pending = batch.items.some(({ state }) => state === "queued" || state === "running");
  return `<span class="batch-progress-text ${done === total ? "complete" : ""}">
    ${done === total ? icon("check") : ""}<span><strong class="numbers">${done}/${total}</strong> đã phân tích</span>
    </span>${pending ? `<progress aria-label="Tiến độ phân tích" value="${done}" max="${total}"></progress>` : ""}`;
}

export function batchResults(batch) {
  const labels = {
    queued: ["Đang chờ", "amber"], running: ["Đang phân tích", "blue"],
    failed: ["Cần thử lại", "red"], resolved: ["Đã xử lý", "neutral"], missing: ["Không tìm thấy", "neutral"],
    idle: ["Chưa phân tích", "neutral"],
  };
  const byId = new Map(batch.items.map((item) => [item.id, item]));
  const rows = batch.items.map((item) => {
    const status = labels[item.state];
    const content = `<span class="batch-report-copy"><span class="batch-code">${esc(ref(item))}</span>
      ${item.title ? `<strong>${esc(item.title)}</strong>` : ""}</span>
      ${status ? `<span class="badge ${status[1]}">${status[0]}</span>` : ""}`;
    return `<li>${item.title ? `<a class="batch-entry batch-report" href="#analysis/${item.id}/batch">
      ${content}<span class="batch-chevron">${icon("right")}</span></a>` :
      `<div class="batch-entry batch-report">${content}</div>`}</li>`;
  }).join("");
  const matches = batch.links.map((pair) => {
    const left = byId.get(pair.left_report_id), right = byId.get(pair.right_report_id);
    const confirmed = pair.link_type === "evidence_backed";
    const evidence = (pair.evidence_kinds || []).map((kind) => kinds[kind]?.toLocaleLowerCase("vi")).filter(Boolean);
    const reason = confirmed ? (evidence.length ? `Cùng ${evidenceList.format(evidence)}` : "") : "Tương đồng thủ đoạn";
    return `<li><a class="batch-entry batch-pair" href="#links/${left.id}/${right.id}/${pair.link_type}">
      <span class="batch-pair-copy"><strong>${esc(ref(left))} <span class="muted" aria-hidden="true">↔</span>
        ${esc(ref(right))}</strong>${reason ? `<small>${esc(reason)}</small>` : ""}</span>
      <span class="badge ${confirmed ? "green" : "violet"}">${confirmed ? "Có bằng chứng" : "Cần xác minh"}</span>
      <span class="batch-chevron">${icon("right")}</span></a></li>`;
  }).join("");
  const pending = batch.items.some(({ state }) => state === "queued" || state === "running");
  const failed = batch.items.some(({ state }) => state === "failed");
  const emptyText = pending ? "Đang đối chiếu các phản ánh đã chọn…" :
    failed ? "Chưa có liên kết trong các kết quả hiện có." : "Chưa tìm thấy liên kết giữa các phản ánh.";
  return `<section class="panel batch-panel">
      ${panelHead("Kết quả đối chiếu", "links")}
      ${matches ? `<ul class="batch-rows">${matches}</ul>` :
        `<p class="batch-empty section-note">${emptyText}</p>`}
    </section>
    <section class="panel batch-panel">
      ${panelHead("Phản ánh đã chọn", "file", failed ? action("Thử lại mục lỗi", "retry-batch", "refresh", "small") : "")}
      <ul class="batch-rows">${rows}</ul>
    </section>`;
}

export function batchView(batch) {
  return `<div class="batch-workspace">
    ${link("Hàng chờ phản ánh", "#reports", "left", "small ghost back")}
    <section class="panel batch-header">
      ${panelHead("Phân tích nhiều phản ánh", "spark", `<div id="batch-progress" role="status">${batchProgress(batch)}</div>`)}
    </section>
    <div id="batch-results" class="batch-grid">${batchResults(batch)}</div>
  </div>`;
}

function pagination(data, unit) {
  const page = Math.floor(data.offset / data.limit) + 1;
  return `<div class="pagination"><span>${data.offset + 1}–${data.offset + data.items.length} / ${data.total} ${unit}</span>
      <div class="pager">
        ${iconAction("Trang trước", "previous", "left", data.offset === 0 ? "disabled" : "")}
        <span class="current numbers">${page} / ${Math.ceil(data.total / data.limit)}</span>
        ${iconAction("Trang sau", "next", "right", data.offset + data.limit >= data.total ? "disabled" : "")}
      </div>
    </div>`;
}

function workTitle(item) {
  if (item.indicator) return `Cùng ${kinds[item.indicator.kind].toLocaleLowerCase("vi")} nghi vấn`;
  return item.kind === "duplicate" ? "Các bản gửi lại" : item.members[0].report.title;
}

export function workList(data, scope) {
  const summary = data.summary;
  const filter = (key, label, count, graphic) => `<button type="button" class="triage-filter"
    data-action="work-scope" data-id="${key}" aria-pressed="${scope === key}">
    ${icon(graphic)}<span>${label}</span><strong class="numbers">${numbers.format(count)}</strong></button>`;
  const top = `<div class="triage-overview">
    <div class="triage-heading"><h3>Rà soát tự động</h3>
      <p>${numbers.format(summary.reports)} phản ánh · ${numbers.format(summary.items)} mục chưa vào hồ sơ</p></div>
    <div class="triage-filters" role="group" aria-label="Lọc mục rà soát">
      ${filter("focus", "Cần rà trước", summary.focus, "inbox")}
      ${filter("priority", "Ưu tiên 01–02", summary.priority, "clock")}
      ${filter("linked", "Cụm có bằng chứng", summary.linked, "links")}
      ${filter("duplicates", "Trùng hoặc gửi lại", summary.duplicates, "copy")}
      ${filter("all", "Tất cả mục", summary.items, "list")}
    </div>
    ${summary.pending ? `<p class="triage-pending muted">${icon("spark")} ${numbers.format(summary.pending)} phản ánh đang chờ hoặc đang được AI đọc</p>` : ""}
  </div>`;
  if (!data.items.length) {
    const message = !summary.items ? empty("Chưa có phản ánh trong hàng chờ", "Phản ánh mới sẽ hiện sau khi tiếp nhận.") :
      empty("Chưa có mục trong bộ lọc này", "Mở Tất cả mục để xem những phản ánh còn lại.");
    return top + message;
  }
  const rows = data.items.map((item) => {
    const single = item.kind === "single";
    const main = item.members[0].report;
    const base = [ref(main), sourceLabel(main.source)].join(" · ");
    const copyCount = item.report_count - item.members.length;
    const meta = single ? base : [
      `${item.members.length} phản ánh gốc`,
      copyCount ? `${copyCount} bản gửi lại` : "",
      item.indicator?.value || base,
    ].filter(Boolean).join(" · ");
    const open = single ? `a href="#reports/${esc(main.id)}"` : `button type="button" data-action="open-work" data-id="${esc(item.id)}"`;
    return `<${open} class="work-item">
      <span class="entity-icon ${item.indicator?.kind || "report"}">${icon(item.indicator?.kind || (single ? "file" : "copy"))}</span>
      <span class="work-summary"><strong>${esc(workTitle(item))}</strong><small>${esc(meta)}</small></span>
      <span class="work-priority"><time datetime="${esc(item.created_at)}">${esc(date(item.created_at))}</time>${badge(item.priority, priorities)}</span>
      <span class="work-action">${item.needs_review ? '<span class="badge violet">Cần xác minh</span>' :
        single && item.possible_duplicate ? '<span class="badge neutral">Có thể trùng</span>' : ""}
        <span class="button small">${single ? "Mở" : "Mở cụm"}</span></span>
    </${single ? "a" : "button"}>`;
  }).join("");
  return `${top}<div class="work-list">${rows}</div>${pagination(data, "mục rà soát")}`;
}

export function workGroup(item) {
  const rows = item.members.map(({ report, copies, evidence }) => `<li class="work-member">
    <div class="work-member-head">
      <label class="check-choice"><input type="${item.kind === "linked" ? "checkbox" : "hidden"}" name="report_ids" value="${esc(report.id)}" checked>
        <span><strong>${esc(ref(report))}</strong> · ${esc(report.title)}<small>${esc(sourceLabel(report.source))}</small></span></label>
      ${action("Xem bản gốc", "open-report", "file", "small", report.id)}
    </div>
    ${evidence ? `<blockquote class="evidence-quote">${esc(evidence.quote)}</blockquote>
      ${evidence.report_id !== report.id ? action("Xem nguồn trích dẫn", "open-report", "file", "small ghost", evidence.report_id) : ""}` : ""}
    ${copies.length ? `<details class="subsection"><summary>${copies.length} bản gửi lại</summary>
      <div class="work-copies">${copies.map((copy) => action(`${ref(copy)} · ${sourceLabel(copy.source)}`, "open-report", "file", "small", copy.id)).join("")}</div>
      </details>` : ""}
    ${item.kind === "linked" ? `<div class="work-member-actions">${action("Tách khỏi cụm", "split-work", "", "small ghost", `${item.id}/${report.id}`)}</div>` : ""}
  </li>`).join("");
  return `<form class="form" data-form="approve-work" data-id="${esc(item.id)}">
    <label class="field">Tên hồ sơ<input class="input" name="title" required maxlength="160" value="${esc(workTitle(item))}"></label>
    ${item.indicator ? `<p class="section-note work-indicator">${esc([item.indicator.value, item.indicator.issuer].filter(Boolean).join(" · "))}</p>` : ""}
    <ul class="work-members">${rows}</ul>
    ${formActions("Duyệt gom vào hồ sơ")}</form>`;
}

export function hubView(overview, listing, state) {
  const byWork = state.mode === "work";
  return `<section class="panel inbox-panel">
      <div class="panel-head queue-head">
        <h2>${icon("inbox")}Hàng chờ phản ánh</h2>
        <div class="tool-group queue-controls" role="group" aria-label="Công cụ hàng chờ">
          ${iconAction("Bộ lọc", "filters", "filter", `aria-controls="filters" aria-expanded="${state.filters}"`)}
          ${iconAction("Cập nhật", "refresh", "refresh")}
          <div class="view-toggle" role="group" aria-label="Kiểu xem" ${byWork ? "hidden" : ""}>
            ${iconAction("Dạng bảng", "table", "list", `aria-pressed="${state.view === "table"}"`)}
            ${iconAction("Dạng thẻ", "cards", "grid", `aria-pressed="${state.view === "cards"}"`)}
          </div>
        </div>
      </div>
      <div id="customer-intake" class="customer-intake" role="status" hidden>
        <span>${icon("inbox")} Có phản ánh mới từ cổng người dùng</span>
        ${link("Mở phản ánh", "#reports", "right", "small")}
      </div>
      <div class="queue-modes tabs" role="group" aria-label="Cách xem hàng chờ">
        <button type="button" class="tab" data-action="view-work" aria-pressed="${byWork}">${icon("folder")}Theo vụ việc</button>
        <button type="button" class="tab" data-action="view-reports" aria-pressed="${!byWork}">${icon("list")}Từng phản ánh</button>
      </div>
      <div class="tabs queue-tabs" id="status-tabs" role="group" aria-label="Trạng thái phản ánh" ${byWork ? "hidden" : ""}>${statusTabs(overview, state.status)}</div>
      <div id="filters" class="filter-row" ${state.filters ? "" : "hidden"}>
        <label>Nguồn <select class="select" id="source-filter">
          <option value="">Tất cả</option>${Object.entries(sources).map(([value, [label]]) =>
            `<option value="${value}" ${state.source === value ? "selected" : ""}>${label}</option>`).join("")}
        </select></label>
        <label>Ưu tiên <select class="select" id="priority-filter">
          <option value="">Tất cả</option>${Object.entries(priorities).map(([value, [label]]) =>
            `<option value="${value}" ${state.priority === value ? "selected" : ""}>${label}</option>`).join("")}
        </select></label>
        <label class="switch"><input type="checkbox" id="duplicate-filter" ${state.duplicates ? "checked" : ""}>Có thể trùng</label>
        <label class="switch" ${byWork ? "" : "hidden"}><input type="checkbox" id="review-filter" ${state.review ? "checked" : ""}>Cần xác minh</label>
        ${action("Bỏ lọc", "clear-filters", "", "small ghost")}
      </div>
      <div class="selection-bar" id="selection-bar" ${byWork || state.view !== "table" ? "hidden" : ""}>
        <span id="selection-count" role="status"></span>
        ${action("Bỏ chọn", "clear-selection", "", "small ghost")}
        <button type="button" class="button small accent" data-action="analyze-selected" disabled>${icon("spark")} AI Analytics</button>
      </div>
      <div id="report-list" aria-busy="false">${byWork ? workList(listing, state.scope) : reportList(listing, state.view, state.selected)}</div>
    </section>
    ${overview ? `<details class="panel metrics-panel" id="metrics-panel" ${state.metricsOpen ? "open" : ""}>
      <summary><span class="metrics-label">${icon("chart")}Thống kê tiếp nhận</span>
        <span class="metrics-end"><span id="metrics-caption" class="muted numbers">${overviewCaption(overview, state.days)}</span>
          ${icon("right")}</span></summary>
      <div class="overview" id="overview">${overviewView(overview, state.days)}</div>
    </details>` : ""}`;
}

function reportContext(report, extra, inline = false) {
  const code = inline ? reportPreviewButton(ref(report), report.id, "badge neutral evidence-label") :
    `<span class="badge neutral">${esc(ref(report))}</span>`;
  return `<div class="panel context-bar">
    <div><div class="context-meta">${code}${badge(report.status)}
      <span class="source">${esc(sourceLabel(report.source))} · ${esc(date(report.created_at))}</span></div>
      <h2 title="${esc(subject(report))}">${esc(subject(report))}</h2></div><div class="panel-actions">${extra}</div>
    </div>`;
}

function attachmentsView(report) {
  if (!report.attachments.length) return '<p class="section-note">Chưa có ảnh đính kèm.</p>';
  return `<div class="attachment-grid">${report.attachments.map((item, index) => `
    <button class="attachment-preview" type="button" data-action="proof-image" data-id="${esc(`${report.id}/${item.id}`)}">
      <span class="attachment-frame">${icon("paperclip")}<img data-preview="${esc(item.id)}" alt="" hidden></span>
      <span>Ảnh ${index + 1}</span>
    </button>`).join("")}</div>`;
}

function otherReportsView(items) {
  if (!items.length) return "";
  return `<section class="other-reports" aria-labelledby="other-reports-title">
    <h2 id="other-reports-title">Phản ánh khác</h2>
    <div class="other-reports-list">${items.map((item) => `<a class="other-report" href="#reports/${esc(item.id)}">
      <span class="other-report-meta"><span>${esc(ref(item))}</span>${badge(item.status)}</span>
      <strong>${esc(subject(item))}</strong>
      <span class="other-report-source">${esc(sourceLabel(item.source))}</span>
    </a>`).join("")}</div>
  </section>`;
}

export function sourceView(report, otherReports) {
  return `<div class="report-detail">
    ${link("Hàng chờ phản ánh", "#reports", "left", "small ghost back")}
    ${reportContext(report, action("Phân tích", "start-analysis", "spark", "accent", report.id))}
    ${otherReportsView(otherReports)}
    ${sourceContent(report, true)}
  </div>`;
}

export function settingsView(preferences) {
  return `<section class="panel settings-panel">
    ${panelHead("Hiển thị", "settings")}
    <div class="panel-body preferences">
      <label class="field">Kiểu mặc định của Report Hub<select class="select" id="default-queue-view">
        <option value="table" ${preferences.queueView === "table" ? "selected" : ""}>Dạng bảng</option>
        <option value="cards" ${preferences.queueView === "cards" ? "selected" : ""}>Dạng thẻ</option>
      </select></label>
      <label class="switch"><input type="checkbox" id="reduce-motion" ${preferences.reduceMotion ? "checked" : ""}>Giảm chuyển động</label>
    </div>
  </section>`;
}

export function linkReportView(report) {
  return `${reportContext(report, action("Đóng xem trước", "close-link-report", "cross", "small"))}
    ${sourceContent(report)}`;
}

function sourceContent(report, bounded = false) {
  const originalAmount = report.submitted_amount_known ? report.submitted_amount_vnd : report.amount_vnd;
  const region = (label) => bounded ? ` tabindex="0" role="region" aria-label="${label}"` : "";
  return `<div class="source-grid">
      <section class="panel">
        ${panelHead("Nội dung khách gửi", "file")}
        <div class="panel-body"${region("Nội dung khách gửi")}><div class="report-text">${esc(report.description)}</div>
          <h3 class="subheading">Ảnh đính kèm</h3>${attachmentsView(report)}
        </div>
      </section>
      <section class="panel">
        ${panelHead("Thông tin tiếp nhận", "inbox")}
        <div class="panel-body"${region("Thông tin tiếp nhận")}>
          <dl class="source-fields">
            <div><dt>Kênh gửi</dt><dd>${esc(sourceLabel(report.source))}</dd></div>
            <div><dt>Thời điểm</dt><dd><time datetime="${esc(report.created_at)}">${esc(receivedTime.format(new Date(report.created_at)))}</time></dd></div>
            ${report.source_ref ? `<div><dt>Mã tại kênh</dt><dd>${esc(report.source_ref)}</dd></div>` : ""}
            ${report.origin_ref ? `<div><dt>Nguồn gốc</dt><dd>${esc(report.origin_ref)}</dd></div>` : ""}
            <div><dt>Mã giao dịch</dt><dd>${esc(report.transaction_ref || "Chưa cung cấp")}</dd></div>
            <div><dt>${report.submitted_amount_known ? "Số tiền khách gửi" : "Số tiền ghi nhận"}</dt>
              <dd>${originalAmount == null ? "Chưa cung cấp" : esc(money(originalAmount))}</dd></div>
            ${originalAmount !== report.amount_vnd ? `<div><dt>Số tiền đã cập nhật</dt><dd>${esc(money(report.amount_vnd))}</dd></div>` : ""}
          </dl>
          ${report.evidence_request ? `<p class="detail-message">${esc(report.evidence_request)}</p>` : ""}
          ${report.case_id ? link("Mở hồ sơ xử lý", `#cases/${report.case_id}`, "folder", "small") : ""}
        </div>
      </section>
    </div>`;
}

export function reportText(report, highlighting) {
  if (!highlighting) return esc(report.description);
  const text = [...report.description];
  let position = 0;
  let output = "";
  const spans = report.entities.filter((item) => item.start_offset != null).sort((a, b) => a.start_offset - b.start_offset);
  for (const item of spans) {
    const offset = item.quote.indexOf(item.raw_value);
    if (offset < 0) continue;
    const start = item.start_offset + [...item.quote.slice(0, offset)].length;
    const end = start + [...item.raw_value].length;
    if (start < position || end > text.length) continue;
    output += esc(text.slice(position, start).join(""));
    output += `<mark data-kind="${esc(item.kind)}" tabindex="-1" id="anchor-${esc(item.id)}">${esc(text.slice(start, end).join(""))}</mark>`;
    position = end;
  }
  return output + esc(text.slice(position).join(""));
}

export function analysisView(report, highlighting, fromBatch = false) {
  const secondary = [
    report.status === "received" ? action("Bắt đầu xử lý", "triage", "check") : "",
    report.status !== "resolved" ? action("Yêu cầu ảnh", "request-evidence", "paperclip") : "",
    report.analysis ? action("Xuất Excel", "export-report", "download") : "",
    !report.case_id && report.status !== "resolved" ? action("Tạo hồ sơ để theo dõi", "create-case", "plus") : "",
  ].join("");
  const actions = [
    secondary ? `<details class="analysis-options"><summary class="button">Thao tác khác</summary>
      <div class="analysis-options-list">${secondary}</div></details>` : "",
    link("Xem liên kết", `#links/${report.id}`, "links"),
    report.case_id ? link(report.status === "resolved" ? "Xem kết quả xử lý" : "Mở hồ sơ", `#cases/${report.case_id}`, "folder", "primary") :
      report.status !== "resolved" ? action("Chốt phản ánh", "close-report", "check", "primary") : "",
  ].join("");
  const highlight = `<label class="switch"><input id="highlight" type="checkbox" ${highlighting ? "checked" : ""}>Tô dấu</label>`;
  const list = report.entities.map((item) => entityButton(item)).join("");
  const attachments = report.attachments.map((item, index) => action(`Ảnh ${index + 1}`, "open-image", "paperclip", "small attachment", item.id)).join("");
  const analysis = report.analysis;
  const ai = analysis?.ai_review;
  const aiPatterns = {
    fake_shipper: "Giả danh giao hàng", fake_authority: "Giả danh cơ quan chức năng", advance_fee_scam: "Yêu cầu nộp phí trước",
    account_takeover: "Chiếm quyền tài khoản", fake_investment: "Mời đầu tư giả", other: "Chưa rõ thủ đoạn",
  };
  const missing = report.completeness.missing;
  const status = { queued: "Đang chờ phân tích", running: "Đang đọc lời kể và ảnh", failed: "Chưa phân tích được. Có thể thử lại." };
  const analyzing = ["queued", "running"].includes(report.analysis_state);
  const extract = !analyzing && report.status !== "resolved"
    ? action(analysis || report.analysis_state === "failed" ? "Phân tích lại" : "Đọc lời kể và ảnh", "extract", "spark", "small") : "";
  return `${fromBatch ? link("Lượt phân tích", "#analysis/batch", "left", "small ghost back") :
    link("Hàng chờ phản ánh", "#reports", "left", "small ghost back")}
    ${reportContext(report, actions)}
    <div class="analysis-grid">
      <section class="panel analysis-card">
        ${panelHead("Phản ánh gốc", "file", `<div class="panel-actions">
          ${link("Mở bản gốc", `#reports/${report.id}`, "", "small ghost")}${highlight}</div>`)}
        <div class="panel-body">
          <div class="report-text" id="report-text">${reportText(report, highlighting)}</div>
          <div class="metadata"><span class="badge neutral">${esc(report.transaction_ref || "Chưa có mã giao dịch")}</span>
            ${report.amount_vnd == null ? "" : `<strong class="numbers">${esc(money(report.amount_vnd))}</strong>`}
            ${attachments}</div>
          ${report.evidence_request ? `<div class="detail-message"><strong>Đang chờ ảnh bổ sung.</strong> ${esc(report.evidence_request)}</div>` : ""}
        </div>
      </section>
      <section class="panel analysis-card">
        ${panelHead("Kết quả phân tích", "spark", extract)}
        <div class="panel-body analysis-results">
          ${status[report.analysis_state] ? `<p class="analysis-progress" role="status">${esc(status[report.analysis_state])}</p>` : ""}
          ${analysis?.tactic ? `<div>
            <p class="micro muted">Thủ đoạn gợi ý</p><strong>${esc(analysis.tactic.label)}</strong>
            <blockquote class="evidence-quote">${esc(analysis.tactic.quote)}</blockquote>
            ${analysis.tactic.attachment_id ? action("Mở ảnh nguồn", "open-image", "paperclip", "small", analysis.tactic.attachment_id) : ""}
          </div>` : analysis ? '<p class="section-note">Chưa đủ dấu hiệu để gợi ý thủ đoạn.</p>' : ""}
          ${ai ? `<div><p class="micro muted">Gợi ý AI cần rà soát</p>
            <strong>${esc(aiPatterns[ai.scam_pattern] || aiPatterns.other)}</strong>
            <p class="section-note">${esc(ai.scam_summary)}</p>
            ${ai.missing_info.length ? `<ul>${ai.missing_info.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}</div>` : ""}
          ${missing.length ? `<p class="detail-message"><strong>Có thể bổ sung</strong> ${esc(missing.join(", "))}.</p>` :
            '<p class="section-note"><span class="badge green">Đủ thông tin gửi ban đầu</span></p>'}
          ${list ? `<div><h3 class="subheading">Định danh từ bằng chứng</h3><div class="entity-list">${list}</div>
            <blockquote class="evidence-quote" id="entity-quote" hidden></blockquote></div>` :
            analysis ? '<p class="section-note">Chưa tìm thấy số điện thoại, tài khoản hoặc đường dẫn.</p>' : ""}
          ${analysis?.images.length ? `<details class="subsection">
            <summary>Chữ đọc từ ảnh</summary>
            ${analysis.images.map((image) => {
              const index = report.attachments.findIndex((entry) => entry.id === image.attachment_id);
              return `<div class="ocr-reading">
                ${action(index < 0 ? "Ảnh nguồn" : `Ảnh ${index + 1}`, "open-image", "paperclip", "small", image.attachment_id)}
                <p class="section-note">${esc(image.text || (image.status === "empty" ? "Chưa đọc được chữ." : "Chưa đọc ảnh. Kiểm tra bộ mô hình local rồi phân tích lại."))}</p>
              </div>`;
            }).join("")}</details>` : ""}
        </div>
      </section>
    </div>`;
}

function entityButton(item) {
  const label = [kinds[item.kind], item.issuer, roles[item.role]].filter(Boolean).join(" · ");
  return `<button type="button" class="entity-item" data-action="entity" data-id="${esc(item.id)}">
    <span class="entity-icon ${esc(item.kind)}">${icon(item.kind)}</span><span class="grow"><strong>${esc(item.raw_value)}</strong>
    <small>${esc(label)}</small></span><span class="badge ${item.verified ? "green" : "amber"}">${item.attachment_id && !item.verified ? "Chờ kiểm ảnh" : "Có nguồn"}</span>
    </button>`;
}

export function reportPicker(items, page) {
  const options = items.map((item) => `<option value="${esc(item.id)}">${esc(ref(item))} · ${esc(subject(item))}</option>`).join("");
  return `<section class="panel">${panelHead("Chọn phản ánh", pages[page][1])}
    <div class="panel-body">
      ${options ? `<form class="form report-selector" data-form="choose-report">
        <label class="field">Phản ánh<select class="select" name="report_id" required>${options}</select></label>
        <div><button class="button accent" type="submit">${page === "links" ? "Xem liên kết" : "Mở phân tích"}</button></div>
      </form>` : empty("Chưa có phản ánh", "Gửi một phản ánh để thử luồng này.")}
    </div></section>`;
}

function relatedId(report, pair) {
  return pair.left_report_id === report.id ? pair.right_report_id : pair.left_report_id;
}

function reportPreviewButton(label, id, style) {
  return `<button type="button" class="${style}" data-action="view-link-report" data-id="${esc(id)}"
    aria-controls="link-report-preview" aria-pressed="false">${esc(label)}</button>`;
}

function connections(graph) {
  const exact = new Map();
  const pairs = [];
  for (const pair of graph.links) {
    if (!pair.evidence) {
      pairs.push(pair);
      continue;
    }
    const [item] = pair.evidence;
    const key = JSON.stringify([pair.left_report_id, pair.right_report_id, item.kind, item.normalized_value, item.issuer]);
    if (!exact.has(key)) {
      const group = { ...pair, evidence: new Map() };
      exact.set(key, group);
      pairs.push(group);
    }
    for (const source of pair.evidence) exact.get(key).evidence.set(source.id, source);
  }
  return pairs.map((pair) => pair.evidence ? { ...pair, evidence: [...pair.evidence.values()] } : pair);
}

export function graphPlot(report, graph, selection) {
  const pair = connections(graph).find((item) => item.id === selection);
  if (!pair) return empty("Chưa có cặp liên kết", "Có thể tìm phản ánh khác theo thủ đoạn.", "links");
  const suspect = pair.evidence?.[0];
  const related = graph.nodes.find((node) => node.id === relatedId(report, pair));
  return `<div class="connection-path ${suspect ? "matched" : "similar"}" aria-label="Đối chiếu hai phản ánh">
    <button type="button" class="connection-node" data-action="view-link-report" data-id="${esc(report.id)}"
      aria-controls="link-report-preview" aria-pressed="false">
      ${icon("file")}<small>Phản ánh đang xem</small><strong>${esc(ref(report))}</strong>
    </button>
    <i aria-hidden="true"></i>
    <div class="connection-node link-center">
      ${icon(suspect?.kind || "spark")}
      <small>${suspect ? esc([kinds[suspect.kind], suspect.issuer].filter(Boolean).join(" · ")) : "Thủ đoạn tương đồng"}</small>
      <strong>${suspect ? esc(suspect.normalized_value) : "Cần xác minh"}</strong>
    </div>
    <i aria-hidden="true"></i>
    <button type="button" class="connection-node" data-action="view-link-report" data-id="${esc(related.id)}"
      aria-controls="link-report-preview" aria-pressed="false">
      ${icon("file")}<small>Phản ánh liên quan</small><strong>${esc(ref(related))}</strong>
    </button>
  </div>`;
}

function citation(source, inline = false) {
  const code = source.report_ref || ref({ id: source.report_id });
  return `<article class="citation">
    <div class="citation-head">
      ${inline ? reportPreviewButton(code, source.report_id, "evidence-label evidence-preview-button") :
        `<a class="evidence-label" href="#reports/${esc(source.report_id)}">${esc(code)}</a>`}
      ${source.attachment_id ? action("Xem ảnh gốc", "proof-image", "paperclip", "small ghost", `${source.report_id}/${source.attachment_id}`) : ""}
    </div>
    <blockquote class="evidence-quote">${esc(source.quote)}</blockquote>
  </article>`;
}

export function connectionDetails(report, graph, selection) {
  const pair = connections(graph).find((item) => item.id === selection);
  if (!pair) return empty("Chưa có liên kết", "Đồ thị cập nhật khi có định danh khớp giữa các phản ánh.", "links");
  const exact = pair.link_type === "evidence_backed";
  const related = relatedId(report, pair);
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const evidence = [...(pair.evidence || [])].sort((a, b) => Number(b.report_id === report.id) - Number(a.report_id === report.id));
  const reason = exact ? `Cùng ${kinds[evidence[0].kind].toLocaleLowerCase("vi")} của đối tượng nghi vấn trong hai phản ánh độc lập.` : pair.reason;
  const mainEvidence = [evidence.find((item) => item.report_id === report.id), evidence.find((item) => item.report_id === related)].filter(Boolean);
  const extraEvidence = evidence.filter((item) => !mainEvidence.includes(item));
  const sources = (items) => items.map((item) => citation({ ...item, report_ref: ref(nodes.get(item.report_id)) }, true)).join("");
  return `<div><span class="badge ${exact ? "green" : "violet"}">${exact ? "Có bằng chứng" : "Cần xác minh"}</span></div>
    <p class="section-note">${esc(reason)}</p>
    ${exact ? `<div class="citation-list">${sources(mainEvidence)}</div>` : ""}
    ${extraEvidence.length ? `<details class="subsection"><summary>Xem thêm nguồn</summary><div class="citation-list">${sources(extraEvidence)}</div></details>` : ""}
    <div class="inline-actions">
      ${reportPreviewButton("Mở phản ánh liên quan", related, "button small")}
      ${report.case_id ? link("Mở hồ sơ", `#cases/${report.case_id}`, "folder", "small primary") :
        exact && report.status !== "resolved" ? action("Gom vào hồ sơ", "create-case", "plus", "small accent", related) : ""}
    </div>`;
}

export function linksView(report, graph, selection, fromBatch = false) {
  const options = connections(graph).map((pair) => {
    const other = graph.nodes.find((node) => node.id === relatedId(report, pair));
    const label = pair.evidence ? kinds[pair.evidence[0].kind] : "Tương đồng thủ đoạn";
    return `<option value="${esc(pair.id)}" ${pair.id === selection ? "selected" : ""}>${esc(ref(other))} · ${esc(label)}</option>`;
  }).join("");
  const find = report.status !== "resolved" ? action("Tìm theo thủ đoạn", "find-similar", "search", "small") : "";
  return `${fromBatch ? link("Lượt phân tích", "#analysis/batch", "left", "small ghost back") :
    link("AI Analysis", `#analysis/${report.id}`, "left", "small ghost back")}
    ${reportContext(report, "", true)}
    <div class="links-grid">
      <section class="panel">
        ${panelHead("Đồ thị quan hệ", "links", find)}
        <div class="panel-body">
          ${options ? `<label class="field graph-select">Cặp đang xem
            <select class="select" id="connection-selector">${selection ? "" : '<option value="" selected disabled>Chọn liên kết</option>'}
              ${options}</select></label>` : ""}
          <div id="connection-graph">${graphPlot(report, graph, selection)}</div>
          <div class="graph-legend"><span><i></i> Có bằng chứng</span><span><i class="dashed"></i> Cần xác minh</span></div>
        </div>
      </section>
      <section class="panel link-details">${panelHead("Chi tiết liên kết", "file")}
        <div class="panel-body" id="connection-details">${connectionDetails(report, graph, selection)}</div>
      </section>
      <section id="link-report-preview" class="link-report-preview" tabindex="-1" aria-label="Bản gốc phản ánh" hidden></section>
    </div>`;
}

export function caseList(cases, active) {
  const tabs = [["", "Tất cả", cases.length], ...Object.entries(caseStatuses)
    .map(([value, [label]]) => [value, label, cases.filter((item) => item.status === value).length])];
  const items = active ? cases.filter((item) => item.status === active) : cases;
  return `<section class="panel">
    ${panelHead("Danh sách hồ sơ", "folder")}
    <div class="inbox-tools"><div class="tabs" aria-label="Trạng thái hồ sơ">${tabs.map(([value, label, count]) =>
      `<button type="button" class="tab" data-action="case-filter" data-id="${value}" aria-pressed="${active === value}">
        ${label}<span class="pill-count">${count}</span></button>`).join("")}</div></div>
    ${items.length ? `<div class="case-grid">${items.map((item, index) => `<a href="#cases/${esc(item.id)}" class="case-card" style="animation-delay:${index * 37}ms">
      <div class="card-row"><span class="entity-icon">${icon("folder")}</span>${badge(item.status, caseStatuses)}</div>
      <strong class="card-title">${esc(item.title)}</strong>
      <span class="micro muted case-meta">${caseRef(item)} · ${esc(date(item.created_at))}</span>
      </a>`).join("")}</div>` : empty("Chưa có hồ sơ", "Mở một liên kết có bằng chứng để gom phản ánh vào hồ sơ.", "folder")}
    </section>`;
}

function comparisonTable(groups) {
  const labels = { shared: ["Có bằng chứng chung", "green"], different: ["Xem riêng", "neutral"], review: ["Chờ xác minh", "amber"] };
  return `<div class="table-scroll"><table class="table comparison-table" aria-label="Đối chiếu bằng chứng">
    <thead><tr><th scope="col">Định danh</th><th scope="col">Đối chiếu</th><th scope="col">Đoạn nguồn</th></tr></thead>
    <tbody>${groups.map((group) => `<tr>
      <td><strong>${esc(group.value)}</strong>
        <small>${esc([kinds[group.kind], group.issuer, roles[group.role]].filter(Boolean).join(" · "))}</small></td>
      <td>${badge(group.state, labels)}</td>
      <td><details class="comparison-sources"><summary>Xem nguồn</summary>
        <div class="citation-list">${group.sources.map((source) => citation(source)).join("")}</div>
      </details></td></tr>`).join("")}</tbody></table></div>`;
}

export function caseAnswerView(result) {
  return `<p>${esc(result.answer)}</p>
    ${result.sources.length ? `<div class="citation-list">${result.sources.map((source) => citation(source)).join("")}</div>` : ""}`;
}

export function caseDetail(item, comparison) {
  const groups = comparison.groups;
  return `${link("Tất cả hồ sơ", "#cases", "left", "small ghost back")}
    <div class="panel context-bar">
      <div><div class="context-meta"><span class="badge neutral">${caseRef(item)}</span>${badge(item.status, caseStatuses)}
        <span class="source">${esc(date(item.created_at))}</span></div><h2>${esc(item.title)}</h2></div>
      <div class="panel-actions">${action("Xuất Excel", "export", "download")}
        ${item.status === "open" ? action("Chốt hồ sơ", "close-case", "check", "primary") : ""}</div>
    </div>
    ${item.resolution ? `<section class="panel">
      ${panelHead("Kết quả xử lý", "check")}
      <div class="panel-body"><strong>${esc(outcomes[item.outcome])}</strong>
        <p class="resolution-copy">${esc(item.resolution)}</p></div>
    </section>` : ""}
    <div class="case-detail-grid">
      <section class="panel">
        ${panelHead("Đối chiếu bằng chứng", "links")}
        <div class="panel-body">
          ${groups.length ? comparisonTable(groups.slice(0, 5)) :
            '<p class="section-note">Chưa có định danh để đối chiếu. Mở một phản ánh và phân tích lời kể, ảnh.</p>'}
          ${groups.length > 5 ? `<details class="subsection"><summary>Xem thêm định danh</summary>
            ${comparisonTable(groups.slice(5))}</details>` : ""}
        </div>
      </section>
      <section class="panel">
        ${panelHead("Hỏi hồ sơ", "spark")}
        <div class="panel-body">
          <form class="form ask-form" data-form="ask-case" data-id="${esc(item.id)}">
            <label class="field">Câu hỏi<input class="input" name="question" required minlength="3" maxlength="400"
              placeholder="Hai phản ánh có điểm chung nào?"></label>
            <div class="inline-actions">
              ${action("Điểm chung", "suggest-question", "", "small", "Các phản ánh có điểm chung nào?")}
              ${action("Cần bổ sung", "suggest-question", "", "small", "Hồ sơ còn thiếu thông tin gì?")}
              <button class="button primary small" type="submit">Hỏi</button>
            </div>
            <p class="form-error" role="alert" hidden></p>
          </form>
          <div id="case-answer" class="case-answer" aria-live="polite" hidden></div>
        </div>
      </section>
    </div>
    <div class="case-detail-grid">
      <section class="panel">
        ${panelHead("Phản ánh trong hồ sơ", "inbox")}
        <div class="panel-body">${item.reports.map((report) =>
          `<a href="#reports/${esc(report.id)}" class="member"><span class="entity-icon report">${icon("file")}</span>
            <span class="grow"><strong>${esc(subject(report))}</strong><small>${esc(ref(report))} · ${esc(sourceLabel(report.source))}</small></span>
            ${badge(report.priority, priorities)}</a>`).join("")}
        </div>
      </section>
      <details class="panel case-audit">
        <summary>${icon("clock")}Nhật ký xử lý</summary>
        <div class="panel-body"><ol class="timeline">${[...item.audit].reverse().slice(0, 7).map((event) => `<li>
          ${esc(auditLabels[event.action] || event.action)}<small>${esc(date(event.created_at))}
            · ${event.actor === "demo_seed" ? "Dữ liệu mẫu" : event.actor === "customer" ? "Khách hàng" : "Đội ngũ MoMo"}</small>
          </li>`).join("")}</ol></div>
      </details>
    </div>`;
}

export function dialogView(title, body, titleId = "dialog-title") {
  return `<div class="panel-head"><h2 id="${titleId}">${esc(title)}</h2>${iconAction("Đóng", "close-dialog", "cross")}</div>
    <div class="panel-body">${body}</div>`;
}

export function formActions(label) {
  return `<p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">${action("Đóng", "close-dialog", "")}<button class="button accent" type="submit">${label}</button></div>`;
}
