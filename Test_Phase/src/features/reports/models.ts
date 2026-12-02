export const statuses = {
  received: { label: 'Đã nhận', tone: 'pending' },
  in_review: { label: 'Đang xử lý', tone: 'in-progress' },
  resolved: { label: 'Đã xử lý', tone: 'resolved' },
} as const;

export type ReportStatus = keyof typeof statuses;
export const reportStatuses: ReportStatus[] = ['received', 'in_review', 'resolved'];

export const sources = {
  in_app: 'Trong ứng dụng',
  email: 'Email',
  cs: 'Hỗ trợ',
  partner: 'Đối tác',
} as const;

export type ReportSource = keyof typeof sources;
export type Priority = '01' | '02' | '03';

export const priorities: Record<Priority, string> = { '01': 'High', '02': 'Medium', '03': 'Low' };
export const entityKinds = { phone: 'Phone', bank_account: 'Bank account', url: 'Website' } as const;
export const entityRoles = { suspect: 'Suspect', victim: 'Victim', hotline: 'Hotline', unknown: 'Unknown' } as const;

export type Attachment = {
  id: string;
  media_type: 'image/jpeg' | 'image/png' | 'image/webp';
};

export type ReportSummary = {
  id: string;
  source: ReportSource;
  source_ref: string | null;
  created_at: string;
  updated_at: string;
  description: string;
  status: ReportStatus;
  amount_vnd: number | null;
  transaction_ref: string | null;
  urgent: boolean;
  priority: Priority;
  possible_duplicate: boolean;
  case_id: string | null;
  evidence_request: string | null;
  attachments: Attachment[];
};

export type Entity = {
  id: string;
  report_id: string;
  kind: keyof typeof entityKinds;
  role: keyof typeof entityRoles;
  normalized_value: string;
  issuer: string;
  start_offset: number | null;
  end_offset: number | null;
  raw_value: string;
  quote: string;
  verified: boolean;
  attachment_id: string | null;
};

export type ReportDetail = ReportSummary & {
  completeness: { state: 'ready' | 'needs_info'; missing: string[] };
  possible_duplicate_ids: string[];
  analysis_state: 'queued' | 'running' | 'done' | 'failed' | null;
  analysis: {
    tactic: { label: string; quote: string; attachment_id: string | null } | null;
    images: { attachment_id: string; status: 'read' | 'empty' | 'unavailable'; text: string }[];
    analyzed_at: string;
    ai_review?: { scam_pattern: string; scam_summary: string; missing_info: string[] } | null;
  } | null;
  entities: Entity[];
  audit: AuditEvent[];
};

export type ReportPage = {
  items: ReportSummary[];
  total: number;
  limit: number;
  offset: number;
};

export type AuditEvent = {
  id: number;
  report_id: string | null;
  action: string;
  actor: string;
  created_at: string;
};

export type ReportNode = { id: string; type: 'report'; source: ReportSource; source_ref: string | null };
export type EntityNode = { id: string; type: 'entity'; kind: Entity['kind']; value: string; issuer: string | null };
export type Relationship = {
  id: string;
  left_report_id: string;
  right_report_id: string;
  reason: string;
} & (
  | { link_type: 'evidence_backed'; evidence: [Entity, Entity]; similarity: null }
  | { link_type: 'unconfirmed_similarity'; similarity: number | null; method: 'recorded' | 'embedding' }
);

export type RelationshipGraph = {
  nodes: (ReportNode | EntityNode)[];
  edges: { id: string; source: string; target: string; type: Relationship['link_type']; link_ids: string[] }[];
  links: Relationship[];
};

export const caseOutcomes = {
  confirmed_fraud: 'Xác nhận gian lận',
  no_fraud: 'Không có gian lận',
  inconclusive: 'Chưa đủ căn cứ',
} as const;

export type CaseSummary = {
  id: string;
  title: string;
  status: 'open' | 'closed';
  outcome: keyof typeof caseOutcomes | null;
  resolution: string | null;
  created_at: string;
  closed_at: string | null;
};

export type CaseDetail = CaseSummary & {
  reports: ReportSummary[];
  audit: AuditEvent[];
  blacklist: { entity_id: string; kind: Entity['kind']; normalized_value: string; issuer: string; created_at: string }[];
};
export type CasePage = { items: CaseSummary[]; limit: number; offset: number };

export type Citation = {
  report_id: string;
  report_ref: string | null;
  quote: string;
  attachment_id: string | null;
  entity_id: string | null;
  verified?: boolean;
};

export type EvidenceGroup = {
  kind: Entity['kind'];
  role: Entity['role'];
  value: string;
  issuer: string;
  state: 'shared' | 'different' | 'review';
  sources: Citation[];
};

export type CaseComparison = { groups: EvidenceGroup[] };
export type CaseAnswer = { answer: string; sources: Citation[] };

type QueueReport = Pick<ReportSummary, 'id' | 'source' | 'source_ref' | 'status'> & { title: string };
export type WorkItem = {
  id: string;
  kind: 'single' | 'duplicate' | 'linked';
  priority: Priority;
  created_at: string;
  report_count: number;
  needs_review: boolean;
  possible_duplicate: boolean;
  indicator: { kind: Entity['kind']; value: string; issuer: string } | null;
  members: { report: QueueReport; copies: QueueReport[]; evidence: { report_id: string; quote: string } | null }[];
};

export type WorkScope = 'focus' | 'priority' | 'linked' | 'duplicates' | 'all';
export type WorkQueuePage = {
  items: WorkItem[]; total: number; offset: number; limit: number; pending_analysis: boolean;
  summary: Record<Exclude<WorkScope, 'all'> | 'reports' | 'items' | 'pending', number>;
};

export type BatchState = 'queued' | 'running' | 'done' | 'failed' | 'resolved' | 'missing' | 'idle';
export type BatchAnalysis = {
  items: { id: string; source_ref: string | null; title: string | null; state: BatchState }[];
  links: { left_report_id: string; right_report_id: string; link_type: Relationship['link_type']; evidence_kinds: Entity['kind'][] }[];
};

export function reportLabel(report: { id: string; source_ref?: string | null }) {
  return report.source_ref ?? `FB-${report.id.slice(0, 8).toUpperCase()}`;
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatTime(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';

  const { hour, minute, day, month, year } = Object.fromEntries(
    dateTime.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${hour}:${minute} ${day}/${month}/${year}`;
}

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function formatAmount(amount: number) {
  return currency.format(amount);
}
