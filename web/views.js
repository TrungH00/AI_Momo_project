const icons = {
  inbox: '<path d="M4 5h16l2 11v3H2v-3z"/><path d="M2 15h6l2 2h4l2-2h6"/>',
  spark: '<path d="M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1z"/><path d="M19 3v4m-2-2h4"/>',
  links: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="m6.4 6.4 3.5 3.5m4.2 0 3.5-3.5m-3.5 7.7 3.5 3.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6m-6 4h6"/>',
  chart: '<path d="M3 3v17h18M7 15l4-5 4 2 5-6"/>',
  pie: '<path d="M11 3a9 9 0 1 0 10 10H11z"/><path d="M14 3v7h7a8 8 0 0 0-7-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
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
  fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5"/>',
};

export const pages = {
  reports: ["Report Hub", "inbox"],
  analysis: ["AI Analysis", "spark"],
  links: ["Link Intelligence", "links"],
  cases: ["Case Workspace", "folder"],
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
};
const chars = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const dateTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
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
  const counts = data.statuses;
  const tabs = [["", "Tất cả", Object.values(counts).reduce((sum, n) => sum + n, 0)],
    ...Object.entries(statuses).map(([status, [label]]) => [status, label, counts[status] || 0])];
  return tabs.map(([value, label, count]) => `<button type="button" class="tab" data-action="status" data-id="${value}"
    aria-pressed="${value === active}">${label}<span class="pill-count numbers">${count}</span></button>`).join("");
}

function reportTable(items) {
  return `<div class="table-scroll"><table class="table queue-table" aria-label="Phản ánh trong hàng chờ">
    <colgroup><col><col class="queue-origin"><col class="queue-priority"><col class="queue-state"><col class="queue-action"></colgroup>
    <thead><tr><th scope="col">Phản ánh</th><th scope="col" class="record-origin">Tiếp nhận</th>
    <th scope="col">Ưu tiên</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead><tbody>
    ${items.map((report) => {
      const [status, tone] = statuses[report.status];
      return `<tr>
        <td><a href="#analysis/${esc(report.id)}" class="subject list-entry">${esc(subject(report))}</a>
          <div class="report-meta"><span>${esc(ref(report))}</span>
          ${report.attachments.length ? `${icon("paperclip")}${report.attachments.length}` : ""}
          ${report.possible_duplicate ? '<span>· Có thể trùng</span>' : ""}</div></td>
        <td class="record-origin"><span>${esc(sourceLabel(report.source))}</span>
          <time class="record-date numbers" datetime="${esc(report.created_at)}">${esc(date(report.created_at))}</time></td>
        <td>${badge(report.priority, priorities)}</td>
        <td><span class="queue-status ${tone}">${status}</span></td>
        <td>${link("Phân tích", `#analysis/${report.id}`, "", "small queue-open")}</td></tr>`;
    }).join("")}
    </tbody></table></div>`;
}

function reportCards(items) {
  return `<div class="report-cards">${items.map((report, index) => `<article class="report-card" style="animation-delay:${index * 29}ms">
    <div class="card-row"><span class="micro muted">${esc(ref(report))}</span>${badge(report.priority, priorities)}</div>
    <a href="#analysis/${esc(report.id)}" class="card-title list-entry">${esc(subject(report))}</a>
    <p class="micro muted">${esc(sourceLabel(report.source))} · ${esc(date(report.created_at))}
      ${report.attachments.length ? ` · ${report.attachments.length} ảnh` : ""}</p>
    <div class="card-row">${badge(report.status)}${link("Phân tích", `#analysis/${report.id}`, "", "small")}</div>
    </article>`).join("")}</div>`;
}

export function reportList(data, view) {
  if (!data.items.length) return empty("Không tìm thấy phản ánh", "Thử đổi bộ lọc hoặc tìm theo một từ khác.");
  const page = Math.floor(data.offset / data.limit) + 1;
  return `${view === "cards" ? reportCards(data.items) : reportTable(data.items)}
    <div class="pagination"><span>${data.offset + 1}–${data.offset + data.items.length} / ${data.total} phản ánh</span>
      <div class="pager">
        ${iconAction("Trang trước", "previous", "left", data.offset === 0 ? "disabled" : "")}
        <span class="current numbers">${page} / ${Math.ceil(data.total / data.limit)}</span>
        ${iconAction("Trang sau", "next", "right", data.offset + data.limit >= data.total ? "disabled" : "")}
      </div>
    </div>`;
}

