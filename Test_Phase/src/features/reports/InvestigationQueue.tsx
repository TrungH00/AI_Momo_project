import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Table, TableHeaderCell } from '../../components/Table';
import { reportRoutes } from '../navigation/destinations';
import { destinationWith, jsonRequest, useApiResource, useFraudBridgeApi, workQueuePath } from './api';
import { Pager } from './InvestigationControls';
import { ApiMessage, useDebouncedSearch } from './ReportControls';
import { entityKinds, reportLabel, sources, type CaseDetail, type Priority, type WorkItem, type WorkQueuePage, type WorkScope } from './models';

const labels = { linked: 'Cùng bằng chứng', duplicate: 'Bản gửi lại', single: 'Phản ánh riêng' };

type QueueMode = 'hub' | 'analysis' | 'link';
const scopes = {
  focus: 'Cần rà trước', priority: 'Ưu tiên 01–02', linked: 'Có bằng chứng chung',
  duplicates: 'Trùng hoặc gửi lại', all: 'Tất cả mục',
} satisfies Record<WorkScope, string>;

export function InvestigationQueue({ mode, onOpenReport }: { mode: QueueMode; onOpenReport?: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [offset, setOffset] = useState(0);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [scope, setScope] = useState<WorkScope>(mode === 'hub' ? 'focus' : 'all');
  const [poll, setPoll] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { refresh } = useFraudBridgeApi();
  const q = useDebouncedSearch(query);
  const { data, error, loading } = useApiResource<WorkQueuePage>(
    workQueuePath({ q, priority: priority || undefined, offset, reviewOnly, scope }), poll,
  );
  const pending = data?.pending_analysis;

  useEffect(() => {
    if (!pending || loading || error) return;
    const timer = window.setTimeout(() => setPoll((value) => value + 1), 2500);
    return () => window.clearTimeout(timer);
  }, [pending, loading, error]);
  useEffect(() => {
    if (data && !loading && offset > 0 && offset >= data.total) {
      setOffset(Math.max(0, Math.floor((data.total - 1) / data.limit) * data.limit));
    }
  }, [data, loading, offset]);

  return (
    <section className="investigation-panel" aria-labelledby="queue-heading" aria-busy={loading}>
      <div className="investigation-panel__header">
        <h2 id="queue-heading">{mode === 'hub' ? 'Hàng chờ rà soát' : mode === 'analysis' ? 'Chọn phản ánh để phân tích' : 'Chọn mục để đối chiếu'}</h2>
        {data && <span className="investigation-muted">{data.summary.reports} phản ánh · {data.summary.items} mục rà soát</span>}
      </div>
      <div className="workspace-links" role="group" aria-label="Lọc mục rà soát">
        {Object.entries(scopes).map(([key, title]) => {
          const value = key as WorkScope;
          const count = data?.summary[value === 'all' ? 'items' : value];
          return <Button key={key} variant={scope === value ? 'primary' : 'secondary'} aria-pressed={scope === value}
            onClick={() => { setScope(value); setOffset(0); setExpanded(null); }}>
            {title}{count === undefined ? '' : ` · ${count.toLocaleString('vi-VN')}`}
          </Button>;
        })}
      </div>
      <details className="investigation-disclosure queue-filters">
        <summary>Tìm và lọc{(priority || query || reviewOnly) ? ' · Đang lọc' : ''}</summary>
        <div className="workspace-fields investigation-fields">
        <label>Tìm trong hàng chờ
          <input type="search" maxLength={160} value={query} onChange={(event) => {
            setQuery(event.target.value);
            if (event.target.value.trim()) setScope('all');
            setOffset(0);
          }} placeholder="Mã phản ánh hoặc từ khóa" />
        </label>
        <label>Mức ưu tiên
          <select value={priority} onChange={(event) => {
            setPriority(event.target.value as Priority | '');
            setOffset(0);
          }}>
            <option value="">Tất cả</option><option value="01">01 · Cao</option>
            <option value="02">02 · Vừa</option><option value="03">03 · Thấp</option>
          </select>
        </label>
        <label className="workspace-check investigation-check">
          <input type="checkbox" checked={reviewOnly} onChange={(event) => {
            setReviewOnly(event.target.checked);
            setOffset(0);
          }} /> Chỉ mục cần xác minh
        </label>
        </div>
      </details>
      {pending && <p className="investigation-muted" role="status">{data?.summary.pending} phản ánh đang chờ phân tích.</p>}
      {error && <ApiMessage error={error} onRetry={refresh} />}
      {loading && !data && <p role="status">Đang tải hàng chờ…</p>}
      {data && !data.items.length && <p className="investigation-empty">Không có mục nào trong chế độ xem này.</p>}
      {!!data?.items.length && (
        <Table aria-label="Hàng chờ rà soát" scrollLabel="Cuộn hàng chờ rà soát">
          <thead><tr>{['Phản ánh hoặc dấu hiệu chung', 'Phân loại', 'Ưu tiên', 'Thao tác'].map((title) =>
            <TableHeaderCell key={title}>{title}</TableHeaderCell>)}</tr></thead>
          <tbody>{data.items.map((item) => <QueueRow key={item.id} item={item} mode={mode} onOpenReport={onOpenReport}
            expanded={expanded === item.id} onToggle={() => setExpanded(expanded === item.id ? null : item.id)} />)}</tbody>
        </Table>
      )}
      {data && <Pager offset={data.offset} limit={data.limit} total={data.total} loading={loading}
        onPage={(page) => { setOffset(page); setExpanded(null); }} />}
    </section>
  );
}

function QueueRow({ item, mode, expanded, onToggle, onOpenReport }: {
  item: WorkItem; mode: QueueMode; expanded: boolean; onToggle: () => void; onOpenReport?: (id: string) => void;
}) {
  const first = item.members[0]?.report;
  const href = mode === 'hub' ? reportRoutes.inbox : mode === 'analysis' ? reportRoutes.analysis : reportRoutes.link;
  const title = first?.title ?? item.indicator?.value ?? 'Phản ánh';
  const group = item.kind !== 'single';
  const detailId = `queue-detail-${item.id}`;
  return (
    <Fragment>
    <tr data-selected={expanded}>
      <th scope="row">
        {title}
        {item.indicator && <small className="investigation-muted queue-indicator">{item.indicator.issuer && `${item.indicator.issuer} · `}{item.indicator.value}</small>}
        {!group && first && <small className="investigation-muted">{reportLabel(first)} · {sources[first.source]}</small>}
      </th>
      <td>{group ? labels[item.kind] : item.needs_review ? 'Cần xác minh' : item.possible_duplicate ? 'Có thể trùng' : labels.single}</td>
      <td><span className={`queue-priority queue-priority--${item.priority}`}>{item.priority}</span></td>
      <td>
        {group ? <Button variant="secondary" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined} onClick={onToggle}>
          {expanded ? 'Thu gọn' : 'Xem cụm'} · {item.report_count}
        </Button> : first && <QueueReportLink report={first} href={href} onOpenReport={onOpenReport} label="Mở phản ánh" />}
      </td>
    </tr>
    {expanded && group && <tr className="queue-detail" id={detailId}><td colSpan={4}>
      <ul className="queue-sources">{item.members.map(({ report, copies, evidence }) => {
        const source = copies.find((copy) => copy.id === evidence?.report_id) ?? report;
        return <li key={report.id}>
          <QueueReportLink report={source} href={href} onOpenReport={onOpenReport} label={`${reportLabel(source)} · ${sources[source.source]}`} />
          {evidence && <blockquote>{evidence.quote}</blockquote>}
          {!!copies.length && <div className="queue-copies">
            Bản gửi lại {copies.map((copy) => <QueueReportLink key={copy.id} report={copy} href={href}
              onOpenReport={onOpenReport} label={reportLabel(copy)} />)}
          </div>}
        </li>;
      })}</ul>
      <ApproveGroup item={item} />
    </td></tr>}
    </Fragment>
  );
}

