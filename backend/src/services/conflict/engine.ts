import { DateTime } from 'luxon';
import type {
  ExternalCalendarEvent,
  PersonalActivity,
  PersonalActivityOverride,
  TimetableSession,
  UserSettings,
} from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

const TZ = 'Asia/Ho_Chi_Minh';

export interface ExpandedActivityOccurrence {
  activity: PersonalActivity;
  occurrenceDate: string; // YYYY-MM-DD
  startAt: Date;
  endAt: Date;
  effectiveStartAt: Date; // includes bufferBeforeMin
  effectiveEndAt: Date;   // includes bufferAfterMin
}

export interface AlternativeSlotSuggestion {
  date: string;
  startAt: string;
  endAt: string;
  label: string;
  score: number;
}

export interface DetectedConflictItem {
  eventAType: 'timetable' | 'personal' | 'google_external';
  eventAId: string;
  eventATitle: string;
  eventAStart: Date;
  eventAEnd: Date;
  eventBType: 'timetable' | 'personal' | 'google_external';
  eventBId: string;
  eventBTitle: string;
  eventBStart: Date;
  eventBEnd: Date;
  overlapMinutes: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  triggerReason: string;
  suggestions: AlternativeSlotSuggestion[];
}

/**
 * Core interval overlap check: A.start < B.end AND B.start < A.end
 */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function computeOverlapMinutes(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): number {
  const start = Math.max(aStart.getTime(), bStart.getTime());
  const end = Math.min(aEnd.getTime(), bEnd.getTime());
  return Math.max(0, Math.round((end - start) / 60000));
}

function parseTimeOnDate(dateStr: string, timeStr: string): DateTime {
  const normalized = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return DateTime.fromISO(`${dateStr}T${normalized}`, { zone: TZ });
}

/**
 * Expands a PersonalActivity into concrete occurrences within [windowStart, windowEnd],
 * handling DAILY, WEEKLY, NONE, overnight spans, and per-date overrides.
 */
export function expandPersonalActivity(
  activity: PersonalActivity & { overrides?: PersonalActivityOverride[] },
  windowStart: Date,
  windowEnd: Date
): ExpandedActivityOccurrence[] {
  if (!activity.isActive) return [];

  const overridesByDate = new Map<string, PersonalActivityOverride>();
  for (const ov of activity.overrides ?? []) {
    overridesByDate.set(ov.originalDate, ov);
  }

  let daysOfWeek: number[] = [];
  try {
    const parsed = JSON.parse(activity.daysOfWeek);
    if (Array.isArray(parsed)) {
      daysOfWeek = parsed.map(Number).filter((n) => n >= 1 && n <= 7);
    }
  } catch {
    daysOfWeek = [];
  }

  const actStart = DateTime.fromJSDate(activity.startDate, { zone: TZ }).startOf('day');
  const actEnd = activity.endDate
    ? DateTime.fromJSDate(activity.endDate, { zone: TZ }).endOf('day')
    : null;

  const winStart = DateTime.fromJSDate(windowStart, { zone: TZ }).startOf('day');
  const winEnd = DateTime.fromJSDate(windowEnd, { zone: TZ }).endOf('day');

  const iterStart = actStart > winStart ? actStart : winStart;
  const iterEnd = actEnd && actEnd < winEnd ? actEnd : winEnd;

  const results: ExpandedActivityOccurrence[] = [];
  let cursor = iterStart;

  while (cursor <= iterEnd) {
    const dateStr = cursor.toISODate()!;
    let matches = false;

    if (activity.recurrenceRule === 'NONE') {
      matches = cursor.hasSame(actStart, 'day');
    } else if (activity.recurrenceRule === 'DAILY') {
      matches = true;
    } else {
      // WEEKLY or CUSTOM: Luxon weekday is 1 (Mon) .. 7 (Sun)
      matches = daysOfWeek.length === 0
        ? cursor.weekday === actStart.weekday
        : daysOfWeek.includes(cursor.weekday);
    }

    if (matches) {
      const ov = overridesByDate.get(dateStr);
      if (ov?.isSkipped) {
        cursor = cursor.plus({ days: 1 });
        continue;
      }

      let startDt: DateTime;
      let endDt: DateTime;

      if (ov?.newStartAt && ov?.newEndAt) {
        startDt = DateTime.fromJSDate(ov.newStartAt, { zone: TZ });
        endDt = DateTime.fromJSDate(ov.newEndAt, { zone: TZ });
      } else {
        startDt = parseTimeOnDate(dateStr, activity.startTime);
        endDt = parseTimeOnDate(dateStr, activity.endTime);
        // Support overnight activities (e.g., 23:00 -> 07:00)
        if (endDt <= startDt) {
          endDt = endDt.plus({ days: 1 });
        }
      }

      const effectiveStart = startDt.minus({ minutes: activity.bufferBeforeMin || 0 });
      const effectiveEnd = endDt.plus({ minutes: activity.bufferAfterMin || 0 });

      results.push({
        activity,
        occurrenceDate: dateStr,
        startAt: startDt.toJSDate(),
        endAt: endDt.toJSDate(),
        effectiveStartAt: effectiveStart.toJSDate(),
        effectiveEndAt: effectiveEnd.toJSDate(),
      });
    }

    cursor = cursor.plus({ days: 1 });
  }

  return results;
}

