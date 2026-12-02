import type { WorkspaceDestination } from '../../types/workspace';

export const reportRoutes = {
  inbox: '#/report-hub',
  analysis: '#/report-hub/analysis',
  link: '#/report-hub/link',
  case: '#/report-hub/case',
} as const;

export const reportHub = {
  href: reportRoutes.inbox,
  label: 'Report Hub',
} satisfies WorkspaceDestination;

export const shortcuts = [
  {
    href: reportRoutes.analysis,
    label: 'AI Analysis',
  },
  {
    href: reportRoutes.link,
    label: 'Link Intelligence',
  },
  {
    href: reportRoutes.case,
    label: 'Case Workspace',
  },
  {
    href: '#/settings',
    label: 'Settings',
  },
] as const satisfies readonly WorkspaceDestination[];

export const destinations = [reportHub, ...shortcuts];
