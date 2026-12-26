export interface NctuPeriodTime {
  start: string;
  end: string;
}

export interface NctuTerm {
  id: string;
  tenDot: string;
  tenDayDu: string | null;
  tuNgay: string | null;
  denNgay: string | null;
  tuThang: number | null;
  denThang: number | null;
  isActive: boolean;
  namHoc?: {
    nienHoc: string;
    namHocValue: string;
  };
}

export interface NctuEmsNested {
  id?: string;
  idLopHocPhan?: string;
  thu?: number;
  tuTiet?: number;
  denTiet?: number;
  isTamNgung?: boolean;
  lyDoTamNgung?: string | null;
  ghiChu?: string | null;
  loaiLichHienThi?: string | null;
  exam?: Record<string, unknown> | boolean | null;
  ngayThi?: string | null;
  ngayBatDau?: string | null;
  lopHocPhan?: {
    id?: string;
    maLopHocPhan?: string;
    lopDuKien?: string;
    monHoc?: {
      tenMonHoc?: string;
      tenTiengAnh?: string;
      isLyThuyet?: boolean;
      soTinChi?: number;
    };
  };
  phongHoc?: {
    maPhong?: string;
    maDDPhong?: string;
    tenPhong?: string;
    tenNhomDDPhong?: string;
    dayNha?: {
      tenDayNha?: string;
    };
  };
  giangVien?: {
    fullName?: string;
    hoTen?: string;
    hoDem?: string;
    ten?: string;
    email?: string;
    tenHocVi?: string;
    hocVi?: {
      tenHocVi?: string;
    };
  };
  giangVienTKBs?: Array<{
    email?: string;
    tenHocVi?: string;
    hocVi?: {
      tenHocVi?: string;
    };
  }>;
}

export interface NctuRawSession {
  id: string;
  source: 'ems' | 'dkhp' | string;
  weekday?: number;
  startPeriod?: number | null;
  endPeriod?: number | null;
  periodLabel?: string;
  startTime: string;
  endTime: string;
  startDate?: string;
  endDate?: string;
  explicitDate?: string;
  subjectNameVi?: string;
  subjectNameEn?: string;
  subjectId?: string;
  registrationId?: string | null;
  studentId?: string | null;
  classId?: string;
  classCode?: string;
  className?: string;
  classNote?: string | null;
  namHoc?: string | null;
  hocKy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  soTiet?: number | null;
  weekPattern?: string | null;
  examWeekPattern?: string | null;
  ghiChu?: string | null;
  siSoNhom?: number | null;
  siSoMin?: number | null;
  siSoMax?: number | null;
  roomName?: string | null;
  roomZone?: string | null;
  roomCode?: string | null;
  teacherLastName?: string | null;
  teacherMiddleName?: string | null;
  teacherFirstName?: string | null;
  teacherFullName?: string | null;
  teacherEmail?: string | null;
  buoiId?: string | number | null;
  ems?: NctuEmsNested | null;
}

export interface NctuStudentScheduleResponse {
  success: boolean;
  data: {
    mode?: string;
    periodTimes?: Record<string, NctuPeriodTime>;
    studentLookup?: {
      requestedMaSinhVien?: string;
      resolvedMaSinhVien?: string;
      studentId?: string;
      fullName?: string;
      resolvedFrom?: string;
    };
    terms?: NctuTerm[];
    sessions: NctuRawSession[];
  };
}

export interface NctuRegisteredCourseSection {
  id: string;
  maLopHocPhan: string;
  maHocPhan: string;
  maMonHoc: string;
  tenMonHoc: string;
  soTinChi: number;
  lopBanDau?: string;
  lopDuKien?: string;
  trangThai: number;
  hocKy?: {
    id: string;
    tenDot: string;
    tenDayDu?: string;
    nienHoc?: string;
  };
}

export interface NormalizedTimetableSession {
  universitySessionId: string;
  source: string;
  courseCode: string;
  courseName: string;
  courseNameEn: string | null;
  title: string;
  classCode: string;
  classGroup: string | null;
  semester: string | null;
  academicYear: string | null;
  credits: number | null;
  lecturer: string | null;
  lecturerEmail: string | null;
  room: string | null;
  building: string | null;
  campus: string | null;
  sessionType: string | null;
  startAt: Date;
  endAt: Date;
  weekday: number | null;
  startPeriod: number | null;
  endPeriod: number | null;
  periodLabel: string | null;
  weekPattern: string | null;
  status: 'active' | 'suspended' | 'cancelled' | 'exam';
  cancelReason: string | null;
  isExam: boolean;
  sourceHash: string;
  rawPayloadJson: string;
}
