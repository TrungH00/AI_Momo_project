import { useState } from 'react';
import { Table, TableHeaderCell } from '../../components/Table';
import { reportRoutes } from '../navigation/destinations';
import { destinationWith, useApiResource, useFraudBridgeApi, workQueuePath } from './api';
import { Pager, PriorityBadge } from './InvestigationControls';
import { ApiMessage, useDebouncedSearch } from './ReportControls';
import { entityKinds, reportLabel, type Priority, type WorkItem, type WorkQueuePage } from './models';

const labels = { linked: 'Shared evidence', duplicate: 'Grouped submissions', single: 'Single report' };

export function InvestigationQueue({ mode }: { mode: 'analysis' | 'link' }) {
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [offset, setOffset] = useState(0);
  const [reviewOnly, setReviewOnly] = useState(false);
  const { refresh } = useFraudBridgeApi();
  const q = useDebouncedSearch(query);
  const { data, error, loading } = useApiResource<WorkQueuePage>(
    workQueuePath({ q, priority: priority || undefined, offset, reviewOnly }),
  );

  return (
    <section className="investigation-panel" aria-labelledby="queue-heading" aria-busy={loading}>
      <div className="investigation-panel__header">
        <h2 id="queue-heading">{mode === 'analysis' ? 'Investigation queue' : 'Relationship candidates'}</h2>
        {data && <span className="investigation-muted">{data.total} queue items</span>}
      </div>
      <div className="workspace-fields investigation-fields">
        <label>Search queue
          <input type="search" maxLength={160} value={query} onChange={(event) => {
            setQuery(event.target.value);
            setOffset(0);
          }} placeholder="Report ID or keyword" />
        </label>
        <label>Priority
          <select value={priority} onChange={(event) => {
            setPriority(event.target.value as Priority | '');
            setOffset(0);
          }}>
            <option value="">All priorities</option><option value="01">High</option>
            <option value="02">Medium</option><option value="03">Low</option>
          </select>
        </label>
        <label className="workspace-check investigation-check">
          <input type="checkbox" checked={reviewOnly} onChange={(event) => {
            setReviewOnly(event.target.checked);
            setOffset(0);
          }} /> Similarity review only
        </label>
      </div>
      {data?.pending_analysis && <p className="investigation-muted" role="status">Background analysis is processing incoming reports.</p>}
      {error && <ApiMessage error={error} onRetry={refresh} />}
      {loading && !data && <p role="status">Loading the investigation queue…</p>}
      {data && !data.items.length && <p className="investigation-empty">No work items match these filters.</p>}
      {!!data?.items.length && (
        <Table aria-label="Investigation work queue" scrollLabel="Scrollable investigation queue">
          <thead><tr>{['Indicator or report', 'Type', 'Priority', 'Sources'].map((title) =>
            <TableHeaderCell key={title}>{title}</TableHeaderCell>)}</tr></thead>
          <tbody>{data.items.map((item) => <QueueRow key={item.id} item={item} mode={mode} />)}</tbody>
        </Table>
      )}
      {data && <Pager offset={data.offset} limit={data.limit} total={data.total} loading={loading} onPage={setOffset} />}
    </section>
  );
}

function QueueRow({ item, mode }: { item: WorkItem; mode: 'analysis' | 'link' }) {
  const first = item.members[0]?.report;
  const href = mode === 'analysis' ? reportRoutes.analysis : reportRoutes.link;
  const title = item.indicator?.value ?? first?.title ?? item.id;
  return (
    <tr>
      <th scope="row">
        {first ? <a href={destinationWith(href, 'report', item.members[0].evidence?.report_id ?? first.id)}>{title}</a> : title}
        {item.indicator && <small className="investigation-muted">{entityKinds[item.indicator.kind]} {item.indicator.issuer}</small>}
      </th>
      <td>{item.needs_review ? 'Similarity to review' : labels[item.kind]}</td>
      <td><PriorityBadge priority={item.priority} /></td>
      <td>
        <details className="investigation-disclosure">
          <summary>{item.report_count} {item.report_count === 1 ? 'report' : 'reports'}</summary>
          <ul className="investigation-source-list">{item.members.flatMap((member) =>
            [member.report, ...member.copies].map((report) => (
              <li key={report.id}>
                <a href={destinationWith(href, 'report', report.id)}>{reportLabel(report)}</a>
                {member.evidence?.report_id === report.id && <blockquote>{member.evidence.quote}</blockquote>}
              </li>
            )))}</ul>
        </details>
      </td>
    </tr>
  );
}
