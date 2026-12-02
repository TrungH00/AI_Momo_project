import { ChevronLeft, ChevronRight, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { reportRoutes } from '../navigation/destinations';
import { jsonRequest, reportListPath, useApiResource, useFraudBridgeApi } from './api';
import { BATCH_KEY, BATCH_LIMIT, BATCH_URL } from './BatchAnalysis';
import { InvestigationQueue } from './InvestigationQueue';
import { reportStatuses, sources, statuses, type Priority, type ReportPage, type ReportSource, type ReportStatus } from './models';
import { ApiMessage, useDebouncedSearch } from './ReportControls';
import { ReportDialog } from './ReportDialog';
import { ReportList } from './ReportList';

const tabs = ['all', ...reportStatuses] as const;
type Tab = typeof tabs[number];

const pageSize = 25;

type ReportHubProps = {
  initialReportId: string | null;
  pendingCount: number | undefined;
};

export function ReportHub({ initialReportId, pendingCount }: ReportHubProps) {
  const [mode, setMode] = useState<'work' | 'reports'>(initialReportId ? 'reports' : 'work');
  const [openedIntake, setOpenedIntake] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const [status, setStatus] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<ReportSource | ''>('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [openReport, setOpenReport] = useState(initialReportId);
  const [actionError, setActionError] = useState<Error>();
  const { request, refresh, intakeReportId } = useFraudBridgeApi();

  const q = useDebouncedSearch(search);
  const filters = { q, source: source || undefined, priority: priority || undefined, duplicatesOnly };
  const filterCount = Number(Boolean(source)) + Number(Boolean(priority)) + Number(duplicatesOnly);
  const selectedStatus = status === 'all' ? undefined : status;
  const records = useApiResource<ReportPage>(mode === 'reports' ? reportListPath({
    ...filters, status: selectedStatus, limit: pageSize, offset: page * pageSize,
  }) : null);
  const received = useApiResource<ReportPage>(
    mode === 'reports' && (q || filterCount) ? reportListPath({ ...filters, status: 'received', limit: 1 }) : null,
  );
  const inReview = useApiResource<ReportPage>(mode === 'reports' ? reportListPath({ ...filters, status: 'in_review', limit: 1 }) : null);
  const resolved = useApiResource<ReportPage>(mode === 'reports' ? reportListPath({ ...filters, status: 'resolved', limit: 1 }) : null);
  const counts: Record<ReportStatus, number | undefined> = {
    received: q || filterCount ? received.data?.total : pendingCount,
    in_review: inReview.data?.total,
    resolved: resolved.data?.total,
  };
  if (selectedStatus && records.data) counts[selectedStatus] = records.data.total;
  const totals = Object.values(counts);
  const allCount = status === 'all'
    ? records.data?.total
    : totals.every((total) => total !== undefined)
      ? totals.reduce<number>((sum, total) => sum + (total ?? 0), 0)
      : undefined;

  useEffect(() => {
    if (!records.data || records.loading) return;
    const lastPage = Math.max(0, Math.ceil(records.data.total / pageSize) - 1);
    if (page > lastPage) setPage(lastPage);
  }, [page, records.data, records.loading]);

  function selectStatus(nextStatus: Tab) {
    setStatus(nextStatus);
    setPage(0);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextTab = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (nextTab === undefined) return;
    event.preventDefault();
    selectStatus(tabs[nextTab]);
    event.currentTarget.parentElement?.querySelectorAll('button')[nextTab].focus();
  }

  async function startBatch() {
    setStarting(true);
    setActionError(undefined);
    try {
      await request(BATCH_URL, jsonRequest('POST', { report_ids: selected }));
      sessionStorage.setItem(BATCH_KEY, selected.join(','));
      window.location.hash = `${reportRoutes.analysis}?batch=1`;
    } catch (failure) {
      setActionError(failure as Error);
    } finally {
      setStarting(false);
    }
  }

  const { data, error, loading } = records;
  const hasFilters = Boolean(q || filterCount || selectedStatus);
  const reportCount = data?.items.length ?? 0;
  const emptyMessage = loading ? 'Đang tải phản ánh…'
    : error ? 'Chưa tải được phản ánh.'
      : hasFilters ? 'Không có phản ánh phù hợp.' : 'Chưa có phản ánh.';

  return (
    <section className="report-hub">
      <PageHeader title="Report Hub" />
      {intakeReportId && intakeReportId !== openedIntake && (
        <div className="workspace-message workspace-links">
          <span role="status">Có phản ánh mới từ cổng người dùng.</span>
          <Button onClick={() => { setOpenedIntake(intakeReportId); setOpenReport(intakeReportId); }}>Mở phản ánh</Button>
        </div>
      )}
      <div className="workspace-links" role="group" aria-label="Cách xem hàng chờ">
        <Button variant={mode === 'work' ? 'primary' : 'secondary'} aria-pressed={mode === 'work'} onClick={() => setMode('work')}>Theo vụ việc</Button>
        <Button variant={mode === 'reports' ? 'primary' : 'secondary'} aria-pressed={mode === 'reports'} onClick={() => setMode('reports')}>Từng phản ánh</Button>
      </div>
      {mode === 'work' ? <InvestigationQueue mode="hub" onOpenReport={setOpenReport} /> : <>

      <div className="report-tabs" role="tablist" aria-label="Report status">
        {tabs.map((tab, index) => {
          const count = tab === 'all' ? allCount : counts[tab];
          return (
            <button
              className="report-tab"
              type="button"
              key={tab}
              role="tab"
              id={`reports-tab-${tab}`}
              aria-controls="report-panel"
              aria-selected={status === tab}
              tabIndex={status === tab ? 0 : -1}
              onClick={() => selectStatus(tab)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {tab === 'all' ? 'Tất cả' : statuses[tab].label}
              {count !== undefined && (
                <span className={`report-tab__count report-tab__count--${tab}`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div id="report-panel" role="tabpanel" aria-labelledby={`reports-tab-${status}`}>
        <div className="report-toolbar" role="group" aria-label="Report tools">
          <div className="report-toolbar__search">
            <label className="report-search">
              <Search size={17} aria-hidden="true" />
              <input
                aria-label="Tìm phản ánh"
                type="search"
                placeholder="Tìm theo mã hoặc nội dung"
                maxLength={160}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(0);
                }}
              />
            </label>
          </div>
          <div className="report-toolbar__actions">
            <details className="report-filters">
              <summary className="button button--secondary">
                <SlidersHorizontal size={16} aria-hidden="true" />
                Bộ lọc{filterCount > 0 && <span className="report-tab__count">{filterCount}</span>}
              </summary>
              <div className="report-filters__panel">
                <label>
                  Kênh gửi
                  <select
                    value={source}
                    onChange={(event) => {
                      setSource(event.target.value as ReportSource | '');
                      setPage(0);
                    }}
                  >
                    <option value="">Tất cả kênh</option>
                    {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label>
                  Mức ưu tiên
                  <select
                    value={priority}
                    onChange={(event) => {
                      setPriority(event.target.value as Priority | '');
                      setPage(0);
                    }}
                  >
                    <option value="">Tất cả mức</option>
                    <option value="01">01 · Cao</option>
                    <option value="02">02 · Vừa</option>
                    <option value="03">03 · Thấp</option>
                  </select>
                </label>
                <label className="workspace-check">
                  <input
                    type="checkbox"
                    checked={duplicatesOnly}
                    onChange={(event) => {
                      setDuplicatesOnly(event.target.checked);
                      setPage(0);
                    }}
                  />
                  Chỉ phản ánh có thể trùng
                </label>
                <Button
                  variant="ghost"
                  disabled={filterCount === 0}
                  onClick={() => {
                    setSource('');
                    setPriority('');
                    setDuplicatesOnly(false);
                    setPage(0);
                  }}
                >
                  Xóa bộ lọc
                </Button>
              </div>
            </details>
            <Button onClick={refresh} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'report-refresh--busy' : undefined} aria-hidden="true" />
              Làm mới
            </Button>
          </div>
        </div>

        {error && <ApiMessage error={error} onRetry={refresh} />}
        {actionError && <ApiMessage error={actionError} />}
        {selected.length > 0 && <div className="workspace-links">
          <span role="status">Đã chọn {selected.length} phản ánh</span>
          <Button variant="primary" disabled={starting} onClick={() => void startBatch()}>Phân tích cùng nhau</Button>
          <Button variant="ghost" onClick={() => setSelected([])}>Bỏ chọn</Button>
        </div>}
        <ReportList
          reports={data?.items ?? []}
          loading={loading}
          emptyMessage={emptyMessage}
          onOpen={setOpenReport}
          selected={selected}
          onToggle={(id) => setSelected((items) => items.includes(id) ? items.filter((item) => item !== id) :
            items.length < BATCH_LIMIT ? [...items, id] : items)}
          onSelectPage={(ids, checked) => setSelected((items) => checked ? [...new Set([...items, ...ids])].slice(0, BATCH_LIMIT) :
            items.filter((id) => !ids.includes(id)))}
          limitReached={selected.length >= BATCH_LIMIT}
        />

        {data && reportCount > 0 && (
          <div className="report-pagination">
            <span role="status">
              {data.offset + 1}–{data.offset + reportCount} / {data.total} phản ánh
            </span>
            <div>
              <Button className="report-icon-button" variant="ghost" aria-label="Previous page" disabled={loading || page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={18} aria-hidden="true" />
              </Button>
              <Button className="report-icon-button" variant="ghost" aria-label="Next page" disabled={loading || data.offset + data.limit >= data.total} onClick={() => setPage(page + 1)}>
                <ChevronRight size={18} aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
      </>}
      {openReport && <ReportDialog key={openReport} reportId={openReport} onClose={() => setOpenReport(null)} />}
    </section>
  );
}
