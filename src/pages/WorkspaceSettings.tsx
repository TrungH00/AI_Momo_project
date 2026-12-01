import { Button } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { ApiError, reportListPath, useApiResource, useFraudBridgeApi } from '../features/reports/api';
import type { ReportPage } from '../features/reports/models';

export function WorkspaceSettings() {
  const { refresh } = useFraudBridgeApi();
  const { data, loading, error } = useApiResource<ReportPage>(reportListPath({ limit: 1 }));
  const disconnected = error instanceof ApiError && error.status === 401;

  return (
    <>
      <PageHeader title="Settings" />
      <section className="workspace-section">
        <h2>Workspace access</h2>
        {loading ? <p role="status">Checking the API connection…</p>
          : error ? (
            <p role="alert">
              {disconnected ? 'The API proxy could not authorize this workspace.' : error.message}
            </p>
          ) : data && <p role="status">Connected to FraudBridge API. {data.total} reports available.</p>}
        <Button onClick={refresh} disabled={loading}>Check connection</Button>
      </section>
    </>
  );
}
