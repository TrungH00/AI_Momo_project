import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, CheckCircle2, ChevronRight, Clipboard } from 'lucide-react';
import {
  categoryMessages, countDescriptionWords, incidentTime, initialIncident, maxDescriptionWords, reportFields,
  requestErrorMessage, submitReport, validateFiles, validateIncident,
  type Incident, type IncidentErrors, type Receipt,
} from './customerApi';
import { useLanguage } from './i18n';
import type { CopyKey, Message } from './messages';
import { UploadImages } from './UploadImages';

const steps = ['stepIncident', 'stepEvidence', 'stepReview'] as const;
type Step = 0 | 1 | 2;

export function ReportWizard({ onTrack }: { onTrack: (code: string) => void }) {
  const { t } = useLanguage();
  const [step, setStep] = useState<Step>(0);
  const [incident, setIncident] = useState<Incident>(initialIncident);
  const [errors, setErrors] = useState<IncidentErrors>({});
  const [files, setFiles] = useState<File[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<Message>();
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
    setError(undefined);
  }

  function selectStep(next: Step) {
    moved.current = true;
    setStep(next);
    setError(undefined);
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
      setError('consentRequired');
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
      setError('reportTooLong');
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const fingerprint = JSON.stringify(fields);
      const last = attempt.current;
      const unchanged = last && last.fingerprint === fingerprint && last.files.length === files.length
        && last.files.every((file, index) => file === files[index]);
      const submission = unchanged ? last : { fingerprint, files, key: crypto.randomUUID() };
      attempt.current = submission;
      const result = await submitReport(fields, files, submission.key);
      setReceipt(result);
      setIncident(initialIncident);
      setFiles([]);
      attempt.current = null;
    } catch (failure) {
      setError(requestErrorMessage(failure, 'submitFallback'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (receipt) return <ReportReceipt receipt={receipt} heading={heading} onTrack={onTrack} />;

  return (
    <section className="surface" aria-label={t('homeAction')}>
      <ol className="progress" aria-label={t('progress')}>
        {steps.map((label, index) => (
          <li key={label} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
            <span className="progress-marker" aria-hidden="true">
              {index < step ? <Check size={14} strokeWidth={2.5} /> : index + 1}
            </span>
            <span className="progress-label">{t(label)}</span>
          </li>
        ))}
      </ol>
      <form className="wizard-form" onSubmit={(event) => void advance(event)} noValidate>
        <h2 tabIndex={-1} ref={heading}>{t(steps[step])}</h2>
        {step === 0 && <IncidentFields incident={incident} errors={errors} change={change} />}
        {step === 1 && (
          <>
            <p className="muted form-help">{t('evidenceHelp')}</p>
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
                onChange={(event) => { setAgreed(event.target.checked); setError(undefined); }} />
              <span>{t('consent')}</span>
            </label>
          </>
        )}
        {error && <p className="form-error" role="alert">{t(error)}</p>}
        <div className="form-actions">
          {step > 0 && <button className="button secondary" type="button" disabled={busy}
            onClick={() => selectStep(step === 2 ? 1 : 0)}>{t('back')}</button>}
          <button className="button primary" type="submit" disabled={busy}>
            {t(busy ? 'sending' : step === 2 ? 'submit' : 'continue')}
          </button>
        </div>
      </form>
    </section>
  );
}

function Field({ field, label, required, help, error, children }: {
  field: keyof Incident; label: string; required?: boolean; help?: CopyKey; error?: CopyKey; children: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="field">
      <label htmlFor={`incident-${field}`}>
        {label} {required && <span className="required">{t('required')}</span>}
      </label>
      {help && <p className="muted form-help" id={`incident-${field}-help`}>{t(help)}</p>}
      {children}
      {error && <p className="field-error" id={`incident-${field}-error`} role="alert">{t(error)}</p>}
    </div>
  );
}

function IncidentFields({ incident, errors, change }: {
  incident: Incident; errors: IncidentErrors; change: (field: keyof Incident, value: string) => void;
}) {
  const { t } = useLanguage();
  const wordCount = countDescriptionWords(incident.description);

  function bind(field: keyof Incident) {
    const id = `incident-${field}`;
    const descriptions = field === 'description' ? [`${id}-help`, `${id}-count`] : [];
    if (errors[field]) descriptions.push(`${id}-error`);
    return {
      id, value: incident[field],
      'aria-invalid': errors[field] ? true : undefined,
      'aria-describedby': descriptions.join(' ') || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        change(field, event.target.value),
    };
  }
  return (
    <>
      <Field field="category" label={t('categoryQuestion')} required error={errors.category}>
        <div className="category-select">
          <select required {...bind('category')}>
            <option value="" disabled>{t('categoryPlaceholder')}</option>
            {Object.entries(categoryMessages).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </select>
          <ChevronRight size={19} aria-hidden="true" />
        </div>
      </Field>
      <Field field="description" label={t('description')} required help="descriptionHelp" error={errors.description}>
        <textarea required rows={6} maxLength={9000} placeholder={t('descriptionPlaceholder')} {...bind('description')} />
        <p id="incident-description-count" className="muted description-count" data-over-limit={wordCount > maxDescriptionWords}>
          {t({ key: 'descriptionWordCount', values: { count: String(wordCount), limit: String(maxDescriptionWords) } })}
        </p>
      </Field>
      <details className="incident-details" open={Boolean(incident.occurred || incident.channel || incident.transaction
        || incident.amount || incident.recipient || incident.link) || undefined}>
        <summary>{t('additionalDetails')} <span className="optional">{t('optional')}</span></summary>
        <div className="incident-details__fields">
          <div className="field-grid">
            <Field field="occurred" label={t('incidentDate')} error={errors.occurred}>
              <input type="datetime-local" {...bind('occurred')} />
            </Field>
            <Field field="channel" label={t('channel')} error={errors.channel}>
              <input type="text" maxLength={120} placeholder={t('channelPlaceholder')} {...bind('channel')} />
            </Field>
            <Field field="transaction" label={t('transactionId')} error={errors.transaction}>
              <input type="text" maxLength={160} placeholder={t('transactionPlaceholder')} {...bind('transaction')} />
            </Field>
            <Field field="amount" label={t('transactionAmount')} error={errors.amount}>
              <input type="text" inputMode="numeric" maxLength={16} placeholder={t('amountPlaceholder')} {...bind('amount')} />
            </Field>
          </div>
          <Field field="recipient" label={t('recipient')} error={errors.recipient}>
            <input type="text" maxLength={300} placeholder={t('recipientPlaceholder')} {...bind('recipient')} />
          </Field>
          <Field field="link" label={t('suspiciousLink')} error={errors.link}>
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
  const { locale, t } = useLanguage();
  const category = categoryMessages[incident.category as keyof typeof categoryMessages];
  const amount = incident.amount ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(Number(incident.amount)) : '';
  const metadata = [
    [t('categoryLabel'), category ? t(category) : ''],
    [t('incidentDate'), incidentTime(incident.occurred, locale)],
    [t('channel'), incident.channel], [t('transactionId'), incident.transaction],
    [t('amount'), amount], [t('recipient'), incident.recipient], [t('suspiciousLink'), incident.link],
  ].filter(([, value]) => value.trim());

  return (
    <>
      <section className="review-card">
        <div className="review-heading"><h3>{t('stepIncident')}</h3>
          <button className="text-button" type="button" disabled={busy} onClick={() => onEdit(0)}>{t('editIncident')}</button>
        </div>
        <dl className="review-data">
          {metadata.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <h4>{t('description')}</h4>
        <p className="narrative">{incident.description.trim()}</p>
      </section>
      <section className="review-card">
        <div className="review-heading"><h3>{t('stepEvidence')}</h3>
          <button className="text-button" type="button" disabled={busy} onClick={() => onEdit(1)}>{t('editEvidence')}</button>
        </div>
        {files.length ? <ul className="review-files">{files.map((file, index) =>
          <li key={`${file.name}:${index}`}>{file.name}</li>)}</ul> : <p className="muted">{t('noImages')}</p>}
      </section>
    </>
  );
}

export function CopyCode({ value, label }: { value: string; label: string }) {
  const { t } = useLanguage();
  const [notice, setNotice] = useState<CopyKey>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('copied');
    } catch {
      setNotice('copyFallback');
    }
  }
  return (
    <div className="code-row">
      <code>{value}</code>
      <button className="icon-button" type="button" aria-label={label} title={label}
        onClick={() => void copy()}><Clipboard size={18} aria-hidden="true" /></button>
      {notice && <small role="status">{t(notice)}</small>}
    </div>
  );
}

function ReportReceipt({ receipt, heading, onTrack }: {
  receipt: Receipt; heading: React.RefObject<HTMLHeadingElement | null>; onTrack: (code: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <section className="surface receipt">
      <CheckCircle2 className="receipt-icon" size={35} aria-hidden="true" />
      <h2 ref={heading} tabIndex={-1}>{t('receiptHeading')}</h2>
      <p className="muted">{t('receiptDescription')}</p>
      <div className="review-card receipt-codes">
        <div><h3>{t('reportId')}</h3><div className="code-row"><code>{receipt.id}</code></div></div>
        <div><h3>{t('lookupCode')}</h3><CopyCode value={receipt.lookup_code} label={t('copyLookupCode')} /></div>
        <p className="muted">{t('keepLookupCode')}</p>
      </div>
      <button className="button primary" type="button" onClick={() => onTrack(receipt.lookup_code)}>{t('trackReceipt')}</button>
    </section>
  );
}
