import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import {
  api,
  type ActivityOccurrenceDTO,
  type ConflictDTO,
  type DashboardResponse,
  type PersonalActivityDTO,
  type TimetableChangeLogDTO,
  type TimetableSessionDTO,
} from './lib/api';
import { ActivitiesView } from './components/ActivitiesView';
import { CalendarView } from './components/CalendarView';
import { ConflictsView } from './components/ConflictsView';
import { SettingsView } from './components/SettingsView';

type TabKey = 'dashboard' | 'calendar' | 'timetable' | 'activities' | 'conflicts' | 'settings';

const OFFLINE_DASHBOARD: DashboardResponse = {
  user: { id: 'local', email: '', name: null, timezone: 'Asia/Ho_Chi_Minh' },
  university: {
    portalUrl: 'https://sv.nctu.edu.vn',
    connectionStatus: 'disconnected',
    pollingIntervalSec: 90,
  },
  google: {
    configured: false,
    connectionStatus: 'disconnected',
    autoSyncEnabled: true,
    previewBeforeSync: false,
    reminderMinutes: 30,
  },
  todaySessions: [],
  weekSessionsCount: 0,
  upcomingActivities: [],
  openConflictsCount: 0,
  openConflicts: [],
  recentLogs: [],
  unreadNotificationsCount: 0,
  notifications: [],
};