/**
 * Finds up to 5 alternative free slots for a displaced personal activity
 * around its original date, respecting timetable, external events, and FIXED activities.
 */
export function suggestAlternativeSlots(params: {
  durationMinutes: number;
  targetDate: Date;
  busyIntervals: Array<{ start: Date; end: Date }>;
  preferredStartHour: number;
  preferredEndHour: number;
  minBreakMinutes: number;
}): AlternativeSlotSuggestion[] {
  const suggestions: AlternativeSlotSuggestion[] = [];
  const baseDay = DateTime.fromJSDate(params.targetDate, { zone: TZ }).startOf('day');
  const stepMin = 30;
  const durationWithBreak = params.durationMinutes + params.minBreakMinutes;

  // Search target day first, then +1, +2, +3 days
  for (let dayOffset = 0; dayOffset <= 3 && suggestions.length < 5; dayOffset++) {
    const day = baseDay.plus({ days: dayOffset });
    const dayStart = day.set({ hour: params.preferredStartHour, minute: 0, second: 0 });
    const dayEnd = day.set({ hour: params.preferredEndHour, minute: 0, second: 0 });

    let candidate = dayStart;
    while (
      candidate.plus({ minutes: params.durationMinutes }) <= dayEnd &&
      suggestions.length < 5
    ) {
      const candStart = candidate.toJSDate();
      const candEnd = candidate.plus({ minutes: params.durationMinutes }).toJSDate();
      const bufferedStart = candidate
        .minus({ minutes: params.minBreakMinutes })
        .toJSDate();
      const bufferedEnd = candidate
        .plus({ minutes: durationWithBreak })
        .toJSDate();

      const hasCollision = params.busyIntervals.some((b) =>
        intervalsOverlap(bufferedStart, bufferedEnd, b.start, b.end)
      );

      if (!hasCollision) {
        const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
        const dayLabel = dayNames[candidate.weekday - 1] ?? candidate.toFormat('dd/MM');
        const endFormatted = candidate
          .plus({ minutes: params.durationMinutes })
          .toFormat('HH:mm');
        suggestions.push({
          date: candidate.toISODate()!,
          startAt: candStart.toISOString(),
          endAt: candEnd.toISOString(),
          label: `${dayLabel} (${candidate.toFormat('dd/MM')}), ${candidate.toFormat('HH:mm')} – ${endFormatted}`,
          score: 100 - dayOffset * 15,
        });
        // Jump past this slot so we suggest distinct slots
        candidate = candidate.plus({ minutes: Math.max(60, params.durationMinutes) });
      } else {
        candidate = candidate.plus({ minutes: stepMin });
      }
    }
  }

  return suggestions;
}

/**
 * Runs full conflict detection for a user across [windowStart, windowEnd],
 * persists new conflicts, resolves stale ones, and creates immediate notifications.
 */
