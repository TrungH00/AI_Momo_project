import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Table, TableHeaderCell } from '../../components/Table';
import { reportRoutes } from '../navigation/destinations';
import { casePath, destinationWith, jsonRequest, reportPath, useApiResource, useFraudBridgeApi } from './api';
import { HubSubpage } from './HubSubpage';
import { CitationCard, entityLabel, EvidenceButton, Pager, PriorityBadge } from './InvestigationControls';
import {
  caseOutcomes, entityKinds, formatTime, reportLabel, sources, type CaseAnswer, type CaseComparison,
  type CaseDetail, type CasePage, type CaseSummary, type ReportSummary,
} from './models';
import { ApiMessage, ReportPicker, ReportSelect, StatusBadge } from './ReportControls';

type CaseWorkspaceProps = { reportId: string | null; relatedId: string | null; caseId: string | null };
const pageSize = 15;

export function CaseWorkspace({ reportId, relatedId, caseId }: CaseWorkspaceProps) {
  return (
    <HubSubpage title="Case Workspace" current={reportRoutes.case}>
      {caseId ? <CaseView key={caseId} caseId={caseId} />
        : reportId ? <CreateCase key={[reportId, relatedId].join(':')} reportId={reportId} relatedId={relatedId} />
          : <CasesList />}
    </HubSubpage>
  );
}

async function loadCaseCatalog(
  request: ReturnType<typeof useFraudBridgeApi>['request'], path: string, signal: AbortSignal,
): Promise<CaseSummary[]> {
  const cases = new Map<string, CaseSummary>();
  const limit = 100;
  const separator = path.includes('?') ? '&' : '?';
  for (let offset = 0; !signal.aborted; offset += limit) {
    const page = await request<CasePage>(`${path}${separator}limit=${limit}&offset=${offset}`, { signal });
    for (const item of page.items) cases.set(item.id, item);
    if (page.items.length < limit) break;
  }
  return [...cases.values()];
}

