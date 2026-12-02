import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { reportRoutes } from '../navigation/destinations';
import { destinationWith, jsonRequest, reportListPath, reportPath, useApiResource, useFraudBridgeApi, workQueuePath } from './api';
import { BatchAnalysis } from './BatchAnalysis';
import { CloseCase } from './CaseWorkspace';
import { HubSubpage } from './HubSubpage';
import { entityLabel, EvidenceButton, PriorityBadge } from './InvestigationControls';
import { InvestigationQueue } from './InvestigationQueue';
import { entityKinds, entityRoles, formatTime, reportLabel, sources, type Entity, type RelationshipGraph,
  type ReportDetail, type ReportPage, type WorkQueuePage } from './models';
import { ApiMessage, ReportPicker, StatusBadge } from './ReportControls';

export function AnalysisPage({ reportId, entityId, batch, fromBatch }: {
  reportId: string | null; entityId: string | null; batch: boolean; fromBatch: boolean;
}) {
  return (
    <HubSubpage title="AI Analysis" current={reportRoutes.analysis}>
      {batch ? <BatchAnalysis /> : <>
      {fromBatch && <a className="investigation-back" href={`${reportRoutes.analysis}?batch=1`}>Lượt phân tích</a>}
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Report analysis</h2></div>
        <ReportPicker href={reportRoutes.analysis} reportId={reportId} />
      </section>
      {reportId ? <ReportAnalysis key={`${reportId}:${entityId ?? ''}`} reportId={reportId} entityId={entityId} />
        : <AnalysisOverview />}
      </>}
    </HubSubpage>
  );
}

function AnalysisOverview() {
  const queue = useApiResource<WorkQueuePage>(workQueuePath());
  const urgent = useApiResource<ReportPage>(reportListPath({ priority: '01', status: 'in_review', limit: 6 }));
  const priorityCases = new Map(urgent.data?.items.flatMap((report) => report.case_id ? [[report.case_id, report] as const] : []));

  return (
    <>
      <div className="investigation-metrics" aria-label="Analysis overview">
        <div><span>Active queue items</span><strong>{queue.data?.total ?? '—'}</strong></div>
        <div><span>High-priority reports in review</span><strong>{urgent.data?.total ?? '—'}</strong></div>
        <div><span>Background analysis</span><strong className="investigation-metrics__state">{queue.data
          ? queue.data.pending_analysis ? 'Processing' : 'Queue clear'
          : '—'}</strong></div>
      </div>
      <InvestigationQueue mode="analysis" />
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>High-priority reports in review</h2></div>
        {urgent.error && <ApiMessage error={urgent.error} />}
        {urgent.loading && !urgent.data && <p role="status">Loading priority reports…</p>}
        {urgent.data && !urgent.data.items.length && <p className="investigation-empty">No high-priority reports are in review.</p>}
        {!!urgent.data?.items.length && (
          <ul className="workspace-records">
            {urgent.data.items.map((report) => (
              <li key={report.id}><div>
                <a href={destinationWith(reportRoutes.analysis, 'report', report.id)}>{reportLabel(report)}</a>
                <p className="report-summary">{report.description}</p>
              </div><PriorityBadge priority={report.priority} /></li>
            ))}
          </ul>
        )}
        {priorityCases.size > 0 && (
          <>
            <h3>Cases from these reports</h3>
            <ul className="investigation-source-list">{[...priorityCases].map(([caseId, report]) => (
              <li key={caseId}><a href={destinationWith(reportRoutes.case, 'case', caseId)}>Case · {reportLabel(report)}</a></li>
            ))}</ul>
          </>
        )}
      </section>
    </>
  );
}

