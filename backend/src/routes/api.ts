import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { env } from '../config/env.js';
import { encryptSecret } from '../lib/crypto.js';
import { prisma } from '../lib/prisma.js';
import {
  expandPersonalActivity,
  runConflictDetection,
} from '../services/conflict/engine.js';
import {
  getGoogleAuthUrl,
  handleGoogleCallback,
  isGoogleConfigured,
  listUserCalendars,
  syncExternalGoogleEvents,
  syncSessionsToGoogleCalendar,
} from '../services/google/calendarSync.js';
import { verifyNctuSession } from '../services/nctu/client.js';
import { runFullTimetableSync } from '../services/sync/orchestrator.js';

export const apiRouter = Router();
const TZ = 'Asia/Ho_Chi_Minh';

/**
 * Ensures a default local user exists (race-condition safe).
 */
async function getOrCreateDefaultUser() {
  const existing = await prisma.user.findFirst();
  if (existing) return existing;

  return prisma.user.upsert({
    where: { email: 'student@nctu.edu.vn' },
    create: {
      email: 'student@nctu.edu.vn',
      name: 'Sinh viên DNC',
      timezone: TZ,
      settings: { create: {} },
    },
    update: {},
  });
}

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// ==================== DASHBOARD ====================
apiRouter.get('/dashboard', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const now = DateTime.now().setZone(TZ);
  const todayStart = now.startOf('day').toJSDate();
  const todayEnd = now.endOf('day').toJSDate();
  const weekStart = now.startOf('week').toJSDate();
  const weekEnd = now.endOf('week').toJSDate();

  const [
    uniConn,
    googleConn,
    todaySessions,
    weekSessions,
    activities,
    openConflicts,
    recentLogs,
    notifications,
  ] = await Promise.all([
    prisma.universityConnection.findUnique({ where: { userId: user.id } }),
    prisma.googleConnection.findUnique({ where: { userId: user.id } }),
    prisma.timetableSession.findMany({
      where: { userId: user.id, startAt: { gte: todayStart, lte: todayEnd } },
      orderBy: { startAt: 'asc' },
    }),
    prisma.timetableSession.findMany({
      where: { userId: user.id, startAt: { gte: weekStart, lte: weekEnd } },
      orderBy: { startAt: 'asc' },
    }),
    prisma.personalActivity.findMany({
      where: { userId: user.id, isActive: true },
      include: { overrides: true },
    }),
    prisma.conflict.findMany({
      where: { userId: user.id, status: 'OPEN' },
      orderBy: { detectedAt: 'desc' },
      take: 10,
    }),
    prisma.syncLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  const upcomingActivities = activities
    .flatMap((a) => expandPersonalActivity(a, todayStart, todayEnd))
    .map((occ) => ({
      id: occ.activity.id,
      title: occ.activity.title,
      category: occ.activity.category,
      flexibility: occ.activity.flexibility,
      color: occ.activity.color,
      startAt: occ.startAt,
      endAt: occ.endAt,
    }))
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());

  res.json({
    user: { id: user.id, email: user.email, name: user.name, timezone: user.timezone },
    university: uniConn
      ? {
          portalUrl: uniConn.portalUrl,
          studentCode: uniConn.studentCode,
          studentName: uniConn.studentName,
          connectionStatus: uniConn.connectionStatus,
          lastSuccessfulFetch: uniConn.lastSuccessfulFetch,
          lastError: uniConn.lastError,
          pollingIntervalSec: uniConn.pollingIntervalSec,
        }
      : { connectionStatus: 'disconnected', portalUrl: 'https://sv.nctu.edu.vn' },
    google: googleConn
      ? {
          configured: isGoogleConfigured(),
          googleEmail: googleConn.googleEmail,
          selectedCalendarId: googleConn.selectedCalendarId,
          selectedCalendarName: googleConn.selectedCalendarName,
          connectionStatus: googleConn.connectionStatus,
          autoSyncEnabled: googleConn.autoSyncEnabled,
          previewBeforeSync: googleConn.previewBeforeSync,
          reminderMinutes: googleConn.reminderMinutes,
        }
      : { configured: isGoogleConfigured(), connectionStatus: 'disconnected' },
    todaySessions,
    weekSessionsCount: weekSessions.length,
    upcomingActivities,
    openConflictsCount: openConflicts.length,
    openConflicts,
    recentLogs,
    unreadNotificationsCount: notifications.filter((n) => !n.isRead).length,
    notifications,
  });
});

