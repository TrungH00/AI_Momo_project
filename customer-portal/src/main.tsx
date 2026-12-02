import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronDown, Globe } from 'lucide-react';
import logo from '../../assets/Logo.png';
import { LanguageProvider, useLanguage } from './i18n';
import { ReportWizard } from './ReportWizard';
import { ReportTracker } from './ReportTracker';
import './styles.css';

function CustomerPortal() {
  const { language, setLanguage, t } = useLanguage();
  const [view, setView] = useState<'report' | 'track'>('report');
  const [lookupCode, setLookupCode] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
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
          <aside className="privacy-note" aria-label={t('privacyTitle')}>
            <strong>{t('privacyTitle')}</strong>
            <p>{t(view === 'report' ? 'privacyReport' : 'privacyTrack')}</p>
          </aside>
        </div>

        <div className="portal-work">
          <div hidden={view !== 'report'}>
            <ReportWizard onTrack={openTracker} />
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
