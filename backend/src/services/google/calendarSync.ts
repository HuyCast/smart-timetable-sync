import crypto from 'node:crypto';
import { google, type calendar_v3 } from 'googleapis';
import type { TimetableSession } from '@prisma/client';
import { env } from '../../config/env.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

export function isGoogleConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function createOAuthClient() {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );
}

export function getGoogleAuthUrl(state: string): string {
  const client = createOAuthClient();
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
  });
}

export async function handleGoogleCallback(userId: string, code: string) {
  const client = createOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  const oauth2 = google.oauth2({ version: 'v2', auth: client });
  const userInfo = await oauth2.userinfo.get();
  const googleEmail = userInfo.data.email ?? null;

  const existing = await prisma.googleConnection.findUnique({ where: { userId } });

  const encryptedAccessToken = tokens.access_token
    ? encryptSecret(tokens.access_token)
    : existing?.encryptedAccessToken ?? null;

  const encryptedRefreshToken = tokens.refresh_token
    ? encryptSecret(tokens.refresh_token)
    : existing?.encryptedRefreshToken ?? null;

  const conn = await prisma.googleConnection.upsert({
    where: { userId },
    create: {
      userId,
      googleEmail,
      encryptedAccessToken,
      encryptedRefreshToken,
      tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      selectedCalendarId: 'primary',
      selectedCalendarName: 'Primary Calendar',
      connectionStatus: 'connected',
    },
    update: {
      googleEmail,
      encryptedAccessToken,
      encryptedRefreshToken,
      tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      connectionStatus: 'connected',
    },
  });

  return conn;
}

/**
 * Returns an authenticated Google Calendar v3 client for the user,
 * refreshing the access token automatically if expired.
 */
export async function getAuthorizedCalendarClient(userId: string) {
  const conn = await prisma.googleConnection.findUnique({ where: { userId } });
  if (!conn || conn.connectionStatus !== 'connected' || !conn.encryptedRefreshToken) {
    throw new Error('Google Calendar is not connected');
  }

  const client = createOAuthClient();
  const refreshToken = decryptSecret(conn.encryptedRefreshToken);
  const accessToken = conn.encryptedAccessToken
    ? decryptSecret(conn.encryptedAccessToken)
    : undefined;

  client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: conn.tokenExpiresAt?.getTime(),
  });

  // Proactively refresh if expired or within 5 minutes of expiry
  const needsRefresh =
    !conn.tokenExpiresAt || conn.tokenExpiresAt.getTime() - Date.now() < 5 * 60 * 1000;

  if (needsRefresh) {
    try {
      const { credentials } = await client.refreshAccessToken();
      await prisma.googleConnection.update({
        where: { userId },
        data: {
          encryptedAccessToken: credentials.access_token
            ? encryptSecret(credentials.access_token)
            : conn.encryptedAccessToken,
          tokenExpiresAt: credentials.expiry_date
            ? new Date(credentials.expiry_date)
            : null,
          connectionStatus: 'connected',
        },
      });
    } catch (err) {
      await prisma.googleConnection.update({
        where: { userId },
        data: { connectionStatus: 'expired' },
      });
      await prisma.notification.create({
        data: {
          userId,
          type: 'OAUTH_EXPIRED',
          title: 'Google OAuth đã hết hạn',
          message:
            'Phiên kết nối Google Calendar đã hết hạn hoặc bị thu hồi. Vui lòng kết nối lại trong phần Cài đặt.',
        },
      });
      throw err;
    }
  }

  return {
    calendar: google.calendar({ version: 'v3', auth: client }),
    connection: conn,
  };
}

export async function listUserCalendars(userId: string) {
  const { calendar } = await getAuthorizedCalendarClient(userId);
  const res = await calendar.calendarList.list();
  return (res.data.items ?? []).map((item) => ({
    id: item.id ?? 'primary',
    summary: item.summary ?? 'Unnamed Calendar',
    primary: Boolean(item.primary),
    accessRole: item.accessRole ?? 'reader',
    backgroundColor: item.backgroundColor ?? '#3b82f6',
  }));
}

function formatLocation(session: TimetableSession): string {
  return [session.campus, session.building, session.room]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' - ');
}