// ==================== UNIVERSITY CONNECTION ====================
const connectUniSchema = z.object({
  accessToken: z.string().min(10, 'Access token không hợp lệ'),
  refreshToken: z.string().optional(),
  pollingIntervalSec: z.number().int().min(30).max(3600).optional(),
});

apiRouter.post('/university/connect', async (req, res) => {
  const parsed = connectUniSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const user = await getOrCreateDefaultUser();
  const verification = await verifyNctuSession(parsed.data.accessToken);
  if (!verification.valid) {
    res.status(401).json({
      error: `Không thể xác thực với sv.nctu.edu.vn (${verification.error}). Vui lòng kiểm tra lại Access Token.`,
    });
    return;
  }

  await prisma.universityConnection.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      studentCode: verification.studentCode ?? null,
      studentName: verification.fullName ?? null,
      encryptedAccessToken: encryptSecret(parsed.data.accessToken),
      encryptedRefreshToken: parsed.data.refreshToken
        ? encryptSecret(parsed.data.refreshToken)
        : null,
      connectionStatus: 'connected',
      pollingIntervalSec: parsed.data.pollingIntervalSec ?? 90,
      lastError: null,
    },
    update: {
      studentCode: verification.studentCode ?? undefined,
      studentName: verification.fullName ?? undefined,
      encryptedAccessToken: encryptSecret(parsed.data.accessToken),
      encryptedRefreshToken: parsed.data.refreshToken
        ? encryptSecret(parsed.data.refreshToken)
        : undefined,
      connectionStatus: 'connected',
      pollingIntervalSec: parsed.data.pollingIntervalSec ?? undefined,
      lastError: null,
    },
  });

  if (verification.fullName || verification.email) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: verification.fullName ?? user.name,
        email: verification.email ?? user.email,
      },
    });
  }

  const syncSummary = await runFullTimetableSync({
    userId: user.id,
    syncType: 'MANUAL',
    force: true,
  });

  res.json({
    connected: true,
    studentCode: verification.studentCode,
    studentName: verification.fullName,
    syncSummary,
  });
});

apiRouter.post('/university/disconnect', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  await prisma.universityConnection.deleteMany({ where: { userId: user.id } });
  res.json({ disconnected: true });
});

apiRouter.post('/university/sync', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const force = Boolean(req.body?.force);
  const applyPreview = Boolean(req.body?.applyPreview);
  const summary = await runFullTimetableSync({
    userId: user.id,
    syncType: 'MANUAL',
    force,
    applyPreview,
  });
  res.json(summary);
});

// ==================== GOOGLE CALENDAR ====================
apiRouter.get('/google/auth-url', async (_req, res) => {
  if (!isGoogleConfigured()) {
    res.status(400).json({
      error:
        'Chưa cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong backend/.env',
    });
    return;
  }
  const user = await getOrCreateDefaultUser();
  const url = getGoogleAuthUrl(user.id);
  res.json({ url });
});

apiRouter.get('/google/callback', async (req, res) => {
  const code = req.query.code as string | undefined;
  const state = req.query.state as string | undefined;
  if (!code) {
    res.status(400).send('Missing OAuth code');
    return;
  }
  const user = state
    ? await prisma.user.findUnique({ where: { id: state } })
    : await getOrCreateDefaultUser();
  if (!user) {
    res.status(404).send('User not found');
    return;
  }

  await handleGoogleCallback(user.id, code);

  // Automatically push existing timetable sessions to Google Calendar right after connecting
  const sessions = await prisma.timetableSession.findMany({
    where: { userId: user.id },
  });
  if (sessions.length > 0) {
    await syncSessionsToGoogleCalendar({
      userId: user.id,
      sessionsToSync: sessions.filter((s) => s.status !== 'cancelled'),
      sessionsToCancel: sessions.filter((s) => s.status === 'cancelled'),
    }).catch((err) => console.error('[GoogleCallback] Initial sync error:', err));
  }

  res.redirect(`${env.FRONTEND_URL}/settings?google=connected`);
});

apiRouter.get('/google/calendars', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  try {
    const calendars = await listUserCalendars(user.id);
    res.json({ calendars });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to list Google calendars',
    });
  }
});

