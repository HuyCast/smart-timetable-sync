export interface TimetableSessionDTO {
  id: string;
  universitySessionId: string;
  source: string;
  title: string;
  subjectName: string;
  classCode: string;
  classGroup: string | null;
  lecturer: string | null;
  lecturerEmail: string | null;
  room: string | null;
  building: string | null;
  campus: string | null;
  sessionType: string | null;
  startAt: string;
  endAt: string;
  weekday: number | null;
  periodLabel: string | null;
  status: 'active' | 'suspended' | 'cancelled' | 'exam';
  cancelReason: string | null;
  isExam: boolean;
  googleSyncStatus?: string;
}

export interface PersonalActivityDTO {
  id: string;
  title: string;
  category: string;
  description: string | null;
  startTime: string;
  endTime: string;
  startDate: string;
  endDate: string | null;
  daysOfWeek: string;
  recurrenceRule: 'NONE' | 'DAILY' | 'WEEKLY' | 'CUSTOM';
  flexibility: 'FIXED' | 'FLEXIBLE' | 'OPTIONAL';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  bufferBeforeMin: number;
  bufferAfterMin: number;
  notifyBeforeMin: number;
  color: string;
  isActive: boolean;
}

export interface ActivityOccurrenceDTO {
  activityId: string;
  title: string;
  category: string;
  flexibility: string;
  priority: string;
  color: string;
  occurrenceDate: string;
  startAt: string;
  endAt: string;
}

export interface ConflictSuggestionDTO {
  date: string;
  startAt: string;
  endAt: string;
  label: string;
  score: number;
}

export interface ConflictDTO {
  id: string;
  eventAType: string;
  eventAId: string;
  eventATitle: string;
  eventAStart: string;
  eventAEnd: string;
  eventBType: string;
  eventBId: string;
  eventBTitle: string;
  eventBStart: string;
  eventBEnd: string;
  overlapMinutes: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  triggerReason: string;
  suggestionsJson: string;
  status: 'OPEN' | 'RESOLVED' | 'IGNORED';
  resolutionNote: string | null;
  detectedAt: string;
  resolvedAt: string | null;
}

export interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface SyncLogDTO {
  id: string;
  syncType: string;
  status: string;
  createdCount: number;
  updatedCount: number;
  cancelledCount: number;
  conflictsDetected: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface TimetableChangeLogDTO {
  id: string;
  timetableSessionId: string | null;
  universitySessionId: string;
  courseTitle: string;
  changeType: string;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  summary: string;
  detectedAt: string;
}

export interface DashboardResponse {
  user: { id: string; email: string; name: string | null; timezone: string };
  university: {
    portalUrl: string;
    studentCode?: string | null;
    studentName?: string | null;
    connectionStatus: string;
    lastSuccessfulFetch?: string | null;
    lastError?: string | null;
    pollingIntervalSec?: number;
  };
  google: {
    configured: boolean;
    googleEmail?: string | null;
    selectedCalendarId?: string | null;
    selectedCalendarName?: string | null;
    connectionStatus: string;
    autoSyncEnabled?: boolean;
    previewBeforeSync?: boolean;
    reminderMinutes?: number;
  };
  todaySessions: TimetableSessionDTO[];
  weekSessionsCount: number;
  upcomingActivities: Array<{
    id: string;
    title: string;
    category: string;
    flexibility: string;
    color: string;
    startAt: string;
    endAt: string;
  }>;
  openConflictsCount: number;
  openConflicts: ConflictDTO[];
  recentLogs: SyncLogDTO[];
  unreadNotificationsCount: number;
  notifications: NotificationDTO[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  getDashboard: () => request<DashboardResponse>('/dashboard'),
  connectUniversity: (body: {
    accessToken: string;
    refreshToken?: string;
    pollingIntervalSec?: number;
  }) => request<{ connected: boolean; studentCode?: string; studentName?: string }>('/university/connect', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  disconnectUniversity: () => request('/university/disconnect', { method: 'POST' }),
  syncUniversity: (force = true) =>
    request('/university/sync', { method: 'POST', body: JSON.stringify({ force }) }),
  getGoogleAuthUrl: () => request<{ url: string }>('/google/auth-url'),
  getGoogleCalendars: () =>
    request<{
      calendars: Array<{
        id: string;
        summary: string;
        primary: boolean;
        backgroundColor: string;
      }>;
    }>('/google/calendars'),
  selectGoogleCalendar: (body: {
    calendarId: string;
    calendarName?: string;
    autoSyncEnabled?: boolean;
    previewBeforeSync?: boolean;
    reminderMinutes?: number;
  }) =>
    request('/google/select-calendar', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  syncGoogleNow: () => request('/google/sync-now', { method: 'POST' }),
  disconnectGoogle: () => request('/google/disconnect', { method: 'POST' }),
  getTimetable: (start?: string, end?: string) => {
    const qs = start && end ? `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}` : '';
    return request<{ sessions: TimetableSessionDTO[]; courses: Array<{ id: string; courseCode: string; courseName: string; classCode: string; semester: string | null; credits: number | null }> }>(`/timetable${qs}`);
  },
  getTimetableHistory: () =>
    request<{ history: TimetableChangeLogDTO[] }>('/timetable/history'),
  getActivities: (start?: string, end?: string) => {
    const qs = start && end ? `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}` : '';
    return request<{ activities: PersonalActivityDTO[]; occurrences: ActivityOccurrenceDTO[] }>(`/activities${qs}`);
  },
  createActivity: (body: Record<string, unknown>) =>
    request('/activities', { method: 'POST', body: JSON.stringify(body) }),
  deleteActivity: (id: string) =>
    request(`/activities/${id}`, { method: 'DELETE' }),
  getConflicts: () => request<{ conflicts: ConflictDTO[] }>('/conflicts'),
  resolveConflict: (
    id: string,
    body: {
      action: 'ACCEPT_SUGGESTION' | 'KEEP_ORIGINAL' | 'IGNORE';
      newStartAt?: string;
      newEndAt?: string;
    }
  ) => request(`/conflicts/${id}/resolve`, { method: 'POST', body: JSON.stringify(body) }),
  markAllNotificationsRead: () =>
    request('/notifications/read-all', { method: 'POST' }),
  getSettings: () =>
    request<{
      settings: {
        preferredStartHour: number;
        preferredEndHour: number;
        minBreakMinutes: number;
        travelBufferMinutes: number;
        emailNotifications: boolean;
        browserNotifications: boolean;
        theme: 'dark' | 'light';
      };
      timezone: string;
      pollingIntervalSec: number;
      googleConfigured: boolean;
      googleConnected: boolean;
    }>('/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request('/settings', { method: 'PATCH', body: JSON.stringify(body) }),
};