export function hubView(overview, listing, state) {
  return `<section class="panel inbox-panel">
      <div class="panel-head queue-head">
        <h2>${icon("inbox")}Hàng chờ phản ánh</h2>
        <div class="tool-group queue-controls" role="group" aria-label="Công cụ hàng chờ">
          <label class="search">${icon("search")}<input id="report-search" type="search" maxlength="160" value="${esc(state.q)}"
            placeholder="Tìm phản ánh" aria-label="Tìm phản ánh"></label>
          ${iconAction("Bộ lọc", "filters", "filter", `aria-controls="filters" aria-expanded="${state.filters}"`)}
          ${iconAction("Cập nhật", "refresh", "refresh")}
          <div class="view-toggle" role="group" aria-label="Kiểu xem">
            ${iconAction("Dạng bảng", "table", "list", `aria-pressed="${state.view === "table"}"`)}
            ${iconAction("Dạng thẻ", "cards", "grid", `aria-pressed="${state.view === "cards"}"`)}
          </div>
        </div>
      </div>
      <div class="tabs queue-tabs" id="status-tabs" role="group" aria-label="Trạng thái phản ánh">${statusTabs(overview, state.status)}</div>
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
        ${action("Bỏ lọc", "clear-filters", "", "small ghost")}
      </div>
      <div id="report-list" aria-busy="false">${reportList(listing, state.view)}</div>
    </section>
    <details class="panel metrics-panel" id="metrics-panel" ${state.metricsOpen ? "open" : ""}>
      <summary><span class="metrics-label">${icon("chart")}Thống kê tiếp nhận</span>
        <span class="metrics-end"><span id="metrics-caption" class="muted numbers">${overviewCaption(overview, state.days)}</span>
          ${icon("right")}</span></summary>
      <div class="overview" id="overview">${overviewView(overview, state.days)}</div>
    </details>`;
}

