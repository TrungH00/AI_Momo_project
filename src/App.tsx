import { useEffect } from 'react';
import { CaseWorkspace } from './features/reports/CaseWorkspace';
import { ReportHub } from './features/reports/ReportHub';
import { AnalysisPage } from './features/reports/AnalysisPage';
import { LinkIntelligencePage } from './features/reports/LinkIntelligencePage';
import { reportRoutes } from './features/navigation/destinations';
import { FraudBridgeApiProvider, reportListPath, useApiResource } from './features/reports/api';
import type { ReportPage } from './features/reports/models';
import { useWorkspaceDestination } from './hooks/useWorkspaceDestination';
import { AppLayout } from './layouts/AppLayout';
import { WorkspaceSettings } from './pages/WorkspaceSettings';

function Workspace() {
  const { destination, params } = useWorkspaceDestination();
  const { data } = useApiResource<ReportPage>(reportListPath({ status: 'received', limit: 1 }));
  const pendingCount = data?.total;
  const reportId = params.get('report');
  const caseId = params.get('case');

  useEffect(() => {
    document.title = `${destination.label} | FraudBridge AI`;
  }, [destination.label]);

  const page = {
    [reportRoutes.inbox]: () => <ReportHub key={reportId ?? 'inbox'} pendingCount={pendingCount} initialReportId={reportId} />,
    [reportRoutes.analysis]: () => <AnalysisPage reportId={reportId} entityId={params.get('entity')} />,
    [reportRoutes.link]: () => <LinkIntelligencePage reportId={reportId} caseId={caseId} />,
    [reportRoutes.case]: () => <CaseWorkspace reportId={reportId} relatedId={params.get('related')} caseId={caseId} />,
    '#/settings': () => <WorkspaceSettings />,
  }[destination.href];

  return (
    <AppLayout activeDestination={destination} pendingCount={pendingCount}>
      {page()}
    </AppLayout>
  );
}

export function App() {
  return <FraudBridgeApiProvider><Workspace /></FraudBridgeApiProvider>;
}