function formatDescription(session: TimetableSession): string {
  const lines = [
    `Tên môn học: ${session.subjectName}`,
    `Mã lớp học phần: ${session.classCode}`,
    session.classGroup ? `Nhóm / Lớp dự kiến: ${session.classGroup}` : null,
    session.lecturer ? `Giảng viên: ${session.lecturer}` : null,
    session.room ? `Phòng học: ${session.room}` : null,
    session.building ? `Tòa nhà: ${session.building}` : null,
    session.campus ? `Cơ sở: ${session.campus}` : null,
    session.periodLabel ? `Tiết học: ${session.periodLabel}` : null,
    session.sessionType ? `Loại lịch: ${session.sessionType}` : null,
    session.cancelReason ? `Lý do tạm ngưng: ${session.cancelReason}` : null,
    `---`,
    `Nguồn: MyDNC (${session.source.toUpperCase()}) | ID: ${session.universitySessionId}`,
  ];
  return lines.filter(Boolean).join('\n');
}

function buildGoogleEventPayload(
  session: TimetableSession,
  reminderMinutes: number
): calendar_v3.Schema$Event {
  return {
    summary: session.title,
    location: formatLocation(session),
    description: formatDescription(session),
    start: {
      dateTime: session.startAt.toISOString(),
      timeZone: 'Asia/Ho_Chi_Minh',
    },
    end: {
      dateTime: session.endAt.toISOString(),
      timeZone: 'Asia/Ho_Chi_Minh',
    },
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: reminderMinutes }],
    },
    extendedProperties: {
      private: {
        managedBy: 'smart-timetable-sync',
        universitySessionId: session.universitySessionId,
      },
    },
  };
}

/**
 * Syncs a list of timetable sessions (created, updated, cancelled) to Google Calendar.
 * Prevents duplicates via CalendarEventMapping and never touches personal Google events.
 */