function CasesList() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CaseSummary['status'] | ''>('');
  const [sort, setSort] = useState('newest');
  const [offset, setOffset] = useState(0);
  const { refresh } = useFraudBridgeApi();
  const catalog = useApiResource('/api/cases', 0, loadCaseCatalog);
  const filtered = useApiResource(status ? `/api/cases?status=${status}` : null, 0, loadCaseCatalog);
  const { data, error, loading } = status ? filtered : catalog;
  const query = search.trim().toLowerCase();
  const open = catalog.data?.filter((item) => item.status === 'open').length;
  const matches = (data ?? []).filter((item) => [item.id, item.title, item.resolution]
    .some((value) => value?.toLowerCase().includes(query)));
  matches.sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title)
    : sort === 'oldest' ? a.created_at.localeCompare(b.created_at)
      : b.created_at.localeCompare(a.created_at));
  const currentOffset = Math.min(offset, Math.max(0, Math.floor((matches.length - 1) / pageSize) * pageSize));

  return (
    <>
      {catalog.data && (
        <div className="investigation-metrics" aria-label="Case overview">
          <div><span>Total cases</span><strong>{catalog.data.length}</strong></div>
          <div><span>Open</span><strong>{open}</strong></div>
          <div><span>Closed</span><strong>{catalog.data.length - (open ?? 0)}</strong></div>
        </div>
      )}
      <section className="investigation-panel" aria-labelledby="cases-heading" aria-busy={loading}>
        <div className="investigation-panel__header">
          <h2 id="cases-heading">Investigation cases</h2>
          <Button onClick={refresh} disabled={loading}>Refresh</Button>
        </div>
        <div className="workspace-fields investigation-fields">
          <label>Search cases
            <input type="search" placeholder="Case ID, title, or resolution" value={search} onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }} />
          </label>
          <label>Status
            <select value={status} onChange={(event) => {
              setStatus(event.target.value as CaseSummary['status'] | '');
              setOffset(0);
            }}>
              <option value="">All statuses</option><option value="open">Open</option><option value="closed">Closed</option>
            </select>
          </label>
          <label>Sort by
            <select value={sort} onChange={(event) => { setSort(event.target.value); setOffset(0); }}>
              <option value="newest">Newest opened</option><option value="oldest">Oldest opened</option><option value="title">Title</option>
            </select>
          </label>
        </div>
        {error && <ApiMessage error={error} onRetry={refresh} />}
        {loading && !data && <p role="status">Loading cases…</p>}
        {data && !matches.length && <p className="investigation-empty">{catalog.data?.length || status
          ? 'No cases match these filters.' : 'No investigation cases yet.'}</p>}
        {!!matches.length && (
          <Table aria-label="Investigation cases" scrollLabel="Scrollable investigation cases">
            <thead><tr>{['Case ID', 'Title', 'Status', 'Opened', 'Closed'].map((title) =>
              <TableHeaderCell key={title}>{title}</TableHeaderCell>)}</tr></thead>
            <tbody>{matches.slice(currentOffset, currentOffset + pageSize).map((item) => (
              <tr key={item.id}>
                <td><code data-tooltip={item.id}>{item.id.slice(0, 12)}</code></td>
                <th scope="row"><a href={destinationWith(reportRoutes.case, 'case', item.id)}>{item.title}</a></th>
                <td><Badge>{item.status === 'open' ? 'Open' : 'Closed'}</Badge></td>
                <td><time dateTime={item.created_at}>{formatTime(item.created_at)}</time></td>
                <td>{item.closed_at ? <time dateTime={item.closed_at}>{formatTime(item.closed_at)}</time> : '—'}</td>
              </tr>
            ))}</tbody>
          </Table>
        )}
        <Pager offset={currentOffset} total={matches.length} limit={pageSize} loading={loading} onPage={setOffset} />
      </section>
      <section className="investigation-panel" aria-label="Start from a report">
        <div className="investigation-panel__header"><h2>Start from a report</h2></div>
        <ReportPicker href={reportRoutes.case} reportId={null} />
      </section>
    </>
  );
}

