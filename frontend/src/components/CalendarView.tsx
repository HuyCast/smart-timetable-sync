import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, AlertTriangle, Clock, MapPin, User } from 'lucide-react';
import type {
  ActivityOccurrenceDTO,
  ConflictDTO,
  TimetableSessionDTO,
} from '../lib/api';

interface CalendarEventItem {
  id: string;
  kind: 'timetable' | 'personal';
  title: string;
  start: Date;
  end: Date;
  subtitle?: string;
  location?: string;
  lecturer?: string;
  status?: string;
  isExam?: boolean;
  color: string;
  hasConflict: boolean;
}

interface Props {
  sessions: TimetableSessionDTO[];
  occurrences: ActivityOccurrenceDTO[];
  conflicts: ConflictDTO[];
}

function formatTime(d: Date) {
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function startOfWeek(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function CalendarView({ sessions, occurrences, conflicts }: Props) {
  const [viewMode, setViewMode] = useState<'week' | 'day' | 'month'>('week');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);

  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      if (c.status === 'OPEN') {
        ids.add(c.eventAId);
        ids.add(c.eventBId);
      }
    }
    return ids;
  }, [conflicts]);

  const events: CalendarEventItem[] = useMemo(() => {
    const list: CalendarEventItem[] = [];
    for (const s of sessions) {
      if (s.status === 'cancelled') continue;
      list.push({
        id: s.id,
        kind: 'timetable',
        title: s.title,
        start: new Date(s.startAt),
        end: new Date(s.endAt),
        subtitle:
          s.status === 'suspended'
            ? `Tạm ngưng: ${s.cancelReason ?? ''}`
            : s.sessionType ?? 'Lịch học',
        location: [s.campus, s.building, s.room].filter(Boolean).join(' · '),
        lecturer: s.lecturer ?? undefined,
        status: s.status,
        isExam: s.isExam,
        color: s.status === 'suspended' ? '#8A7F72' : s.isExam ? '#9C7832' : '#2B4C7E',
        hasConflict: conflictIds.has(s.id),
      });
    }
    for (const o of occurrences) {
      const normalizedColor =
        !o.color || o.color.toLowerCase() === '#6366f1' ? '#2E604A' : o.color;
      list.push({
        id: `${o.activityId}:${o.occurrenceDate}`,
        kind: 'personal',
        title: o.title,
        start: new Date(o.startAt),
        end: new Date(o.endAt),
        subtitle: `${o.category} · ${o.flexibility}`,
        color: normalizedColor,
        hasConflict: conflictIds.has(`${o.activityId}:${o.occurrenceDate}`),
      });
    }
    return list.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [sessions, occurrences, conflictIds]);

  const daysToShow = useMemo(() => {
    if (viewMode === 'day') {
      const d = new Date(cursorDate);
      d.setHours(0, 0, 0, 0);
      return [d];
    }
    if (viewMode === 'week') {
      const mon = startOfWeek(cursorDate);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(mon);
        d.setDate(mon.getDate() + i);
        return d;
      });
    }
    const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const gridStart = startOfWeek(first);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [viewMode, cursorDate]);

  const navigate = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'day') next.setDate(next.getDate() + dir);
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursorDate(next);
  };

  return (
    <div className="space-y-4">
      {/* 1. Classic Editorial Calendar Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-4 pb-1">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center overflow-hidden rounded border border-strong bg-surface">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center justify-center border-r border-hairline px-2.5 py-1.5 text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
              title="Lùi"
              type="button"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setCursorDate(new Date())}
              className="border-r border-hairline px-3.5 py-1.5 font-ui text-xs font-semibold text-ink transition-colors hover:bg-subtle"
              type="button"
            >
              Hôm nay
            </button>
            <button
              onClick={() => navigate(1)}
              className="flex items-center justify-center px-2.5 py-1.5 text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
              title="Tiến"
              type="button"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h2 className="font-display text-xl font-semibold capitalize text-ink">
            {cursorDate.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}
          </h2>
        </div>

        {/* Index Card View Switcher */}
        <div
          aria-label="Chế độ xem lịch"
          role="tablist"
          className="inline-flex items-center rounded border border-strong bg-subtle p-0.5"
        >
          {(['day', 'week', 'month'] as const).map((mode) => {
            const active = viewMode === mode;
            return (
              <button
                key={mode}
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(mode)}
                type="button"
                className={`rounded px-3.5 py-1 font-ui text-xs transition-colors ${
                  active
                    ? 'border border-hairline bg-surface font-bold text-accent shadow-2xs'
                    : 'font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                {mode === 'day' ? 'Ngày' : mode === 'week' ? 'Tuần' : 'Tháng'}
              </button>
            );
          })}
        </div>
      </section>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-5 rounded border border-hairline bg-surface px-4 py-2 font-ui text-[11px] font-medium text-ink-secondary">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-navy" />
          Lịch học trường
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-brass" />
          Lịch thi học kỳ
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-sage" />
          Hoạt động cá nhân
        </span>
        <span className="flex items-center gap-1.5 font-semibold text-crimson">
          <span className="h-2.5 w-2.5 rounded-xs bg-crimson" />
          Xung đột lịch (cần xử lý)
        </span>
      </div>

      {/* 2. Planner Ledger Grid */}
      <section className="ledger-shadow overflow-hidden rounded-md border border-hairline bg-surface">
        <div
          className={`grid divide-y divide-hairline ${
            viewMode === 'day'
              ? 'grid-cols-1'
              : 'grid-cols-1 sm:grid-cols-2 sm:divide-x lg:grid-cols-7'
          }`}
        >
          {daysToShow.map((day) => {
            const dayKey = day.toDateString();
            const dayEvents = events.filter((e) => e.start.toDateString() === dayKey);
            const isToday = dayKey === new Date().toDateString();
            const isOutsideMonth =
              viewMode === 'month' && day.getMonth() !== cursorDate.getMonth();

            return (
              <div
                key={day.toISOString()}
                className={`flex min-h-[175px] flex-col transition-colors ${
                  isToday
                    ? 'bg-subtle/85'
                    : isOutsideMonth
                      ? 'bg-canvas/55 opacity-70'
                      : 'bg-surface'
                }`}
              >
                {/* Day Cell Header */}
                <div
                  className={`flex items-center justify-between border-b border-hairline px-3 py-2 ${
                    isToday ? 'bg-subtle' : 'bg-canvas/40'
                  }`}
                >
                  <span
                    className={`font-ui text-[11px] uppercase ${
                      isToday ? 'font-bold text-accent' : 'font-semibold text-ink-muted'
                    }`}
                  >
                    {day.toLocaleDateString('vi-VN', { weekday: 'short' })}
                  </span>
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono-ledger text-xs tabular-nums ${
                      isToday
                        ? 'bg-accent font-semibold text-on-accent'
                        : 'font-medium text-ink'
                    }`}
                  >
                    {String(day.getDate()).padStart(2, '0')}
                  </span>
                </div>

                {/* Day Events */}
                <div className="flex-1 space-y-2 p-2.5">
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      onClick={() => setSelectedEvent(ev)}
                      type="button"
                      className={`w-full rounded border px-2.5 py-2 text-left transition-colors ${
                        ev.hasConflict
                          ? 'border-crimson bg-crimson-soft text-crimson hover:brightness-98'
                          : 'border-hairline bg-elevated text-ink hover:border-strong'
                      }`}
                      style={{
                        borderLeftWidth: '3px',
                        borderLeftColor: ev.hasConflict ? '#8E2A23' : ev.color,
                      }}
                    >
                      {ev.isExam && !ev.hasConflict && (
                        <span className="mb-1 inline-block rounded bg-brass-soft px-1.5 py-0.5 font-ui text-[10px] font-semibold text-brass">
                          Lịch thi
                        </span>
                      )}
                      <div className="flex items-start justify-between gap-1">
                        <span className="line-clamp-2 font-body text-xs font-semibold leading-snug">
                          {ev.title}
                        </span>
                        {ev.hasConflict && (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-crimson" />
                        )}
                      </div>
                      <div
                        className={`mt-1 font-mono-ledger text-[11px] tabular-nums ${
                          ev.hasConflict ? 'font-medium text-crimson' : 'text-ink-secondary'
                        }`}
                      >
                        {formatTime(ev.start)} – {formatTime(ev.end)}
                      </div>
                      {ev.location && (
                        <div className="mt-0.5 truncate font-body text-[11px] text-ink-muted">
                          {ev.location}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Editorial Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="ledger-shadow w-full max-w-md rounded-md border border-strong bg-surface p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-4">
              <div>
                <span className="inline-block rounded border border-hairline bg-subtle px-2.5 py-0.5 font-ui text-[11px] font-semibold text-ink-secondary">
                  {selectedEvent.kind === 'timetable' ? 'Lịch học trường' : 'Hoạt động cá nhân'}
                </span>
                <h3 className="mt-2 font-display text-xl font-bold text-ink">
                  {selectedEvent.title}
                </h3>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                type="button"
                className="rounded border border-hairline bg-canvas px-2.5 py-1 font-ui text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
              >
                Đóng
              </button>
            </div>

            <div className="mt-4 space-y-3 font-body text-sm text-ink">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-ink-muted" />
                <span className="font-mono-ledger text-[13px] tabular-nums">
                  {selectedEvent.start.toLocaleDateString('vi-VN')} ·{' '}
                  {formatTime(selectedEvent.start)} – {formatTime(selectedEvent.end)}
                </span>
              </div>
              {selectedEvent.location && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-ink-muted" />
                  <span>{selectedEvent.location}</span>
                </div>
              )}
              {selectedEvent.lecturer && (
                <div className="flex items-center gap-2.5">
                  <User className="h-4 w-4 shrink-0 text-ink-muted" />
                  <span>{selectedEvent.lecturer}</span>
                </div>
              )}
              {selectedEvent.subtitle && (
                <div className="rounded border border-hairline bg-canvas p-3 font-body text-xs italic text-ink-secondary">
                  {selectedEvent.subtitle}
                </div>
              )}
              {selectedEvent.hasConflict && (
                <div className="flex items-center gap-2.5 rounded border border-crimson bg-crimson-soft p-3 font-body text-xs text-crimson">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Sự kiện này đang có xung đột lịch. Kiểm tra mục Xung đột lịch để đối chiếu và xử lý.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
