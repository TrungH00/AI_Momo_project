import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Circle, Clock } from 'lucide-react';
import { incidentTime, localizedSupportResponse, requestErrorMessage, sendEvidence, trackReport, validateFiles, type TrackingResult } from './customerApi';
import { useLanguage } from './i18n';
import type { CopyKey, Message } from './messages';
import { UploadImages } from './UploadImages';

const statusLabels = {
  received: 'statusReceived', in_review: 'statusUnderReview', resolved: 'statusResolved',
} as const satisfies Record<TrackingResult['status'], CopyKey>;

const stageStates = {
  complete: { label: 'stageComplete', Icon: Check },
  active: { label: 'stageActive', Icon: Clock },
  pending: { label: 'stagePending', Icon: Circle },
} as const;

function ReportProgress({ tracking }: { tracking: TrackingResult }) {
  const { locale, t } = useLanguage();
  const stages = [
    { label: 'statusReceived', at: tracking.received_at, state: 'complete' },
    {
      label: 'statusUnderReview', at: tracking.evaluation_started_at,
      state: tracking.step === 3 ? 'complete' : tracking.step === 2 ? 'active' : 'pending',
    },
    {
      label: 'statusResultReturned', at: tracking.response?.updated_at,
      state: tracking.response ? 'complete' : 'pending',
    },
  ] as const;

  return (
    <ol className="tracking-progress" aria-label={t('trackingProgress')}>
      {stages.map(({ label, at, state }) => {
        const { Icon, label: stateLabel } = stageStates[state];
        return (
          <li key={label} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
            <span className="progress-marker"><Icon size={15} aria-hidden="true" /></span>
            <div className="tracking-stage">
              <strong>{t(label)}</strong>
              {at ? <time dateTime={at}>{incidentTime(at, locale)}</time>
                : state !== 'pending' && <span>{t('stageTimeUnavailable')}</span>}
            </div>
            <span className="stage-state">{t(stateLabel)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ReportTracker({ initialCode, onHelp, onNewRequest }: {
  initialCode: string; onHelp: () => void; onNewRequest: () => void;
}) {
  const { language, locale, t } = useLanguage();
  const [code, setCode] = useState(initialCode);
  const [tracking, setTracking] = useState<TrackingResult>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<'lookup' | 'evidence' | null>(null);
  const [error, setError] = useState<Message>();
  const [notice, setNotice] = useState<CopyKey>();
  const inFlight = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const reportId = tracking?.id;
  const response = tracking?.response;
  const responseText = response && localizedSupportResponse(response.message, language);

  useEffect(() => {
    if (reportId) resultHeading.current?.focus();
  }, [reportId]);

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
    await perform('evidence', async () => ({ ...tracking, ...await sendEvidence(tracking, files) }));
  }

  async function perform(action: 'lookup' | 'evidence', request: () => Promise<TrackingResult>) {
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
        <section className="tracking-result" aria-labelledby="tracking-report-id">
          <div className="tracking-id">
            <h3 id="tracking-report-id" ref={resultHeading} tabIndex={-1}>{t('reportId')}</h3>
            <div className="code-row"><code>{tracking.id}</code></div>
          </div>
          <div className="status-heading">
            <h3>{t('currentStatus')}</h3>
            <span className="status-chip" data-status={tracking.status}>
              {t(tracking.response ? 'statusResultReturned' : statusLabels[tracking.status])}
            </span>
          </div>
          <p className="muted">{t('lastUpdated')} <time dateTime={tracking.updated_at}>{incidentTime(tracking.updated_at, locale)}</time></p>
          <ReportProgress tracking={tracking} />
          <section className="support-response" aria-labelledby="support-response-title">
            <h3 id="support-response-title">{t('supportResponse')}</h3>
            {response && responseText ? (
              <>
                <p className="narrative" dir="auto" lang={responseText.lang}>{responseText.text}</p>
                <p className="muted">{t('lastUpdated')}{' '}
                  <time dateTime={response.updated_at}>{incidentTime(response.updated_at, locale)}</time>
                </p>
              </>
            ) : <p className="muted">{t(tracking.status === 'resolved' ? 'responseUnpublished' : 'responsePending')}</p>}
          </section>
          {tracking.evidence_request_id && (
            <form className="additional-evidence" onSubmit={(event) => void upload(event)}>
              <h3>{t('evidenceRequested')}</h3>
              {tracking.evidence_request && <p className="narrative" dir="auto">{tracking.evidence_request}</p>}
              <UploadImages files={files} onChange={setFiles} disabled={busy !== null} />
              <button className="button primary" type="submit" disabled={busy !== null}>
                {t(busy === 'evidence' ? 'sendingEvidence' : 'sendEvidence')}
              </button>
            </form>
          )}
          <div className="tracking-actions">
            <button className="button secondary" type="button" disabled={busy !== null} onClick={onHelp}>{t('backToHub')}</button>
            <button className="button primary" type="button" disabled={busy !== null} onClick={onNewRequest}>{t('newRequest')}</button>
          </div>
        </section>
      )}
    </section>
  );
}