function CreateCase({ reportId, relatedId }: { reportId: string; relatedId: string | null }) {
  const { request, refresh } = useFraudBridgeApi();
  const relatedReportId = relatedId === reportId ? null : relatedId;
  const primary = useApiResource<ReportSummary>(reportPath(reportId));
  const related = useApiResource<ReportSummary>(relatedReportId ? reportPath(relatedReportId) : null);
  const report = primary.data;
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  const reports = [report, related.data].filter((item): item is ReportSummary => Boolean(item));
  const error = primary.error ?? related.error;
  const loading = primary.loading || related.loading;
  const existing = reports.find((item) => item.case_id)?.case_id;

  async function createCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title') ?? '').trim();
    if (!title) return;
    setSubmitting(true);
    setActionError(undefined);
    try {
      const item = await request<CaseDetail>('/api/cases', jsonRequest('POST', {
        title, report_ids: reports.map(({ id }) => id),
      }));
      refresh();
      window.location.hash = destinationWith(reportRoutes.case, 'case', item.id);
    } catch (failure) {
      setActionError(failure as Error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <a className="investigation-back" href={reportRoutes.case}>All cases</a>
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Create case</h2></div>
        {error && <ApiMessage error={error} onRetry={refresh} />}
        {actionError && <ApiMessage error={actionError} />}
        {loading && <p role="status">Loading source reports…</p>}
        {!loading && !error && report && (
          <>
            <div className="workspace-links">{reports.map((item) =>
              <a key={item.id} href={destinationWith(reportRoutes.inbox, 'report', item.id)}>{reportLabel(item)}</a>)}</div>
            {existing ? <p><a href={destinationWith(reportRoutes.case, 'case', existing)}>Open existing case</a></p>
              : reports.some((item) => item.status === 'resolved') ? <p>Resolved reports are read-only.</p>
                : <form className="workspace-form" onSubmit={createCase}>
                  <label>Case title<input name="title" required maxLength={160} /></label>
                  <Button type="submit" disabled={submitting} variant="primary">Create case</Button>
                </form>}
          </>
        )}
      </section>
    </>
  );
}

const detailTabs = { Evidence: 'Bằng chứng', Reports: 'Phản ánh', Timeline: 'Lịch sử' } as const;

function CaseView({ caseId }: { caseId: string }) {
  const { request, download, refresh } = useFraudBridgeApi();
  const { data: item, error, loading } = useApiResource<CaseDetail>(casePath(caseId));
  const comparison = useApiResource<CaseComparison>(item ? casePath(caseId, '/comparison') : null);
  const [activeTab, setActiveTab] = useState<keyof typeof detailTabs>('Evidence');
  const [showClose, setShowClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  async function exportCase() {
    setBusy(true);
    setActionError(undefined);
    try {
      await download(casePath(caseId, '/export'), `fraudbridge-${caseId}.xlsx`);
    } catch (failure) {
      setActionError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  async function update(suffix: '/reports' | '/close', method: 'PUT' | 'POST', payload: object) {
    setBusy(true);
    setActionError(undefined);
    try {
      await request<CaseDetail>(casePath(caseId, suffix), jsonRequest(method, payload));
      if (suffix === '/close') setShowClose(false);
      refresh();
    } catch (failure) {
      setActionError(failure as Error);
      throw failure;
    } finally {
      setBusy(false);
    }
  }

  const priority = item?.reports.reduce<ReportSummary['priority'] | undefined>((highest, report) =>
    !highest || report.priority < highest ? report.priority : highest, undefined);

  return (
    <>
      <a className="investigation-back" href={reportRoutes.case}>Danh sách hồ sơ</a>
      {error && <ApiMessage error={error} onRetry={refresh} />}
      {loading && !item && <p role="status">Đang tải hồ sơ…</p>}
      {item && (
        <>
          <section className="investigation-panel investigation-context">
            <div className="investigation-panel__header">
              <div><code>{item.id}</code><h2>{item.title}</h2></div>
              <div className="workspace-links">
                <Button disabled={busy} onClick={() => void exportCase()}>Xuất Excel</Button>
                {item.status === 'open' && <Button variant="primary" aria-expanded={showClose} onClick={() => setShowClose((value) => !value)}>
                  {showClose ? 'Ẩn phần chốt' : 'Chốt hồ sơ'}
                </Button>}
              </div>
            </div>
            <div className="workspace-links">
              <Badge>{item.status === 'open' ? 'Đang xử lý' : 'Đã xử lý'}</Badge>
              {priority && <PriorityBadge priority={priority} />}
              <span>{item.reports.length} phản ánh</span>
              {item.closed_at && <span>Chốt lúc <time dateTime={item.closed_at}>{formatTime(item.closed_at)}</time></span>}
            </div>
            {item.outcome && <p><strong>{caseOutcomes[item.outcome]}</strong></p>}
            {item.resolution && <p className="report-narrative">{item.resolution}</p>}
          </section>
          {actionError && <ApiMessage error={actionError} />}
          {showClose && item.status === 'open' && <CloseCase busy={busy || loading} groups={comparison.data?.groups ?? []}
            onClose={(payload) => update('/close', 'POST', payload)} />}
          <div className="investigation-toolbar" role="group" aria-label="Nội dung hồ sơ">
            {(Object.keys(detailTabs) as (keyof typeof detailTabs)[]).map((tab) => (
              <Button key={tab} variant="ghost" aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}>{detailTabs[tab]}</Button>
            ))}
          </div>
          {activeTab === 'Reports' && <>
            <CaseReports item={item} />
            {item.status === 'open' && <details className="investigation-disclosure">
              <summary>Thêm phản ánh vào hồ sơ</summary>
              <AddReport busy={busy || loading} onAdd={(id) => update('/reports', 'PUT', { report_ids: [id] })} />
            </details>}
          </>}
          {activeTab === 'Evidence' && <CaseEvidence item={item} comparison={comparison} />}
          {activeTab === 'Timeline' && (
            <section className="investigation-panel">
              <div className="investigation-panel__header"><h2>Investigation timeline</h2></div>
              {!item.audit.length && <p className="investigation-empty">No activity has been recorded.</p>}
              <ol className="workspace-records investigation-timeline">
                {[...item.audit].reverse().map((event) => (
                  <li key={event.id}>
                    <div><strong>{event.action.replaceAll('_', ' ')}</strong><p>{event.actor}</p>
                      {event.report_id && <a href={destinationWith(reportRoutes.inbox, 'report', event.report_id)}>Source report</a>}
                    </div>
                    <time dateTime={event.created_at}>{formatTime(event.created_at)}</time>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </>
  );
}

function CaseReports({ item }: { item: CaseDetail }) {
  return (
    <section className="investigation-panel">
      <div className="investigation-panel__header"><h2>Reports in this case</h2></div>
      <ul className="workspace-records">
        {item.reports.map((report) => (
          <li key={report.id}>
            <div>
              <a href={destinationWith(reportRoutes.inbox, 'report', report.id)}>{reportLabel(report)}</a>
              <p className="report-summary">{report.description}</p>
              <small>{sources[report.source]} · <time dateTime={report.created_at}>{formatTime(report.created_at)}</time></small>
              <div className="workspace-links investigation-inline">
                <a href={destinationWith(reportRoutes.analysis, 'report', report.id)}>Analysis</a>
                <a href={destinationWith(reportRoutes.link, 'report', report.id, { case: item.id })}>Relationships</a>
                {report.attachments.map((attachment, index) => (
                  <EvidenceButton key={attachment.id} reportId={report.id} attachmentId={attachment.id} label={`Evidence ${index + 1}`} />
                ))}
              </div>
            </div>
            <StatusBadge status={report.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CaseEvidence({ item, comparison }: { item: CaseDetail; comparison: ReturnType<typeof useApiResource<CaseComparison>> }) {
  const { refresh } = useFraudBridgeApi();
  const groups = comparison.data?.groups ?? [];
  const labels = { shared: 'Shared evidence', different: 'Separate evidence', review: 'Needs verification' };
  return (
    <div className="investigation-grid">
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Evidence comparison</h2></div>
        {comparison.error && <ApiMessage error={comparison.error} onRetry={refresh} />}
        {comparison.loading && !comparison.data && <p role="status">Loading evidence…</p>}
        {comparison.data && !groups.length && <p className="investigation-empty">No identifiers recorded in this case.</p>}
        {groups.map((group) => (
          <details className="investigation-disclosure" key={JSON.stringify([group.kind, group.role, group.issuer, group.value])}>
            <summary><strong>{group.value}</strong> · {entityLabel(group)} <Badge>{labels[group.state]}</Badge></summary>
            {group.sources.map((source) => <CitationCard source={source} key={source.entity_id ?? source.report_id} />)}
          </details>
        ))}
        {!!item.blacklist.length && (
          <>
            <h3>Recorded watchlist entries</h3>
            <ul className="workspace-records">{item.blacklist.map((entry) => (
              <li key={entry.entity_id}>{entityKinds[entry.kind]} · {entry.normalized_value} {entry.issuer}</li>
            ))}</ul>
          </>
        )}
      </section>
      <CaseQuestions caseId={item.id} />
    </div>
  );
}

function CaseQuestions({ caseId }: { caseId: string }) {
  const { request, revision } = useFraudBridgeApi();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<{ revision: number; data: CaseAnswer }>();
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (question.trim().length < 3) return;
    setBusy(true);
    setError(undefined);
    setAnswer(undefined);
    try {
      const data = await request<CaseAnswer>(casePath(caseId, '/ask'), jsonRequest('POST', { question: question.trim() }));
      setAnswer({ revision, data });
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="investigation-panel">
      <div className="investigation-panel__header"><h2>Ask this case</h2></div>
      <form className="workspace-form" onSubmit={ask}>
        <label>Question
          <input required minLength={3} maxLength={400} value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <div className="workspace-links">
          <Button variant="ghost" onClick={() => setQuestion('Các phản ánh có điểm chung nào?')}>Shared evidence</Button>
          <Button variant="ghost" onClick={() => setQuestion('Hồ sơ còn thiếu thông tin gì?')}>Missing information</Button>
        </div>
        <Button type="submit" disabled={busy} variant="primary">{busy ? 'Checking sources…' : 'Ask'}</Button>
      </form>
      {error && <ApiMessage error={error} />}
      {answer?.revision === revision && (
        <div aria-live="polite">
          <p>{answer.data.answer}</p>
          {answer.data.sources.map((source, index) => <CitationCard source={source} key={`${source.report_id}:${index}`} />)}
        </div>
      )}
    </section>
  );
}

function AddReport({ busy, onAdd }: { busy: boolean; onAdd: (id: string) => Promise<void> }) {
  const [reportId, setReportId] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reportId) return;
    try {
      await onAdd(reportId);
      setReportId('');
    } catch {
      // The parent displays the backend error.
    }
  }
  return (
    <section className="investigation-panel">
      <div className="investigation-panel__header"><h2>Add a report</h2></div>
      <form onSubmit={submit}>
        <ReportSelect value={reportId} onSelect={setReportId}
          eligible={(report) => !report.case_id && report.status !== 'resolved'} />
        <Button type="submit" disabled={!reportId || busy} variant="primary">Add to case</Button>
      </form>
    </section>
  );
}

export function CloseCase({ busy, groups, onClose, direct = false }: {
  busy: boolean; groups: CaseComparison['groups']; onClose: (payload: object) => Promise<void>; direct?: boolean;
}) {
  const [outcome, setOutcome] = useState('');
  const entries = new Map(groups.flatMap((group) =>
    group.role === 'suspect' && (group.kind !== 'bank_account' || group.issuer)
      ? group.sources.flatMap((source) => source.verified && source.entity_id
        ? [[source.entity_id, `${group.value} · ${source.report_ref ?? source.report_id.slice(0, 12)}`] as const] : [])
      : [],
  ));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const resolution = String(fields.get('resolution') ?? '').trim();
    if (!resolution) return;
    try {
      await onClose({
        outcome, resolution,
        blacklist_entity_ids: outcome === 'confirmed_fraud' ? fields.getAll('watchlist') : [],
      });
    } catch {
      // The parent displays the backend error.
    }
  }

  return (
    <section className="investigation-panel">
      <div className="investigation-panel__header"><h2>{direct ? 'Chốt phản ánh' : 'Chốt hồ sơ'}</h2></div>
      <form className="workspace-form" onSubmit={submit}>
        <label>Kết quả
          <select required value={outcome} onChange={(event) => setOutcome(event.target.value)}>
            <option value="" disabled>Chọn kết quả</option>
            {Object.entries(caseOutcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Kết luận<textarea name="resolution" required maxLength={2000} rows={3} /></label>
        {outcome === 'confirmed_fraud' && entries.size > 0 && (
          <fieldset className="investigation-options">
            <legend>Định danh cần theo dõi</legend>
            {[...entries].map(([id, label]) => (
              <label className="workspace-check" key={id}><input type="checkbox" name="watchlist" value={id} /> {label}</label>
            ))}
          </fieldset>
        )}
        <Button type="submit" disabled={busy} variant="primary">Xác nhận chốt</Button>
      </form>
    </section>
  );
}
