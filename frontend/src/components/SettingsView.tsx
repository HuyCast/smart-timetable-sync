import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Copy,
  KeyRound,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Unlink,
} from 'lucide-react';
import { api, type DashboardResponse } from '../lib/api';

interface Props {
  dashboard: DashboardResponse;
  onRefresh: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: (t: 'dark' | 'light') => void;
}

const TOKEN_SNIPPET = `fetch('/api/browser-auth/refresh', { method: 'POST', credentials: 'include' }).then(r => r.json()).then(d => console.log({ access_token: d.data?.access_token, refresh_token: d.data?.refresh_token }))`;

export function SettingsView({ dashboard, onRefresh, theme, onToggleTheme }: Props) {
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [uniLoading, setUniLoading] = useState(false);
  const [uniMessage, setUniMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [calendars, setCalendars] = useState<
    Array<{ id: string; summary: string; primary: boolean }>
  >([]);
  const [selectedCalId, setSelectedCalId] = useState(
    dashboard.google.selectedCalendarId ?? 'primary'
  );
  const [autoSync, setAutoSync] = useState(dashboard.google.autoSyncEnabled ?? true);
  const [previewBeforeSync, setPreviewBeforeSync] = useState(
    dashboard.google.previewBeforeSync ?? false
  );
  const [reminderMin, setReminderMin] = useState(dashboard.google.reminderMinutes ?? 30);

  const [pollingSec, setPollingSec] = useState(dashboard.university.pollingIntervalSec ?? 90);
  const [prefStart, setPrefStart] = useState(7);
  const [prefEnd, setPrefEnd] = useState(22);
  const [minBreak, setMinBreak] = useState(15);
  const [travelBuffer, setTravelBuffer] = useState(15);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        setPrefStart(res.settings.preferredStartHour);
        setPrefEnd(res.settings.preferredEndHour);
        setMinBreak(res.settings.minBreakMinutes);
        setTravelBuffer(res.settings.travelBufferMinutes);
        setPollingSec(res.pollingIntervalSec);
      })
      .catch(() => {});

    if (dashboard.google.connectionStatus === 'connected') {
      api
        .getGoogleCalendars()
        .then((r) => setCalendars(r.calendars))
        .catch(() => {});
    }
  }, [dashboard.google.connectionStatus]);

  const handleConnectUni = async (e: React.FormEvent) => {
    e.preventDefault();
    setUniLoading(true);
    setUniMessage(null);
    try {
      const res = await api.connectUniversity({
        accessToken: accessToken.trim(),
        refreshToken: refreshToken.trim() || undefined,
        pollingIntervalSec: pollingSec,
      });
      setUniMessage(
        `Kết nối thành công! Sinh viên: ${res.studentName ?? ''} (${res.studentCode ?? ''})`
      );
      setAccessToken('');
      setRefreshToken('');
      onRefresh();
    } catch (err) {
      setUniMessage(err instanceof Error ? err.message : 'Lỗi kết nối');
    } finally {
      setUniLoading(false);
    }
  };

  const handleGoogleConnect = async () => {
    try {
      const { url } = await api.getGoogleAuthUrl();
      window.location.href = url;
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : 'Chưa cấu hình Google OAuth');
    }
  };

  const handleSaveGoogle = async () => {
    const cal = calendars.find((c) => c.id === selectedCalId);
    await api.selectGoogleCalendar({
      calendarId: selectedCalId,
      calendarName: cal?.summary ?? selectedCalId,
      autoSyncEnabled: autoSync,
      previewBeforeSync,
      reminderMinutes: reminderMin,
    });
    setSavedNotice('Đã lưu cấu hình Google Calendar.');
    onRefresh();
  };

  const handleSaveGeneral = async () => {
    await api.updateSettings({
      pollingIntervalSec: pollingSec,
      preferredStartHour: prefStart,
      preferredEndHour: prefEnd,
      minBreakMinutes: minBreak,
      travelBufferMinutes: travelBuffer,
      theme,
    });
    setSavedNotice('Đã lưu cài đặt hệ thống.');
    onRefresh();
  };

  const handleCopySnippet = () => {
    void navigator.clipboard.writeText(TOKEN_SNIPPET).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-6">
      {/* Top 2-Column Grid */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Left Block: University Portal Connection */}
        <section className="ledger-shadow space-y-4 rounded-md border border-hairline bg-surface p-6">
          <div className="flex items-start justify-between gap-3 border-b border-hairline pb-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-accent" />
              <h2 className="font-display text-lg font-semibold text-ink">
                Kết nối Cổng Sinh Viên (sv.nctu.edu.vn)
              </h2>
            </div>
            {dashboard.university.connectionStatus === 'connected' && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-sage/35 bg-sage-soft px-2.5 py-0.5 font-ui text-[11px] font-semibold text-sage">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã kết nối
              </span>
            )}
          </div>

          {dashboard.university.connectionStatus === 'connected' && (
            <div className="flex flex-col justify-between gap-3 rounded border border-hairline bg-canvas p-4 sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <div className="font-body text-sm font-semibold text-ink">
                  {dashboard.university.studentName} ·{' '}
                  <span className="font-mono-ledger text-xs tabular-nums">
                    MSSV: {dashboard.university.studentCode}
                  </span>
                </div>
                <div className="font-body text-xs text-ink-muted">
                  Đồng bộ gần nhất:{' '}
                  <span className="font-mono-ledger tabular-nums">
                    {dashboard.university.lastSuccessfulFetch
                      ? new Date(dashboard.university.lastSuccessfulFetch).toLocaleString('vi-VN')
                      : 'Chưa có'}
                  </span>
                </div>
              </div>
              <button
                onClick={async () => {
                  await api.disconnectUniversity();
                  onRefresh();
                }}
                type="button"
                className="inline-flex shrink-0 items-center gap-1.5 rounded border border-strong bg-surface px-3 py-1.5 font-ui text-xs font-medium text-crimson transition-colors hover:border-crimson hover:bg-crimson-soft"
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>Ngắt kết nối trường</span>
              </button>
            </div>
          )}

          {/* Safe Token Guide Box */}
          <div className="space-y-2.5 rounded border border-hairline bg-subtle/75 p-4">
            <div className="flex items-center gap-2 font-ui text-xs font-semibold text-ink">
              <ShieldCheck className="h-4 w-4 text-brass" />
              <span>Cách lấy Token an toàn (không lưu mật khẩu)</span>
            </div>
            <ol className="list-inside list-decimal space-y-1 font-body text-[13px] text-ink-secondary">
              <li>
                Đăng nhập tại{' '}
                <code className="font-mono-ledger text-xs font-semibold text-ink">
                  https://sv.nctu.edu.vn
                </code>
              </li>
              <li>
                Mở DevTools (F12 → Console), dán lệnh sau để lấy{' '}
                <code className="font-mono-ledger text-xs font-semibold text-sage">
                  access_token
                </code>
                :
              </li>
            </ol>
            <div className="flex items-center gap-2 rounded border border-hairline bg-surface p-2.5">
              <pre className="flex-1 overflow-x-auto font-mono-ledger text-[11px] text-ink">
                {TOKEN_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-strong bg-canvas px-2.5 py-1.5 font-ui text-[11px] font-semibold text-ink transition-colors hover:bg-subtle"
              >
                <Copy className="h-3 w-3" />
                <span>{copied ? 'Đã chép' : 'Copy'}</span>
              </button>
            </div>
            <p className="font-body text-[12px] italic text-ink-muted">
              Click chuột phải vào giá trị{' '}
              <code className="font-mono-ledger not-italic text-ink">access_token</code> trong
              Console → <strong>Copy string contents</strong>.
            </p>
          </div>

          <form onSubmit={handleConnectUni} className="space-y-3.5">
            <div>
              <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
                Access Token (JWT từ sv.nctu.edu.vn)
              </label>
              <textarea
                rows={2}
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-xs text-ink placeholder:text-ink-muted outline-none focus:border-accent"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
                Refresh Token (tùy chọn — tự động gia hạn phiên)
              </label>
              <input
                value={refreshToken}
                onChange={(e) => setRefreshToken(e.target.value)}
                placeholder="Nhập Refresh Token nếu có"
                className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-xs text-ink placeholder:text-ink-muted outline-none focus:border-accent"
              />
            </div>

            {uniMessage && (
              <div className="rounded border border-strong bg-canvas p-2.5 font-body text-xs text-accent">
                {uniMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={uniLoading}
              className="w-full rounded border border-accent bg-accent px-4 py-2.5 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-55"
            >
              {uniLoading ? 'Đang xác thực & tải thời khóa biểu...' : 'Kết nối & Lấy thời khóa biểu'}
            </button>
          </form>
        </section>

        {/* Right Block: Google Calendar (OAuth 2.0) */}
        <section className="ledger-shadow space-y-4 rounded-md border border-hairline bg-surface p-6">
          <div className="flex items-start justify-between gap-3 border-b border-hairline pb-4">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-navy" />
              <h2 className="font-display text-lg font-semibold text-ink">
                Google Calendar (OAuth 2.0)
              </h2>
            </div>
            {dashboard.google.connectionStatus === 'connected' && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-hairline bg-subtle px-2.5 py-0.5 font-mono-ledger text-[11px] font-medium text-ink-secondary">
                {dashboard.google.googleEmail}
              </span>
            )}
          </div>

          {dashboard.google.connectionStatus !== 'connected' ? (
            <div className="space-y-4">
              <p className="font-body text-sm text-ink-secondary">
                Kết nối Google Calendar để tự động tạo, cập nhật và hủy lịch học. Ứng dụng chỉ chỉnh sửa các sự kiện do chính nó quản lý, giữ nguyên lịch cá nhân khác của bạn.
              </p>
              <button
                onClick={handleGoogleConnect}
                type="button"
                className="w-full rounded border border-accent bg-accent px-4 py-2.5 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover"
              >
                Kết nối tài khoản Google
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
                  Calendar đích để đồng bộ
                </label>
                <select
                  value={selectedCalId}
                  onChange={(e) => setSelectedCalId(e.target.value)}
                  className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-body text-sm text-ink outline-none focus:border-accent"
                >
                  {calendars.length === 0 && (
                    <option value={selectedCalId}>
                      {dashboard.google.selectedCalendarName ?? 'Primary'}
                    </option>
                  )}
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.summary} {c.primary ? '(Chính)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    className="h-4 w-4 rounded-none border-strong accent-[var(--accent-primary)]"
                  />
                  <span className="font-body text-sm text-ink">
                    Tự động đồng bộ khi có thay đổi
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={previewBeforeSync}
                    onChange={(e) => setPreviewBeforeSync(e.target.checked)}
                    className="h-4 w-4 rounded-none border-strong accent-[var(--accent-primary)]"
                  />
                  <span className="font-body text-sm text-ink">
                    Xem trước thay đổi trước khi đồng bộ
                  </span>
                </label>
              </div>

              <div>
                <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
                  Nhắc nhở trước giờ học (phút)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={reminderMin}
                  onChange={(e) => setReminderMin(Number(e.target.value))}
                  className="w-36 rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
                <button
                  onClick={handleSaveGoogle}
                  type="button"
                  className="rounded border border-accent bg-accent px-4 py-2 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover"
                >
                  Lưu cấu hình Google
                </button>
                <button
                  onClick={async () => {
                    await api.syncGoogleNow();
                    onRefresh();
                  }}
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded border border-strong bg-transparent px-3.5 py-2 font-ui text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Đồng bộ ngay</span>
                </button>
                <button
                  onClick={async () => {
                    await api.disconnectGoogle();
                    onRefresh();
                  }}
                  type="button"
                  className="rounded border border-crimson/50 bg-transparent px-3.5 py-2 font-ui text-xs font-semibold text-crimson transition-colors hover:bg-crimson-soft"
                >
                  Ngắt
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Full-Width Block: Background Sync & Schedule Window Parameters */}
      <section className="ledger-shadow space-y-5 rounded-md border border-hairline bg-surface p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center">
          <h2 className="font-display text-lg font-semibold text-ink">
            Cài đặt đồng bộ nền &amp; Khung giờ gợi ý
          </h2>
          <button
            onClick={() => onToggleTheme(theme === 'dark' ? 'light' : 'dark')}
            type="button"
            className="inline-flex items-center gap-2 self-start rounded border border-strong bg-canvas px-3 py-1.5 font-ui text-xs font-semibold text-ink-secondary transition-colors hover:bg-subtle hover:text-ink sm:self-auto"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>
              {theme === 'dark'
                ? 'Đang dùng: Thư viện gỗ (Dark)'
                : 'Đang dùng: Giấy ngà cổ điển (Light)'}
            </span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded border border-hairline bg-canvas p-3.5">
            <label className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Chu kỳ kiểm tra API (giây)
            </label>
            <input
              type="number"
              min={30}
              max={3600}
              value={pollingSec}
              onChange={(e) => setPollingSec(Number(e.target.value))}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
          <div className="rounded border border-hairline bg-canvas p-3.5">
            <label className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Giờ bắt đầu sinh hoạt
            </label>
            <input
              type="number"
              min={0}
              max={23}
              value={prefStart}
              onChange={(e) => setPrefStart(Number(e.target.value))}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
          <div className="rounded border border-hairline bg-canvas p-3.5">
            <label className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Giờ kết thúc sinh hoạt
            </label>
            <input
              type="number"
              min={1}
              max={24}
              value={prefEnd}
              onChange={(e) => setPrefEnd(Number(e.target.value))}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
          <div className="rounded border border-hairline bg-canvas p-3.5">
            <label className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Nghỉ giữa hoạt động (phút)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              value={minBreak}
              onChange={(e) => setMinBreak(Number(e.target.value))}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
          <div className="rounded border border-hairline bg-canvas p-3.5">
            <label className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Thời gian di chuyển (phút)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              value={travelBuffer}
              onChange={(e) => setTravelBuffer(Number(e.target.value))}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            {savedNotice && (
              <p className="font-body text-xs font-medium text-sage">{savedNotice}</p>
            )}
          </div>
          <button
            onClick={handleSaveGeneral}
            type="button"
            className="inline-flex items-center gap-2 rounded border border-accent bg-accent px-5 py-2 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Lưu cài đặt</span>
          </button>
        </div>
      </section>
    </div>
  );
}
