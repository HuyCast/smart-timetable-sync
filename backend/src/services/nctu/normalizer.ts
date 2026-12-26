import { DateTime } from 'luxon';
import { sha256 } from '../../lib/crypto.js';
import type {
  NctuRawSession,
  NctuRegisteredCourseSection,
  NctuTerm,
  NormalizedTimetableSession,
} from './types.js';

const TZ = 'Asia/Ho_Chi_Minh';

function cleanStr(val: string | null | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildLecturerName(raw: NctuRawSession): string | null {
  const gv = raw.ems?.giangVien;
  const direct =
    cleanStr(raw.teacherFullName) ??
    cleanStr(gv?.fullName) ??
    cleanStr(gv?.hoTen);
  if (direct) return direct;

  const parts = [
    cleanStr(raw.teacherLastName ?? gv?.hoDem),
    cleanStr(raw.teacherMiddleName),
    cleanStr(raw.teacherFirstName ?? gv?.ten),
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' ') : null;
}

function resolveDateString(raw: NctuRawSession): string | null {
  return (
    cleanStr(raw.explicitDate) ??
    cleanStr(raw.startDate) ??
    cleanStr(raw.ems?.ngayThi) ??
    cleanStr(raw.ems?.ngayBatDau)
  );
}

function parseSessionDateTime(
  dateStr: string,
  timeStr: string
): Date | null {
  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  const dt = DateTime.fromISO(`${dateStr}T${normalizedTime}`, { zone: TZ });
  if (!dt.isValid) return null;
  return dt.toJSDate();
}

/**
 * Normalizes a raw NCTU session (ems or dkhp) into a consistent internal representation
 * with Asia/Ho_Chi_Minh timezone and deterministic SHA-256 hash.
 */
export function normalizeNctuSession(
  raw: NctuRawSession,
  sectionsByClassCode: Map<string, NctuRegisteredCourseSection>,
  terms: NctuTerm[] = []
): NormalizedTimetableSession | null {
  const dateStr = resolveDateString(raw);
  if (!dateStr || !raw.startTime || !raw.endTime) {
    return null;
  }

  const startAt = parseSessionDateTime(dateStr, raw.startTime);
  const endDateStr = cleanStr(raw.endDate) ?? dateStr;
  let endAt = parseSessionDateTime(endDateStr, raw.endTime);
  if (!startAt || !endAt) {
    return null;
  }

  // Handle overnight sessions where endTime <= startTime on the same date
  if (endAt <= startAt) {
    endAt = DateTime.fromJSDate(endAt, { zone: TZ }).plus({ days: 1 }).toJSDate();
  }

  const classCode =
    cleanStr(raw.classCode) ??
    cleanStr(raw.ems?.lopHocPhan?.maLopHocPhan) ??
    'UNKNOWN';

  const sectionMeta = sectionsByClassCode.get(classCode);
  const courseCode =
    cleanStr(sectionMeta?.maHocPhan) ??
    (classCode.includes('-') ? classCode.split('-')[0] : classCode);

  const courseName =
    cleanStr(raw.subjectNameVi) ??
    cleanStr(raw.ems?.lopHocPhan?.monHoc?.tenMonHoc) ??
    cleanStr(sectionMeta?.tenMonHoc) ??
    cleanStr(raw.className) ??
    'Môn học chưa rõ tên';

  const courseNameEn =
    cleanStr(raw.subjectNameEn) ??
    cleanStr(raw.ems?.lopHocPhan?.monHoc?.tenTiengAnh);

  const title = `[${courseCode}] - ${courseName}`;

  const room =
    cleanStr(raw.ems?.phongHoc?.tenPhong) ??
    cleanStr(raw.ems?.phongHoc?.maPhong) ??
    cleanStr(raw.roomName) ??
    cleanStr(raw.roomCode);

  const building = cleanStr(raw.ems?.phongHoc?.dayNha?.tenDayNha);
  const campus =
    cleanStr(raw.ems?.phongHoc?.tenNhomDDPhong) ??
    cleanStr(raw.roomZone);

  const lecturer = buildLecturerName(raw);
  const lecturerEmail =
    cleanStr(raw.teacherEmail) ??
    cleanStr(raw.ems?.giangVien?.email) ??
    cleanStr(raw.ems?.giangVienTKBs?.[0]?.email);

  const isSuspended = Boolean(raw.ems?.isTamNgung);
  const isExam = Boolean(
    raw.ems?.exam ||
      raw.ems?.ngayThi ||
      raw.ems?.loaiLichHienThi?.toLowerCase().includes('thi')
  );

  const status: NormalizedTimetableSession['status'] = isSuspended
    ? 'suspended'
    : isExam
      ? 'exam'
      : 'active';

  const activeTerm = terms.find((t) => t.isActive);
  const semester =
    cleanStr(raw.hocKy) ??
    cleanStr(sectionMeta?.hocKy?.tenDot) ??
    cleanStr(activeTerm?.tenDot);
  const academicYear =
    cleanStr(raw.namHoc) ??
    cleanStr(sectionMeta?.hocKy?.nienHoc) ??
    cleanStr(activeTerm?.namHoc?.nienHoc);

  const canonical = {
    universitySessionId: raw.id,
    title,
    courseCode,
    courseName,
    classCode,
    lecturer,
    room,
    building,
    campus,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    status,
    cancelReason: cleanStr(raw.ems?.lyDoTamNgung),
    isExam,
  };

  const sourceHash = sha256(JSON.stringify(canonical));

  return {
    universitySessionId: raw.id,
    source: raw.source || 'ems',
    courseCode,
    courseName,
    courseNameEn,
    title,
    classCode,
    classGroup: cleanStr(raw.ems?.lopHocPhan?.lopDuKien) ?? cleanStr(sectionMeta?.lopDuKien),
    semester,
    academicYear,
    credits:
      raw.ems?.lopHocPhan?.monHoc?.soTinChi ??
      sectionMeta?.soTinChi ??
      null,
    lecturer,
    lecturerEmail,
    room,
    building,
    campus,
    sessionType: cleanStr(raw.ems?.loaiLichHienThi),
    startAt,
    endAt,
    weekday: raw.weekday ?? raw.ems?.thu ?? null,
    startPeriod: raw.startPeriod ?? raw.ems?.tuTiet ?? null,
    endPeriod: raw.endPeriod ?? raw.ems?.denTiet ?? null,
    periodLabel: cleanStr(raw.periodLabel),
    weekPattern: cleanStr(raw.weekPattern),
    status,
    cancelReason: cleanStr(raw.ems?.lyDoTamNgung),
    isExam,
    sourceHash,
    rawPayloadJson: JSON.stringify(raw),
  };
}
