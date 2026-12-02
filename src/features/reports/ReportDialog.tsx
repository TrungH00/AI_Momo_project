import { reportRoutes } from '../navigation/destinations';
import { Download, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { destinationWith, jsonRequest, reportPath, useApiResource, useFraudBridgeApi } from './api';
import { formatAmount, formatTime, reportLabel, sources, type ReportDetail } from './models';
import { ApiMessage, StatusBadge } from './ReportControls';
import { CloseCase } from './CaseWorkspace';
import { EvidenceButton } from './InvestigationControls';

const contextLabels = {
  'Họ và tên': 'Tên người gửi',
  'Số điện thoại của tôi': 'Điện thoại người gửi',
  'Loại phản ánh': 'Loại phản ánh',
  'Thời điểm xảy ra (UTC)': 'Thời điểm xảy ra',
  'Kênh xảy ra sự việc': 'Kênh xảy ra sự việc',
  'Người nhận hoặc tài khoản liên quan': 'Người nhận hoặc tài khoản',
  'Đường dẫn nghi vấn': 'Đường dẫn nghi vấn',
} as const;

function submittedContent(description: string) {
  const split = description.lastIndexOf('\n\n');
  const header = description.slice(0, split).trim();
  const fields = description.slice(split + 2).trim().split('\n').map((line) => {
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (colon < 0 || !Object.hasOwn(contextLabels, name) || !value) return null;
    const timestamp = name === 'Thời điểm xảy ra (UTC)' && !Number.isNaN(Date.parse(value));
    return { label: contextLabels[name as keyof typeof contextLabels], value: timestamp ? formatTime(value) : value };
  });
  const metadata = fields.filter((field) => field !== null);
  return split >= 0 && header && fields.length === metadata.length && new Set(metadata.map(({ label }) => label)).size === metadata.length
    ? { narrative: header, metadata } : { narrative: description, metadata: [] };
}

export function ReportDialog({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { data, error, loading } = useApiResource<ReportDetail>(reportPath(reportId));
  const { refresh } = useFraudBridgeApi();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog className="report-dialog" ref={dialogRef} aria-labelledby="report-detail-title"
      onClose={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <header className="report-dialog__header">
        <h2 id="report-detail-title">{data ? reportLabel(data) : 'Chi tiết phản ánh'}</h2>
        <Button className="report-icon-button" variant="ghost" aria-label="Đóng phản ánh" onClick={() => dialogRef.current?.close()}>
          <X size={20} aria-hidden="true" />
        </Button>
      </header>
      <div className="report-dialog__body">
        {loading && !data && <p role="status">Đang tải phản ánh…</p>}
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
  const [showClose, setShowClose] = useState(false);
  const writable = report.status !== 'resolved';
  const { narrative, metadata } = submittedContent(report.description);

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
    }), 'Đã cập nhật cách xử lý.');
  }

  function submitEvidenceRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = String(new FormData(form).get('message') ?? '').trim();
    if (!message) return;
    void updateReport('/request-evidence', jsonRequest('POST', { message }), 'Đã gửi yêu cầu bổ sung.');
  }

  async function exportReport() {
    setBusy(true);
    setError(undefined);
    try {
      await download(reportPath(report.id, '/export'), `fraudbridge-${reportLabel(report)}.xlsx`);
    } catch (failure) {
      setError(failure as Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="workspace-links report-detail-meta">
        <StatusBadge status={report.status} />
        <span>{sources[report.source]} · <time dateTime={report.created_at}>{formatTime(report.created_at)}</time></span>
      </div>
      <dl className="workspace-metadata report-detail-fields">
        {metadata.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {report.transaction_ref && <div><dt>Mã giao dịch</dt><dd>{report.transaction_ref}</dd></div>}
        {report.amount_vnd !== null && <div><dt>Số tiền ghi nhận</dt><dd>{formatAmount(report.amount_vnd)}</dd></div>}
      </dl>

      <section className="workspace-section">
        <h3>Nội dung khách gửi</h3>
        <p className="report-narrative">{narrative}</p>
      </section>

      {report.attachments.length > 0 && (
        <section className="workspace-section">
          <h3>Ảnh đính kèm</h3>
          <div className="workspace-links">
            {report.attachments.map((item, index) => (
              <EvidenceButton key={item.id} reportId={report.id} attachmentId={item.id} label={`Xem ảnh ${index + 1}`} />
            ))}
          </div>
        </section>
      )}

      {error && <ApiMessage error={error} />}
      {notice && <p className="workspace-message" role="status">{notice}</p>}
      {report.evidence_request && (
        <div className="workspace-section">
          <h3>Đang yêu cầu bổ sung</h3>
          <p className="report-narrative">{report.evidence_request}</p>
        </div>
      )}

      <div className="workspace-links report-detail-actions">
        <a className="button button--primary" href={destinationWith(reportRoutes.analysis, 'report', report.id)}>
          <Sparkles size={16} aria-hidden="true" /> Xem phân tích
        </a>
        {report.case_id ? <a className="button button--secondary" href={destinationWith(reportRoutes.case, 'case', report.case_id)}>Mở hồ sơ</a>
          : writable && <Button aria-expanded={showClose} onClick={() => setShowClose((value) => !value)}>
            {showClose ? 'Ẩn phần chốt' : 'Chốt phản ánh'}
          </Button>}
      </div>
      {showClose && writable && !report.case_id && <CloseCase direct busy={busy || refreshing}
        groups={report.entities.filter((entity) => entity.verified && entity.role === 'suspect').map((entity) => ({
          kind: entity.kind, role: entity.role, issuer: entity.issuer, value: entity.normalized_value, state: 'different',
          sources: [{ report_id: report.id, report_ref: null, quote: entity.quote,
            entity_id: entity.id, attachment_id: entity.attachment_id, verified: entity.verified }],
        }))}
        onClose={(payload) => updateReport('/close', jsonRequest('POST', payload), 'Đã chốt phản ánh.')} />}

      <details className="workspace-section report-audit">
        <summary>Thao tác khác</summary>
        <div className="workspace-links report-detail-actions">
          <a href={destinationWith(reportRoutes.link, 'report', report.id)}>Xem liên kết</a>
          {writable && !report.case_id && <a href={destinationWith(reportRoutes.case, 'report', report.id)}>Tạo hồ sơ theo dõi</a>}
          <Button variant="ghost" disabled={busy} onClick={() => void exportReport()}><Download size={16} aria-hidden="true" /> Xuất Excel</Button>
        </div>
        {writable && (
        <div className="report-dialog__forms">
          <form className="workspace-section workspace-form" key={`triage-${report.updated_at}`} onSubmit={submitTriage}>
            <h3>Cập nhật xử lý</h3>
            <label className="workspace-check">
              <input name="urgent" type="checkbox" defaultChecked={report.urgent} /> Đánh dấu khẩn cấp
            </label>
            <label>
              Số tiền (đồng)
              <input name="amount" type="number" min={0} max={1_000_000_000_000_000} step={1} defaultValue={report.amount_vnd ?? ''} />
            </label>
            <Button type="submit" disabled={busy || refreshing} variant="primary">
              {report.status === 'received' ? 'Bắt đầu xử lý' : 'Lưu cập nhật'}
            </Button>
          </form>
          <form className="workspace-section workspace-form" key={`evidence-${report.updated_at}`} onSubmit={submitEvidenceRequest}>
            <h3>Yêu cầu bổ sung</h3>
            <label>
              Lời nhắn cho khách
              <textarea name="message" required maxLength={600} rows={3} />
            </label>
            <Button type="submit" disabled={busy || refreshing}>Gửi yêu cầu</Button>
          </form>
        </div>
        )}
      </details>

      {report.audit.length > 0 && (
        <details className="workspace-section report-audit">
          <summary>Lịch sử xử lý</summary>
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
