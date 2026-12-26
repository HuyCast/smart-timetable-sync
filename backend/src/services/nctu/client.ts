import type {
  NctuRegisteredCourseSection,
  NctuStudentScheduleResponse,
} from './types.js';

const PORTAL_URL = 'https://sv.nctu.edu.vn';
const API_BASE_URL = 'https://api.nctu.edu.vn/mydnc';

export interface NctuFetchScheduleResult {
  notModified: boolean;
  etag: string | null;
  data: NctuStudentScheduleResponse['data'] | null;
  rateLimitRemaining: number | null;
  rateLimitResetSec: number | null;
}

export interface NctuRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresInSec: number;
}

/**
 * Builds standard authenticated headers required by api.nctu.edu.vn/mydnc.
 */
function buildHeaders(accessToken: string, etag?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    Authorization: `Bearer ${accessToken}`,
    'SSO-DHNCT-Authorization': accessToken,
    'x-custom-lang': 'vi',
    Origin: PORTAL_URL,
    Referer: `${PORTAL_URL}/schedule`,
  };
  if (etag) {
    headers['If-None-Match'] = etag;
  }
  return headers;
}

/**
 * Verifies the active SSO session on api.nctu.edu.vn.
 */
export async function verifyNctuSession(accessToken: string): Promise<{
  valid: boolean;
  studentCode?: string;
  fullName?: string;
  email?: string;
  error?: string;
}> {
  const res = await fetch(`${API_BASE_URL}/auth/sso/session`, {
    method: 'GET',
    headers: buildHeaders(accessToken),
  });

  if (!res.ok) {
    return { valid: false, error: `HTTP ${res.status} ${res.statusText}` };
  }

  const json = (await res.json()) as Record<string, unknown>;
  const data = (json.data as Record<string, unknown> | undefined) ?? json;
  return {
    valid: true,
    studentCode:
      (data.maSinhVien as string | undefined) ??
      (data.username as string | undefined) ??
      (data.code as string | undefined),
    fullName:
      (data.fullName as string | undefined) ??
      (data.hoTen as string | undefined) ??
      (data.name as string | undefined),
    email: data.email as string | undefined,
  };
}

/**
 * Refreshes NCTU access token via sv.nctu.edu.vn/api/browser-auth/refresh using refresh_token cookie.
 */
export async function refreshNctuToken(
  refreshToken: string,
  accessToken?: string
): Promise<NctuRefreshResult> {
  const cookieParts = [`refresh_token=${encodeURIComponent(refreshToken)}`];
  if (accessToken) {
    cookieParts.push(`access_token=${encodeURIComponent(accessToken)}`);
  }

  const res = await fetch(`${PORTAL_URL}/api/browser-auth/refresh`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Cookie: cookieParts.join('; '),
      Origin: PORTAL_URL,
      Referer: `${PORTAL_URL}/schedule`,
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  if (!res.ok) {
    throw new Error(`NCTU token refresh failed: HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    data?: { access_token?: string; refresh_token?: string; expires_in?: number };
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  const payload = json.data ?? json;
  if (!payload.access_token) {
    throw new Error('NCTU token refresh response missing access_token');
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? refreshToken,
    expiresInSec: payload.expires_in ?? 2592000,
  };
}

/**
 * Fetches student timetable from GET /mydnc/ems/academic/student-schedule/all.
 * Supports ETag conditional requests (If-None-Match) to avoid unnecessary work.
 */
export async function fetchNctuSchedule(params: {
  accessToken: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  etag?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<NctuFetchScheduleResult> {
  const url = new URL(`${API_BASE_URL}/ems/academic/student-schedule/all`);
  url.searchParams.set('Page', String(params.page ?? 1));
  url.searchParams.set('PageSize', String(params.pageSize ?? 250));
  url.searchParams.set('ngayBatDau', params.startDate);
  url.searchParams.set('ngayKetThuc', params.endDate);
  url.searchParams.set('_t', String(Date.now()));

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: buildHeaders(params.accessToken, params.etag),
  });

  const rateLimitRemaining = res.headers.get('ratelimit-remaining')
    ? Number(res.headers.get('ratelimit-remaining'))
    : null;
  const rateLimitResetSec = res.headers.get('ratelimit-reset')
    ? Number(res.headers.get('ratelimit-reset'))
    : null;

  if (res.status === 304) {
    return {
      notModified: true,
      etag: res.headers.get('etag') ?? params.etag ?? null,
      data: null,
      rateLimitRemaining,
      rateLimitResetSec,
    };
  }

  if (res.status === 401 || res.status === 403) {
    const err = new Error(`NCTU API unauthorized: HTTP ${res.status}`) as Error & {
      statusCode?: number;
    };
    err.statusCode = res.status;
    throw err;
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    throw new Error(
      `NCTU schedule fetch failed: HTTP ${res.status} ${res.statusText}${bodyText ? ` — ${bodyText.slice(0, 200)}` : ''}`
    );
  }

  const json = (await res.json()) as NctuStudentScheduleResponse;
  if (!json.success || !json.data || !Array.isArray(json.data.sessions)) {
    throw new Error('NCTU schedule API returned invalid payload structure');
  }

  return {
    notModified: false,
    etag: res.headers.get('etag'),
    data: json.data,
    rateLimitRemaining,
    rateLimitResetSec,
  };
}

/**
 * Fetches registered course sections for richer course metadata (credits, course code, semester).
 */
export async function fetchNctuRegisteredSections(
  accessToken: string
): Promise<NctuRegisteredCourseSection[]> {
  const res = await fetch(
    `${API_BASE_URL}/ems/academic/students/me/registered-course-sections`,
    {
      method: 'GET',
      headers: buildHeaders(accessToken),
    }
  );

  if (!res.ok) {
    return [];
  }

  const json = (await res.json()) as {
    success?: boolean;
    data?: NctuRegisteredCourseSection[];
  };
  return Array.isArray(json.data) ? json.data : [];
}
