import { CheckCircle2, Clock, ArrowRight, XCircle } from 'lucide-react';
import { api, type ConflictDTO, type ConflictSuggestionDTO } from '../lib/api';

interface Props {
  conflicts: ConflictDTO[];
  onRefresh: () => void;
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function ConflictsView({ conflicts, onRefresh }: Props) {
  const openConflicts = conflicts.filter((c) => c.status === 'OPEN');
  const historyConflicts = conflicts.filter((c) => c.status !== 'OPEN');

  const resolve = async (
    id: string,
    action: 'ACCEPT_SUGGESTION' | 'KEEP_ORIGINAL' | 'IGNORE',
    suggestion?: ConflictSuggestionDTO
  ) => {
    await api.resolveConflict(id, {
      action,
      newStartAt: suggestion?.startAt,
      newEndAt: suggestion?.endAt,
    });
    onRefresh();
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Pending Conflicts Header */}
      <section aria-labelledby="pending-conflicts-heading">
        <div className="border-b border-hairline pb-4">
          <h2
            id="pending-conflicts-heading"
            className="font-display text-xl font-semibold text-ink"
          >
            Xung đột đang chờ xử lý ({openConflicts.length})
          </h2>
          <p className="mt-1 max-w-3xl font-body text-sm text-ink-secondary">
            Hệ thống tự động đối chiếu lịch học chính thức từ Cổng sinh viên NCTU với các hoạt động cá nhân và sự kiện Google Calendar ngoài để phát hiện trùng lặp thời gian thực.
          </p>
        </div>

        {openConflicts.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-md border border-dashed border-strong bg-surface py-14 text-center">
            <CheckCircle2 className="h-10 w-10 text-sage" />
            <p className="mt-3 font-display text-lg font-semibold text-ink">
              Không có xung đột nào
            </p>
            <p className="mt-1 font-body text-xs italic text-ink-muted">
              Lịch học và hoạt động cá nhân của bạn đang hoàn toàn hài hòa.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {openConflicts.map((c) => {
              let suggestions: ConflictSuggestionDTO[] = [];
              try {
                suggestions = JSON.parse(c.suggestionsJson);
              } catch {
                suggestions = [];
              }

              return (
                <article
                  key={c.id}
                  className="ledger-shadow rounded-md border border-crimson bg-surface p-6"
                >
                  {/* Top Row: Severity Stamp + Overlap Info */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`inline-flex items-center rounded px-2.5 py-0.5 font-ui text-[11px] font-semibold tracking-wider ${
                          c.severity === 'CRITICAL'
                            ? 'bg-crimson text-white'
                            : c.severity === 'HIGH'
                              ? 'border border-crimson/40 bg-crimson-soft text-crimson'
                              : 'border border-brass/40 bg-brass-soft text-brass'
                        }`}
                      >
                        {c.severity}
                      </span>
                      <span className="font-body text-sm text-ink">
                        Trùng{' '}
                        <span className="font-mono-ledger font-semibold text-crimson tabular-nums">
                          {c.overlapMinutes} phút
                        </span>{' '}
                        · {c.triggerReason}
                      </span>
                    </div>
                    <span className="font-mono-ledger text-xs text-ink-muted tabular-nums">
                      #{c.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>

                  {/* Middle: 2-Column Parallel Event Comparison */}
                  <div className="my-4 grid gap-4 md:grid-cols-2">
                    <div className="rounded border border-hairline border-l-4 border-l-navy bg-canvas p-4">
                      <span className="inline-block rounded bg-navy-soft px-2 py-0.5 font-ui text-[11px] font-semibold text-navy">
                        {c.eventAType === 'timetable' ? 'Lịch học trường' : 'Sự kiện A'}
                      </span>
                      <h3 className="mt-2 font-display text-lg font-semibold text-ink">
                        {c.eventATitle}
                      </h3>
                      <div className="mt-2 flex items-center gap-1.5 font-mono-ledger text-xs text-ink-secondary tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-ink-muted" />
                        <span>{fmtDateTime(c.eventAStart)}</span>
                      </div>
                    </div>

                    <div className="rounded border border-hairline border-l-4 border-l-brass bg-canvas p-4">
                      <span className="inline-block rounded bg-brass-soft px-2 py-0.5 font-ui text-[11px] font-semibold text-brass">
                        {c.eventBType === 'personal'
                          ? 'Hoạt động cá nhân'
                          : c.eventBType === 'google_external'
                            ? 'Google Calendar ngoài'
                            : 'Lịch học khác'}
                      </span>
                      <h3 className="mt-2 font-display text-lg font-semibold text-ink">
                        {c.eventBTitle}
                      </h3>
                      <div className="mt-2 flex items-center gap-1.5 font-mono-ledger text-xs text-ink-secondary tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-ink-muted" />
                        <span>{fmtDateTime(c.eventBStart)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom: Smart Reschedule & Manual Decisions */}
                  <div className="flex flex-col gap-3 border-t border-hairline pt-4 lg:flex-row lg:items-center lg:justify-between">
                    {suggestions.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 font-ui text-[11px] font-semibold text-ink-muted">
                          Đề xuất dời "{c.eventBTitle}":
                        </span>
                        {suggestions.map((s, idx) => (
                          <button
                            key={idx}
                            onClick={() => resolve(c.id, 'ACCEPT_SUGGESTION', s)}
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded bg-sage px-3 py-1.5 font-ui text-xs font-semibold text-white transition-opacity hover:opacity-90"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                            <span>
                              Chuyển sang{' '}
                              <span className="font-mono-ledger tabular-nums">{s.label}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="font-body text-xs italic text-ink-muted">
                        Không có khung giờ trống tự động phù hợp trong ngày.
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => resolve(c.id, 'KEEP_ORIGINAL')}
                        type="button"
                        className="rounded border border-strong bg-transparent px-3 py-1.5 font-ui text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                      >
                        Giữ nguyên lịch cũ
                      </button>
                      <button
                        onClick={() => resolve(c.id, 'IGNORE')}
                        type="button"
                        className="inline-flex items-center gap-1 rounded px-3 py-1.5 font-ui text-xs font-medium text-ink-muted transition-colors hover:bg-crimson-soft hover:text-crimson"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Bỏ qua cảnh báo</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Conflict History Ledger */}
      {historyConflicts.length > 0 && (
        <section aria-labelledby="conflict-history-heading">
          <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2">
            <h3
              id="conflict-history-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              Lịch sử xung đột ({historyConflicts.length})
            </h3>
            <span className="font-ui text-[11px] font-medium text-ink-muted">
              Lưu trữ đối chiếu gần đây
            </span>
          </div>

          <div className="ledger-shadow divide-y divide-hairline rounded-md border border-hairline bg-surface">
            {historyConflicts.slice(0, 10).map((c, idx) => (
              <div
                key={c.id}
                className={`flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center ${
                  idx % 2 === 1 ? 'bg-canvas/55' : ''
                }`}
              >
                <div className="space-y-0.5">
                  <div className="font-body text-sm font-semibold text-ink">
                    {c.eventATitle}
                    <span className="mx-2 font-normal italic text-ink-muted">vs</span>
                    <span>{c.eventBTitle}</span>
                  </div>
                  {c.resolutionNote && (
                    <div className="font-body text-xs text-ink-secondary">{c.resolutionNote}</div>
                  )}
                </div>

                <span
                  className={`inline-flex items-center self-start rounded border px-2.5 py-0.5 font-ui text-[11px] font-semibold tracking-wider sm:self-center ${
                    c.status === 'RESOLVED'
                      ? 'border-sage/35 bg-sage-soft text-sage'
                      : 'border-hairline bg-subtle text-ink-muted'
                  }`}
                >
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
