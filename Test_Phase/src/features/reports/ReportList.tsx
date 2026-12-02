import { Table, TableHeaderCell } from '../../components/Table';
import { formatTime, reportLabel, sources, type ReportSummary } from './models';
import { StatusBadge } from './ReportControls';

const columns = ['Phản ánh', 'Tiếp nhận', 'Ưu tiên', 'Trạng thái'];

type ReportListProps = {
  reports: ReportSummary[];
  emptyMessage: string;
  loading: boolean;
  onOpen: (id: string) => void;
  selected: string[];
  onToggle: (id: string) => void;
  onSelectPage: (ids: string[], checked: boolean) => void;
  limitReached: boolean;
};

export function ReportList({ reports, emptyMessage, loading, onOpen, selected, onToggle, onSelectPage, limitReached }: ReportListProps) {
  const eligible = reports.filter((report) => report.status !== 'resolved').map(({ id }) => id);
  const pageSelected = eligible.filter((id) => selected.includes(id)).length;

  return (
    <div className="report-list" aria-busy={loading}>
      <Table className="report-table" scrollLabel="Cuộn danh sách phản ánh" aria-label="Danh sách phản ánh">
        <thead>
          <tr><TableHeaderCell><input type="checkbox" aria-label="Chọn phản ánh trên trang"
            checked={eligible.length > 0 && eligible.length === pageSelected}
            ref={(input) => { if (input) input.indeterminate = pageSelected > 0 && pageSelected < eligible.length; }}
            disabled={!eligible.length || (limitReached && pageSelected === 0)}
            onChange={() => onSelectPage(eligible, pageSelected === 0 || (pageSelected < eligible.length && !limitReached))} />
          </TableHeaderCell>{columns.map((title) => <TableHeaderCell key={title}>{title}</TableHeaderCell>)}</tr>
        </thead>
        <tbody>
          {reports.map((report) => {
            const label = reportLabel(report);
            return (
              <tr className="report-row" key={report.id}>
                <td><input type="checkbox" aria-label={`Chọn ${label}`} checked={selected.includes(report.id)}
                  disabled={report.status === 'resolved' || (limitReached && !selected.includes(report.id))}
                  onChange={() => onToggle(report.id)} /></td>
                <th className="report-compact-title" scope="row">
                  <button className="queue-report-link" type="button" onClick={() => onOpen(report.id)}>
                    <strong>{report.description.trim().split('\n', 1)[0].slice(0, 120) || label}</strong>
                    <small>{label}{report.attachments.length ? ` · ${report.attachments.length} ảnh` : ''}</small>
                  </button>
                </th>
                <td>{sources[report.source]}<time className="report-compact-time" dateTime={report.created_at}>{formatTime(report.created_at)}</time></td>
                <td><span className={`queue-priority queue-priority--${report.priority}`}>{report.priority}</span></td>
                <td><StatusBadge status={report.status} /></td>
              </tr>
            );
          })}
          {!reports.length && <tr><td className="report-empty" colSpan={columns.length + 1}>{emptyMessage}</td></tr>}
        </tbody>
      </Table>
    </div>
  );
}