apiRouter.post('/google/select-calendar', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const schema = z.object({
    calendarId: z.string().min(1),
    calendarName: z.string().optional(),
    autoSyncEnabled: z.boolean().optional(),
    previewBeforeSync: z.boolean().optional(),
    reminderMinutes: z.number().int().min(0).max(1440).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calendar settings' });
    return;
  }

  const updated = await prisma.googleConnection.update({
    where: { userId: user.id },
    data: {
      selectedCalendarId: parsed.data.calendarId,
      selectedCalendarName: parsed.data.calendarName ?? parsed.data.calendarId,
      autoSyncEnabled: parsed.data.autoSyncEnabled,
      previewBeforeSync: parsed.data.previewBeforeSync,
      reminderMinutes: parsed.data.reminderMinutes,
    },
  });

  res.json({ google: updated });
});

apiRouter.post('/google/sync-now', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const sessions = await prisma.timetableSession.findMany({
    where: { userId: user.id },
  });
  const syncRes = await syncSessionsToGoogleCalendar({
    userId: user.id,
    sessionsToSync: sessions.filter((s) => s.status !== 'cancelled'),
    sessionsToCancel: sessions.filter((s) => s.status === 'cancelled'),
  });

  const now = DateTime.now().setZone(TZ);
  try {
    await syncExternalGoogleEvents(
      user.id,
      now.minus({ days: 7 }).toJSDate(),
      now.plus({ days: 60 }).toJSDate()
    );
    await runConflictDetection(
      user.id,
      now.minus({ days: 7 }).toJSDate(),
      now.plus({ days: 60 }).toJSDate(),
      'Đồng bộ Google Calendar thủ công'
    );
  } catch {
    // Non-fatal
  }

  res.json(syncRes);
});

apiRouter.post('/google/disconnect', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  await prisma.googleConnection.deleteMany({ where: { userId: user.id } });
  res.json({ disconnected: true });
});

apiRouter.post('/google/webhook', async (req, res) => {
  const userId = req.header('x-goog-channel-token');
  const resourceState = req.header('x-goog-resource-state');
  res.status(200).send('OK');

  if (userId && resourceState !== 'sync') {
    const now = DateTime.now().setZone(TZ);
    try {
      await syncExternalGoogleEvents(
        userId,
        now.minus({ days: 7 }).toJSDate(),
        now.plus({ days: 60 }).toJSDate()
      );
      await runConflictDetection(
        userId,
        now.minus({ days: 7 }).toJSDate(),
        now.plus({ days: 60 }).toJSDate(),
        'Nhận thông báo thay đổi từ Google Calendar'
      );
    } catch (err) {
      console.error('[GoogleWebhook] Error:', err);
    }
  }
});

// ==================== TIMETABLE ====================
apiRouter.get('/timetable', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const startStr = req.query.start as string | undefined;
  const endStr = req.query.end as string | undefined;

  const where: Record<string, unknown> = { userId: user.id };
  if (startStr && endStr) {
    where.startAt = { gte: new Date(startStr), lte: new Date(endStr) };
  }

  const [sessions, courses, mappings] = await Promise.all([
    prisma.timetableSession.findMany({
      where,
      orderBy: { startAt: 'asc' },
    }),
    prisma.course.findMany({
      where: { userId: user.id },
      orderBy: { courseName: 'asc' },
    }),
    prisma.calendarEventMapping.findMany({
      where: { userId: user.id },
    }),
  ]);

  const mappingBySession = new Map(mappings.map((m) => [m.timetableSessionId, m]));
  const enrichedSessions = sessions.map((s) => ({
    ...s,
    googleSyncStatus: mappingBySession.get(s.id)?.syncStatus ?? 'not_synced',
  }));

  res.json({ sessions: enrichedSessions, courses });
});

apiRouter.get('/timetable/history', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const history = await prisma.timetableChangeLog.findMany({
    where: { userId: user.id },
    orderBy: { detectedAt: 'desc' },
    take: 100,
  });
  res.json({ history });
});

