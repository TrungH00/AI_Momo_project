import { ChevronDown, Download, Eye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { Table, TableHeaderCell } from '../../components/Table';
import { formatTime, sources, type ReportSummary } from './models';
import { StatusBadge } from './ReportControls';

const columns = ['Report ID', 'Source', 'Time', 'Summary', 'Status', 'Actions'];
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

type ReportListProps = {
  reports: ReportSummary[];
  emptyMessage: string;
  loading: boolean;
  exporting: boolean;
  onOpen: (id: string) => void;
  onExport: (id: string) => void;
};

export function ReportList({ reports, emptyMessage, loading, exporting, onOpen, onExport }: ReportListProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const expandedId = hoveredId ?? pinnedId;

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  function scheduleHover(id: string | null) {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHoveredId(id), id ? 85 : 120);
  }

  function closePreview() {
    window.clearTimeout(hoverTimer.current);
    setHoveredId(null);
    setPinnedId(null);
  }

  function togglePreview(id: string) {
    closePreview();
    if (expandedId !== id) setPinnedId(id);
  }

  return (
    <div className="report-list" aria-busy={loading}>
      <Table className="report-table" scrollLabel="Scrollable report list" aria-label="Fraud reports">
        <thead>
          <tr>{columns.map((title) => <TableHeaderCell key={title}>{title}</TableHeaderCell>)}</tr>
        </thead>
        {reports.map((report) => {
          const expanded = expandedId === report.id;
          const previewId = `report-preview-${report.id}`;
          const label = report.source_ref ?? report.id;

          return (
            <tbody
              className="report-folder"
              key={report.id}
              data-status={report.status}
              data-expanded={expanded}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') scheduleHover(report.id);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === 'mouse') scheduleHover(null);
              }}
              onKeyDown={(event) => {
                if (expanded && event.key === 'Escape') closePreview();
              }}
            >
              <tr className="report-row">
                <th className="report-row__identity" scope="row">
                  <button
                    className="report-id"
                    aria-label={`Preview report ${label}`}
                    aria-expanded={expanded}
                    aria-controls={previewId}
                    title={label}
                    onClick={() => togglePreview(report.id)}
                    type="button"
                  >
                    <span>{label}</span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                  {report.source_ref && <small className="report-reference" title={report.id}>{report.id}</small>}
                </th>
                <td>{sources[report.source]}</td>
                <td><time dateTime={report.created_at}>{formatTime(report.created_at)}</time></td>
                <td><div className="report-summary">{report.description}</div></td>
                <td><StatusBadge status={report.status} /></td>
                <td>
                  <div className="report-row__actions">
                    <Button
                      className="report-icon-button"
                      variant="ghost"
                      aria-label={`View report ${label}`}
                      title="View report"
                      onClick={() => onOpen(report.id)}
                    >
                      <Eye size={17} aria-hidden="true" />
                    </Button>
                    <Button
                      className="report-icon-button"
                      variant="ghost"
                      aria-label={`Export report ${label}`}
                      title="Export Excel"
                      disabled={exporting}
                      onClick={() => onExport(report.id)}
                    >
                      <Download size={17} aria-hidden="true" />
                    </Button>
                  </div>
                </td>
              </tr>
              <tr className="report-preview" aria-hidden={!expanded}>
                <td className="report-preview__cell" colSpan={columns.length}>
                  <div className="report-preview__track" id={previewId}>
                    <div className="report-preview__clip">
                      <div className="report-preview__content">
                        <p>{report.description}</p>
                        {report.amount_vnd !== null && (
                          <dl>
                            <dt>Reported amount</dt>
                            <dd>{currency.format(report.amount_vnd)}</dd>
                          </dl>
                        )}
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          );
        })}
        {!reports.length && (
          <tbody>
            <tr><td className="report-empty" colSpan={columns.length}>{emptyMessage}</td></tr>
          </tbody>
        )}
      </Table>
    </div>
  );
}