export default function App() {
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('st-classic-theme');
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  });
  const [dashboard, setDashboard] = useState<DashboardResponse>(OFFLINE_DASHBOARD);
  const [backendOffline, setBackendOffline] = useState(false);
  const [sessions, setSessions] = useState<TimetableSessionDTO[]>([]);
  const [courses, setCourses] = useState<
    Array<{
      id: string;
      courseCode: string;
      courseName: string;
      classCode: string;
      semester: string | null;
      credits: number | null;
    }>
  >([]);
  const [activities, setActivities] = useState<PersonalActivityDTO[]>([]);
  const [occurrences, setOccurrences] = useState<ActivityOccurrenceDTO[]>([]);
  const [conflicts, setConflicts] = useState<ConflictDTO[]>([]);
  const [changeHistory, setChangeHistory] = useState<TimetableChangeLogDTO[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [dash, tt, act, conf, hist] = await Promise.all([
        api.getDashboard(),
        api.getTimetable(),
        api.getActivities(),
        api.getConflicts(),
        api.getTimetableHistory(),
      ]);
      setDashboard(dash);
      setSessions(tt.sessions);
      setCourses(tt.courses);
      setActivities(act.activities);
      setOccurrences(act.occurrences);
      setConflicts(conf.conflicts);
      setChangeHistory(hist.history);
      setBackendOffline(false);
    } catch {
      setBackendOffline(true);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => void loadAll(), 30_000);
    return () => clearInterval(timer);
  }, [loadAll]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('st-classic-theme', theme);
  }, [theme]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await api.syncUniversity(true);
      await loadAll();
    } finally {
      setSyncing(false);
    }
  };

  const openConflictEventIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      if (c.status === 'OPEN') {
        ids.add(c.eventAId);
        ids.add(c.eventBId);
      }
    }
    return ids;
  }, [conflicts]);

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'dashboard', label: 'Tổng quan', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'calendar', label: 'Lịch trực quan', icon: <CalendarIcon className="h-4 w-4" /> },
    { key: 'timetable', label: 'Thời khóa biểu', icon: <BookOpen className="h-4 w-4" /> },
    { key: 'activities', label: 'Hoạt động cá nhân', icon: <Activity className="h-4 w-4" /> },
    {
      key: 'conflicts',
      label: 'Xung đột lịch',
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: dashboard?.openConflictsCount || undefined,
    },
    { key: 'settings', label: 'Cài đặt', icon: <Settings className="h-4 w-4" /> },
  ];

  const isDark = theme === 'dark';
  const todayFormatted = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  });

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-150">
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* Classic Editorial Fixed Sidebar (260px on desktop) */}
        <aside className="w-full shrink-0 border-b border-hairline bg-surface p-5 md:fixed md:top-0 md:left-0 md:z-30 md:flex md:h-screen md:w-[260px] md:flex-col md:justify-between md:border-r md:border-b-0 md:p-6">
          <div>
            {/* Monogram & Title */}
            <div className="flex items-center gap-3 border-b border-hairline pb-5">
              <div
                aria-label="Monogram ST"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded border-2 border-double border-accent bg-canvas font-display text-lg font-bold tracking-tight text-accent"
              >
                ST
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-lg font-semibold leading-tight text-ink">
                  Smart Timetable
                </div>
                <div className="truncate font-body text-xs italic text-ink-secondary">
                  sv.nctu.edu.vn Sync
                </div>
              </div>
            </div>

            {/* Primary Navigation */}
            <nav
              aria-label="Điều hướng chính"
              className="mt-5 flex flex-row gap-1 overflow-x-auto md:flex-col md:gap-1.5"
            >
              {navItems.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between gap-2.5 rounded px-3 py-2.5 font-ui text-xs whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'border-l-4 border-accent bg-subtle font-semibold text-accent'
                        : 'text-ink-secondary hover:bg-subtle/70 hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded bg-crimson px-1.5 py-0.5 font-mono-ledger text-[11px] font-semibold text-white tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Connection Status Stamp Box */}
          {dashboard && (
            <div className="mt-5 hidden border-t border-hairline pt-4 md:block">
              <div className="rounded border border-strong bg-canvas p-3.5">
                <div className="mb-2.5 border-b border-hairline pb-1.5 font-ui text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  Trạng thái kết nối
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-ui font-medium text-ink">
                      <GraduationCap className="h-3.5 w-3.5 text-ink-secondary" />
                      <span>NCTU Portal</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-ui text-[11px] font-semibold ${
                        dashboard.university.connectionStatus === 'connected'
                          ? 'text-sage'
                          : 'text-ink-muted'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          dashboard.university.connectionStatus === 'connected'
                            ? 'bg-sage'
                            : 'bg-ink-muted'
                        }`}
                      />
                      {dashboard.university.connectionStatus === 'connected'
                        ? 'Đã nối'
                        : 'Chưa nối'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-ui font-medium text-ink">
                      <RefreshCw className="h-3.5 w-3.5 text-ink-secondary" />
                      <span>Google Calendar</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-ui text-[11px] font-semibold ${
                        dashboard.google.connectionStatus === 'connected'
                          ? 'text-sage'
                          : 'text-ink-muted'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          dashboard.google.connectionStatus === 'connected'
                            ? 'bg-sage'
                            : 'bg-ink-muted'
                        }`}
                      />
                      {dashboard.google.connectionStatus === 'connected'
                        ? 'Đồng bộ'
                        : 'Chưa nối'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col md:ml-[260px]">
          {/* Editorial Header with Classical Double Border */}
          <header className="ledger-double-border sticky top-0 z-20 w-full bg-canvas px-5 pt-5 pb-4 md:px-8">
            <div className="mx-auto flex max-w-[1360px] flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink md:text-[28px]">
                  {navItems.find((n) => n.key === tab)?.label}
                </h1>
                <p className="mt-1 font-body text-[13px] italic text-ink-secondary">
                  Múi giờ: Asia/Ho_Chi_Minh · Đồng bộ tự động &amp; phát hiện xung đột thời gian thực
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setTheme(isDark ? 'light' : 'dark')}
                  className="flex h-9 w-9 items-center justify-center rounded border border-strong bg-surface text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                  title={isDark ? 'Chuyển sang Giấy ngà (Sáng)' : 'Chuyển sang Thư viện gỗ (Tối)'}
                  type="button"
                >
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                <div className="relative">
                  <button
                    onClick={() => setShowNotifs((v) => !v)}
                    className="relative flex h-9 w-9 items-center justify-center rounded border border-strong bg-surface text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                    title="Thông báo hệ thống"
                    type="button"
                  >
                    <Bell className="h-4 w-4" />
                    {(dashboard?.unreadNotificationsCount ?? 0) > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-crimson px-1 font-mono-ledger text-[10px] font-semibold text-white tabular-nums">
                        {dashboard?.unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  {showNotifs && (
                    <div className="ledger-shadow absolute right-0 z-40 mt-2 w-84 rounded-md border border-strong bg-surface p-4">
                      <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2">
                        <span className="font-display text-sm font-semibold text-ink">
                          Phiếu Thông báo
                        </span>
                        <button
                          onClick={async () => {
                            await api.markAllNotificationsRead();
                            await loadAll();
                          }}
                          className="font-ui text-[11px] font-medium text-accent hover:underline"
                          type="button"
                        >
                          Đánh dấu đã đọc
                        </button>
                      </div>
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {dashboard?.notifications.length ? (
                          dashboard.notifications.map((n) => (
                            <div
                              key={n.id}
                              className={`rounded border p-2.5 text-xs ${
                                n.isRead
                                  ? 'border-hairline bg-canvas/50 opacity-65'
                                  : 'border-strong bg-subtle'
                              }`}
                            >
                              <div className="font-body font-semibold text-ink">{n.title}</div>
                              <div className="mt-0.5 font-body text-[12px] text-ink-secondary">
                                {n.message}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="py-5 text-center font-body text-xs italic text-ink-muted">
                            Không có thông báo mới trong sổ.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleManualSync}
                  disabled={syncing}
                  type="button"
                  className="inline-flex h-9 items-center gap-2 rounded border border-accent bg-accent px-4 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-55"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Content Canvas */}
          <main className="mx-auto w-full max-w-[1360px] flex-1 p-5 md:p-8">
            {backendOffline && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded border border-brass/45 bg-brass-soft px-4 py-2.5 font-body text-xs text-ink">
                <span>
                  Máy chủ Backend (<code className="font-mono-ledger">localhost:4000</code>) chưa phản hồi — đang hiển thị giao diện ở chế độ ngoại tuyến.
                </span>
                <button
                  onClick={() => void loadAll()}
                  type="button"
                  className="font-ui text-xs font-semibold text-accent hover:underline"
                >
                  Thử kết nối lại →
                </button>
              </div>
            )}

            {tab === 'dashboard' && (
              <div className="space-y-8">
                {/* 4 KPI Academic Ledger Cards */}
                <section
                  aria-label="Chỉ số tổng quan"
                  className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <article className="ledger-shadow flex flex-col justify-between rounded-md border border-hairline bg-surface p-5">
                    <div className="font-ui text-xs font-medium text-ink-secondary">
                      Lịch học hôm nay
                    </div>
                    <div className="my-2 font-display text-3xl font-bold text-ink">
                      {dashboard.todaySessions.length}
                    </div>
                    <div className="font-body text-xs text-ink-muted">
                      Tuần này: <span className="font-mono-ledger tabular-nums">{dashboard.weekSessionsCount}</span> buổi
                    </div>
                  </article>

                  <article className="ledger-shadow flex flex-col justify-between rounded-md border border-hairline bg-surface p-5">
                    <div className="font-ui text-xs font-medium text-ink-secondary">
                      Hoạt động hôm nay
                    </div>
                    <div className="my-2 font-display text-3xl font-bold text-ink">
                      {dashboard.upcomingActivities.length}
                    </div>
                    <div className="font-body text-xs text-ink-muted">Đã lên lịch cá nhân</div>
                  </article>

                  <article
                    className={`ledger-shadow flex flex-col justify-between rounded-md border p-5 ${
                      dashboard.openConflictsCount > 0
                        ? 'border-crimson bg-crimson-soft'
                        : 'border-hairline bg-surface'
                    }`}
                  >
                    <div
                      className={`font-ui text-xs font-medium ${
                        dashboard.openConflictsCount > 0 ? 'text-crimson' : 'text-ink-secondary'
                      }`}
                    >
                      Xung đột chưa xử lý
                    </div>
                    <div
                      className={`my-2 font-display text-3xl font-bold ${
                        dashboard.openConflictsCount > 0 ? 'text-crimson' : 'text-ink'
                      }`}
                    >
                      {dashboard.openConflictsCount}
                    </div>
                    <button
                      onClick={() => setTab('conflicts')}
                      type="button"
                      className={`self-start font-ui text-xs font-semibold hover:underline ${
                        dashboard.openConflictsCount > 0 ? 'text-crimson' : 'text-accent'
                      }`}
                    >
                      Mở Conflict Center →
                    </button>
                  </article>

                  <article className="ledger-shadow flex flex-col justify-between rounded-md border border-hairline bg-surface p-5">
                    <div className="font-ui text-xs font-medium text-ink-secondary">
                      Google Calendar
                    </div>
                    <div className="my-2 truncate font-mono-ledger text-sm font-semibold text-ink">
                      {dashboard.google.connectionStatus === 'connected'
                        ? dashboard.google.googleEmail
                        : 'Chưa kết nối'}
                    </div>
                    <button
                      onClick={() => setTab('settings')}
                      type="button"
                      className="self-start font-ui text-xs font-semibold text-accent hover:underline"
                    >
                      Cấu hình kết nối →
                    </button>
                  </article>
                </section>

                {/* 2-Column Editorial Section */}
                <section className="grid items-start gap-6 lg:grid-cols-2">
                  {/* Left: Today's Classes */}
                  <div className="ledger-shadow rounded-md border border-hairline bg-surface p-6">
                    <div className="mb-4 flex items-center justify-between border-b border-hairline pb-3">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        Lịch học hôm nay
                      </h2>
                      <span className="font-mono-ledger text-xs text-ink-muted capitalize tabular-nums">
                        {todayFormatted}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {dashboard.todaySessions.length === 0 ? (
                        <p className="py-4 font-body text-sm italic text-ink-muted">
                          Hôm nay không có lịch học nào được ghi nhận.
                        </p>
                      ) : (
                        dashboard.todaySessions.map((s) => {
                          const hasConflict = openConflictEventIds.has(s.id);
                          const stripeClass = hasConflict
                            ? 'border-l-crimson'
                            : s.isExam
                              ? 'border-l-brass'
                              : 'border-l-accent';

                          return (
                            <article
                              key={s.id}
                              className={`rounded border border-hairline border-l-[3px] bg-canvas p-4 ${stripeClass}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-body text-sm font-bold text-ink">{s.title}</h3>
                                <span
                                  className={`shrink-0 rounded px-2 py-0.5 font-ui text-[11px] font-semibold ${
                                    hasConflict
                                      ? 'bg-crimson-soft text-crimson'
                                      : s.isExam
                                        ? 'bg-brass-soft text-brass'
                                        : 'bg-subtle text-accent'
                                  }`}
                                >
                                  {hasConflict
                                    ? 'Trùng lịch'
                                    : s.isExam
                                      ? 'Lịch thi'
                                      : s.sessionType ?? 'Lịch học'}
                                </span>
                              </div>
                              <p className="mt-1 font-body text-[13px] text-ink-secondary">
                                {s.room ?? 'Chưa rõ phòng'} · {s.lecturer ?? 'Chưa rõ giảng viên'}
                              </p>
                              <div className="mt-2 flex items-center gap-1.5 font-mono-ledger text-[13px] text-ink tabular-nums">
                                <Clock className="h-3.5 w-3.5 text-ink-muted" />
                                <span>
                                  {new Date(s.startAt).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  })}{' '}
                                  –{' '}
                                  {new Date(s.endAt).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  })}
                                  {s.periodLabel ? ` (Tiết ${s.periodLabel})` : ` (${s.source.toUpperCase()})`}
                                </span>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right: Recent Sync Ledger Log */}
                  <div className="ledger-shadow rounded-md border border-hairline bg-surface p-6">
                    <div className="mb-4 flex items-center justify-between border-b border-hairline pb-3">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        Nhật ký đồng bộ gần đây
                      </h2>
                      <span className="font-ui text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                        Ledger Log
                      </span>
                    </div>

                    {dashboard.recentLogs.length === 0 ? (
                      <p className="py-4 font-body text-sm italic text-ink-muted">
                        Chưa có lịch sử đồng bộ nào trong sổ.
                      </p>
                    ) : (
                      <div className="divide-y divide-hairline">
                        {dashboard.recentLogs.map((log) => {
                          const isError = log.status === 'ERROR';
                          const isNoChange = log.status === 'NO_CHANGE';
                          return (
                            <div
                              key={log.id}
                              className="flex items-center justify-between gap-3 py-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <CheckCircle2
                                  className={`h-4 w-4 shrink-0 ${
                                    isError
                                      ? 'text-crimson'
                                      : isNoChange
                                        ? 'text-ink-muted'
                                        : 'text-sage'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-mono-ledger text-[13px] font-semibold text-ink">
                                    {log.syncType}
                                  </div>
                                  <div className="font-mono-ledger text-[11px] text-ink-muted tabular-nums">
                                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`shrink-0 font-mono-ledger text-[13px] tabular-nums ${
                                  isError
                                    ? 'text-crimson'
                                    : isNoChange
                                      ? 'text-ink-secondary'
                                      : 'text-sage'
                                }`}
                              >
                                +{log.createdCount} / ~{log.updatedCount} / -{log.cancelledCount}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === 'calendar' && (
              <CalendarView
                sessions={sessions}
                occurrences={occurrences}
                conflicts={conflicts}
              />
            )}

            {tab === 'timetable' && (
              <div className="space-y-8">
                {/* Section 1: 3-Column Course Index Cards */}
                <section aria-labelledby="section-courses-heading">
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2
                      id="section-courses-heading"
                      className="font-display text-xl font-semibold text-ink"
                    >
                      Danh mục Học phần
                    </h2>
                    <span className="font-ui text-xs font-medium text-ink-muted">
                      {courses.length} học phần đang theo học
                    </span>
                  </div>

                  {courses.length === 0 ? (
                    <div className="rounded-md border border-dashed border-strong bg-surface p-6 text-center font-body text-sm italic text-ink-muted">
                      Chưa có dữ liệu học phần. Hãy kết nối cổng sinh viên trong mục Cài đặt để đồng bộ thời khóa biểu.
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {courses.map((c) => (
                        <article
                          key={c.id}
                          className="ledger-shadow rounded-md border border-hairline border-l-4 border-l-accent bg-surface p-4"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="rounded border border-hairline bg-subtle px-2 py-0.5 font-mono-ledger text-xs text-ink-secondary tabular-nums">
                              {c.classCode}
                            </span>
                            <span className="font-ui text-[11px] font-semibold text-sage">
                              Đang học
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-semibold leading-snug text-ink">
                            {c.courseName}
                          </h3>
                          <p className="mt-1 font-body text-[13px] text-ink-secondary">
                            {c.semester ?? 'Học kỳ hiện tại'} {c.credits ? `· ${c.credits} TC` : ''}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                {/* Section 2: 6-Column Timetable Ledger Table */}
                <section aria-labelledby="section-ledger-heading">
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2
                      id="section-ledger-heading"
                      className="font-display text-xl font-semibold text-ink"
                    >
                      Sổ cái Thời khóa biểu
                    </h2>
                    <span className="font-ui text-xs font-medium text-ink-muted">
                      Tổng cộng {sessions.length} buổi học
                    </span>
                  </div>

                  <div className="ledger-shadow overflow-hidden rounded-md border border-hairline bg-surface">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-strong bg-subtle">
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Môn học
                            </th>
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Thời gian
                            </th>
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Phòng / Cơ sở
                            </th>
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Giảng viên
                            </th>
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Trạng thái
                            </th>
                            <th className="px-4 py-3 font-ui text-xs font-semibold text-ink">
                              Google
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                          {sessions.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-4 py-8 text-center font-body text-sm italic text-ink-muted"
                              >
                                Chưa có buổi học nào được đồng bộ.
                              </td>
                            </tr>
                          ) : (
                            sessions.map((s, idx) => (
                              <tr
                                key={s.id}
                                className={`transition-colors hover:bg-subtle/60 ${
                                  idx % 2 === 0 ? 'bg-surface' : 'bg-canvas/70'
                                }`}
                              >
                                <td className="px-4 py-3.5">
                                  <div className="font-body text-sm font-semibold text-ink">
                                    {s.title}
                                  </div>
                                  {s.classCode && (
                                    <div className="font-mono-ledger text-xs text-ink-muted tabular-nums">
                                      {s.classCode}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 font-mono-ledger text-[13px] whitespace-nowrap text-ink tabular-nums">
                                  {new Date(s.startAt).toLocaleDateString('vi-VN')} ·{' '}
                                  {new Date(s.startAt).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  })}
                                  –
                                  {new Date(s.endAt).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  })}
                                </td>
                                <td className="px-4 py-3.5 font-body text-[13px] text-ink-secondary">
                                  {[s.room, s.building, s.campus].filter(Boolean).join(' · ') || '—'}
                                </td>
                                <td className="px-4 py-3.5 font-body text-[13px] text-ink">
                                  {s.lecturer ?? '—'}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-block rounded border px-2 py-0.5 font-ui text-[11px] font-semibold ${
                                      s.status === 'active'
                                        ? 'border-sage/35 bg-sage-soft text-sage'
                                        : s.status === 'suspended' || s.status === 'cancelled'
                                          ? 'border-crimson/35 bg-crimson-soft text-crimson'
                                          : 'border-brass/35 bg-brass-soft text-brass'
                                    }`}
                                  >
                                    {s.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 font-ui text-xs font-medium text-ink-secondary">
                                  {s.googleSyncStatus ?? '—'}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>

                {/* Section 3: Timetable Change History */}
                <section aria-labelledby="section-history-heading">
                  <div className="ledger-shadow rounded-md border border-hairline bg-surface p-6">
                    <div className="flex flex-col gap-1 border-b border-hairline pb-4 sm:flex-row sm:items-baseline sm:justify-between">
                      <h2
                        id="section-history-heading"
                        className="font-display text-xl font-semibold text-ink"
                      >
                        Lịch sử thay đổi thời khóa biểu ({changeHistory.length})
                      </h2>
                      <span className="font-body text-xs italic text-ink-muted">
                        Tự động ghi lại mọi thay đổi từ trường
                      </span>
                    </div>

                    {changeHistory.length === 0 ? (
                      <p className="pt-4 font-body text-sm italic text-ink-muted">
                        Chưa có thay đổi nào được ghi nhận kể từ lần đồng bộ đầu tiên.
                      </p>
                    ) : (
                      <div className="divide-y divide-hairline">
                        {changeHistory.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col justify-between gap-3 py-4 md:flex-row md:items-center"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span
                                  className={`inline-block rounded border px-2 py-0.5 font-ui text-[11px] font-semibold ${
                                    item.changeType === 'CREATED'
                                      ? 'border-sage/35 bg-sage-soft text-sage'
                                      : item.changeType === 'CANCELLED' ||
                                          item.changeType === 'SUSPENDED'
                                        ? 'border-crimson/35 bg-crimson-soft text-crimson'
                                        : 'border-brass/35 bg-brass-soft text-brass'
                                  }`}
                                >
                                  {item.changeType}
                                </span>
                                <span className="font-display text-base font-semibold text-ink">
                                  {item.courseTitle}
                                </span>
                              </div>
                              <p className="font-body text-[13px] text-ink-secondary">
                                {item.summary}
                              </p>
                              {item.oldValue && item.newValue && (
                                <div className="font-body text-xs text-ink-secondary">
                                  <span className="text-ink-muted line-through">
                                    {item.oldValue}
                                  </span>{' '}
                                  →{' '}
                                  <span className="font-semibold text-ink">{item.newValue}</span>
                                </div>
                              )}
                            </div>
                            <div className="shrink-0 font-mono-ledger text-xs text-ink-muted tabular-nums">
                              {new Date(item.detectedAt).toLocaleString('vi-VN')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === 'activities' && (
              <ActivitiesView activities={activities} onRefresh={loadAll} />
            )}

            {tab === 'conflicts' && (
              <ConflictsView conflicts={conflicts} onRefresh={loadAll} />
            )}

            {tab === 'settings' && (
              <SettingsView
                dashboard={dashboard}
                onRefresh={loadAll}
                theme={theme}
                onToggleTheme={setTheme}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