function reportContext(report, extra) {
  return `<div class="panel context-bar">
    <div><div class="context-meta"><span class="badge neutral">${esc(ref(report))}</span>${badge(report.status)}
      <span class="source">${esc(sourceLabel(report.source))} · ${esc(date(report.created_at))}</span></div>
      <h2>${esc(subject(report))}</h2></div><div class="panel-actions">${extra}</div>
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

export function analysisView(report, highlighting) {
  const actions = [
    report.status === "received" ? action("Bắt đầu xử lý", "triage", "check") : "",
    report.status !== "resolved" ? action("Yêu cầu ảnh", "request-evidence", "paperclip") : "",
    link("Xem liên kết", `#links/${report.id}`, "links", "primary"),
  ].join("");
  const highlight = `<label class="switch"><input id="highlight" type="checkbox" ${highlighting ? "checked" : ""}>Tô dấu</label>`;
  const list = report.entities.map((item) => entityButton(item)).join("");
  const attachments = report.attachments.map((item, index) => action(`Ảnh ${index + 1}`, "open-image", "paperclip", "small attachment", item.id)).join("");
  const extract = report.status === "resolved" ? "" : action("Trích xuất thử", "extract", "spark", "accent");
  return `${link("Report Hub", "#reports", "left", "small ghost back")}
    ${reportContext(report, actions)}
    <div class="analysis-grid">
      <section class="panel analysis-card">
        ${panelHead("Phản ánh gốc", "file", highlight)}
        <div class="panel-body">
          <div class="report-text" id="report-text">${reportText(report, highlighting)}</div>
          <div class="metadata"><span class="badge neutral">${esc(report.transaction_ref || "Chưa có mã giao dịch")}</span>
            ${report.amount_vnd == null ? "" : `<strong class="numbers">${esc(money(report.amount_vnd))}</strong>`}
            ${attachments}</div>
          ${report.evidence_request ? `<div class="detail-message"><strong>Đang chờ ảnh bổ sung.</strong> ${esc(report.evidence_request)}</div>` : ""}
        </div>
      </section>
      <section class="panel analysis-card">
        ${panelHead("Định danh từ phản ánh", "spark", `<span class="badge neutral">${report.entities.length}</span>`)}
        <div class="panel-body">
          ${list ? `<div class="entity-list">${list}</div><p class="detail-message" id="entity-quote">
            Chọn một định danh để mở đoạn nguồn hoặc ảnh.</p>` : `${empty("Chưa có định danh", "Bản demo có thể tìm số điện thoại, số tài khoản và đường dẫn trong lời kể.", "spark")}
            ${extract ? `<div class="inline-actions">${extract}<span class="micro muted">Theo quy tắc</span></div>` : ""}`}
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

function graphPlot(report, graph, selection, zoom) {
  const entities = graph.nodes.filter((node) => node.type === "entity").slice(0, 5);
  const others = graph.nodes.filter((node) => node.type === "report" && node.id !== report.id).slice(0, 5);
  const locations = new Map([[report.id, [50, 49]]]);
  for (const [nodes, y] of [[entities, 17], [others, 79]]) {
    nodes.forEach((node, index) => locations.set(node.id, [nodes.length === 1 ? 50 : 15 + index * 70 / (nodes.length - 1), y]));
  }
  const lines = graph.edges.map((edge) => {
    const from = locations.get(edge.source), to = locations.get(edge.target);
    const tone = edge.type === "unconfirmed_similarity" ? "similar" : "";
    return from && to ? `<line class="${tone}${edge.link_ids.includes(selection) ? " active" : ""}" data-links="${esc(edge.link_ids.join(" "))}"
      x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}"/>` : "";
  }).join("");
  return `<div class="graph-shell" aria-label="Đồ thị quan hệ" id="graph-shell">
      <div class="graph-plot" id="graph-plot" style="--zoom:${zoom}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${graph.nodes.filter((node) => locations.has(node.id)).map((node, index) => {
        const [x, y] = locations.get(node.id);
        const type = node.type === "report" ? "report" : node.kind;
        const label = node.type === "report" ? ref(node) : node.kind === "url" ? node.value.split("/")[2] || node.value : node.value;
        const linkId = graph.edges.find((edge) => edge.source === node.id || edge.target === node.id)?.link_ids?.[0];
        return `<button type="button" class="graph-node ${esc(type)}${node.id === report.id ? " center" : ""}" title="${esc(label)}"
          style="left:${x}%;top:${y}%;animation-delay:${index * 45}ms" aria-label="${esc(label)}"
          aria-pressed="${Boolean(linkId && linkId === selection)}" data-action="${node.id === report.id ? "graph-reset" : "connection"}"
          data-id="${esc(linkId || "")}">${icon(type === "report" ? "file" : type)}<span>${esc(label)}</span></button>`;
      }).join("")}
      </div>
    </div>
    <div class="graph-legend"><span><i></i> Có bằng chứng</span><span><i class="dashed"></i> Cần xác minh</span>
      ${locations.size < graph.nodes.length ? `<span>${locations.size}/${graph.nodes.length} nút</span>` : ""}</div>`;
}

function connectionList(graph, report, selection) {
  return graph.links.map((pair) => {
    const related = pair.left_report_id === report.id ? pair.right_report_id : pair.left_report_id;
    const node = graph.nodes.find((item) => item.id === related);
    const exact = pair.link_type === "evidence_backed";
    return `<button type="button" class="link-item" aria-pressed="${selection === pair.id}" data-action="connection" data-id="${esc(pair.id)}">
      <span class="entity-icon ${esc(pair.evidence?.[0].kind || "report")}">${icon(pair.evidence?.[0].kind || "links")}</span>
      <span class="grow"><strong>${esc(ref(node))}</strong><small>${exact ? esc(pair.evidence[0].raw_value) : "Gợi ý tương đồng"}</small></span>
      <span class="badge ${exact ? "green" : "violet"}">${exact ? "Có bằng chứng" : "Cần xác minh"}</span></button>`;
  }).join("");
}