export async function runConflictDetection(
  userId: string,
  windowStart: Date,
  windowEnd: Date,
  triggerReason = 'Kiểm tra xung đột lịch tự động'
): Promise<{ detected: number; resolved: number }> {
  const [sessions, activities, externalEvents, settings] = await Promise.all([
    prisma.timetableSession.findMany({
      where: {
        userId,
        status: { in: ['active', 'exam'] },
        endAt: { gte: windowStart },
        startAt: { lte: windowEnd },
      },
    }),
    prisma.personalActivity.findMany({
      where: { userId, isActive: true },
      include: { overrides: true },
    }),
    prisma.externalCalendarEvent.findMany({
      where: {
        userId,
        status: 'confirmed',
        isAllDay: false,
        endAt: { gte: windowStart },
        startAt: { lte: windowEnd },
      },
    }),
    prisma.userSettings.findUnique({ where: { userId } }),
  ]);

  const preferredStartHour = settings?.preferredStartHour ?? 7;
  const preferredEndHour = settings?.preferredEndHour ?? 22;
  const minBreakMinutes =
    (settings?.minBreakMinutes ?? 15) + (settings?.travelBufferMinutes ?? 0);

  const expandedOccurrences: ExpandedActivityOccurrence[] = [];
  for (const act of activities) {
    expandedOccurrences.push(...expandPersonalActivity(act, windowStart, windowEnd));
  }

  // Busy intervals for suggesting alternatives (timetable + external + FIXED personal)
  const busyIntervals: Array<{ start: Date; end: Date }> = [
    ...sessions.map((s) => ({ start: s.startAt, end: s.endAt })),
    ...externalEvents.map((e) => ({ start: e.startAt, end: e.endAt })),
    ...expandedOccurrences
      .filter((o) => o.activity.flexibility === 'FIXED')
      .map((o) => ({ start: o.effectiveStartAt, end: o.effectiveEndAt })),
  ];

  const detectedItems: DetectedConflictItem[] = [];

  // 1. Timetable vs Personal Activity
  for (const session of sessions) {
    for (const occ of expandedOccurrences) {
      if (
        intervalsOverlap(
          session.startAt,
          session.endAt,
          occ.effectiveStartAt,
          occ.effectiveEndAt
        )
      ) {
        const overlapMinutes = computeOverlapMinutes(
          session.startAt,
          session.endAt,
          occ.startAt,
          occ.endAt
        );
        const durationMin = Math.max(
          30,
          Math.round((occ.endAt.getTime() - occ.startAt.getTime()) / 60000)
        );
        const suggestions = suggestAlternativeSlots({
          durationMinutes: durationMin,
          targetDate: occ.startAt,
          busyIntervals,
          preferredStartHour,
          preferredEndHour,
          minBreakMinutes,
        });

        const severity =
          occ.activity.flexibility === 'FIXED'
            ? 'CRITICAL'
            : occ.activity.flexibility === 'FLEXIBLE'
              ? 'HIGH'
              : 'MEDIUM';

        detectedItems.push({
          eventAType: 'timetable',
          eventAId: session.id,
          eventATitle: session.title,
          eventAStart: session.startAt,
          eventAEnd: session.endAt,
          eventBType: 'personal',
          eventBId: `${occ.activity.id}:${occ.occurrenceDate}`,
          eventBTitle: occ.activity.title,
          eventBStart: occ.startAt,
          eventBEnd: occ.endAt,
          overlapMinutes: Math.max(1, overlapMinutes),
          severity,
          triggerReason,
          suggestions,
        });
      }
    }

    // 2. Timetable vs External Google Calendar Event
    for (const ext of externalEvents) {
      if (intervalsOverlap(session.startAt, session.endAt, ext.startAt, ext.endAt)) {
        const overlapMinutes = computeOverlapMinutes(
          session.startAt,
          session.endAt,
          ext.startAt,
          ext.endAt
        );
        detectedItems.push({
          eventAType: 'timetable',
          eventAId: session.id,
          eventATitle: session.title,
          eventAStart: session.startAt,
          eventAEnd: session.endAt,
          eventBType: 'google_external',
          eventBId: ext.id,
          eventBTitle: ext.title,
          eventBStart: ext.startAt,
          eventBEnd: ext.endAt,
          overlapMinutes: Math.max(1, overlapMinutes),
          severity: 'HIGH',
          triggerReason,
          suggestions: [],
        });
      }
    }
  }

  // 3. Timetable vs Timetable (double-booked classes)
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i];
      const b = sessions[j];
      if (intervalsOverlap(a.startAt, a.endAt, b.startAt, b.endAt)) {
        detectedItems.push({
          eventAType: 'timetable',
          eventAId: a.id,
          eventATitle: a.title,
          eventAStart: a.startAt,
          eventAEnd: a.endAt,
          eventBType: 'timetable',
          eventBId: b.id,
          eventBTitle: b.title,
          eventBStart: b.startAt,
          eventBEnd: b.endAt,
          overlapMinutes: Math.max(1, computeOverlapMinutes(a.startAt, a.endAt, b.startAt, b.endAt)),
          severity: 'HIGH',
          triggerReason,
          suggestions: [],
        });
      }
    }
  }

  // Reconcile with existing OPEN conflicts in DB
  const existingOpen = await prisma.conflict.findMany({
    where: { userId, status: 'OPEN' },
  });

  const keyOf = (aId: string, bId: string, aStart: Date, bStart: Date) =>
    `${aId}|${bId}|${aStart.toISOString()}|${bStart.toISOString()}`;

  const incomingKeys = new Set(
    detectedItems.map((d) => keyOf(d.eventAId, d.eventBId, d.eventAStart, d.eventBStart))
  );
  const existingKeys = new Set(
    existingOpen.map((c) => keyOf(c.eventAId, c.eventBId, c.eventAStart, c.eventBStart))
  );

  let resolvedCount = 0;
  for (const open of existingOpen) {
    const k = keyOf(open.eventAId, open.eventBId, open.eventAStart, open.eventBStart);
    if (!incomingKeys.has(k)) {
      await prisma.conflict.update({
        where: { id: open.id },
        data: {
          status: 'RESOLVED',
          resolutionNote: 'Xung đột không còn tồn tại sau khi cập nhật lịch',
          resolvedAt: new Date(),
        },
      });
      resolvedCount++;
    }
  }

  let newlyCreated = 0;
  for (const item of detectedItems) {
    const k = keyOf(item.eventAId, item.eventBId, item.eventAStart, item.eventBStart);
    if (existingKeys.has(k)) continue;

    await prisma.conflict.create({
      data: {
        userId,
        eventAType: item.eventAType,
        eventAId: item.eventAId,
        eventATitle: item.eventATitle,
        eventAStart: item.eventAStart,
        eventAEnd: item.eventAEnd,
        eventBType: item.eventBType,
        eventBId: item.eventBId,
        eventBTitle: item.eventBTitle,
        eventBStart: item.eventBStart,
        eventBEnd: item.eventBEnd,
        overlapMinutes: item.overlapMinutes,
        severity: item.severity,
        triggerReason: item.triggerReason,
        suggestionsJson: JSON.stringify(item.suggestions),
        status: 'OPEN',
      },
    });

    const startFmt = DateTime.fromJSDate(item.eventAStart, { zone: TZ }).toFormat('dd/MM HH:mm');
    const endFmt = DateTime.fromJSDate(item.eventAEnd, { zone: TZ }).toFormat('HH:mm');
    const firstSuggestion = item.suggestions[0]?.label;

    await prisma.notification.create({
      data: {
        userId,
        type: 'CONFLICT',
        title: `CẢNH BÁO: PHÁT HIỆN XUNG ĐỘT LỊCH`,
        message: `${item.eventATitle} (${startFmt}–${endFmt}) bị trùng với ${item.eventBTitle} (${item.overlapMinutes} phút).${firstSuggestion ? ` Gợi ý: Chuyển sang ${firstSuggestion}.` : ''}`,
        metadataJson: JSON.stringify({
          eventATitle: item.eventATitle,
          eventBTitle: item.eventBTitle,
          overlapMinutes: item.overlapMinutes,
          suggestion: firstSuggestion ?? null,
        }),
      },
    });

    newlyCreated++;
  }

  return { detected: newlyCreated, resolved: resolvedCount };
}
