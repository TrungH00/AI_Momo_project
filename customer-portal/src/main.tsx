import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronDown, Globe, ShieldCheck } from 'lucide-react';
import logo from '../../assets/Logo.png';
import { LanguageProvider, useLanguage } from './i18n';
import { ReportWizard } from './ReportWizard';
import { ReportTracker } from './ReportTracker';
import './styles.css';

const privacyAnchors = [
  'top-left', 'top-center', 'top-right', 'middle-left', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
] as const;

function CustomerPortal() {
  const { language, setLanguage, t } = useLanguage();
  const [view, setView] = useState<'report' | 'track'>('report');
  const [lookupCode, setLookupCode] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const requestForm = useRef<HTMLDivElement>(null);
  const navigated = useRef(false);
  const pageTitle = t(view === 'report' ? 'hubTitle' : 'trackTitle');

  useEffect(() => {
    document.title = `${pageTitle} | FraudBridge AI`;
  }, [pageTitle]);

  useEffect(() => {
    if (navigated.current) heading.current?.focus();
  }, [view]);

  function openTracker(code = '') {
    navigated.current = true;
    setLookupCode(code);
    setView('track');
  }

  return (
    <>
      <header className="portal-header">
        <div className="portal-header__inner">
          <img className="brand-logo" src={logo} alt="FraudBridge AI" width={752} height={198} />
          <nav aria-label={t('portalNavigation')}>
            {view === 'report'
              ? <button className="button secondary" type="button" onClick={() => openTracker()}>{t('trackAction')}</button>
              : <button className="button secondary" type="button" onClick={() => { setLookupCode(''); setView('report'); }}>{t('backToHub')}</button>}
          </nav>
        </div>
      </header>

      <main className="portal-layout">
        <div className="portal-intro">
          <span className="portal-name">{t('hubTitle')}</span>
          <h1 ref={heading} tabIndex={-1}>{t(view === 'report' ? 'homeHeading' : 'trackTitle')}</h1>
          <p>{t(view === 'report' ? 'homeDescription' : 'trackDescription')}</p>
          {view === 'report' && !submitted && (
            <button className="button primary intro-action" type="button"
              onClick={() => requestForm.current?.querySelector('h2')?.focus()}>
              {t('homeAction')}
            </button>
          )}
          <aside className="privacy-note" aria-label={t('privacyTitle')}>
            <span className="privacy-frame" aria-hidden="true">
              <span className="privacy-frame__handle" data-edge="top" />
              <span className="privacy-frame__handle" data-edge="bottom" />
              {privacyAnchors.map((anchor) => (
                <span className="privacy-frame__anchor" data-anchor={anchor} key={anchor} />
              ))}
            </span>
            <ShieldCheck size={23} aria-hidden="true" />
            <div><strong>{t('privacyTitle')}</strong>
              <p>{t(view === 'report' ? 'privacyReport' : 'privacyTrack')}</p>
            </div>
          </aside>
        </div>

        <div className="portal-work">
          <div ref={requestForm} hidden={view !== 'report'}>
            <ReportWizard onTrack={openTracker} onSubmitted={() => setSubmitted(true)} />
          </div>
          {view === 'track' && <ReportTracker initialCode={lookupCode} />}
        </div>
      </main>
      <div className="language-switcher">
        <Globe size={17} aria-hidden="true" />
        <select aria-label={t('language')} value={language}
          onChange={(event) => setLanguage(event.target.value === 'en' ? 'en' : 'vi')}>
          <option value="vi">{t('vietnamese')}</option>
          <option value="en">{t('english')}</option>
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><LanguageProvider><CustomerPortal /></LanguageProvider></StrictMode>,
);
