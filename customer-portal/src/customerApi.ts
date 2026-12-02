import { translate, type CopyKey, type Language, type Message } from './messages';

export type Tracking = {
  lookup_code: string;
  status: 'received' | 'in_review' | 'resolved';
  step: 1 | 2 | 3;
  evidence_request: string | null;
  evidence_request_id: string | null;
  updated_at: string;
};

export type Receipt = Tracking & { id: string };

export type TrackingResult = Tracking & {
  id: string;
  received_at: string;
  evaluation_started_at: string | null;
  response: { message: string; updated_at: string } | null;
};

export function localizedSupportResponse(message: string, language: Language) {
  // A public reply may include both languages under standalone [vi] and [en] lines.
  const sections = message.split(/^\[(vi|en)\][ \t]*\r?\n/gm);
  const [prefix, firstLanguage, firstText, secondLanguage, secondText] = sections;
  if (sections.length === 5 && !prefix.trim() && firstLanguage !== secondLanguage && firstText.trim() && secondText.trim()) {
    return { text: (firstLanguage === language ? firstText : secondText).trim(), lang: language };
  }
  return { text: message };
}

export const categoryMessages = {
  'Suspicious Transaction': 'categoryTransaction',
  'Suspected Scam / Fraud': 'categoryScam',
  'Suspicious Account': 'categoryAccount',
  'Phishing / Fake Website': 'categoryPhishing',
  Other: 'categoryOther',
} as const satisfies Record<string, CopyKey>;

export type Incident = {
  category: string;
  occurred: string;
  transaction: string;
  amount: string;
  recipient: string;
  channel: string;
  link: string;
  description: string;
};

export const initialIncident: Incident = {
  category: '', occurred: '', transaction: '', amount: '',
  recipient: '', channel: '', link: '', description: '',
};

export type IncidentErrors = Partial<Record<keyof Incident, CopyKey>>;

export const maxDescriptionWords = 400;

export function countDescriptionWords(description: string) {
  return description.match(/\S+/gu)?.length ?? 0;
}

export function validateIncident(incident: Incident): IncidentErrors {
  const errors: IncidentErrors = {};
  if (!Object.hasOwn(categoryMessages, incident.category)) errors.category = 'validationCategory';
  if (!incident.description.trim()) errors.description = 'validationDescription';
  else if (countDescriptionWords(incident.description) > maxDescriptionWords) errors.description = 'validationDescriptionWords';
  else if (incident.description.length > 9000) errors.description = 'validationDescriptionLength';
  if (incident.occurred && Number.isNaN(new Date(incident.occurred).getTime())) errors.occurred = 'validationDate';
  if (incident.transaction.trim().length > 160) errors.transaction = 'validationTransaction';
  if (incident.amount && (!/^\d+$/.test(incident.amount) || Number(incident.amount) > 10 ** 15)) {
    errors.amount = 'validationAmount';
  }
  if (incident.recipient.length > 300) errors.recipient = 'validationRecipient';
  if (incident.channel.length > 120) errors.channel = 'validationChannel';
  if (incident.link.trim()) {
    try {
      const url = new URL(incident.link.trim());
      if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname
        || url.username || url.password || incident.link.trim().length > 2048) throw new Error();
    } catch {
      errors.link = 'validationLink';
    }
  }
  return errors;
}

