import { describe, expect, it } from 'vitest';
import type { PersonalActivity, TimetableSession } from '@prisma/client';
import {
  computeOverlapMinutes,
  expandPersonalActivity,
  intervalsOverlap,
  suggestAlternativeSlots,
} from '../src/services/conflict/engine.js';
import { diffTimetableSessions } from '../src/services/nctu/diffEngine.js';
import { normalizeNctuSession } from '../src/services/nctu/normalizer.js';
import type { NctuRawSession } from '../src/services/nctu/types.js';

describe('NCTU Normalizer', () => {
  it('normalizes real ems session with Asia/Ho_Chi_Minh timezone and nested fields', () => {
    const raw: NctuRawSession = {
      id: 'f30c9973-ee01-408e-a7a2-938a899cf077',
      source: 'ems',
      weekday: 6,
      startPeriod: 7,
      endPeriod: 11,
      periodLabel: '7-11',
      startTime: '13:00',
      endTime: '17:15',
      startDate: '2026-12-18',
      endDate: '2026-12-18',
      explicitDate: '2026-12-18',
      subjectNameVi: 'Lập trình hướng đối tượng-Thực hành',
      classCode: 'CS2022-02',
      ems: {
        isTamNgung: false,
        loaiLichHienThi: 'Thực hành',
        phongHoc: {
          tenPhong: 'I3-05 (Phòng máy 5)',
          tenNhomDDPhong: 'Cơ sở 1',
          dayNha: { tenDayNha: 'Nhà I' },
        },
        giangVien: {
          fullName: 'Nguyễn Văn A',
          email: 'nva@nctu.edu.vn',
        },
      },
    };

    const norm = normalizeNctuSession(raw, new Map(), []);
    expect(norm).not.toBeNull();
    expect(norm!.title).toBe('[CS2022] - Lập trình hướng đối tượng-Thực hành');
    expect(norm!.room).toBe('I3-05 (Phòng máy 5)');
    expect(norm!.building).toBe('Nhà I');
    expect(norm!.campus).toBe('Cơ sở 1');
    expect(norm!.lecturer).toBe('Nguyễn Văn A');
    expect(norm!.status).toBe('active');
    expect(norm!.startAt.toISOString()).toBe('2026-12-18T06:00:00.000Z'); // 13:00 +07:00
    expect(norm!.endAt.toISOString()).toBe('2026-12-18T10:15:00.000Z'); // 17:15 +07:00
  });

  it('marks suspended ems session (isTamNgung=true) as suspended', () => {
    const raw: NctuRawSession = {
      id: 'susp-1',
      source: 'ems',
      startTime: '13:00',
      endTime: '15:15',
      explicitDate: '2026-01-02',
      subjectNameVi: 'Tiếng Anh 1',
      classCode: 'ENG1010-43',
      ems: {
        isTamNgung: true,
        lyDoTamNgung: 'Trường cho nghỉ tết tây 4 ngày',
      },
    };

    const norm = normalizeNctuSession(raw, new Map(), []);
    expect(norm).not.toBeNull();
    expect(norm!.status).toBe('suspended');
    expect(norm!.cancelReason).toBe('Trường cho nghỉ tết tây 4 ngày');
  });

  it('handles overnight session where endTime <= startTime', () => {
    const raw: NctuRawSession = {
      id: 'overnight-1',
      source: 'dkhp',
      startTime: '22:00',
      endTime: '01:00',
      explicitDate: '2026-12-18',
      subjectNameVi: 'Thực tập ca đêm',
      classCode: 'NIGHT-01',
    };

    const norm = normalizeNctuSession(raw, new Map(), []);
    expect(norm).not.toBeNull();
    expect(norm!.endAt.getTime() - norm!.startAt.getTime()).toBe(3 * 60 * 60 * 1000);
  });
});

