import { useRef, type MouseEvent, type ReactNode } from 'react';
import logo from '../../assets/Logo.png';
import { reportHub } from '../features/navigation/destinations';
import { WorkspaceNavigation } from '../features/navigation/WorkspaceNavigation';
import type { WorkspaceDestination } from '../types/workspace';

type AppLayoutProps = {
  activeDestination: WorkspaceDestination;
  children: ReactNode;
  pendingCount: number | undefined;
};

export function AppLayout({ activeDestination, children, pendingCount }: AppLayoutProps) {
  const mainRef = useRef<HTMLElement>(null);

  function handleNavigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    mainRef.current?.focus();
  }

  return (
    <div className="app-layout">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <aside className="sidebar">
        <div className="sidebar__header">
          <a className="brand" href={reportHub.href} onClick={handleNavigate}>
            <img src={logo} alt="FraudBridge AI" width={752} height={198} />
          </a>
        </div>
        <WorkspaceNavigation
          activeDestination={activeDestination}
          onNavigate={handleNavigate}
          pendingCount={pendingCount}
        />
      </aside>
      <main
        className="main-content"
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        aria-labelledby="page-title"
      >
        <div className="main-content__inner">{children}</div>
      </main>
    </div>
  );
}