export function connectionDetails(report, graph, selection) {
  const pair = graph.links.find((item) => item.id === selection);
  if (!pair) return empty("Chưa có liên kết", "Đồ thị cập nhật khi có định danh khớp giữa các phản ánh.", "links");
  const exact = pair.link_type === "evidence_backed";
  const related = pair.left_report_id === report.id ? pair.right_report_id : pair.left_report_id;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const reason = exact ? `Cùng ${kinds[pair.evidence[0].kind].toLocaleLowerCase("vi")} trong hai nguồn độc lập.` : pair.reason;
  return `<div><span class="badge ${exact ? "green" : "violet"}">${exact ? "Có bằng chứng" : "Cần xác minh"}</span></div>
    <p class="section-note">${esc(reason)}</p>
    ${exact ? `<div>${pair.evidence.map((item) => `<a class="evidence-label" href="#analysis/${esc(item.report_id)}">${esc(ref(nodes.get(item.report_id)))}</a>
      <blockquote class="evidence-quote">${esc(item.quote)}</blockquote>`).join("")}</div>` : ""}
    <div class="inline-actions">
      ${link("Mở phản ánh", `#analysis/${related}`, "file", "small")}
      ${report.case_id ? link("Mở hồ sơ", `#cases/${report.case_id}`, "folder", "small primary") :
        exact && report.status !== "resolved" ? action("Tạo hồ sơ", "create-case", "plus", "small accent", related) : ""}
    </div>`;
}

export function linksView(report, graph, selection, zoom) {
  const graphActions = `<div class="tool-group">
    ${iconAction("Vừa khung", "graph-reset", "fit")}${iconAction("Thu nhỏ", "graph-out", "minus")}
    ${iconAction("Phóng to", "graph-in", "plus")}</div>`;
  return `${link("AI Analysis", `#analysis/${report.id}`, "left", "small ghost back")}
    ${reportContext(report, "")}
    <div class="links-grid">
      <section class="panel">
        ${panelHead("Đồ thị quan hệ", "links", graphActions)}${graphPlot(report, graph, selection, zoom)}
      </section>
      <section class="panel link-details">${panelHead("Chi tiết liên kết", "file")}
        <div class="panel-body" id="connection-details">${connectionDetails(report, graph, selection)}</div>
      </section>
    </div>
    ${graph.links.length ? `<section class="panel">${panelHead("Liên kết từ phản ánh này", "list",
      `<span class="badge neutral numbers">${graph.links.length}</span>`)}
      <div class="related-list">${connectionList(graph, report, selection)}</div></section>` : ""}`;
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

export function caseDetail(item) {
  return `${link("Tất cả hồ sơ", "#cases", "left", "small ghost back")}
    <div class="panel context-bar">
      <div><div class="context-meta"><span class="badge neutral">${caseRef(item)}</span>${badge(item.status, caseStatuses)}
        <span class="source">${esc(date(item.created_at))}</span></div><h2>${esc(item.title)}</h2></div>
      <div class="panel-actions">${action("Xuất Excel", "export", "download")}
        ${item.status === "open" ? action("Chốt hồ sơ", "close-case", "check", "primary") : ""}</div>
    </div>
    <div class="case-detail-grid">
      <section class="panel">
        ${panelHead("Phản ánh trong hồ sơ", "inbox", `<span class="badge neutral numbers">${item.reports.length}</span>`)}
        <div class="panel-body">${item.reports.map((report) =>
          `<a href="#analysis/${esc(report.id)}" class="member"><span class="entity-icon report">${icon("file")}</span>
            <span class="grow"><strong>${esc(subject(report))}</strong><small>${esc(ref(report))} · ${esc(sourceLabel(report.source))}</small></span>
            ${badge(report.priority, priorities)}</a>`).join("")}
          ${item.resolution ? `<div class="detail-message"><strong>${esc(outcomes[item.outcome])}</strong><br>${esc(item.resolution)}</div>` : ""}
        </div>
      </section>
      <section class="panel">${panelHead("Nhật ký xử lý", "clock")}
        <div class="panel-body"><ol class="timeline">${[...item.audit].reverse().slice(0, 7).map((event) => `<li>
          ${esc(auditLabels[event.action] || event.action)}<small>${esc(date(event.created_at))}
            · ${event.actor === "demo_seed" ? "Dữ liệu mẫu" : event.actor === "customer" ? "Khách hàng" : "Đội ngũ MoMo"}</small>
          </li>`).join("")}</ol></div>
      </section>
    </div>`;
}

export function dialogView(title, body) {
  return `<div class="panel-head"><h2 id="dialog-title">${esc(title)}</h2>${iconAction("Đóng", "close-dialog", "cross")}</div>
    <div class="panel-body">${body}</div>`;
}

export function formActions(label) {
  return `<p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">${action("Đóng", "close-dialog", "")}<button class="button accent" type="submit">${label}</button></div>`;
}