// ==================== PERSONAL ACTIVITIES ====================
const activitySchema = z.object({
  title: z.string().min(1),
  category: z.string().default('Personal'),
  description: z.string().optional().nullable(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  startDate: z.string(),
  endDate: z.string().optional().nullable(),
  daysOfWeek: z.array(z.number().int().min(1).max(7)).default([]),
  recurrenceRule: z.enum(['NONE', 'DAILY', 'WEEKLY', 'CUSTOM']).default('WEEKLY'),
  flexibility: z.enum(['FIXED', 'FLEXIBLE', 'OPTIONAL']).default('FLEXIBLE'),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
  bufferBeforeMin: z.number().int().min(0).max(120).default(0),
  bufferAfterMin: z.number().int().min(0).max(120).default(0),
  notifyBeforeMin: z.number().int().min(0).max(1440).default(15),
  color: z.string().default('#6366f1'),
});

apiRouter.get('/activities', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const startStr = req.query.start as string | undefined;
  const endStr = req.query.end as string | undefined;

  const activities = await prisma.personalActivity.findMany({
    where: { userId: user.id },
    include: { overrides: true },
    orderBy: { createdAt: 'desc' },
  });

  const now = DateTime.now().setZone(TZ);
  const winStart = startStr ? new Date(startStr) : now.startOf('week').toJSDate();
  const winEnd = endStr ? new Date(endStr) : now.plus({ days: 30 }).toJSDate();

  const occurrences = activities.flatMap((a) =>
    expandPersonalActivity(a, winStart, winEnd).map((o) => ({
      activityId: a.id,
      title: a.title,
      category: a.category,
      flexibility: a.flexibility,
      priority: a.priority,
      color: a.color,
      occurrenceDate: o.occurrenceDate,
      startAt: o.startAt,
      endAt: o.endAt,
    }))
  );

  res.json({ activities, occurrences });
});

apiRouter.post('/activities', async (req, res) => {
  const parsed = activitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid activity' });
    return;
  }
  const user = await getOrCreateDefaultUser();
  const data = parsed.data;

  const created = await prisma.personalActivity.create({
    data: {
      userId: user.id,
      title: data.title,
      category: data.category,
      description: data.description ?? null,
      startTime: data.startTime,
      endTime: data.endTime,
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : null,
      daysOfWeek: JSON.stringify(data.daysOfWeek),
      recurrenceRule: data.recurrenceRule,
      flexibility: data.flexibility,
      priority: data.priority,
      bufferBeforeMin: data.bufferBeforeMin,
      bufferAfterMin: data.bufferAfterMin,
      notifyBeforeMin: data.notifyBeforeMin,
      color: data.color,
    },
  });

  const now = DateTime.now().setZone(TZ);
  const conflictRes = await runConflictDetection(
    user.id,
    now.minus({ days: 7 }).toJSDate(),
    now.plus({ days: 60 }).toJSDate(),
    `Thêm hoạt động cá nhân: ${created.title}`
  );

  res.status(201).json({ activity: created, conflictCheck: conflictRes });
});

apiRouter.patch('/activities/:id', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const id = req.params.id;
  const parsed = activitySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload' });
    return;
  }

  const d = parsed.data;
  const updated = await prisma.personalActivity.updateMany({
    where: { id, userId: user.id },
    data: {
      title: d.title,
      category: d.category,
      description: d.description,
      startTime: d.startTime,
      endTime: d.endTime,
      startDate: d.startDate ? new Date(d.startDate) : undefined,
      endDate: d.endDate === null ? null : d.endDate ? new Date(d.endDate) : undefined,
      daysOfWeek: d.daysOfWeek ? JSON.stringify(d.daysOfWeek) : undefined,
      recurrenceRule: d.recurrenceRule,
      flexibility: d.flexibility,
      priority: d.priority,
      bufferBeforeMin: d.bufferBeforeMin,
      bufferAfterMin: d.bufferAfterMin,
      notifyBeforeMin: d.notifyBeforeMin,
      color: d.color,
    },
  });

  if (updated.count === 0) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const now = DateTime.now().setZone(TZ);
  const conflictRes = await runConflictDetection(
    user.id,
    now.minus({ days: 7 }).toJSDate(),
    now.plus({ days: 60 }).toJSDate(),
    'Cập nhật hoạt động cá nhân'
  );

  res.json({ updated: true, conflictCheck: conflictRes });
});

apiRouter.delete('/activities/:id', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  await prisma.personalActivity.deleteMany({
    where: { id: req.params.id, userId: user.id },
  });

  const now = DateTime.now().setZone(TZ);
  await runConflictDetection(
    user.id,
    now.minus({ days: 7 }).toJSDate(),
    now.plus({ days: 60 }).toJSDate(),
    'Xóa hoạt động cá nhân'
  );

  res.json({ deleted: true });
});

// ==================== CONFLICTS ====================
apiRouter.get('/conflicts', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const conflicts = await prisma.conflict.findMany({
    where: { userId: user.id },
    orderBy: [{ status: 'asc' }, { detectedAt: 'desc' }],
  });
  res.json({ conflicts });
});

