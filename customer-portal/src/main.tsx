import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ShieldCheck } from 'lucide-react';
import logo from '../../assets/Logo.png';
import { ReportWizard } from './ReportWizard';
import { ReportTracker } from './ReportTracker';
import './styles.css';

const privacyAnchors = [
  'top-left', 'top-center', 'top-right', 'middle-left', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
] as const;

function CustomerPortal() {
  const [view, setView] = useState<'report' | 'track'>('report');
  const [lookupCode, setLookupCode] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const requestForm = useRef<HTMLDivElement>(null);
  const navigated = useRef(false);

  useEffect(() => {
    document.title = `${view === 'report' ? 'Trung tâm hỗ trợ' : 'Tra cứu yêu cầu hỗ trợ'} | FraudBridge AI`;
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
          <nav aria-label="Điều hướng hỗ trợ">
            {view === 'report'
              ? <button className="button secondary" type="button" onClick={() => openTracker()}>Tra cứu yêu cầu</button>
              : <button className="button secondary" type="button" onClick={() => { setLookupCode(''); setView('report'); }}>Về trang hỗ trợ</button>}
          </nav>
        </div>
      </header>

      <main className="portal-layout">
        <div className="portal-intro">
          <span className="portal-name">Trung tâm hỗ trợ</span>
          <h1 ref={heading} tabIndex={-1}>{view === 'report' ? 'Chúng tôi luôn sẵn sàng hỗ trợ bạn.' : 'Tra cứu yêu cầu hỗ trợ'}</h1>
          <p>{view === 'report'
            ? 'Bạn đang gặp vấn đề với giao dịch, nghi ngờ lừa đảo hoặc phát hiện hoạt động bất thường? Hãy chia sẻ với chúng tôi để được hỗ trợ kịp thời.'
            : 'Nhập mã tra cứu bạn nhận được khi gửi yêu cầu để xem tiến độ hoặc bổ sung tài liệu nếu được đề nghị.'}</p>
          {view === 'report' && !submitted && (
            <button className="button primary intro-action" type="button"
              onClick={() => requestForm.current?.querySelector('h2')?.focus()}>
              Gửi yêu cầu hỗ trợ
            </button>
          )}
          <aside className="privacy-note" aria-label="Bảo vệ thông tin cá nhân">
            <span className="privacy-frame" aria-hidden="true">
              <span className="privacy-frame__handle" data-edge="top" />
              <span className="privacy-frame__handle" data-edge="bottom" />
              {privacyAnchors.map((anchor) => (
                <span className="privacy-frame__anchor" data-anchor={anchor} key={anchor} />
              ))}
            </span>
            <ShieldCheck size={23} aria-hidden="true" />
            <div><strong>Bảo vệ thông tin cá nhân</strong>
              <p>{view === 'report'
                ? 'Bạn không cần cung cấp mật khẩu, mã OTP hay mã PIN. Hãy che thông tin cá nhân không liên quan trong ảnh đính kèm.'
                : 'Hãy giữ kín mã tra cứu để bảo vệ thông tin trong yêu cầu của bạn.'}</p>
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
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><CustomerPortal /></StrictMode>);
