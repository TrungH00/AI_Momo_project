import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, CheckCircle2, Clipboard } from 'lucide-react';
import {
  categoryLabels, incidentTime, initialIncident, reportFields, submitReport, validateFiles, validateIncident,
  type Incident, type IncidentErrors, type Receipt,
} from './customerApi';
import { UploadImages } from './UploadImages';

const steps = ['Thông tin sự việc', 'Tài liệu đính kèm', 'Kiểm tra và gửi'] as const;
type Step = 0 | 1 | 2;

export function ReportWizard({ onTrack, onSubmitted }: { onTrack: (code: string) => void; onSubmitted: () => void }) {
  const [step, setStep] = useState<Step>(0);
  const [incident, setIncident] = useState<Incident>(initialIncident);
  const [errors, setErrors] = useState<IncidentErrors>({});
  const [files, setFiles] = useState<File[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const inFlight = useRef(false);
  const attempt = useRef<{ fingerprint: string; files: File[]; key: string } | null>(null);

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step, receipt]);

  function change(field: keyof Incident, value: string) {
    setIncident((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setAgreed(false);
    setError('');
  }

  function selectStep(next: Step) {
    moved.current = true;
    setStep(next);
    setError('');
  }

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (step === 0 || step === 2) {
      const invalid = validateIncident(incident);
      setErrors(invalid);
      const first = Object.keys(invalid)[0];
      if (first) {
        if (step !== 0) selectStep(0);
        window.requestAnimationFrame(() => {
          const input = document.getElementById(`incident-${first}`);
          const disclosure = input?.closest('details');
          if (disclosure) disclosure.open = true;
          input?.focus();
        });
        return;
      }
    }
    if (step < 2) {
      selectStep(step === 0 ? 1 : 2);
      return;
    }
    if (!agreed) {
      setError('Vui lòng xác nhận đồng ý gửi thông tin và tài liệu đính kèm.');
      document.getElementById('report-consent')?.focus();
      return;
    }
    const fileError = validateFiles(files);
    if (fileError) {
      selectStep(1);
      setError(fileError);
      return;
    }

    const fields = reportFields(incident);
    if (Array.from(fields.description).length > 12_000) {
      setError('Thông tin yêu cầu quá dài. Vui lòng rút gọn mô tả hoặc phần thông tin bổ sung.');
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const fingerprint = JSON.stringify(fields);
      const last = attempt.current;
      const unchanged = last && last.fingerprint === fingerprint && last.files.length === files.length
        && last.files.every((file, index) => file === files[index]);
      const submission = unchanged ? last : { fingerprint, files, key: crypto.randomUUID() };
      attempt.current = submission;
      const result = await submitReport(fields, files, submission.key);
      setReceipt(result);
      onSubmitted();
      setIncident(initialIncident);
      setFiles([]);
      attempt.current = null;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Chưa thể xác nhận yêu cầu đã được gửi. Bạn vui lòng thử lại.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (receipt) return <ReportReceipt receipt={receipt} heading={heading} onTrack={onTrack} />;

  return (
    <section className="surface" aria-label="Gửi yêu cầu hỗ trợ">
      <ol className="progress" aria-label="Các bước gửi yêu cầu hỗ trợ">
        {steps.map((label, index) => (
          <li key={label} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
            <span className="progress-marker" aria-hidden="true">
              {index < step ? <Check size={14} strokeWidth={2.5} /> : index + 1}
            </span>
            <span className="progress-label">{label}</span>
          </li>
        ))}
      </ol>
      <form className="wizard-form" onSubmit={(event) => void advance(event)} noValidate>
        <h2 tabIndex={-1} ref={heading}>{steps[step]}</h2>
        {step === 0 && <IncidentFields incident={incident} errors={errors} change={change} />}
        {step === 1 && (
          <>
            <p className="muted">Bạn có thể gửi ảnh chụp giao dịch, tin nhắn hoặc trang đáng ngờ để chúng tôi hiểu rõ hơn về sự việc. Bạn có thể bỏ qua bước này.</p>
            <UploadImages files={files} onChange={(next) => {
              setFiles(next);
              setAgreed(false);
            }} />
          </>
        )}
        {step === 2 && (
          <>
            <ReviewDetails incident={incident} files={files} busy={busy} onEdit={selectStep} />
            <label className="consent" htmlFor="report-consent">
              <input id="report-consent" type="checkbox" required checked={agreed} disabled={busy}
                onChange={(event) => { setAgreed(event.target.checked); setError(''); }} />
              <span>Tôi đồng ý gửi thông tin và tài liệu đính kèm để đội ngũ FraudBridge xem xét.</span>
            </label>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          {step > 0 && <button className="button secondary" type="button" disabled={busy}
            onClick={() => selectStep(step === 2 ? 1 : 0)}>Quay lại</button>}
          <button className="button primary" type="submit" disabled={busy}>
            {busy ? 'Đang gửi yêu cầu…' : step === 2 ? 'Gửi yêu cầu' : 'Tiếp tục'}
          </button>
        </div>
      </form>
    </section>
  );
}

function Field({ field, label, required, helper, error, children }: {
  field: keyof Incident; label: string; required?: boolean; helper?: string; error?: string; children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={`incident-${field}`}>{label} <span className={required ? 'required' : 'optional'}>{required ? 'Bắt buộc' : 'Không bắt buộc'}</span></label>
      {helper && <p className="field-help" id={`incident-${field}-help`}>{helper}</p>}
      {children}
      {error && <p className="field-error" id={`incident-${field}-error`} role="alert">{error}</p>}
    </div>
  );
}

function IncidentFields({ incident, errors, change }: {
  incident: Incident; errors: IncidentErrors; change: (field: keyof Incident, value: string) => void;
}) {
  function bind(field: keyof Incident) {
    return {
      id: `incident-${field}`, value: incident[field],
      'aria-invalid': errors[field] ? true : undefined,
      'aria-describedby': [
        field === 'category' ? 'incident-category-help' : '',
        errors[field] ? `incident-${field}-error` : '',
      ].filter(Boolean).join(' ') || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        change(field, event.target.value),
    };
  }
  return (
    <>
      <Field field="category" label="Bạn đang cần hỗ trợ về vấn đề gì?" required error={errors.category}
        helper="Vui lòng chọn loại vấn đề phù hợp nhất với sự việc bạn gặp phải.">
        <select required {...bind('category')}>
          <option value="" disabled>Chọn loại vấn đề</option>
          {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field field="description" label="Mô tả sự việc" required error={errors.description}>
        <textarea required rows={5} maxLength={9000} placeholder="Hãy mô tả chuyện đã xảy ra và cách bạn phát hiện sự việc." {...bind('description')} />
      </Field>
      <details className="incident-details" open={Boolean(incident.occurred || incident.channel || incident.transaction
        || incident.amount || incident.recipient || incident.link) || undefined}>
        <summary>Thông tin bổ sung về sự việc <span className="optional">Không bắt buộc</span></summary>
        <div className="incident-details__fields">
          <div className="field-grid">
            <Field field="occurred" label="Ngày và giờ xảy ra sự việc" error={errors.occurred}>
              <input type="datetime-local" {...bind('occurred')} />
            </Field>
            <Field field="channel" label="Ứng dụng hoặc kênh xảy ra sự việc" error={errors.channel}>
              <input type="text" maxLength={120} placeholder="Ví dụ: tin nhắn hoặc ứng dụng ngân hàng" {...bind('channel')} />
            </Field>
            <Field field="transaction" label="Mã giao dịch" error={errors.transaction}>
              <input type="text" maxLength={160} placeholder="Nhập mã giao dịch nếu có" {...bind('transaction')} />
            </Field>
            <Field field="amount" label="Số tiền giao dịch (đồng)" error={errors.amount}>
              <input type="text" inputMode="numeric" maxLength={16} placeholder="Ví dụ: 250000" {...bind('amount')} />
            </Field>
          </div>
          <Field field="recipient" label="Người nhận hoặc tài khoản liên quan" error={errors.recipient}>
            <input type="text" maxLength={300} placeholder="Tên người nhận hoặc thông tin nhận diện tài khoản" {...bind('recipient')} />
          </Field>
          <Field field="link" label="Đường dẫn đáng ngờ" error={errors.link}>
            <input type="url" maxLength={2048} placeholder="https://…" {...bind('link')} />
          </Field>
        </div>
      </details>
    </>
  );
}

function ReviewDetails({ incident, files, busy, onEdit }: {
  incident: Incident; files: File[]; busy: boolean; onEdit: (step: Step) => void;
}) {
  const amount = incident.amount ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(incident.amount)) : '';
  const metadata = [
    ['Loại vấn đề', categoryLabels[incident.category as keyof typeof categoryLabels] ?? ''],
    ['Ngày và giờ xảy ra sự việc', incidentTime(incident.occurred)],
    ['Ứng dụng hoặc kênh xảy ra sự việc', incident.channel], ['Mã giao dịch', incident.transaction],
    ['Số tiền', amount], ['Người nhận hoặc tài khoản liên quan', incident.recipient], ['Đường dẫn đáng ngờ', incident.link],
  ].filter(([, value]) => value.trim());

  return (
    <>
      <section className="review-card">
        <div className="review-heading"><h3>Thông tin sự việc</h3>
          <button className="text-button" type="button" disabled={busy} onClick={() => onEdit(0)}>Sửa thông tin</button>
        </div>
        <dl className="review-data">
          {metadata.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <h4>Mô tả sự việc</h4>
        <p className="narrative">{incident.description.trim()}</p>
      </section>
      <section className="review-card">
        <div className="review-heading"><h3>Tài liệu đính kèm</h3>
          <button className="text-button" type="button" disabled={busy} onClick={() => onEdit(1)}>Sửa ảnh đính kèm</button>
        </div>
        {files.length ? <ul className="review-files">{files.map((file, index) =>
          <li key={`${file.name}:${index}`}>{file.name}</li>)}</ul> : <p className="muted">Bạn chưa đính kèm ảnh.</p>}
      </section>
    </>
  );
}

export function CopyCode({ value, label }: { value: string; label: string }) {
  const [notice, setNotice] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Đã sao chép.');
    } catch {
      setNotice('Bạn có thể chọn mã và sao chép thủ công.');
    }
  }
  return (
    <div className="code-row">
      <code>{value}</code>
      <button className="icon-button" type="button" aria-label={label} title={label}
        onClick={() => void copy()}><Clipboard size={18} aria-hidden="true" /></button>
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}

function ReportReceipt({ receipt, heading, onTrack }: {
  receipt: Receipt; heading: React.RefObject<HTMLHeadingElement | null>; onTrack: (code: string) => void;
}) {
  return (
    <section className="surface receipt">
      <CheckCircle2 className="receipt-icon" size={35} aria-hidden="true" />
      <h2 ref={heading} tabIndex={-1}>Gửi yêu cầu thành công</h2>
      <p className="muted">Chúng tôi đã tiếp nhận yêu cầu của bạn. Hãy lưu mã tra cứu để theo dõi trạng thái hoặc bổ sung tài liệu khi được đề nghị.</p>
      <div className="review-card receipt-codes">
        <div><h3>Mã yêu cầu</h3><CopyCode value={receipt.id} label="Sao chép mã yêu cầu" /></div>
        <div><h3>Mã tra cứu</h3><CopyCode value={receipt.lookup_code} label="Sao chép mã tra cứu" /></div>
        <p className="muted">Vui lòng giữ kín mã tra cứu. Người có mã này có thể xem trạng thái yêu cầu của bạn.</p>
      </div>
      <button className="button primary" type="button" onClick={() => onTrack(receipt.lookup_code)}>Tra cứu yêu cầu này</button>
    </section>
  );
}