describe('Timetable Diff Engine', () => {
  it('detects created, updated (time/room), cancelled, and unchanged sessions', () => {
    const baseExisting = (overrides: Partial<TimetableSession>): TimetableSession => ({
      id: 'db-1',
      userId: 'u1',
      courseId: 'c1',
      universitySessionId: 's1',
      source: 'ems',
      title: '[CS2022] - OOP',
      subjectName: 'OOP',
      classCode: 'CS2022-02',
      classGroup: null,
      lecturer: 'GV A',
      lecturerEmail: null,
      room: 'I3-05',
      building: null,
      campus: null,
      sessionType: null,
      startAt: new Date('2026-12-21T00:00:00.000Z'),
      endAt: new Date('2026-12-21T02:30:00.000Z'),
      weekday: 2,
      startPeriod: 1,
      endPeriod: 3,
      periodLabel: '1-3',
      weekPattern: null,
      status: 'active',
      cancelReason: null,
      isExam: false,
      sourceHash: 'old-hash',
      rawPayloadJson: null,
      lastSeenAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    });

    const s1 = normalizeNctuSession(
      {
        id: 's1',
        source: 'ems',
        startTime: '17:00',
        endTime: '19:30',
        explicitDate: '2026-12-21',
        subjectNameVi: 'OOP',
        classCode: 'CS2022-02',
        roomName: 'E2-07',
      },
      new Map(),
      []
    )!;

    const sNew = normalizeNctuSession(
      {
        id: 's-new',
        source: 'ems',
        startTime: '07:00',
        endTime: '09:30',
        explicitDate: '2026-12-22',
        subjectNameVi: 'Web',
        classCode: 'CS2023-01',
      },
      new Map(),
      []
    )!;

    const existing = [
      baseExisting({ id: 'db-1', universitySessionId: 's1', sourceHash: 'old-hash' }),
      baseExisting({ id: 'db-2', universitySessionId: 's-cancelled', sourceHash: 'h2' }),
    ];

    const diff = diffTimetableSessions({
      existingSessions: existing,
      incomingSessions: [s1, sNew],
      windowStart: new Date('2026-12-20T00:00:00.000Z'),
      windowEnd: new Date('2026-12-25T00:00:00.000Z'),
      allowCancellations: true,
    });

    expect(diff.created).toHaveLength(1);
    expect(diff.created[0].universitySessionId).toBe('s-new');
    expect(diff.updated).toHaveLength(1);
    expect(diff.updated[0].changedFields).toContain('time');
    expect(diff.updated[0].changedFields).toContain('room');
    expect(diff.cancelled).toHaveLength(1);
    expect(diff.cancelled[0].universitySessionId).toBe('s-cancelled');
  });

  it('does not bulk-cancel when allowCancellations is false', () => {
    const diff = diffTimetableSessions({
      existingSessions: [
        {
          id: 'db-1',
          userId: 'u1',
          courseId: null,
          universitySessionId: 's1',
          source: 'ems',
          title: 'Test',
          subjectName: 'Test',
          classCode: 'T1',
          classGroup: null,
          lecturer: null,
          lecturerEmail: null,
          room: null,
          building: null,
          campus: null,
          sessionType: null,
          startAt: new Date('2026-12-21T01:00:00.000Z'),
          endAt: new Date('2026-12-21T03:00:00.000Z'),
          weekday: 2,
          startPeriod: null,
          endPeriod: null,
          periodLabel: null,
          weekPattern: null,
          status: 'active',
          cancelReason: null,
          isExam: false,
          sourceHash: 'h1',
          rawPayloadJson: null,
          lastSeenAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      incomingSessions: [],
      windowStart: new Date('2026-12-20T00:00:00.000Z'),
      windowEnd: new Date('2026-12-25T00:00:00.000Z'),
      allowCancellations: false,
    });

    expect(diff.cancelled).toHaveLength(0);
  });
});

describe('Conflict Detection & Suggestion Engine', () => {
  it('detects Gym (17:00-19:00) vs OOP (18:00-20:00) overlap of 60 minutes', () => {
    const gymStart = new Date('2026-12-21T10:00:00.000Z'); // 17:00 +07:00
    const gymEnd = new Date('2026-12-21T12:00:00.000Z');   // 19:00 +07:00
    const oopStart = new Date('2026-12-21T11:00:00.000Z'); // 18:00 +07:00
    const oopEnd = new Date('2026-12-21T13:00:00.000Z');   // 20:00 +07:00

    expect(intervalsOverlap(gymStart, gymEnd, oopStart, oopEnd)).toBe(true);
    expect(computeOverlapMinutes(gymStart, gymEnd, oopStart, oopEnd)).toBe(60);
  });

  it('expands recurring weekly and overnight personal activities', () => {
    const sleep: PersonalActivity = {
      id: 'act-sleep',
      userId: 'u1',
      title: 'Ngủ',
      category: 'Health',
      description: null,
      startTime: '23:00',
      endTime: '07:00',
      startDate: new Date('2026-12-20T00:00:00.000Z'),
      endDate: null,
      daysOfWeek: '[]',
      recurrenceRule: 'DAILY',
      flexibility: 'FIXED',
      priority: 'HIGH',
      bufferBeforeMin: 0,
      bufferAfterMin: 0,
      notifyBeforeMin: 15,
      color: '#6366f1',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const occs = expandPersonalActivity(
      sleep,
      new Date('2026-12-21T00:00:00+07:00'),
      new Date('2026-12-22T23:59:59+07:00')
    );

    expect(occs).toHaveLength(2);
    expect(occs[0].endAt.getTime() - occs[0].startAt.getTime()).toBe(8 * 60 * 60 * 1000);
  });

  it('suggests free alternative slots avoiding busy intervals', () => {
    const busy = [
      {
        start: new Date('2026-12-21T17:00:00+07:00'),
        end: new Date('2026-12-21T19:30:00+07:00'),
      },
    ];

    const suggestions = suggestAlternativeSlots({
      durationMinutes: 120,
      targetDate: new Date('2026-12-21T17:00:00+07:00'),
      busyIntervals: busy,
      preferredStartHour: 7,
      preferredEndHour: 22,
      minBreakMinutes: 15,
    });

    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      expect(
        intervalsOverlap(new Date(s.startAt), new Date(s.endAt), busy[0].start, busy[0].end)
      ).toBe(false);
    }
  });
});
