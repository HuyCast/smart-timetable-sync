import { DateTime } from 'luxon';
import { decryptSecret, encryptSecret, sha256 } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { runConflictDetection } from '../conflict/engine.js';
import {
  syncExternalGoogleEvents,
  syncSessionsToGoogleCalendar,
} from '../google/calendarSync.js';
import {
  fetchNctuRegisteredSections,
  fetchNctuSchedule,
  refreshNctuToken,
} from '../nctu/client.js';
import { diffTimetableSessions } from '../nctu/diffEngine.js';
import { normalizeNctuSession } from '../nctu/normalizer.js';
import type {
  NctuRawSession,
  NctuRegisteredCourseSection,
  NctuTerm,
  NormalizedTimetableSession,
} from '../nctu/types.js';

const TZ = 'Asia/Ho_Chi_Minh';
const activeSyncLocks = new Set<string>();

async function pushUnsyncedSessionsToGoogle(userId: string) {
  const googleConn = await prisma.googleConnection.findUnique({ where: { userId } });
  if (!googleConn || googleConn.connectionStatus !== 'connected' || !googleConn.autoSyncEnabled) {
    return;
  }
  const sessions = await prisma.timetableSession.findMany({
    where: { userId },
    include: { calendarMapping: true },
  });
  const needSync = sessions.filter(
    (s) =>
      s.status !== 'cancelled' &&
      (!s.calendarMapping || s.calendarMapping.lastSyncedHash !== s.sourceHash)
  );
  const needCancel = sessions.filter(
    (s) =>
      s.status === 'cancelled' &&
      s.calendarMapping &&
      s.calendarMapping.syncStatus !== 'deleted'
  );
  if (needSync.length > 0 || needCancel.length > 0) {
    await syncSessionsToGoogleCalendar({
      userId,
      sessionsToSync: needSync,
      sessionsToCancel: needCancel,
    });
  }
}

export interface SyncRunSummary {
  status: 'SUCCESS' | 'NO_CHANGE' | 'ERROR';
  createdCount: number;
  updatedCount: number;
  cancelledCount: number;
  conflictsDetected: number;
  googleSynced: { created: number; updated: number; cancelled: number };
  previewDiff?: {
    created: NormalizedTimetableSession[];
    updatedCount: number;
    cancelledCount: number;
  };
  errorMessage?: string;
}