apiRouter.post('/conflicts/:id/resolve', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const conflict = await prisma.conflict.findFirst({
    where: { id: req.params.id, userId: user.id },
  });
  if (!conflict) {
    res.status(404).json({ error: 'Conflict not found' });
    return;
  }

  const schema = z.object({
    action: z.enum(['ACCEPT_SUGGESTION', 'KEEP_ORIGINAL', 'IGNORE']),
    newStartAt: z.string().optional(),
    newEndAt: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resolution payload' });
    return;
  }

  const { action, newStartAt, newEndAt } = parsed.data;
  let note = 'Giữ nguyên lịch cũ';

  if (action === 'ACCEPT_SUGGESTION' && newStartAt && newEndAt) {
    if (conflict.eventBType === 'personal' && conflict.eventBId.includes(':')) {
      const [activityId, originalDate] = conflict.eventBId.split(':');
      await prisma.personalActivityOverride.upsert({
        where: {
          activityId_originalDate: { activityId, originalDate },
        },
        create: {
          activityId,
          originalDate,
          newStartAt: new Date(newStartAt),
          newEndAt: new Date(newEndAt),
        },
        update: {
          newStartAt: new Date(newStartAt),
          newEndAt: new Date(newEndAt),
          isSkipped: false,
        },
      });
      note = `Đã dời ${conflict.eventBTitle} sang khung giờ mới`;
    }
  } else if (action === 'IGNORE') {
    note = 'Người dùng bỏ qua cảnh báo';
  }

  const updated = await prisma.conflict.update({
    where: { id: conflict.id },
    data: {
      status: action === 'IGNORE' ? 'IGNORED' : 'RESOLVED',
      resolutionNote: note,
      resolvedAt: new Date(),
    },
  });

  res.json({ conflict: updated });
});

// ==================== NOTIFICATIONS ====================
apiRouter.get('/notifications', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ notifications });
});

apiRouter.post('/notifications/read-all', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  await prisma.notification.updateMany({
    where: { userId: user.id, isRead: false },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

apiRouter.post('/notifications/:id/read', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: user.id },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

// ==================== SETTINGS ====================
apiRouter.get('/settings', async (_req, res) => {
  const user = await getOrCreateDefaultUser();
  const [settings, uniConn, googleConn] = await Promise.all([
    prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
    }),
    prisma.universityConnection.findUnique({ where: { userId: user.id } }),
    prisma.googleConnection.findUnique({ where: { userId: user.id } }),
  ]);

  res.json({
    settings,
    timezone: user.timezone,
    pollingIntervalSec: uniConn?.pollingIntervalSec ?? 90,
    googleConfigured: isGoogleConfigured(),
    googleConnected: googleConn?.connectionStatus === 'connected',
  });
});

apiRouter.patch('/settings', async (req, res) => {
  const user = await getOrCreateDefaultUser();
  const schema = z.object({
    preferredStartHour: z.number().int().min(0).max(23).optional(),
    preferredEndHour: z.number().int().min(1).max(24).optional(),
    minBreakMinutes: z.number().int().min(0).max(120).optional(),
    travelBufferMinutes: z.number().int().min(0).max(120).optional(),
    emailNotifications: z.boolean().optional(),
    browserNotifications: z.boolean().optional(),
    theme: z.enum(['dark', 'light']).optional(),
    pollingIntervalSec: z.number().int().min(30).max(3600).optional(),
    timezone: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings' });
    return;
  }

  const d = parsed.data;
  const settings = await prisma.userSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      preferredStartHour: d.preferredStartHour ?? 7,
      preferredEndHour: d.preferredEndHour ?? 22,
      minBreakMinutes: d.minBreakMinutes ?? 15,
      travelBufferMinutes: d.travelBufferMinutes ?? 15,
      emailNotifications: d.emailNotifications ?? false,
      browserNotifications: d.browserNotifications ?? true,
      theme: d.theme ?? 'dark',
    },
    update: {
      preferredStartHour: d.preferredStartHour,
      preferredEndHour: d.preferredEndHour,
      minBreakMinutes: d.minBreakMinutes,
      travelBufferMinutes: d.travelBufferMinutes,
      emailNotifications: d.emailNotifications,
      browserNotifications: d.browserNotifications,
      theme: d.theme,
    },
  });

  if (d.pollingIntervalSec !== undefined) {
    await prisma.universityConnection.updateMany({
      where: { userId: user.id },
      data: { pollingIntervalSec: d.pollingIntervalSec },
    });
  }

  if (d.timezone) {
    await prisma.user.update({
      where: { id: user.id },
      data: { timezone: d.timezone },
    });
  }

  res.json({ settings });
});
