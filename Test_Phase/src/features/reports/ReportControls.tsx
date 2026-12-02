import { useEffect, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ApiError, destinationWith, reportListPath, useApiResource } from './api';
import { reportLabel, statuses, type ReportPage, type ReportStatus, type ReportSummary } from './models';

export function StatusBadge({ status }: { status: ReportStatus }) {
  const { tone, label } = statuses[status];
  return <Badge className="report-status" tone={tone}>{label}</Badge>;
}

export function ApiMessage({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const unauthorized = error instanceof ApiError && error.status === 401;
  return (
    <div className="api-message" role="alert">
      <span>{unauthorized ? 'The backend rejected workspace access. Check the API connection in Settings.' : error.message}</span>
      {unauthorized
        ? <a href="#/settings">Workspace access</a>
        : onRetry && <Button onClick={onRetry} variant="ghost">Try again</Button>}
    </div>
  );
}

export function useDebouncedSearch(value: string) {
  const query = value.trim();
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);
  return debounced;
}

export function ReportPicker({ href, reportId, context, reports }: {
  href: string; reportId: string | null; context?: Record<string, string>; reports?: ReportSummary[];
}) {
  return <ReportSelect value={reportId ?? ''} reports={reports} onSelect={(id) => {
    const query = new URLSearchParams(context).toString();
    window.location.hash = id ? destinationWith(href, 'report', id, context) : `${href}${query ? '?' + query : ''}`;
  }} />;
}

export function ReportSelect({ value, onSelect, reports, eligible }: {
  value: string; onSelect: (id: string) => void; reports?: ReportSummary[]; eligible?: (report: ReportSummary) => boolean;
}) {
  const [search, setSearch] = useState('');
  const q = useDebouncedSearch(search);
  const { data, loading, error } = useApiResource<ReportPage>(reports ? null : reportListPath({ q }));
  const matching = reports ? reports.filter((report) => [report.id, report.source_ref, report.description]
    .some((value) => value?.toLowerCase().includes(q.toLowerCase()))) : data?.items ?? [];
  const items = eligible ? matching.filter(eligible) : matching;
  const currentListed = items.some((report) => report.id === value);

  return (
    <>
      <div className="workspace-fields">
        <label>
          Find a report
          <input type="search" maxLength={160} value={search} placeholder="Report ID or keyword"
            onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label>
          Source report
          <select value={value} onChange={(event) => onSelect(event.target.value)}>
            <option value="">{loading ? 'Loading reports…' : 'Select a report'}</option>
            {value && !currentListed && <option value={value}>Current report</option>}
            {items.map((report) => (
              <option key={report.id} value={report.id}>{reportLabel(report)} · {report.description.trim().slice(0, 72)}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <ApiMessage error={error} />}
      {!loading && !error && q && items.length === 0 && <p role="status">No reports match this search.</p>}
    </>
  );
}