export async function runFullTimetableSync(params: {
  userId: string;
  syncType: 'UNIVERSITY_POLL' | 'UNIVERSITY_SSE' | 'MANUAL';
  force?: boolean;
  applyPreview?: boolean;
}): Promise<SyncRunSummary> {
  if (activeSyncLocks.has(params.userId)) {
    return {
      status: 'NO_CHANGE',
      createdCount: 0,
      updatedCount: 0,
      cancelledCount: 0,
      conflictsDetected: 0,
      googleSynced: { created: 0, updated: 0, cancelled: 0 },
    };
  }

  activeSyncLocks.add(params.userId);
  try {
    const uniConn = await prisma.universityConnection.findUnique({
      where: { userId: params.userId },
    });

    if (!uniConn || !uniConn.encryptedAccessToken) {
      return {
        status: 'ERROR',
        createdCount: 0,
        updatedCount: 0,
        cancelledCount: 0,
        conflictsDetected: 0,
        googleSynced: { created: 0, updated: 0, cancelled: 0 },
        errorMessage: 'Chưa kết nối tài khoản trường sv.nctu.edu.vn',
      };
    }

    let accessToken = decryptSecret(uniConn.encryptedAccessToken);
    const refreshToken = uniConn.encryptedRefreshToken
      ? decryptSecret(uniConn.encryptedRefreshToken)
      : null;

    const now = DateTime.now().setZone(TZ);
    const windowStartDt = now.minus({ days: 14 }).startOf('day');
    const windowEndDt = now.plus({ days: 45 }).endOf('day');
    const startDate = windowStartDt.toISODate()!;
    const endDate = windowEndDt.toISODate()!;

    // Fetch schedule (with automatic token refresh on 401/403)
    let scheduleRes;
    try {
      scheduleRes = await fetchNctuSchedule({
        accessToken,
        startDate,
        endDate,
        etag: params.force ? null : uniConn.lastEtag,
      });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if ((statusCode === 401 || statusCode === 403) && refreshToken) {
        const refreshed = await refreshNctuToken(refreshToken, accessToken);
        accessToken = refreshed.accessToken;
        await prisma.universityConnection.update({
          where: { userId: params.userId },
          data: {
            encryptedAccessToken: encryptSecret(refreshed.accessToken),
            encryptedRefreshToken: encryptSecret(refreshed.refreshToken),
            tokenExpiresAt: new Date(Date.now() + refreshed.expiresInSec * 1000),
            connectionStatus: 'connected',
            lastError: null,
          },
        });
        scheduleRes = await fetchNctuSchedule({
          accessToken,
          startDate,
          endDate,
          etag: params.force ? null : uniConn.lastEtag,
        });
      } else {
        throw err;
      }
    }

    if (scheduleRes.notModified || !scheduleRes.data) {
      await prisma.universityConnection.update({
        where: { userId: params.userId },
        data: { lastSuccessfulFetch: new Date(), lastError: null, connectionStatus: 'connected' },
      });
      await prisma.syncLog.create({
        data: {
          userId: params.userId,
          syncType: params.syncType,
          status: 'NO_CHANGE',
        },
      });
      // Still ensure any unsynced sessions are pushed to Google Calendar if autoSync is enabled
      await pushUnsyncedSessionsToGoogle(params.userId);
      return {
        status: 'NO_CHANGE',
        createdCount: 0,
        updatedCount: 0,
        cancelledCount: 0,
        conflictsDetected: 0,
        googleSynced: { created: 0, updated: 0, cancelled: 0 },
      };
    }

    const rawSessions: NctuRawSession[] = scheduleRes.data.sessions;
    const terms: NctuTerm[] = scheduleRes.data.terms ?? [];
    const payloadHash = sha256(JSON.stringify(rawSessions));

    if (!params.force && uniConn.lastPayloadHash === payloadHash) {
      await prisma.universityConnection.update({
        where: { userId: params.userId },
        data: {
          lastEtag: scheduleRes.etag ?? uniConn.lastEtag,
          lastSuccessfulFetch: new Date(),
          lastError: null,
          connectionStatus: 'connected',
        },
      });
      await prisma.syncLog.create({
        data: {
          userId: params.userId,
          syncType: params.syncType,
          status: 'NO_CHANGE',
        },
      });
      await pushUnsyncedSessionsToGoogle(params.userId);
      return {
        status: 'NO_CHANGE',
        createdCount: 0,
        updatedCount: 0,
        cancelledCount: 0,
        conflictsDetected: 0,
        googleSynced: { created: 0, updated: 0, cancelled: 0 },
      };
    }

    // Fetch registered sections for richer course metadata
    const sections = await fetchNctuRegisteredSections(accessToken);
    const sectionsMap = new Map<string, NctuRegisteredCourseSection>();
    for (const sec of sections) {
      if (sec.maLopHocPhan) {
        sectionsMap.set(sec.maLopHocPhan, sec);
      }
    }

    const normalized: NormalizedTimetableSession[] = [];
    for (const raw of rawSessions) {
      const norm = normalizeNctuSession(raw, sectionsMap, terms);
      if (norm) normalized.push(norm);
    }

    const existingSessions = await prisma.timetableSession.findMany({
      where: {
        userId: params.userId,
        startAt: { gte: windowStartDt.toJSDate() },
        endAt: { lte: windowEndDt.toJSDate() },
      },
    });

    const diff = diffTimetableSessions({
      existingSessions,
      incomingSessions: normalized,
      windowStart: windowStartDt.toJSDate(),
      windowEnd: windowEndDt.toJSDate(),
      allowCancellations: normalized.length > 0,
    });

    // Check previewBeforeSync setting
    const googleConn = await prisma.googleConnection.findUnique({
      where: { userId: params.userId },
    });

    if (
      googleConn?.previewBeforeSync &&
      !params.applyPreview &&
      (diff.created.length > 0 || diff.updated.length > 0 || diff.cancelled.length > 0)
    ) {
      return {
        status: 'SUCCESS',
        createdCount: diff.created.length,
        updatedCount: diff.updated.length,
        cancelledCount: diff.cancelled.length,
        conflictsDetected: 0,
        googleSynced: { created: 0, updated: 0, cancelled: 0 },
        previewDiff: {
          created: diff.created,
          updatedCount: diff.updated.length,
          cancelledCount: diff.cancelled.length,
        },
      };
    }

    const sessionsToGoogleSync = [];
    const sessionsToGoogleCancel = [];

    // Persist created sessions
    for (const item of diff.created) {
      const course = await prisma.course.upsert({
        where: {
          userId_classCode: { userId: params.userId, classCode: item.classCode },
        },
        create: {
          userId: params.userId,
          courseCode: item.courseCode,
          courseName: item.courseName,
          courseNameEn: item.courseNameEn,
          classCode: item.classCode,
          semester: item.semester,
          academicYear: item.academicYear,
          credits: item.credits,
        },
        update: {
          courseName: item.courseName,
          semester: item.semester,
          academicYear: item.academicYear,
          credits: item.credits,
        },
      });

      const saved = await prisma.timetableSession.upsert({
        where: {
          userId_universitySessionId: {
            userId: params.userId,
            universitySessionId: item.universitySessionId,
          },
        },
        create: {
          userId: params.userId,
          courseId: course.id,
          universitySessionId: item.universitySessionId,
          source: item.source,
          title: item.title,
          subjectName: item.courseName,
          classCode: item.classCode,
          classGroup: item.classGroup,
          lecturer: item.lecturer,
          lecturerEmail: item.lecturerEmail,
          room: item.room,
          building: item.building,
          campus: item.campus,
          sessionType: item.sessionType,
          startAt: item.startAt,
          endAt: item.endAt,
          weekday: item.weekday,
          startPeriod: item.startPeriod,
          endPeriod: item.endPeriod,
          periodLabel: item.periodLabel,
          weekPattern: item.weekPattern,
          status: item.status,
          cancelReason: item.cancelReason,
          isExam: item.isExam,
          sourceHash: item.sourceHash,
          rawPayloadJson: item.rawPayloadJson,
          lastSeenAt: new Date(),
        },
        update: {
          courseId: course.id,
          title: item.title,
          subjectName: item.courseName,
          lecturer: item.lecturer,
          lecturerEmail: item.lecturerEmail,
          room: item.room,
          building: item.building,
          campus: item.campus,
          startAt: item.startAt,
          endAt: item.endAt,
          status: item.status,
          cancelReason: item.cancelReason,
          sourceHash: item.sourceHash,
          rawPayloadJson: item.rawPayloadJson,
          lastSeenAt: new Date(),
        },
      });

      sessionsToGoogleSync.push(saved);

      const newStartStr = DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM/yyyy HH:mm');
      const newEndStr = DateTime.fromJSDate(saved.endAt, { zone: TZ }).toFormat('HH:mm');
      await prisma.timetableChangeLog.create({
        data: {
          userId: params.userId,
          timetableSessionId: saved.id,
          universitySessionId: saved.universitySessionId,
          courseTitle: saved.title,
          changeType: 'CREATED',
          fieldName: 'session',
          oldValue: null,
          newValue: `${newStartStr}–${newEndStr} (${saved.room ?? 'Chưa rõ phòng'})`,
          summary: `Thêm buổi học mới vào ${newStartStr}–${newEndStr}`,
        },
      });

      await prisma.notification.create({
        data: {
          userId: params.userId,
          type: 'NEW_SESSION',
          title: 'Có buổi học mới',
          message: `${saved.title} vào ${DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM/yyyy HH:mm')} (${saved.room ?? 'Chưa rõ phòng'}).`,
        },
      });
    }

    // Persist updated sessions
    for (const upd of diff.updated) {
      const saved = await prisma.timetableSession.update({
        where: { id: upd.existing.id },
        data: {
          title: upd.incoming.title,
          subjectName: upd.incoming.courseName,
          lecturer: upd.incoming.lecturer,
          lecturerEmail: upd.incoming.lecturerEmail,
          room: upd.incoming.room,
          building: upd.incoming.building,
          campus: upd.incoming.campus,
          startAt: upd.incoming.startAt,
          endAt: upd.incoming.endAt,
          weekday: upd.incoming.weekday,
          startPeriod: upd.incoming.startPeriod,
          endPeriod: upd.incoming.endPeriod,
          periodLabel: upd.incoming.periodLabel,
          status: upd.incoming.status,
          cancelReason: upd.incoming.cancelReason,
          sourceHash: upd.incoming.sourceHash,
          rawPayloadJson: upd.incoming.rawPayloadJson,
          lastSeenAt: new Date(),
        },
      });
      sessionsToGoogleSync.push(saved);

      // Persist detailed change history for each changed field
      const fmtDt = (d: Date) =>
        DateTime.fromJSDate(d, { zone: TZ }).toFormat('dd/MM/yyyy HH:mm');
      const fmtTime = (d: Date) =>
        DateTime.fromJSDate(d, { zone: TZ }).toFormat('HH:mm');

      if (upd.changedFields.includes('date') || upd.changedFields.includes('time')) {
        const oldVal = `${fmtDt(upd.existing.startAt)}–${fmtTime(upd.existing.endAt)}`;
        const newVal = `${fmtDt(saved.startAt)}–${fmtTime(saved.endAt)}`;
        await prisma.timetableChangeLog.create({
          data: {
            userId: params.userId,
            timetableSessionId: saved.id,
            universitySessionId: saved.universitySessionId,
            courseTitle: saved.title,
            changeType: upd.changedFields.includes('date') ? 'DATE_CHANGED' : 'TIME_CHANGED',
            fieldName: 'time',
            oldValue: oldVal,
            newValue: newVal,
            summary: `Đổi lịch học từ ${oldVal} sang ${newVal}`,
          },
        });
      }
      if (upd.changedFields.includes('room')) {
        const oldRoom = [upd.existing.room, upd.existing.building, upd.existing.campus].filter(Boolean).join(' · ') || 'Chưa rõ';
        const newRoom = [saved.room, saved.building, saved.campus].filter(Boolean).join(' · ') || 'Chưa rõ';
        await prisma.timetableChangeLog.create({
          data: {
            userId: params.userId,
            timetableSessionId: saved.id,
            universitySessionId: saved.universitySessionId,
            courseTitle: saved.title,
            changeType: 'ROOM_CHANGED',
            fieldName: 'room',
            oldValue: oldRoom,
            newValue: newRoom,
            summary: `Đổi phòng học từ ${oldRoom} sang ${newRoom}`,
          },
        });
      }
      if (upd.changedFields.includes('lecturer')) {
        await prisma.timetableChangeLog.create({
          data: {
            userId: params.userId,
            timetableSessionId: saved.id,
            universitySessionId: saved.universitySessionId,
            courseTitle: saved.title,
            changeType: 'LECTURER_CHANGED',
            fieldName: 'lecturer',
            oldValue: upd.existing.lecturer ?? 'Chưa rõ',
            newValue: saved.lecturer ?? 'Chưa rõ',
            summary: `Đổi giảng viên từ ${upd.existing.lecturer ?? 'Chưa rõ'} sang ${saved.lecturer ?? 'Chưa rõ'}`,
          },
        });
      }
      if (upd.changedFields.includes('status')) {
        await prisma.timetableChangeLog.create({
          data: {
            userId: params.userId,
            timetableSessionId: saved.id,
            universitySessionId: saved.universitySessionId,
            courseTitle: saved.title,
            changeType: saved.status === 'suspended' ? 'SUSPENDED' : 'STATUS_CHANGED',
            fieldName: 'status',
            oldValue: upd.existing.status,
            newValue: saved.status,
            summary:
              saved.status === 'suspended'
                ? `Tạm ngưng buổi học (${saved.cancelReason ?? 'Không rõ lý do'})`
                : `Đổi trạng thái từ ${upd.existing.status} sang ${saved.status}`,
          },
        });
      }

      if (upd.changedFields.includes('status') && saved.status === 'suspended') {
        await prisma.notification.create({
          data: {
            userId: params.userId,
            type: 'CANCELLED_SESSION',
            title: 'Buổi học bị tạm ngưng',
            message: `${saved.title} (${DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM HH:mm')}) đã tạm ngưng. ${saved.cancelReason ?? ''}`,
          },
        });
      } else if (upd.changedFields.includes('date') || upd.changedFields.includes('time')) {
        await prisma.notification.create({
          data: {
            userId: params.userId,
            type: 'TIME_CHANGED',
            title: 'Thay đổi thời gian học',
            message: `${saved.title} đổi sang ${DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM HH:mm')}–${DateTime.fromJSDate(saved.endAt, { zone: TZ }).toFormat('HH:mm')}.`,
          },
        });
      } else if (upd.changedFields.includes('room')) {
        await prisma.notification.create({
          data: {
            userId: params.userId,
            type: 'ROOM_CHANGED',
            title: 'Thay đổi phòng học',
            message: `${saved.title} đổi sang phòng ${saved.room ?? 'mới'}.`,
          },
        });
      }
    }

    // Persist cancelled sessions
    for (const canc of diff.cancelled) {
      const saved = await prisma.timetableSession.update({
        where: { id: canc.id },
        data: { status: 'cancelled' },
      });
      sessionsToGoogleCancel.push(saved);

      const oldStartStr = DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM/yyyy HH:mm');
      await prisma.timetableChangeLog.create({
        data: {
          userId: params.userId,
          timetableSessionId: saved.id,
          universitySessionId: saved.universitySessionId,
          courseTitle: saved.title,
          changeType: 'CANCELLED',
          fieldName: 'status',
          oldValue: `${oldStartStr} (${saved.room ?? 'Chưa rõ phòng'})`,
          newValue: 'cancelled',
          summary: `Buổi học ngày ${oldStartStr} đã bị hủy khỏi thời khóa biểu`,
        },
      });

      await prisma.notification.create({
        data: {
          userId: params.userId,
          type: 'CANCELLED_SESSION',
          title: 'Buổi học bị hủy',
          message: `${saved.title} (${DateTime.fromJSDate(saved.startAt, { zone: TZ }).toFormat('dd/MM/yyyy HH:mm')}) đã bị hủy khỏi thời khóa biểu.`,
        },
      });
    }

    // Update UniversityConnection state
    await prisma.universityConnection.update({
      where: { userId: params.userId },
      data: {
        studentCode:
          scheduleRes.data.studentLookup?.resolvedMaSinhVien ?? uniConn.studentCode,
        studentName: scheduleRes.data.studentLookup?.fullName ?? uniConn.studentName,
        lastEtag: scheduleRes.etag,
        lastPayloadHash: payloadHash,
        lastSuccessfulFetch: new Date(),
        lastError: null,
        connectionStatus: 'connected',
      },
    });

    // Run Conflict Detection immediately!
    const conflictRes = await runConflictDetection(
      params.userId,
      windowStartDt.toJSDate(),
      windowEndDt.toJSDate(),
      'Cập nhật thời khóa biểu từ trường'
    );

    // Sync to Google Calendar if connected & autoSyncEnabled
    let googleSynced = { created: 0, updated: 0, cancelled: 0 };
    if (googleConn?.connectionStatus === 'connected' && googleConn.autoSyncEnabled) {
      // Also pull external Google events before/during sync
      try {
        await syncExternalGoogleEvents(
          params.userId,
          windowStartDt.toJSDate(),
          windowEndDt.toJSDate()
        );
      } catch {
        // Non-fatal
      }

      const gRes = await syncSessionsToGoogleCalendar({
        userId: params.userId,
        sessionsToSync: sessionsToGoogleSync,
        sessionsToCancel: sessionsToGoogleCancel,
      });
      googleSynced = {
        created: gRes.created,
        updated: gRes.updated,
        cancelled: gRes.cancelled,
      };
      if (gRes.errors.length > 0) {
        await prisma.notification.create({
          data: {
            userId: params.userId,
            type: 'SYNC_ERROR',
            title: 'Đồng bộ Google Calendar gặp lỗi',
            message: gRes.errors.slice(0, 3).join('; '),
          },
        });
      }
    }

    await prisma.syncLog.create({
      data: {
        userId: params.userId,
        syncType: params.syncType,
        status: 'SUCCESS',
        createdCount: diff.created.length,
        updatedCount: diff.updated.length,
        cancelledCount: diff.cancelled.length,
        conflictsDetected: conflictRes.detected,
      },
    });

    return {
      status: 'SUCCESS',
      createdCount: diff.created.length,
      updatedCount: diff.updated.length,
      cancelledCount: diff.cancelled.length,
      conflictsDetected: conflictRes.detected,
      googleSynced,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown sync error';
    await prisma.universityConnection
      .update({
        where: { userId: params.userId },
        data: {
          lastError: msg,
          connectionStatus: msg.includes('401') || msg.includes('403') ? 'expired' : 'error',
        },
      })
      .catch(() => {});

    await prisma.notification
      .create({
        data: {
          userId: params.userId,
          type: 'API_ERROR',
          title: 'Không thể kết nối API trường',
          message: msg,
        },
      })
      .catch(() => {});

    await prisma.syncLog
      .create({
        data: {
          userId: params.userId,
          syncType: params.syncType,
          status: 'ERROR',
          errorMessage: msg,
        },
      })
      .catch(() => {});

    return {
      status: 'ERROR',
      createdCount: 0,
      updatedCount: 0,
      cancelledCount: 0,
      conflictsDetected: 0,
      googleSynced: { created: 0, updated: 0, cancelled: 0 },
      errorMessage: msg,
    };
  } finally {
    activeSyncLocks.delete(params.userId);
  }
}
