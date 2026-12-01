import { useRef, useState, type FormEvent } from 'react';
import { incidentTime, sendEvidence, trackReport, validateFiles, type Tracking } from './customerApi';
import { UploadImages } from './UploadImages';

const statusLabels = { received: 'Đã tiếp nhận', in_review: 'Đang xem xét', resolved: 'Đã xử lý' };

export function ReportTracker({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [tracking, setTracking] = useState<Tracking>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<'lookup' | 'evidence' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const key = code.trim();
    setTracking(undefined);
    setFiles([]);
    setNotice('');
    if (!/^[a-zA-Z0-9_-]{24,64}$/.test(key)) {
      setError('Vui lòng nhập mã tra cứu bạn nhận được khi gửi yêu cầu.');
      return;
    }
    await perform('lookup', () => trackReport(key));
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !tracking?.evidence_request_id) return;
    const validation = validateFiles(files);
    if (!files.length || validation) {
      setError(validation || 'Vui lòng chọn ít nhất một ảnh đính kèm.');
      return;
    }
    await perform('evidence', () => sendEvidence(tracking, files));
  }

  async function perform(action: 'lookup' | 'evidence', request: () => Promise<Tracking>) {
    inFlight.current = true;
    setBusy(action);
    setError('');
    setNotice('');
    try {
      const result = await request();
      setTracking(result);
      if (action === 'evidence') {
        setFiles([]);
        setNotice('Chúng tôi đã nhận được ảnh bổ sung.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Chưa thể hoàn tất yêu cầu. Bạn vui lòng thử lại.');
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <section className="surface tracker">
      <h2>Tra cứu trạng thái yêu cầu</h2>
      <form className="tracker-form" onSubmit={(event) => void lookup(event)} noValidate>
        <div className="field">
          <label htmlFor="lookup-code">Mã tra cứu <span className="required">Bắt buộc</span></label>
          <input id="lookup-code" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={64}
            value={code} disabled={busy !== null} placeholder="Nhập hoặc dán mã tra cứu"
            onChange={(event) => {
              setCode(event.target.value);
              setTracking(undefined);
              setFiles([]);
              setError('');
              setNotice('');
            }} />
        </div>
        <button className="button primary" type="submit" disabled={busy !== null}>
          {busy === 'lookup' ? 'Đang tra cứu…' : 'Tra cứu'}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {tracking && (
        <section className="tracking-result" aria-label="Trạng thái yêu cầu">
          <div className="status-heading">
            <h3>Trạng thái hiện tại</h3>
            <span className="status-chip" data-status={tracking.status}>{statusLabels[tracking.status]}</span>
          </div>
          <p className="muted">Cập nhật lần cuối <time dateTime={tracking.updated_at}>{incidentTime(tracking.updated_at)}</time></p>
          {tracking.evidence_request_id && (
            <form className="additional-evidence" onSubmit={(event) => void upload(event)}>
              <h3>Cần bổ sung tài liệu</h3>
              {tracking.evidence_request && <p className="narrative">{tracking.evidence_request}</p>}
              <UploadImages files={files} onChange={setFiles} disabled={busy !== null} />
              <button className="button primary" type="submit" disabled={busy !== null}>
                {busy === 'evidence' ? 'Đang gửi ảnh…' : 'Gửi ảnh bổ sung'}
              </button>
            </form>
          )}
        </section>
      )}
    </section>
  );
}
