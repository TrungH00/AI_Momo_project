import { useRef, useState, type FormEvent } from 'react';
import { incidentTime, requestErrorMessage, sendEvidence, trackReport, validateFiles, type Tracking } from './customerApi';
import { useLanguage } from './i18n';
import type { CopyKey, Message } from './messages';
import { UploadImages } from './UploadImages';

const statusLabels = {
  received: 'statusReceived', in_review: 'statusUnderReview', resolved: 'statusResolved',
} as const satisfies Record<Tracking['status'], CopyKey>;

export function ReportTracker({ initialCode }: { initialCode: string }) {
  const { locale, t } = useLanguage();
  const [code, setCode] = useState(initialCode);
  const [tracking, setTracking] = useState<Tracking>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<'lookup' | 'evidence' | null>(null);
  const [error, setError] = useState<Message>();
  const [notice, setNotice] = useState<CopyKey>();
  const inFlight = useRef(false);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const key = code.trim();
    setTracking(undefined);
    setFiles([]);
    setNotice(undefined);
    if (!/^[a-zA-Z0-9_-]{24,64}$/.test(key)) {
      setError('invalidLookupCode');
      return;
    }
    await perform('lookup', () => trackReport(key));
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !tracking?.evidence_request_id) return;
    const validation = validateFiles(files);
    if (!files.length || validation) {
      setError(validation ?? 'imageRequired');
      return;
    }
    await perform('evidence', () => sendEvidence(tracking, files));
  }

  async function perform(action: 'lookup' | 'evidence', request: () => Promise<Tracking>) {
    inFlight.current = true;
    setBusy(action);
    setError(undefined);
    setNotice(undefined);
    try {
      const result = await request();
      setTracking(result);
      if (action === 'evidence') {
        setFiles([]);
        setNotice('evidenceReceived');
      }
    } catch (failure) {
      setError(requestErrorMessage(failure, 'trackerFallback'));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <section className="surface tracker">
      <h2>{t('trackerHeading')}</h2>
      <form className="tracker-form" onSubmit={(event) => void lookup(event)} noValidate>
        <div className="field">
          <label htmlFor="lookup-code">{t('lookupCode')} <span className="required">{t('required')}</span></label>
          <input id="lookup-code" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={64}
            value={code} disabled={busy !== null} placeholder={t('enterLookupCode')}
            onChange={(event) => {
              setCode(event.target.value);
              setTracking(undefined);
              setFiles([]);
              setError(undefined);
              setNotice(undefined);
            }} />
        </div>
        <button className="button primary" type="submit" disabled={busy !== null}>
          {t(busy === 'lookup' ? 'checking' : 'lookUp')}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{t(error)}</p>}
      {notice && <p className="form-success" role="status">{t(notice)}</p>}
      {tracking && (
        <section className="tracking-result" aria-label={t('requestStatus')}>
          <div className="status-heading">
            <h3>{t('currentStatus')}</h3>
            <span className="status-chip" data-status={tracking.status}>{t(statusLabels[tracking.status])}</span>
          </div>
          <p className="muted">{t('lastUpdated')} <time dateTime={tracking.updated_at}>{incidentTime(tracking.updated_at, locale)}</time></p>
          {tracking.evidence_request_id && (
            <form className="additional-evidence" onSubmit={(event) => void upload(event)}>
              <h3>{t('evidenceRequested')}</h3>
              {tracking.evidence_request && <p className="narrative">{tracking.evidence_request}</p>}
              <UploadImages files={files} onChange={setFiles} disabled={busy !== null} />
              <button className="button primary" type="submit" disabled={busy !== null}>
                {t(busy === 'evidence' ? 'sendingEvidence' : 'sendEvidence')}
              </button>
            </form>
          )}
        </section>
      )}
    </section>
  );
}
