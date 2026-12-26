import type { TimetableSession } from '@prisma/client';
import type { NormalizedTimetableSession } from './types.js';

export type SessionChangeField =
  | 'date'
  | 'time'
  | 'room'
  | 'lecturer'
  | 'status'
  | 'title';

export interface UpdatedSessionDiff {
  existing: TimetableSession;
  incoming: NormalizedTimetableSession;
  changedFields: SessionChangeField[];
}

export interface TimetableDiffResult {
  created: NormalizedTimetableSession[];
  updated: UpdatedSessionDiff[];
  cancelled: TimetableSession[];
  unchangedCount: number;
}

/**
 * Compares newly fetched normalized sessions against existing DB sessions
 * within the fetched date window.
 *
 * Safety rule: Only marks missing sessions as cancelled if the API returned a
 * valid non-empty response (or caller explicitly confirms window completeness).
 */
export function diffTimetableSessions(params: {
  existingSessions: TimetableSession[];
  incomingSessions: NormalizedTimetableSession[];
  windowStart: Date;
  windowEnd: Date;
  allowCancellations: boolean;
}): TimetableDiffResult {
  const existingByUid = new Map<string, TimetableSession>();
  for (const s of params.existingSessions) {
    existingByUid.set(s.universitySessionId, s);
  }

  const incomingByUid = new Map<string, NormalizedTimetableSession>();
  for (const s of params.incomingSessions) {
    incomingByUid.set(s.universitySessionId, s);
  }

  const created: NormalizedTimetableSession[] = [];
  const updated: UpdatedSessionDiff[] = [];
  const cancelled: TimetableSession[] = [];
  let unchangedCount = 0;

  for (const incoming of params.incomingSessions) {
    const existing = existingByUid.get(incoming.universitySessionId);
    if (!existing) {
      created.push(incoming);
      continue;
    }

    if (existing.sourceHash === incoming.sourceHash) {
      unchangedCount++;
      continue;
    }

    const changedFields: SessionChangeField[] = [];
    const oldDate = existing.startAt.toISOString().slice(0, 10);
    const newDate = incoming.startAt.toISOString().slice(0, 10);
    if (oldDate !== newDate) {
      changedFields.push('date');
    }
    if (
      existing.startAt.getTime() !== incoming.startAt.getTime() ||
      existing.endAt.getTime() !== incoming.endAt.getTime()
    ) {
      changedFields.push('time');
    }
    if (
      (existing.room ?? '') !== (incoming.room ?? '') ||
      (existing.building ?? '') !== (incoming.building ?? '') ||
      (existing.campus ?? '') !== (incoming.campus ?? '')
    ) {
      changedFields.push('room');
    }
    if ((existing.lecturer ?? '') !== (incoming.lecturer ?? '')) {
      changedFields.push('lecturer');
    }
    if (existing.status !== incoming.status) {
      changedFields.push('status');
    }
    if (existing.title !== incoming.title) {
      changedFields.push('title');
    }

    updated.push({ existing, incoming, changedFields });
  }

  if (params.allowCancellations) {
    for (const existing of params.existingSessions) {
      if (existing.status === 'cancelled') continue;
      const inWindow =
        existing.startAt >= params.windowStart && existing.startAt <= params.windowEnd;
      if (inWindow && !incomingByUid.has(existing.universitySessionId)) {
        cancelled.push(existing);
      }
    }
  }

  return { created, updated, cancelled, unchangedCount };
}
