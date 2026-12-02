import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronDown, Globe } from 'lucide-react';
import logo from '../../assets/Logo.png';
import { categoryMessages } from './customerApi';
import { LanguageProvider, useLanguage } from './i18n';
import { ReportWizard } from './ReportWizard';
import { ReportTracker } from './ReportTracker';
import './styles.css';

function CustomerPortal() {
  const { language, setLanguage, t } = useLanguage();
  const [view, setView] = useState<'report' | 'track' | 'help'>('report');
  const [lookupCode, setLookupCode] = useState('');
  const [wizardKey, setWizardKey] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const navigated = useRef(false);
  const previousView = useRef<'report' | 'help'>('report');
  const isTracking = view === 'track';
  const pageTitle = t(isTracking ? 'trackTitle' : 'hubTitle');

  useEffect(() => {
    document.title = `${pageTitle} | FraudBridge AI`;
  }, [pageTitle]);

  useEffect(() => {
    if (navigated.current) heading.current?.focus();
  }, [view]);

  function openTracker(code = '') {
    if (view !== 'track') previousView.current = view;
    navigated.current = true;
    setLookupCode(code);
    setView('track');
  }

  function openSupportView(destination: 'report' | 'help') {
    navigated.current = true;
    setLookupCode('');
    setView(destination);
  }

  function startNewRequest() {
    setWizardKey((key) => key + 1);
    openSupportView('report');
  }

  return (
    <>
      <header className="portal-header">
        <div className="portal-header__inner">
          <img className="brand-logo" src={logo} alt="FraudBridge AI" width={752} height={198} />
          <nav aria-label={t('portalNavigation')}>
            {isTracking
              ? <button className="button secondary" type="button" onClick={() => openSupportView(previousView.current)}>{t('back')}</button>
              : <button className="button secondary" type="button" onClick={() => openTracker()}>{t('trackAction')}</button>}
          </nav>
        </div>
      </header>

      <main className="portal-layout">
        <div className="portal-intro">
          <span className="portal-name">{t('hubTitle')}</span>
          <h1 ref={heading} tabIndex={-1}>{t(isTracking ? 'trackTitle' : 'homeHeading')}</h1>
          <p>{t(isTracking ? 'trackDescription' : 'homeDescription')}</p>
          <aside className="privacy-note" aria-label={t('privacyTitle')}>
            <strong>{t('privacyTitle')}</strong>
            <p>{t(isTracking ? 'privacyTrack' : 'privacyReport')}</p>
          </aside>
        </div>

        <div className="portal-work">
          <div hidden={view !== 'report'}>
            <ReportWizard key={wizardKey} onTrack={openTracker} />
          </div>
          {isTracking && <ReportTracker initialCode={lookupCode}
            onHelp={() => openSupportView('help')} onNewRequest={startNewRequest} />}
          {view === 'help' && (
            <section className="surface help-center" aria-labelledby="support-categories">
              <h2 id="support-categories">{t('supportCategories')}</h2>
              <ul className="support-categories">
                {Object.values(categoryMessages).map((category) => <li key={category}>{t(category)}</li>)}
              </ul>
              <button className="button primary" type="button" onClick={startNewRequest}>{t('homeAction')}</button>
            </section>
          )}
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
