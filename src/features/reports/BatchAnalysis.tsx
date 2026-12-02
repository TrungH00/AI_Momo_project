import { useEffect, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { reportRoutes } from '../navigation/destinations';
import { destinationWith, jsonRequest, useApiResource, useFraudBridgeApi } from './api';
import { entityKinds, reportLabel, type BatchAnalysis as BatchResult, type BatchState } from './models';
import { ApiMessage } from './ReportControls';

export const BATCH_URL = '/api/inbox/analysis-batch';
export const BATCH_KEY = 'linh-operator-analysis-batch';
export const BATCH_LIMIT = 20;

const labels: Record<Exclude<BatchState, 'done'>, string> = {
  queued: 'Đang chờ', running: 'Đang phân tích', failed: 'Cần thử lại',
  resolved: 'Đã xử lý', missing: 'Không tìm thấy', idle: 'Chưa phân tích',
};

export function BatchAnalysis() {
  const [ids] = useState(() => (sessionStorage.getItem(BATCH_KEY) ?? '').split(',')
    .filter((id) => /^[a-f0-9]{32}$/.test(id)).slice(0, BATCH_LIMIT));
  const [poll, setPoll] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Error>();
  const { request } = useFraudBridgeApi();
  const query = new URLSearchParams(ids.map((id) => ['report_ids', id]));
  const { data, loading, error } = useApiResource<BatchResult>(ids.length ? `${BATCH_URL}?${query}` : null, poll);
  const pending = data?.items.some(({ state }) => state === 'queued' || state === 'running');
  const failed = data?.items.filter(({ state }) => state === 'failed') ?? [];

  useEffect(() => {
    if (!pending || loading || error) return;
    const timer = window.setTimeout(() => setPoll((value) => value + 1), 1400);
    return () => window.clearTimeout(timer);
  }, [pending, loading, error]);

  async function retry() {
    setBusy(true);
    setFailure(undefined);
    try {
      await request(BATCH_URL, jsonRequest('POST', { report_ids: failed.map(({ id }) => id) }));
      setPoll((value) => value + 1);
    } catch (reason) {
      setFailure(reason as Error);
    } finally {
      setBusy(false);
    }
  }

  const byId = new Map(data?.items.map((item) => [item.id, item]));
  return <>
    <a className="investigation-back" href={reportRoutes.inbox}>Hàng chờ phản ánh</a>
    {error && <ApiMessage error={error} onRetry={() => setPoll((value) => value + 1)} />}
    {failure && <ApiMessage error={failure} />}
    {!ids.length && <p>Chọn phản ánh trong Report Hub rồi bấm AI Analytics.</p>}
    {loading && !data && <p role="status">Đang tải lượt phân tích…</p>}
    {data && <>
      <section className="investigation-panel">
        <div className="investigation-panel__header"><h2>Phân tích nhiều phản ánh</h2>
          <span role="status">{data.items.filter(({ state }) => state === 'done').length}/{data.items.length} đã phân tích</span></div>
      </section>
      <div className="investigation-grid">
        <section className="investigation-panel">
          <div className="investigation-panel__header"><h2>Kết quả đối chiếu</h2></div>
          {!data.links.length && <p>{pending ? 'Đang đối chiếu…' : 'Chưa thấy liên kết trong các kết quả hiện có.'}</p>}
          {!!data.links.length && <ul className="workspace-records">{data.links.map((pair) => {
            const left = byId.get(pair.left_report_id), right = byId.get(pair.right_report_id);
            if (!left || !right) return null;
            return <li key={`${left.id}:${right.id}:${pair.link_type}`}>
              <div><a href={destinationWith(reportRoutes.link, 'report', left.id, { peer: right.id, type: pair.link_type })}>
                {reportLabel(left)} ↔ {reportLabel(right)}</a>
                {!!pair.evidence_kinds.length && <p>{pair.evidence_kinds.map((kind) => entityKinds[kind]).join(' · ')}</p>}
              </div>
              <Badge>{pair.link_type === 'evidence_backed' ? 'Có bằng chứng' : 'Cần xác minh'}</Badge>
            </li>;
          })}</ul>}
        </section>
        <section className="investigation-panel">
          <div className="investigation-panel__header"><h2>Phản ánh đã chọn</h2>
            {!!failed.length && <Button disabled={busy || loading} onClick={() => void retry()}>Thử lại mục lỗi</Button>}</div>
          <ul className="workspace-records">{data.items.map((item) => <li key={item.id}>
            <div>{item.title ? <a href={destinationWith(reportRoutes.analysis, 'report', item.id, { from: 'batch' })}>
              {reportLabel(item)} · {item.title}</a> : <span>{reportLabel(item)}</span>}</div>
            {item.state !== 'done' && <Badge>{labels[item.state]}</Badge>}
          </li>)}</ul>
        </section>
      </div>
    </>}
  </>;
}
