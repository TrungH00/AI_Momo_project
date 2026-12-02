import { ChevronDown } from 'lucide-react';
import { useState, type MouseEventHandler } from 'react';
import reportHubIcon from '../../../assets/report-hub-icon-transparent.png';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import type { WorkspaceDestination } from '../../types/workspace';
import { reportHub, shortcuts } from './destinations';
import { featureShortcuts } from './featureShortcuts';

type WorkspaceNavigationProps = {
  activeDestination: WorkspaceDestination;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
  pendingCount: number | undefined;
};

export function WorkspaceNavigation({ activeDestination, onNavigate, pendingCount }: WorkspaceNavigationProps) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [toggleOpen, setToggleOpen] = useState(false);
  const shortcutsOpen = hoverOpen || focusOpen || toggleOpen;

  function closeShortcuts() {
    setHoverOpen(false);
    setFocusOpen(false);
    setToggleOpen(false);
  }

  const handleNavigate: MouseEventHandler<HTMLAnchorElement> = (event) => {
    closeShortcuts();
    onNavigate(event);
  };

  return (
    <nav className="workspace-nav" aria-label="Workspace">
      <div
        className="workspace-nav__fan"
        data-expanded={shortcutsOpen}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') {
            setHoverOpen(false);
            setToggleOpen(false);
          }
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocusOpen(false);
            setToggleOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && shortcutsOpen) {
            event.currentTarget.querySelector('button')?.focus();
            closeShortcuts();
          }
        }}
      >
        <a
          href={reportHub.href}
          className="workspace-nav__hub"
          data-current-module={activeDestination.href.startsWith(reportHub.href)}
          aria-current={activeDestination.href === reportHub.href ? 'page' : undefined}
          aria-label={pendingCount ? `${reportHub.label}, ${pendingCount} phản ánh chưa xử lý xong` : undefined}
          onClick={handleNavigate}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) setFocusOpen(true);
          }}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') setHoverOpen(true);
          }}
        >
          <span className="workspace-nav__folder">
            <img src={reportHubIcon} alt="" />
            {Boolean(pendingCount) && (
              <Badge className="workspace-nav__badge" tone="pending" aria-hidden="true">{(pendingCount ?? 0) > 99 ? '99+' : pendingCount}</Badge>
            )}
          </span>
          <span>{reportHub.label}</span>
        </a>
        <Button
          className="workspace-nav__toggle"
          variant="ghost"
          aria-label="Workspace shortcuts"
          aria-expanded={shortcutsOpen}
          aria-controls="workspace-shortcuts"
          onClick={() => {
            if (shortcutsOpen) closeShortcuts();
            else setToggleOpen(true);
          }}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
        <ul className="workspace-nav__list" id="workspace-shortcuts" inert={!shortcutsOpen}>
          {featureShortcuts.map(({ href, label, icon }) => (
            <li className="workspace-nav__item" key={href}>
              <a
                href={href}
                className="workspace-nav__shortcut"
                aria-current={activeDestination.href === href ? 'page' : undefined}
                onClick={handleNavigate}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) setFocusOpen(true);
                }}
              >
                <span className="workspace-nav__shortcut-icon">
                  <img src={icon} alt="" />
                </span>
                <span>{label}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {shortcuts.filter(({ href }) => href === '#/settings').map(({ href, label }) => (
        <a
          href={href}
          className="workspace-nav__settings"
          aria-current={activeDestination.href === href ? 'page' : undefined}
          onClick={handleNavigate}
          key={href}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
