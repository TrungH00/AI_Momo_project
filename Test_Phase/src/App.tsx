import { useEffect } from 'react';
import { CaseWorkspace } from './features/reports/CaseWorkspace';
import { ReportHub } from './features/reports/ReportHub';
import { AnalysisPage } from './features/reports/AnalysisPage';
import { LinkIntelligencePage } from './features/reports/LinkIntelligencePage';
import { reportRoutes } from './features/navigation/destinations';
import { FraudBridgeApiProvider, useApiResource } from './features/reports/api';
import type { ReportStatus } from './features/reports/models';
import { useWorkspaceDestination } from './hooks/useWorkspaceDestination';
import { AppLayout } from './layouts/AppLayout';
import { WorkspaceSettings } from './pages/WorkspaceSettings';

function Workspace() {
  const { destination, params } = useWorkspaceDestination();
  const { data } = useApiResource<{ statuses: Partial<Record<ReportStatus, number>> }>('/api/workspace/overview');
  const pendingCount = data ? data.statuses.received ?? 0 : undefined;
  const unresolved = data ? (data.statuses.received ?? 0) + (data.statuses.in_review ?? 0) : undefined;
  const reportId = params.get('report');
  const caseId = params.get('case');

  useEffect(() => {
    document.title = `${destination.label} | FraudBridge AI`;
  }, [destination.label]);

  const page = {
    [reportRoutes.inbox]: () => <ReportHub key={reportId ?? 'inbox'} pendingCount={pendingCount} initialReportId={reportId} />,
    [reportRoutes.analysis]: () => <AnalysisPage reportId={reportId} entityId={params.get('entity')}
      batch={params.has('batch')} fromBatch={params.get('from') === 'batch'} />,
    [reportRoutes.link]: () => <LinkIntelligencePage reportId={reportId} caseId={caseId} peerId={params.get('peer')} linkType={params.get('type')} />,
    [reportRoutes.case]: () => <CaseWorkspace reportId={reportId} relatedId={params.get('related')} caseId={caseId} />,
    '#/settings': () => <WorkspaceSettings />,
  }[destination.href];

  return (
    <AppLayout activeDestination={destination} pendingCount={unresolved}>
      {page()}
    </AppLayout>
  );
}

export function App() {
  return <FraudBridgeApiProvider><Workspace /></FraudBridgeApiProvider>;
}