export function incidentTime(instant: string, locale: string) {
  if (!instant) return '';
  const date = new Date(instant);
  return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function reportFields(incident: Incident) {
  const category = categoryMessages[incident.category as keyof typeof categoryMessages];
  const lines = [
    ['Loại phản ánh', category ? translate('vi', category) : ''],
    ['Thời điểm xảy ra (UTC)', incident.occurred ? new Date(incident.occurred).toISOString() : ''],
    ['Kênh xảy ra sự việc', incident.channel.trim()],
    ['Người nhận hoặc tài khoản liên quan', incident.recipient.trim()],
    ['Đường dẫn nghi vấn', incident.link.trim()],
  ].filter(([, value]) => value);
  const context = lines.map(([label, value]) => `${label}: ${value}`).join('\n');
  const description = `${incident.description.trim()}\n\n${context}`;
  return { description, transaction: incident.transaction.trim(), amount: incident.amount };
}

export const maxImages = 5;
export const imageTypes = 'image/jpeg,image/png,image/webp';
const maxImageSize = 5 * 1024 * 1024;

export function validateFiles(files: File[]): Message | undefined {
  if (files.length > maxImages) return 'imageCount';
  for (const file of files) {
    const validType = file.type ? imageTypes.split(',').includes(file.type) : /\.(?:jpe?g|png|webp)$/i.test(file.name);
    if (!validType) return { key: 'imageType', values: { file: file.name } };
    if (!file.size || file.size > maxImageSize) return { key: 'imageSize', values: { file: file.name } };
  }
  return undefined;
}

function addImages(payload: FormData, files: File[]) {
  for (const file of files) payload.append('images', file);
}

const responseMessages = new Map<string, CopyKey>([
  ['Open FraudBridge to submit this request.', 'apiForbidden'],
  ['The request exceeds the upload limit.', 'apiUploadLimit'],
  ['Send up to 5 images per request.', 'apiImageCount'],
  ['Image exceeds 5 MiB.', 'apiImageSize'],
  ['Image exceeds 25 megapixels.', 'apiImageResolution'],
  ['This evidence request is no longer open.', 'apiEvidenceClosed'],
  ['Report already has the maximum number of images (25).', 'apiImageTotal'],
  ['Attach at least one new image.', 'apiNewImage'],
  ['Evidence storage is temporarily unavailable.', 'apiStorage'],
]);

class CustomerRequestError extends Error {
  constructor(readonly key: CopyKey) {
    super(key);
  }
}

export function requestErrorMessage(failure: unknown, fallback: CopyKey) {
  return failure instanceof CustomerRequestError ? failure.key : fallback;
}

async function customerRequest<T>(path: string, body: BodyInit, headers?: HeadersInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/customer/reports${path}`, {
      method: 'POST', body, headers, cache: 'no-store', mode: 'same-origin', referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new CustomerRequestError('apiNetwork');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = typeof error?.detail === 'string' ? responseMessages.get(error.detail) : undefined;
    if (message) throw new CustomerRequestError(message);
    if (response.status === 404 && path) throw new CustomerRequestError('apiNotFound');
    if (response.status === 413) throw new CustomerRequestError('apiImagesTooLarge');
    if (response.status === 415) throw new CustomerRequestError('apiImageInvalid');
    if (response.status === 409) throw new CustomerRequestError('apiConflict');
    if (response.status === 422) throw new CustomerRequestError('apiValidation');
    throw new CustomerRequestError('apiError');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new CustomerRequestError('apiUnconfirmed');
  }
  return response.json().catch(() => { throw new CustomerRequestError('apiUnconfirmed'); });
}

export function submitReport(fields: ReturnType<typeof reportFields>, files: File[], key: string) {
  const payload = new FormData();
  payload.set('description', fields.description);
  if (fields.transaction) payload.set('transaction_ref', fields.transaction);
  if (fields.amount) payload.set('amount_vnd', fields.amount);
  addImages(payload, files);
  return customerRequest<Receipt>('', payload, { 'Idempotency-Key': key });
}

export function trackReport(lookupCode: string) {
  return customerRequest<TrackingResult>('/result', JSON.stringify({ lookup_code: lookupCode }), {
    'Content-Type': 'application/json',
  });
}

export function sendEvidence(tracking: Tracking, files: File[]) {
  const payload = new FormData();
  payload.set('lookup_code', tracking.lookup_code);
  if (tracking.evidence_request_id) payload.set('evidence_request_id', tracking.evidence_request_id);
  addImages(payload, files);
  return customerRequest<Tracking>('/evidence', payload);
}
