export type Tracking = {
  lookup_code: string;
  status: 'received' | 'in_review' | 'resolved';
  step: 1 | 2 | 3;
  evidence_request: string | null;
  evidence_request_id: string | null;
  updated_at: string;
};

export type Receipt = Tracking & { id: string };

export const categoryLabels = {
  'Suspicious Transaction': 'Giao dịch đáng ngờ',
  'Suspected Scam / Fraud': 'Nghi ngờ bị lừa đảo',
  'Suspicious Account': 'Tài khoản đáng ngờ',
  'Phishing / Fake Website': 'Website hoặc đường dẫn giả mạo',
  'Account Security Issue': 'Vấn đề bảo mật tài khoản',
  Other: 'Vấn đề khác',
} as const;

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

export type IncidentErrors = Partial<Record<keyof Incident, string>>;

export function validateIncident(incident: Incident): IncidentErrors {
  const errors: IncidentErrors = {};
  if (!Object.hasOwn(categoryLabels, incident.category)) errors.category = 'Vui lòng chọn loại vấn đề.';
  if (!incident.description.trim()) errors.description = 'Vui lòng mô tả sự việc bạn gặp phải.';
  if (incident.description.length > 9000) errors.description = 'Mô tả tối đa 9.000 ký tự.';
  if (incident.occurred && Number.isNaN(new Date(incident.occurred).getTime())) errors.occurred = 'Vui lòng nhập ngày giờ hợp lệ.';
  if (incident.transaction.trim().length > 160) errors.transaction = 'Mã giao dịch tối đa 160 ký tự.';
  if (incident.amount && (!/^\d+$/.test(incident.amount) || Number(incident.amount) > 10 ** 15)) {
    errors.amount = 'Vui lòng nhập số nguyên từ 0 đến 1.000.000.000.000.000 đồng.';
  }
  if (incident.recipient.length > 300) errors.recipient = 'Nhập tối đa 300 ký tự.';
  if (incident.channel.length > 120) errors.channel = 'Nhập tối đa 120 ký tự.';
  if (incident.link.trim()) {
    try {
      const url = new URL(incident.link.trim());
      if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname
        || url.username || url.password || incident.link.trim().length > 2048) throw new Error();
    } catch {
      errors.link = 'Nhập đường dẫn bắt đầu bằng http:// hoặc https://, tối đa 2.048 ký tự.';
    }
  }
  return errors;
}

export function incidentTime(instant: string) {
  if (!instant) return '';
  const date = new Date(instant);
  return date.toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function reportFields(incident: Incident) {
  const lines = [
    ['Report category', incident.category],
    ['Incident time (UTC)', incident.occurred ? new Date(incident.occurred).toISOString() : ''],
    ['Platform or channel', incident.channel.trim()],
    ['Related recipient or account', incident.recipient.trim()],
    ['Suspicious link', incident.link.trim()],
  ].filter(([, value]) => value);
  const context = lines.map(([label, value]) => `${label}: ${value}`).join('\n');
  const description = `${incident.description.trim()}\n\n${context}`;
  return { description, transaction: incident.transaction.trim(), amount: incident.amount };
}

export const maxImages = 5;
export const imageTypes = 'image/jpeg,image/png,image/webp';
const maxImageSize = 5 * 1024 * 1024;

export function validateFiles(files: File[]) {
  if (files.length > maxImages) return 'Bạn có thể đính kèm tối đa 5 ảnh.';
  for (const file of files) {
    const validType = file.type ? imageTypes.split(',').includes(file.type) : /\.(?:jpe?g|png|webp)$/i.test(file.name);
    if (!validType) return `Tệp ${file.name} phải có định dạng JPEG, PNG hoặc WebP.`;
    if (!file.size || file.size > maxImageSize) return `Tệp ${file.name} phải có nội dung và dung lượng tối đa 5 MiB.`;
  }
  return '';
}

function addImages(payload: FormData, files: File[]) {
  for (const file of files) payload.append('images', file);
}

const responseMessages = new Map([
  ['Open FraudBridge to submit this request.', 'Vui lòng mở Trung tâm hỗ trợ để gửi yêu cầu.'],
  ['The request exceeds the upload limit.', 'Dung lượng đính kèm vượt quá giới hạn. Vui lòng giảm dung lượng ảnh và thử lại.'],
  ['Send up to 5 images per request.', 'Bạn có thể đính kèm tối đa 5 ảnh mỗi lần gửi.'],
  ['Image exceeds 5 MiB.', 'Mỗi ảnh có dung lượng tối đa 5 MiB.'],
  ['Image exceeds 25 megapixels.', 'Một hoặc nhiều ảnh vượt quá giới hạn độ phân giải 25 megapixel.'],
  ['This evidence request is no longer open.', 'Yêu cầu bổ sung ảnh đã đóng. Vui lòng tra cứu lại trạng thái.'],
  ['Report already has the maximum number of images (25).', 'Yêu cầu đã có đủ 25 ảnh đính kèm.'],
  ['Attach at least one new image.', 'Vui lòng đính kèm ít nhất một ảnh chưa gửi trước đó.'],
  ['Evidence storage is temporarily unavailable.', 'Hiện chưa thể lưu ảnh đính kèm. Bạn vui lòng thử lại sau ít phút.'],
]);

const unconfirmedResponse = 'Chưa thể xác nhận kết quả. Bạn vui lòng thử lại sau ít phút.';

async function customerRequest<T>(path: string, body: BodyInit, headers?: HeadersInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/customer/reports${path}`, {
      method: 'POST', body, headers, cache: 'no-store', mode: 'same-origin', referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new Error('Chưa thể kết nối với Trung tâm hỗ trợ. Bạn vui lòng kiểm tra kết nối và thử lại.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = typeof error?.detail === 'string' ? responseMessages.get(error.detail) : undefined;
    if (message) throw new Error(message);
    if (response.status === 404 && path) throw new Error('Không tìm thấy yêu cầu với mã tra cứu này.');
    if (response.status === 413) throw new Error('Một hoặc nhiều ảnh vượt quá giới hạn tải lên.');
    if (response.status === 415) throw new Error('Một hoặc nhiều tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ.');
    if (response.status === 409) throw new Error('Không thể gửi lại thông tin này. Bạn vui lòng kiểm tra yêu cầu và thử lại.');
    if (response.status === 422) throw new Error('Bạn vui lòng kiểm tra thông tin và ảnh đính kèm rồi thử lại.');
    throw new Error('Chưa thể xử lý yêu cầu. Bạn vui lòng thử lại sau ít phút.');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(unconfirmedResponse);
  }
  return response.json().catch(() => { throw new Error(unconfirmedResponse); });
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
  return customerRequest<Tracking>('/status', JSON.stringify({ lookup_code: lookupCode }), {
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
