import { reportRoutes } from '../navigation/destinations';
import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { destinationWith, jsonRequest, reportPath, useApiResource, useFraudBridgeApi } from './api';
import { formatTime, reportLabel, sources, type Attachment, type ReportDetail } from './models';
import { ApiMessage, StatusBadge } from './ReportControls';

const evidenceExtensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function ReportDialog({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { data, error, loading } = useApiResource<ReportDetail>(reportPath(reportId));
  const { refresh } = useFraudBridgeApi();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog className="report-dialog" ref={dialogRef} onClose={onClose} aria-labelledby="report-detail-title">
      <header className="report-dialog__header">
        <h2 id="report-detail-title">{data ? reportLabel(data) : 'Report details'}</h2>
        <Button className="report-icon-button" variant="ghost" aria-label="Close report" onClick={() => dialogRef.current?.close()}>
          <X size={20} aria-hidden="true" />
        </Button>
      </header>
      <div className="report-dialog__body">
        {loading && !data && <p role="status">Loading report…</p>}
        {error && <ApiMessage error={error} onRetry={refresh} />}
        {data && <ReportDetails report={data} refreshing={loading} />}
      </div>
    </dialog>
  );
}

function ReportDetails({ report, refreshing }: { report: ReportDetail; refreshing: boolean }) {
  const { request, download, refresh } = useFraudBridgeApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [notice, setNotice] = useState('');
  const writable = report.status !== 'resolved';

  async function updateReport(path: string, options: RequestInit, message: string) {
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      await request<ReportDetail>(reportPath(report.id, path), options);
      setNotice(message);
      refresh();
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  function submitTriage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const amount = String(fields.get('amount') ?? '');
    void updateReport('/triage', jsonRequest('PATCH', {
      urgent: fields.has('urgent'),
      ...(amount && { amount_vnd: Number(amount) }),
    }), 'Triage saved.');
  }

  function submitEvidenceRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = String(new FormData(form).get('message') ?? '').trim();
    if (!message) return;
    void updateReport('/request-evidence', jsonRequest('POST', { message }), 'Evidence requested.');
  }

  async function downloadEvidence(attachment: Attachment) {
    setBusy(true);
    setError(undefined);
    try {
      const filename = `evidence-${attachment.id}.${evidenceExtensions[attachment.media_type]}`;
      await download(reportPath(report.id, `/evidence/${encodeURIComponent(attachment.id)}`), filename);
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <dl className="workspace-metadata">
        <div><dt>Status</dt><dd><StatusBadge status={report.status} /></dd></div>
        <div><dt>Source</dt><dd>{sources[report.source]}</dd></div>
        <div><dt>Received</dt><dd><time dateTime={report.created_at}>{formatTime(report.created_at)}</time></dd></div>
        <div><dt>Updated</dt><dd><time dateTime={report.updated_at}>{formatTime(report.updated_at)}</time></dd></div>
        {report.transaction_ref && <div><dt>Transaction</dt><dd>{report.transaction_ref}</dd></div>}
      </dl>
      <p className="report-narrative">{report.description}</p>
      <div className="workspace-links">
        <a href={destinationWith(reportRoutes.analysis, 'report', report.id)}>AI Analysis</a>
        <a href={destinationWith(reportRoutes.link, 'report', report.id)}>Link Intelligence</a>
        {report.case_id
          ? <a href={destinationWith(reportRoutes.case, 'case', report.case_id)}>Open case</a>
          : writable && <a href={destinationWith(reportRoutes.case, 'report', report.id)}>Create case</a>}
      </div>

      {report.attachments.length > 0 && (
        <section className="workspace-section">
          <h3>Evidence</h3>
          <div className="workspace-links">
            {report.attachments.map((item, index) => (
              <Button key={item.id} disabled={busy || refreshing} onClick={() => void downloadEvidence(item)}>
                Download image {index + 1}
              </Button>
            ))}
          </div>
        </section>
      )}

      {error && <ApiMessage error={error} />}
      {notice && <p className="workspace-message" role="status">{notice}</p>}
      {report.evidence_request && (
        <div className="workspace-section">
          <h3>Current evidence request</h3>
          <p className="report-narrative">{report.evidence_request}</p>
        </div>
      )}

      {writable && (
        <div className="report-dialog__forms">
          <form className="workspace-section workspace-form" key={`triage-${report.updated_at}`} onSubmit={submitTriage}>
            <h3>Triage</h3>
            <label className="workspace-check">
              <input name="urgent" type="checkbox" defaultChecked={report.urgent} /> Mark as urgent
            </label>
            <label>
              Amount (VND)
              <input name="amount" type="number" min={0} max={1_000_000_000_000_000} step={1} defaultValue={report.amount_vnd ?? ''} />
            </label>
            <Button type="submit" disabled={busy || refreshing} variant="primary">
              {report.status === 'received' ? 'Start review' : 'Save triage'}
            </Button>
          </form>
          <form className="workspace-section workspace-form" key={`evidence-${report.updated_at}`} onSubmit={submitEvidenceRequest}>
            <h3>Request evidence</h3>
            <label>
              Message to the customer
              <textarea name="message" required maxLength={600} rows={3} />
            </label>
            <Button type="submit" disabled={busy || refreshing}>Send request</Button>
          </form>
        </div>
      )}

      {report.audit.length > 0 && (
        <details className="workspace-section report-audit">
          <summary>Audit history</summary>
          <ul className="workspace-records">
            {report.audit.map((entry) => (
              <li key={entry.id}>
                <span>{entry.action.replaceAll('_', ' ')} · {entry.actor}</span>
                <time dateTime={entry.created_at}>{formatTime(entry.created_at)}</time>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
