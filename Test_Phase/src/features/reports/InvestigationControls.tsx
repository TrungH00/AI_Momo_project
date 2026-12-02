import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Image, X } from 'lucide-react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { reportRoutes } from '../navigation/destinations';
import { destinationWith, reportPath, useFraudBridgeApi } from './api';
import { entityKinds, entityRoles, type Citation, type Entity, type Priority, priorities } from './models';

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge>Priority {priority} · {priorities[priority]}</Badge>;
}

export function Pager({ offset, limit, total, loading, onPage }: {
  offset: number; limit: number; total: number; loading?: boolean; onPage: (offset: number) => void;
}) {
  if (total <= limit && offset === 0) return null;
  return (
    <div className="report-pagination">
      <span role="status">{total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}` : '0 results'}</span>
      <div>
        <Button className="report-icon-button" variant="ghost" aria-label="Previous page" disabled={loading || offset === 0}
          onClick={() => onPage(Math.max(0, offset - limit))}><ChevronLeft size={18} aria-hidden="true" /></Button>
        <Button className="report-icon-button" variant="ghost" aria-label="Next page" disabled={loading || offset + limit >= total}
          onClick={() => onPage(offset + limit)}><ChevronRight size={18} aria-hidden="true" /></Button>
      </div>
    </div>
  );
}

export function EvidenceButton({ reportId, attachmentId, label = 'View evidence' }: {
  reportId: string; attachmentId: string; label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className="investigation-button" onClick={() => setOpen(true)}>
        <Image size={15} aria-hidden="true" />{label}
      </Button>
      {open && <EvidenceDialog reportId={reportId} attachmentId={attachmentId} onClose={() => setOpen(false)} />}
    </>
  );
}

function EvidenceDialog({ reportId, attachmentId, onClose }: {
  reportId: string; attachmentId: string; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { readImage } = useFraudBridgeApi();
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    void readImage(reportPath(reportId, `/evidence/${encodeURIComponent(attachmentId)}`), controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [readImage, reportId, attachmentId]);
  return (
    <dialog className="report-dialog evidence-dialog" ref={ref} onClose={onClose} aria-label="Ảnh bằng chứng">
      <header className="report-dialog__header">
        <h2>Ảnh bằng chứng</h2>
        <Button className="report-icon-button" variant="ghost" aria-label="Đóng ảnh"
          onClick={() => ref.current?.close()}><X size={20} aria-hidden="true" /></Button>
      </header>
      <div className="report-dialog__body">
        {failed ? <p role="alert">Chưa tải được ảnh bằng chứng.</p> : src
          ? <img src={src} alt="Ảnh đính kèm của phản ánh" onError={() => setFailed(true)} />
          : <p role="status">Đang tải ảnh…</p>}
      </div>
    </dialog>
  );
}

export function entityLabel(entity: Pick<Entity, 'kind' | 'role' | 'issuer'>) {
  return [entityKinds[entity.kind], entity.issuer, entityRoles[entity.role]].filter(Boolean).join(' · ');
}

export function CitationCard({ source }: { source: Citation }) {
  return (
    <article className="investigation-citation">
      <div className="workspace-links">
        <a href={destinationWith(reportRoutes.inbox, 'report', source.report_id)}>
          {source.report_ref ?? source.report_id.slice(0, 12)}
        </a>
        {source.entity_id && (
          <a href={destinationWith(reportRoutes.analysis, 'report', source.report_id, { entity: source.entity_id })}>Open finding</a>
        )}
        {source.attachment_id && <EvidenceButton reportId={source.report_id} attachmentId={source.attachment_id} />}
      </div>
      <blockquote>{source.quote}</blockquote>
    </article>
  );
}