function QueueReportLink({ report, href, label, onOpenReport }: {
  report: { id: string }; href: string; label: string; onOpenReport?: (id: string) => void;
}) {
  return onOpenReport
    ? <button className="queue-report-link" type="button" onClick={() => onOpenReport(report.id)}>{label}</button>
    : <a className="queue-report-link" href={destinationWith(href, 'report', report.id)}>{label}</a>;
}

function ApproveGroup({ item }: { item: WorkItem }) {
  const { request, refresh } = useFraudBridgeApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const defaultTitle = item.members[0]?.report.title || (item.indicator ? `Rà soát ${entityKinds[item.indicator.kind]}` : 'Bản chuyển tiếp cùng nguồn');
  async function split(reportId: string) {
    setBusy(true);
    setError(undefined);
    try {
      await request('/api/inbox/work-queue/split', jsonRequest('POST', { work_id: item.id, report_id: reportId }));
      refresh();
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const reportIds = data.getAll('reports').map(String);
    if (reportIds.length < (item.kind === 'linked' ? 2 : 1)) {
      setError(new Error('Chọn các phản ánh cần gom.'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const group = await request<CaseDetail>('/api/inbox/work-queue/case', jsonRequest('POST', {
        title: String(data.get('title') ?? '').trim() || defaultTitle, work_id: item.id, report_ids: reportIds,
      }));
      refresh();
      window.location.hash = destinationWith(reportRoutes.case, 'case', group.id);
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }
  return <form className="workspace-form queue-approve" onSubmit={(event) => void submit(event)}>
    {error && <ApiMessage error={error} onRetry={refresh} />}
    <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Đang cập nhật…' : 'Gom vào hồ sơ'}</Button>
    <details className="investigation-disclosure">
      <summary>Chỉnh trước khi gom</summary>
      <label>Tên hồ sơ<input name="title" maxLength={160} defaultValue={defaultTitle} /></label>
      {item.members.map(({ report }) => <div className="workspace-links" key={report.id}>
        <label className="workspace-check"><input type="checkbox" name="reports" value={report.id} defaultChecked /> {reportLabel(report)}</label>
        {item.kind === 'linked' && <Button variant="ghost" disabled={busy} onClick={() => void split(report.id)}>Tách khỏi cụm</Button>}
      </div>)}
    </details>
  </form>;
}
