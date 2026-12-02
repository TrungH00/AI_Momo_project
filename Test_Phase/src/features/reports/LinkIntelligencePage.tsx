import { useState } from 'react';
import { FileText, Fingerprint } from 'lucide-react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Table, TableHeaderCell } from '../../components/Table';
import { reportRoutes } from '../navigation/destinations';
import { casePath, destinationWith, jsonRequest, reportPath, useApiResource, useFraudBridgeApi } from './api';
import { HubSubpage } from './HubSubpage';
import { CitationCard, entityLabel } from './InvestigationControls';
import { InvestigationQueue } from './InvestigationQueue';
import { entityKinds, formatTime, reportLabel, sources, type CaseDetail, type Entity, type Relationship, type RelationshipGraph,
  type ReportDetail, type ReportNode } from './models';
import { ApiMessage, ReportPicker, StatusBadge } from './ReportControls';

type Connection = { relationship: Relationship; evidence: Entity[] };

function groupConnections(relationships: Relationship[]): Connection[] {
  const groups = new Map<string, Connection>();
  for (const relationship of relationships) {
    if (relationship.link_type === 'unconfirmed_similarity') {
      groups.set(relationship.id, { relationship, evidence: [] });
      continue;
    }
    const first = relationship.evidence[0];
    const key = JSON.stringify([relationship.left_report_id, relationship.right_report_id,
      first.kind, first.normalized_value, first.issuer]);
    const group = groups.get(key) ?? { relationship, evidence: [] };
    for (const source of relationship.evidence) {
      if (!group.evidence.some((entity) => entity.id === source.id)) group.evidence.push(source);
    }
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function LinkIntelligencePage({ reportId, caseId, peerId, linkType }: {
  reportId: string | null; caseId: string | null; peerId: string | null; linkType: string | null;
}) {
  const investigation = useApiResource<CaseDetail>(caseId ? casePath(caseId) : null);
  return (
    <HubSubpage title="Link Intelligence" current={reportRoutes.link}>
      {peerId && <a className="investigation-back" href={`${reportRoutes.analysis}?batch=1`}>Lượt phân tích</a>}
      <section className="investigation-panel">
        <div className="investigation-panel__header">
          <h2>Source report</h2>
          {caseId && <a href={destinationWith(reportRoutes.case, 'case', caseId)}>
            {investigation.data?.title ?? 'Open case'}
          </a>}
        </div>
        {investigation.error && <ApiMessage error={investigation.error} />}
        <ReportPicker href={reportRoutes.link} reportId={reportId} reports={investigation.data?.reports}
          context={caseId ? { case: caseId } : undefined} />
      </section>
      {reportId ? <ReportConnections key={`${reportId}:${peerId}:${linkType}`} reportId={reportId} peerId={peerId} linkType={linkType} />
        : <InvestigationQueue mode="link" />}
    </HubSubpage>
  );
}

function ReportConnections({ reportId, peerId, linkType }: { reportId: string; peerId: string | null; linkType: string | null }) {
  const { refresh, request } = useFraudBridgeApi();
  const report = useApiResource<ReportDetail>(reportPath(reportId));
  const graph = useApiResource<RelationshipGraph>(reportPath(reportId, '/graph'));
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [type, setType] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [notice, setNotice] = useState('');

  const nodes = new Map(graph.data?.nodes.flatMap((node) => node.type === 'report' ? [[node.id, node] as const] : []));
  const connections = groupConnections(graph.data?.links ?? []);
  const search = query.trim().toLowerCase();
  const relevant = connections.filter(({ relationship: link, evidence }) => {
    const relatedId = link.left_report_id === reportId ? link.right_report_id : link.left_report_id;
    const matchText = [link.reason, nodes.get(relatedId)?.source_ref, relatedId,
      ...evidence.flatMap((item) => [item.raw_value, item.normalized_value, item.issuer, item.quote])]
      .some((value) => value?.toLowerCase().includes(search));
    return matchText && (!type || link.link_type === type) && (!kind || evidence.some((item) => item.kind === kind));
  });
  const fromBatch = peerId ? relevant.find(({ relationship }) => relationship.link_type === linkType
    && [relationship.left_report_id, relationship.right_report_id].includes(peerId)) : undefined;
  const selected = relevant.find(({ relationship }) => relationship.id === selectedId) ?? fromBatch ??
    (peerId && !selectedId ? undefined : relevant[0]);

  async function findSimilar() {
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      const result = await request<RelationshipGraph>(reportPath(reportId, '/similarities'), jsonRequest('POST'));
      const count = result.links.filter((link) => link.link_type === 'unconfirmed_similarity').length;
      setNotice(count ? `${count} similarity suggestions available for review.` : 'No similarity suggestions were returned.');
      refresh();
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {report.error && <ApiMessage error={report.error} onRetry={refresh} />}
      {report.data && (
        <section className="investigation-panel investigation-context">
          <div className="investigation-panel__header">
            <div><code>{reportLabel(report.data)}</code><h2>Report relationships</h2></div>
            {report.data.status !== 'resolved' && (
              <Button disabled={busy || graph.loading} onClick={() => void findSimilar()}>
                {busy ? 'Finding similarities…' : 'Find similar reports'}
              </Button>
            )}
          </div>
          <div className="workspace-links">
            <StatusBadge status={report.data.status} />
            <a href={destinationWith(reportRoutes.inbox, 'report', reportId)}>Original report</a>
            <a href={destinationWith(reportRoutes.analysis, 'report', reportId)}>Analysis</a>
            {report.data.case_id && <a href={destinationWith(reportRoutes.case, 'case', report.data.case_id)}>Case</a>}
          </div>
          {error && <ApiMessage error={error} />}
          {notice && <p role="status">{notice}</p>}
        </section>
      )}
      <section className="investigation-panel" aria-busy={graph.loading}>
        <div className="investigation-panel__header">
          <h2>Connections</h2>
          {graph.data && <span className="investigation-muted">{connections.length} connections · {graph.data.nodes.filter(
            (node) => node.type === 'entity',
          ).length} entities</span>}
        </div>
        {peerId && graph.data && !fromBatch && !selectedId && <p>Liên kết đã thay đổi. Chọn một cặp trong danh sách để xem.</p>}
        <div className="workspace-fields investigation-fields">
          <label>Search connections
            <input type="search" placeholder="Entity, source report, or reason" value={query}
              onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label>Relationship type
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">All relationships</option><option value="evidence_backed">Evidence-backed</option>
              <option value="unconfirmed_similarity">Unconfirmed similarities</option>
            </select>
          </label>
          <label>Entity type
            <select value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">All entities</option>
              {Object.entries(entityKinds).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {graph.error && <ApiMessage error={graph.error} onRetry={refresh} />}
        {graph.loading && !graph.data && <p role="status">Loading relationships…</p>}
        {graph.data && !relevant.length && <p className="investigation-empty">
          {connections.length ? 'No connections match these filters.' : 'No connections have been recorded for this report.'}
        </p>}
        {!!relevant.length && (
          <Table aria-label="Recorded connections" scrollLabel="Scrollable connections">
            <thead><tr>{['Related report', 'Relationship', 'Indicator', 'Similarity'].map((label) =>
              <TableHeaderCell key={label}>{label}</TableHeaderCell>)}</tr></thead>
            <tbody>{relevant.map(({ relationship, evidence }) => {
              const id = otherReportId(relationship, reportId);
              return (
                <tr key={relationship.id} data-selected={selected?.relationship.id === relationship.id}>
                  <th scope="row"><button className="investigation-text-button" type="button"
                    aria-pressed={selected?.relationship.id === relationship.id}
                    onClick={() => setSelectedId(relationship.id)}>{reportLabel(nodes.get(id) ?? { id })}</button></th>
                  <td><Badge>{relationship.link_type === 'evidence_backed' ? 'Evidence-backed' : 'Unconfirmed'}</Badge></td>
                  <td>{evidence[0]?.normalized_value ?? 'Similar tactic'}</td>
                  <td>{relationship.similarity === null ? '—' : `${Math.round(relationship.similarity * 100)}%`}</td>
                </tr>
              );
            })}</tbody>
          </Table>
        )}
      </section>
      {selected && graph.data && (
        <ConnectionDetail key={selected.relationship.id} connection={selected} reportId={reportId} nodes={nodes} graph={graph.data}
          sourceReport={report.data} onEntitySelect={setQuery} />
      )}
    </>
  );
}

function otherReportId(link: Relationship, reportId: string) {
  return link.left_report_id === reportId ? link.right_report_id : link.left_report_id;
}

function ConnectionDetail({ connection, reportId, nodes, graph, sourceReport, onEntitySelect }: {
  connection: Connection; reportId: string; nodes: Map<string, ReportNode>; graph: RelationshipGraph; sourceReport?: ReportDetail;
  onEntitySelect: (value: string) => void;
}) {
  const { relationship, evidence } = connection;
  const relatedId = otherReportId(relationship, reportId);
  const related = useApiResource<ReportDetail>(reportPath(relatedId));
  const indicator = evidence[0];
  const verified = relationship.link_type === 'evidence_backed';
  const anchor = verified ? graph.edges.find((edge) => edge.link_ids.includes(relationship.id))?.target : undefined;
  const cluster = anchor ? [...new Set(graph.edges.filter((edge) => edge.target === anchor)
    .map((edge) => edge.source))].filter((id) => id !== reportId && id !== relatedId) : [];
  const canGroup = verified && sourceReport && related.data
    && [sourceReport, related.data].every((item) => !item.case_id && item.status !== 'resolved');

  return (
    <div className="investigation-grid">
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Relationship graph</h2></div>
        <div className="investigation-graph" data-evidence={verified} aria-label={verified
          ? 'Two reports connected by a shared entity' : 'Two reports connected by an unconfirmed similarity'}>
          <GraphReport id={reportId} node={nodes.get(reportId)} label="Source report" />
          <span className="investigation-graph__line" aria-hidden="true" />
          {indicator && (
            <>
              <button className="investigation-graph__node investigation-graph__entity" type="button"
                onClick={() => onEntitySelect(indicator.normalized_value)}
                aria-description="Filter by this entity" data-tooltip="Filter by this entity">
                <Fingerprint size={20} aria-hidden="true" />
                <span>{entityKinds[indicator.kind]}{indicator.issuer ? ` · ${indicator.issuer}` : ''}</span>
                <strong>{indicator.normalized_value}</strong>
              </button>
              <span className="investigation-graph__line" aria-hidden="true" />
            </>
          )}
          <GraphReport id={relatedId} node={nodes.get(relatedId)} label="Related report" />
        </div>
        <p className="investigation-muted">
          {verified ? 'Shared evidence for investigation' : 'Unconfirmed similarity for analyst review'}
        </p>
        {cluster.length > 0 && (
          <div className="investigation-cluster">
            <h3>Other reports linked to this entity</h3>
            <div className="workspace-links">{cluster.map((id) => (
              <a href={destinationWith(reportRoutes.link, 'report', id)} key={id}>{reportLabel(nodes.get(id) ?? { id })}</a>
            ))}</div>
          </div>
        )}
        {related.error && <ApiMessage error={related.error} />}
        <ul className="workspace-records">
          {[sourceReport, related.data].flatMap((item) => item ? [(
            <li key={item.id}>
              <div>
                <a href={destinationWith(reportRoutes.inbox, 'report', item.id)}>{reportLabel(item)}</a>
                <p>{sources[item.source]} · Received <time dateTime={item.created_at}>{formatTime(item.created_at)}</time></p>
              </div>
              {item.case_id && <a href={destinationWith(reportRoutes.case, 'case', item.case_id)}>Case</a>}
            </li>
          )] : [])}
        </ul>
        {canGroup && <a className="button button--secondary" href={destinationWith(
          reportRoutes.case, 'report', reportId, { related: relatedId },
        )}>Create case from both reports</a>}
      </section>
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Connection evidence</h2></div>
        <Badge>{verified ? 'Evidence-backed link' : 'Unconfirmed similarity'}</Badge>
        <p>{relationship.reason}</p>
        {relationship.similarity !== null && <p>Similarity score: <strong>{Math.round(relationship.similarity * 100)}%</strong></p>}
        {evidence.map((source) => (
          <div key={source.id}>
            <p className="investigation-muted">{entityLabel(source)}</p>
            <CitationCard source={{
              report_id: source.report_id, report_ref: nodes.get(source.report_id)?.source_ref ?? null,
              quote: source.quote, attachment_id: source.attachment_id, entity_id: source.id,
            }} />
          </div>
        ))}
      </section>
    </div>
  );
}

function GraphReport({ id, node, label }: { id: string; node?: ReportNode; label: string }) {
  return (
    <a className="investigation-graph__node" href={destinationWith(reportRoutes.inbox, 'report', id)}>
      <FileText size={20} aria-hidden="true" />
      <span>{label}</span>
      <strong>{reportLabel(node ?? { id })}</strong>
    </a>
  );
}