function ReportAnalysis({ reportId, entityId }: { reportId: string; entityId: string | null }) {
  const { request, refresh } = useFraudBridgeApi();
  const [poll, setPoll] = useState(0);
  const [selected, setSelected] = useState(entityId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [notice, setNotice] = useState('');
  const resource = useApiResource<ReportDetail>(reportPath(reportId), poll);
  const related = useApiResource<RelationshipGraph>(reportPath(reportId, '/graph'), poll);
  const report = resource.data;
  const processing = report?.analysis_state === 'queued' || report?.analysis_state === 'running';
  const writable = Boolean(report && report.status !== 'resolved' && !processing);
  const focused = report?.entities.find((entity) => entity.id === selected);
  const [showClose, setShowClose] = useState(false);

  useEffect(() => {
    if (!processing || resource.loading) return;
    const timer = window.setTimeout(() => setPoll((value) => value + 1), 2000);
    return () => window.clearTimeout(timer);
  }, [processing, resource.loading]);

  async function perform(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      await action();
      setNotice(success);
      refresh();
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  async function replaceFinding(id: string, update?: FindingInput) {
    if (!report) return;
    await perform(async () => {
      const latest = await request<ReportDetail>(reportPath(report.id));
      if (latest.status === 'resolved' || latest.analysis_state === 'running' || latest.analysis_state === 'queued'
        || JSON.stringify(latest.entities) !== JSON.stringify(report.entities)) {
        refresh();
        throw new Error('The report findings changed. Review the updated list before editing.');
      }
      const entities = latest.entities.flatMap((entity) => entity.id === id
        ? update ? [update] : []
        : [entityInput(entity)]);
      await request(reportPath(report.id, '/entities'), jsonRequest('PUT', { entities }));
      setSelected(null);
    }, update ? 'Finding updated.' : 'Finding removed from the current extraction.');
  }

  return (
    <>
      {resource.error && <ApiMessage error={resource.error} onRetry={refresh} />}
      {resource.loading && !report && <p role="status">Loading analysis…</p>}
      {report && (
        <>
          <section className="investigation-panel investigation-context">
            <div className="investigation-panel__header">
              <div><code>{reportLabel(report)}</code><h2>Report findings</h2></div>
              {report.status !== 'resolved' && (
                <Button variant="primary" disabled={busy || resource.loading || processing}
                  onClick={() => void perform(() => request(reportPath(report.id, '/analysis-job'), jsonRequest('POST')), 'Analysis queued.')}>
                  {report.analysis ? 'Run analysis again' : 'Queue analysis'}
                </Button>
              )}
            </div>
            <div className="workspace-links">
              <StatusBadge status={report.status} /><PriorityBadge priority={report.priority} />
              <a href={destinationWith(reportRoutes.inbox, 'report', report.id)}>Original report</a>
              <a href={destinationWith(reportRoutes.link, 'report', report.id)}>Relationships
                {related.data ? ` (${related.data.links.length})` : ''}</a>
              {report.case_id ? <a href={destinationWith(reportRoutes.case, 'case', report.case_id)}>Case</a>
                : report.status !== 'resolved' && <>
                  <Button variant="primary" aria-expanded={showClose} onClick={() => setShowClose((value) => !value)}>Chốt phản ánh</Button>
                  <a href={destinationWith(reportRoutes.case, 'report', report.id)}>Tạo hồ sơ để theo dõi</a>
                </>}
            </div>
          </section>
          {showClose && !report.case_id && report.status !== 'resolved' && <CloseCase direct busy={busy || resource.loading}
            groups={report.entities.filter((entity) => entity.verified && entity.role === 'suspect').map((entity) => ({
              kind: entity.kind, role: entity.role, issuer: entity.issuer, value: entity.normalized_value, state: 'different',
              sources: [{ report_id: report.id, report_ref: reportLabel(report), quote: entity.quote,
                entity_id: entity.id, attachment_id: entity.attachment_id, verified: entity.verified }],
            }))}
            onClose={(payload) => perform(() => request(reportPath(report.id, '/close'), jsonRequest('POST', payload)), 'Đã chốt phản ánh.')} />}

          <div className="investigation-grid">
            <section className="investigation-panel">
              <div className="investigation-panel__header"><h2>Original evidence</h2></div>
              <div className="investigation-muted">{sources[report.source]} · <time dateTime={report.created_at}>{formatTime(report.created_at)}</time></div>
              <p className="report-narrative">{sourceText(report.description, focused)}</p>
              <div className="workspace-links">
                {report.attachments.map((attachment, index) => (
                  <EvidenceButton key={attachment.id} attachmentId={attachment.id} reportId={report.id} label={`Evidence ${index + 1}`} />
                ))}
              </div>
              {report.evidence_request && <p><strong>Evidence requested</strong> {report.evidence_request}</p>}
            </section>

            <section className="investigation-panel">
              <div className="investigation-panel__header"><h2>Analysis results</h2></div>
              {report.analysis_state && <p role="status">Analysis {report.analysis_state}.</p>}
              {report.analysis && <p className="investigation-muted">
                Analyzed <time dateTime={report.analysis.analyzed_at}>{formatTime(report.analysis.analyzed_at)}</time>
              </p>}
              {report.analysis?.tactic && (
                <>
                  <Badge>Suggested tactic</Badge>
                  <h3>{report.analysis.tactic.label}</h3>
                  <blockquote>{report.analysis.tactic.quote}</blockquote>
                  {report.analysis.tactic.attachment_id && <EvidenceButton
                    reportId={report.id} attachmentId={report.analysis.tactic.attachment_id} />}
                </>
              )}
              {report.analysis?.ai_review && <div className="workspace-section">
                <h3>Gợi ý AI cần rà soát</h3>
                <p>{report.analysis.ai_review.scam_summary}</p>
                {!!report.analysis.ai_review.missing_info.length && <ul>{report.analysis.ai_review.missing_info.map((text, index) =>
                  <li key={index}>{text}</li>)}</ul>}
              </div>}
              <h3>Completeness</h3>
              {report.completeness.missing.length
                ? <p>Missing {report.completeness.missing.join(', ')}.</p>
                : <p>Transaction reference, amount, and evidence image are present.</p>}
              {report.possible_duplicate_ids.length > 0 && (
                <details className="investigation-disclosure">
                  <summary>Possible duplicates ({report.possible_duplicate_ids.length})</summary>
                  <ul className="investigation-source-list">{report.possible_duplicate_ids.map((id) =>
                    <li key={id}><a href={destinationWith(reportRoutes.inbox, 'report', id)}>{id.slice(0, 12)}</a></li>)}</ul>
                </details>
              )}
              {!!report.analysis?.images.length && (
                <details className="investigation-disclosure">
                  <summary>Image text readings</summary>
                  {report.analysis.images.map((image, index) => (
                    <div className="investigation-citation" key={image.attachment_id}>
                      <EvidenceButton reportId={report.id} attachmentId={image.attachment_id} label={`Image ${index + 1}`} />
                      <p>{image.text || (image.status === 'empty' ? 'No readable text returned.' : 'OCR unavailable.')}</p>
                    </div>
                  ))}
                </details>
              )}
            </section>
          </div>

          <section className="investigation-panel">
            <div className="investigation-panel__header"><h2>Extracted identifiers</h2></div>
            {error && <ApiMessage error={error} />}
            {notice && <p role="status">{notice}</p>}
            {!report.entities.length && <p className="investigation-empty">No identifiers have been recorded for this report.</p>}
            <ul className="workspace-records investigation-findings">
              {report.entities.map((entity) => (
                <li key={entity.id} data-selected={focused?.id === entity.id}>
                  <div>
                    <button className="investigation-text-button" type="button" aria-pressed={focused?.id === entity.id}
                      onClick={() => setSelected(entity.id)}>{entity.raw_value}</button>
                    <p>{entityLabel(entity)}</p>
                    <blockquote>{entity.quote}</blockquote>
                    <div className="workspace-links">
                      <Badge>{entity.attachment_id
                        ? entity.verified ? 'Image verified' : 'Image needs verification'
                        : 'Anchored in report text'}</Badge>
                      {entity.attachment_id && <EvidenceButton reportId={report.id} attachmentId={entity.attachment_id} />}
                      {entity.attachment_id && !entity.verified && writable && (
                        <Button className="investigation-button" disabled={busy || resource.loading} onClick={() => void perform(
                          () => request(reportPath(report.id, `/entities/${encodeURIComponent(entity.id)}/verify-image`), jsonRequest('POST')),
                          'Image evidence confirmed.',
                        )}>Confirm image evidence</Button>
                      )}
                    </div>
                    {writable && (
                      <FindingEditor entity={entity} disabled={busy || resource.loading}
                        onSave={(values) => void replaceFinding(entity.id, values)}
                        onRemove={() => void replaceFinding(entity.id)} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function sourceText(description: string, entity?: Entity) {
  if (!entity || entity.start_offset === null || entity.end_offset === null) return description;
  const characters = Array.from(description);
  if (characters.slice(entity.start_offset, entity.end_offset).join('') !== entity.quote) return description;
  return <>
    {characters.slice(0, entity.start_offset).join('')}
    <mark>{entity.quote}</mark>
    {characters.slice(entity.end_offset).join('')}
  </>;
}

type FindingInput = Pick<Entity, 'kind' | 'role' | 'raw_value' | 'quote' | 'start_offset' | 'end_offset' | 'attachment_id'> & {
  issuer: string | null;
};

function entityInput(entity: Entity): FindingInput {
  return {
    kind: entity.kind, role: entity.role, raw_value: entity.raw_value,
    issuer: entity.issuer || null, quote: entity.quote, attachment_id: entity.attachment_id,
    start_offset: entity.start_offset, end_offset: entity.end_offset,
  };
}

function FindingEditor({ entity, disabled, onSave, onRemove }: {
  entity: Entity; disabled: boolean; onSave: (values: FindingInput) => void; onRemove: () => void;
}) {
  const [kind, setKind] = useState(entity.kind);
  const [error, setError] = useState('');
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const raw_value = String(values.get('value') ?? '').trim();
    if (!raw_value || !entity.quote.includes(raw_value)) {
      setError('The identifier must appear in the quoted evidence.');
      return;
    }
    setError('');
    onSave({
      ...entityInput(entity), kind, raw_value,
      role: values.get('role') as Entity['role'],
      issuer: kind === 'bank_account' ? String(values.get('issuer') ?? '').trim() || null : null,
    });
  }

  return (
    <details className="investigation-disclosure">
      <summary>Edit or reject finding</summary>
      <form className="workspace-form" onSubmit={save}>
        <div className="workspace-fields">
          <label>Identifier<input required maxLength={2048} name="value" defaultValue={entity.raw_value} /></label>
          <label>Type
            <select value={kind} onChange={(event) => setKind(event.target.value as Entity['kind'])}>
              {Object.entries(entityKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Role
            <select name="role" defaultValue={entity.role}>
              {Object.entries(entityRoles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {kind === 'bank_account' && <label>Bank issuer<input name="issuer" maxLength={32} defaultValue={entity.issuer} /></label>}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="workspace-links">
          <Button type="submit" className="investigation-button" variant="primary" disabled={disabled}>Save finding</Button>
          <Button className="investigation-button" variant="ghost" onClick={onRemove} disabled={disabled}>Remove finding</Button>
        </div>
      </form>
    </details>
  );
}