export async function syncSessionsToGoogleCalendar(params: {
  userId: string;
  sessionsToSync: TimetableSession[];
  sessionsToCancel: TimetableSession[];
}): Promise<{ created: number; updated: number; cancelled: number; errors: string[] }> {
  const result = { created: 0, updated: 0, cancelled: 0, errors: [] as string[] };

  let calendar: calendar_v3.Calendar;
  let calendarId: string;
  let reminderMinutes: number;

  try {
    const auth = await getAuthorizedCalendarClient(params.userId);
    calendar = auth.calendar;
    calendarId = auth.connection.selectedCalendarId ?? 'primary';
    reminderMinutes = auth.connection.reminderMinutes ?? 30;
  } catch (err) {
    result.errors.push(err instanceof Error ? err.message : 'Google auth failed');
    return result;
  }

  for (const session of params.sessionsToSync) {
    try {
      const mapping = await prisma.calendarEventMapping.findUnique({
        where: { timetableSessionId: session.id },
      });

      // If session is suspended/cancelled, delete its Google Calendar event if it exists
      if (session.status === 'suspended' || session.status === 'cancelled') {
        if (mapping && mapping.syncStatus !== 'deleted') {
          try {
            await calendar.events.delete({
              calendarId: mapping.calendarId,
              eventId: mapping.googleEventId,
            });
          } catch {
            // Event may already be deleted on Google
          }
          await prisma.calendarEventMapping.update({
            where: { id: mapping.id },
            data: { syncStatus: 'deleted', lastSyncedHash: session.sourceHash, lastSyncedAt: new Date() },
          });
          result.cancelled++;
        }
        continue;
      }

      const payload = buildGoogleEventPayload(session, reminderMinutes);

      if (!mapping || mapping.syncStatus === 'deleted') {
        const created = await calendar.events.insert({
          calendarId,
          requestBody: payload,
        });
        if (created.data.id) {
          await prisma.calendarEventMapping.upsert({
            where: { timetableSessionId: session.id },
            create: {
              userId: params.userId,
              timetableSessionId: session.id,
              googleEventId: created.data.id,
              calendarId,
              syncStatus: 'synced',
              lastSyncedHash: session.sourceHash,
            },
            update: {
              googleEventId: created.data.id,
              calendarId,
              syncStatus: 'synced',
              lastSyncedHash: session.sourceHash,
              lastSyncedAt: new Date(),
              errorMessage: null,
            },
          });
          result.created++;
        }
      } else if (mapping.lastSyncedHash !== session.sourceHash) {
        await calendar.events.patch({
          calendarId: mapping.calendarId,
          eventId: mapping.googleEventId,
          requestBody: payload,
        });
        await prisma.calendarEventMapping.update({
          where: { id: mapping.id },
          data: {
            syncStatus: 'synced',
            lastSyncedHash: session.sourceHash,
            lastSyncedAt: new Date(),
            errorMessage: null,
          },
        });
        result.updated++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Calendar sync error';
      result.errors.push(`${session.title}: ${msg}`);
    }
  }

  for (const session of params.sessionsToCancel) {
    try {
      const mapping = await prisma.calendarEventMapping.findUnique({
        where: { timetableSessionId: session.id },
      });
      if (mapping && mapping.syncStatus !== 'deleted') {
        try {
          await calendar.events.delete({
            calendarId: mapping.calendarId,
            eventId: mapping.googleEventId,
          });
        } catch {
          // Ignore 404/410 if already deleted
        }
        await prisma.calendarEventMapping.update({
          where: { id: mapping.id },
          data: { syncStatus: 'deleted', lastSyncedAt: new Date() },
        });
        result.cancelled++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Calendar delete error';
      result.errors.push(`Cancel ${session.title}: ${msg}`);
    }
  }

  return result;
}

/**
 * Fetches non-app (external) events from the user's selected Google Calendar
 * so the conflict engine can detect conflicts with external Google events.
 */
export async function syncExternalGoogleEvents(
  userId: string,
  timeMin: Date,
  timeMax: Date
): Promise<number> {
  const { calendar, connection } = await getAuthorizedCalendarClient(userId);
  const calendarId = connection.selectedCalendarId ?? 'primary';

  const res = await calendar.events.list({
    calendarId,
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    maxResults: 500,
  });

  const items = res.data.items ?? [];
  let upserted = 0;

  for (const ev of items) {
    if (!ev.id) continue;
    // Skip events managed by Smart Timetable Sync
    if (ev.extendedProperties?.private?.managedBy === 'smart-timetable-sync') {
      continue;
    }

    const startStr = ev.start?.dateTime ?? ev.start?.date;
    const endStr = ev.end?.dateTime ?? ev.end?.date;
    if (!startStr || !endStr) continue;

    const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);

    await prisma.externalCalendarEvent.upsert({
      where: {
        userId_calendarId_googleEventId: {
          userId,
          calendarId,
          googleEventId: ev.id,
        },
      },
      create: {
        userId,
        calendarId,
        googleEventId: ev.id,
        title: ev.summary ?? '(Không có tiêu đề)',
        description: ev.description ?? null,
        location: ev.location ?? null,
        startAt: new Date(startStr),
        endAt: new Date(endStr),
        status: ev.status ?? 'confirmed',
        isAllDay,
      },
      update: {
        title: ev.summary ?? '(Không có tiêu đề)',
        description: ev.description ?? null,
        location: ev.location ?? null,
        startAt: new Date(startStr),
        endAt: new Date(endStr),
        status: ev.status ?? 'confirmed',
        isAllDay,
      },
    });
    upserted++;
  }

  return upserted;
}

/**
 * Registers a Google Calendar Push Notification watch channel if GOOGLE_WEBHOOK_URL is configured.
 */
export async function registerGoogleWatchChannel(userId: string) {
  if (!env.GOOGLE_WEBHOOK_URL) return null;

  const { calendar, connection } = await getAuthorizedCalendarClient(userId);
  const calendarId = connection.selectedCalendarId ?? 'primary';
  const channelId = crypto.randomUUID();

  const res = await calendar.events.watch({
    calendarId,
    requestBody: {
      id: channelId,
      type: 'web_hook',
      address: env.GOOGLE_WEBHOOK_URL,
      token: userId,
    },
  });

  await prisma.googleConnection.update({
    where: { userId },
    data: {
      syncChannelId: res.data.id ?? channelId,
      syncResourceId: res.data.resourceId ?? null,
      syncChannelExpiry: res.data.expiration
        ? new Date(Number(res.data.expiration))
        : null,
    },
  });

  return res.data;
}
