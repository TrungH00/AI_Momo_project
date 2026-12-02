import type { ReactNode } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { reportRoutes } from '../navigation/destinations';
import { featureShortcuts } from '../navigation/featureShortcuts';

export function FeatureLinks({ current }: { current?: string }) {
  return (
    <nav className="report-features" aria-label="Report features">
      {featureShortcuts.map(({ href, icon, label }) => (
        <a className="report-feature" href={href} key={href} aria-label={label} data-tooltip={label}
          aria-current={href === current ? 'page' : undefined}>
          <img src={icon} alt="" />
        </a>
      ))}
    </nav>
  );
}

export function HubSubpage({ title, current, children }: { title: string; current: string; children: ReactNode }) {
  return (
    <section className="report-hub investigation">
      <nav className="investigation-breadcrumb" aria-label="Breadcrumb">
        <a href={reportRoutes.inbox}>Report Hub</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
      </nav>
      <PageHeader title={title} actions={<FeatureLinks current={current} />} />
      {children}
    </section>
  );
}
