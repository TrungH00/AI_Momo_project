import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Priority, ReportSource, ReportStatus, WorkScope } from './models';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function fetchResponse(path: string, options?: RequestInit) {
  let response: Response;
  try {
    const headers = new Headers(options?.headers);
    headers.set('X-FraudBridge-Demo', '1');
    response = await fetch(path, { ...options, headers, mode: 'same-origin', cache: 'no-store' });
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error('Could not reach the FraudBridge API.');
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const detail = problem?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item: { msg: string }) => item.msg).join(' ')
      : typeof detail === 'string'
        ? detail
        : `FraudBridge API returned HTTP ${response.status}.`;
    throw new ApiError(response.status, message);
  }
  return response;
}

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetchResponse(path, options);
  if (response.status === 204) return undefined as T;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The request did not reach the FraudBridge API. Check the API proxy configuration.');
  }
  return response.json();
}

type ApiContextValue = {
  request: <T>(path: string, options?: RequestInit) => Promise<T>;
  readImage: (path: string, signal: AbortSignal) => Promise<Blob>;
  download: (path: string, filename: string) => Promise<void>;
  revision: number;
  intakeReportId: string | null;
  refresh: () => void;
};

const ApiContext = createContext<ApiContextValue | null>(null);

async function download(path: string, filename: string) {
  const response = await fetchResponse(path);
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('The download did not reach the FraudBridge API. Check the API proxy configuration.');
  }
  const file = await response.blob();
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function readImage(path: string, signal: AbortSignal) {
  const response = await fetchResponse(path, { signal });
  if (!response.headers.get('content-type')?.startsWith('image/')) throw new Error('Không đọc được ảnh bằng chứng.');
  return response.blob();
}

export function FraudBridgeApiProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [intakeReportId, setIntakeReportId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let lastEvent: number | undefined;
    let timer: number | undefined;
    async function poll() {
      try {
        if (!document.hidden) {
          const event = await requestJson<{ event_id: number; report_id: string | null }>(
            '/api/workspace/customer-intake', { signal: controller.signal },
          );
          if (controller.signal.aborted) return;
          if (lastEvent !== undefined && event.event_id > lastEvent) {
            setIntakeReportId(event.report_id);
            setRevision((value) => value + 1);
          }
          lastEvent = event.event_id;
        }
      } catch {
        // Retry when the service becomes available.
      }
      if (!controller.signal.aborted) timer = window.setTimeout(() => void poll(), 2500);
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);

  return (
    <ApiContext.Provider value={{
      request: requestJson, readImage, download, revision, intakeReportId, refresh: () => setRevision((value) => value + 1),
    }}>
      {children}
    </ApiContext.Provider>
  );
}

export function useFraudBridgeApi() {
  const api = useContext(ApiContext);
  if (!api) throw new Error('The FraudBridge API provider is missing.');
  return api;
}

type Resource<T> = {
  path: string;
  request: ApiContextValue['request'];
  revision: number;
  data?: T;
  error?: Error;
};

type ResourceLoader<T> = (request: ApiContextValue['request'], path: string, signal: AbortSignal) => Promise<T>;

function loadResource<T>(request: ApiContextValue['request'], path: string, signal: AbortSignal) {
  return request<T>(path, { signal });
}

export function useApiResource<T>(path: string | null, localRevision = 0, loader: ResourceLoader<T> = loadResource) {
  const { request, revision } = useFraudBridgeApi();
  const generation = revision + localRevision;
  const [result, setResult] = useState<Resource<T>>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const query = { path, request, revision: generation };

    loader(request, path, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ ...query, data });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setResult({ ...query, error });
      },
    );
    return () => controller.abort();
  }, [generation, loader, path, request]);

  const current = result && result.path === path && result.request === request ? result : undefined;
  const loading = Boolean(path) && current?.revision !== generation;
  return { data: current?.data, error: loading ? undefined : current?.error, loading };
}

type ReportQuery = {
  status?: ReportStatus;
  source?: ReportSource;
  priority?: Priority;
  duplicatesOnly?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
};

export function reportListPath({ status, source, priority, duplicatesOnly, q, limit = 25, offset = 0 }: ReportQuery) {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) query.set('status', status);
  if (source) query.set('source', source);
  if (priority) query.set('priority', priority);
  if (duplicatesOnly) query.set('duplicates_only', 'true');
  if (q) query.set('q', /^FB-[a-f0-9]{8}$/i.test(q) ? q.slice(3) : q);
  return `/api/inbox/reports?${query}`;
}

export function reportPath(id: string, suffix = '') {
  return `/api/inbox/reports/${encodeURIComponent(id)}${suffix}`;
}

export function casePath(id: string, suffix = '') {
  return `/api/cases/${encodeURIComponent(id)}${suffix}`;
}

export function jsonRequest(method: 'PATCH' | 'POST' | 'PUT', payload?: object): RequestInit {
  return payload ? {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  } : { method };
}

export function destinationWith(href: string, name: 'report' | 'case', id: string, context?: Record<string, string>) {
  const params = new URLSearchParams({ ...context, [name]: id });
  return `${href}?${params}`;
}

export function workQueuePath({ priority, q, offset = 0, reviewOnly = false, scope = 'all' }: {
  priority?: Priority;
  q?: string;
  offset?: number;
  reviewOnly?: boolean;
  scope?: WorkScope;
} = {}) {
  const query = new URLSearchParams({ limit: '8', offset: String(offset), scope });
  if (priority) query.set('priority', priority);
  if (q) query.set('q', /^FB-[a-f0-9]{8}$/i.test(q) ? q.slice(3) : q);
  if (reviewOnly) query.set('review_only', 'true');
  return `/api/inbox/work-queue?${query}`;
}
