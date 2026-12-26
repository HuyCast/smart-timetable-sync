import { useState } from 'react';
import { Plus, Trash2, Shield, Sparkles, Clock, Repeat } from 'lucide-react';
import { api, type PersonalActivityDTO } from '../lib/api';

interface Props {
  activities: PersonalActivityDTO[];
  onRefresh: () => void;
}

const WEEKDAYS = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 7, label: 'CN' },
];

export function ActivitiesView({ activities, onRefresh }: Props) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Gym / Sức khỏe');
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('18:30');
  const [recurrenceRule, setRecurrenceRule] = useState<'WEEKLY' | 'DAILY' | 'NONE'>('WEEKLY');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 3, 5]);
  const [flexibility, setFlexibility] = useState<'FIXED' | 'FLEXIBLE' | 'OPTIONAL'>('FLEXIBLE');
  const [priority, setPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [bufferBeforeMin, setBufferBeforeMin] = useState(15);
  const [color, setColor] = useState('#234236');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (d: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.createActivity({
        title: title.trim(),
        category,
        startTime,
        endTime,
        startDate: new Date().toISOString(),
        daysOfWeek,
        recurrenceRule,
        flexibility,
        priority,
        bufferBeforeMin,
        color,
      });
      setTitle('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tạo hoạt động');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteActivity(id);
    onRefresh();
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left Column (5/12): Editorial Activity Entry Form */}
      <form
        onSubmit={handleCreate}
        className="ledger-shadow space-y-4 rounded-md border border-hairline bg-surface p-6 lg:col-span-5"
      >
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <h2 className="font-display text-lg font-semibold text-ink">Thêm hoạt động cá nhân</h2>
          <span className="font-ui text-[11px] font-semibold text-ink-muted">
            Biểu mẫu ghi chép
          </span>
        </div>

        {error && (
          <div className="rounded border border-crimson bg-crimson-soft p-2.5 font-body text-xs text-crimson">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
            Tên hoạt động
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Gym, Tự học C++, Đọc tài liệu..."
            className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-body text-sm text-ink placeholder:text-ink-muted outline-none focus:border-accent"
            required
          />
        </div>

        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-7">
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">Danh mục</label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-body text-sm text-ink outline-none focus:border-accent"
            />
          </div>
          <div className="col-span-5">
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
              Màu hiển thị
            </label>
            <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded border border-hairline bg-subtle px-2.5">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-5 w-5 cursor-pointer rounded-xs border border-strong bg-transparent p-0"
              />
              <span className="font-mono-ledger text-xs text-ink-secondary uppercase tabular-nums">
                {color}
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
              Giờ bắt đầu
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
              Giờ kết thúc
            </label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-mono-ledger text-sm text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block font-ui text-xs font-medium text-ink">Lặp lại</label>
          <select
            value={recurrenceRule}
            onChange={(e) => setRecurrenceRule(e.target.value as 'WEEKLY' | 'DAILY' | 'NONE')}
            className="w-full rounded border border-hairline bg-subtle px-3 py-2 font-body text-sm text-ink outline-none focus:border-accent"
          >
            <option value="WEEKLY">Hàng tuần (chọn thứ)</option>
            <option value="DAILY">Mỗi ngày</option>
            <option value="NONE">Một lần (hôm nay)</option>
          </select>
        </div>

        {recurrenceRule === 'WEEKLY' && (
          <div>
            <span className="mb-2 block font-ui text-[11px] font-semibold text-ink-secondary">
              Chọn các ngày trong tuần
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d) => {
                const selected = daysOfWeek.includes(d.value);
                return (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() => toggleDay(d.value)}
                    className={`rounded border py-2 font-ui text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-strong bg-subtle text-ink hover:bg-canvas'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-6">
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
              Mức độ linh hoạt
            </label>
            <select
              value={flexibility}
              onChange={(e) =>
                setFlexibility(e.target.value as 'FIXED' | 'FLEXIBLE' | 'OPTIONAL')
              }
              className="w-full rounded border border-hairline bg-subtle px-2.5 py-2 font-body text-[13px] text-ink outline-none focus:border-accent"
            >
              <option value="FIXED">Cố định (Bảo vệ)</option>
              <option value="FLEXIBLE">Linh hoạt (Đề xuất dời)</option>
              <option value="OPTIONAL">Không bắt buộc</option>
            </select>
          </div>
          <div className="col-span-6">
            <label className="mb-1.5 block font-ui text-xs font-medium text-ink">
              Ưu tiên &amp; Đệm (phút)
            </label>
            <div className="flex gap-1.5">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                className="w-2/3 rounded border border-hairline bg-subtle px-2 py-2 font-body text-[13px] text-ink outline-none focus:border-accent"
              >
                <option value="HIGH">Cao</option>
                <option value="MEDIUM">Trung bình</option>
                <option value="LOW">Thấp</option>
              </select>
              <input
                type="number"
                min={0}
                max={60}
                value={bufferBeforeMin}
                onChange={(e) => setBufferBeforeMin(Number(e.target.value))}
                title="Thời gian đệm trước (phút)"
                className="w-1/3 rounded border border-hairline bg-subtle px-2 py-2 text-center font-mono-ledger text-[13px] text-ink tabular-nums outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded border border-accent bg-accent px-4 py-2.5 font-ui text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-55"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? 'Đang lưu & kiểm tra xung đột...' : 'Thêm hoạt động'}</span>
          </button>
        </div>
      </form>

      {/* Right Column (7/12): Activity Ledger List */}
      <section className="space-y-4 lg:col-span-7">
        <div className="flex items-baseline justify-between border-b border-hairline pb-2.5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Danh sách hoạt động ({activities.length})
          </h2>
          <span className="font-body text-xs italic text-ink-muted">
            Bảo vệ khung giờ sinh hoạt &amp; tự học
          </span>
        </div>

        {activities.length === 0 ? (
          <div className="rounded-md border border-dashed border-strong bg-surface p-10 text-center font-body text-sm italic text-ink-muted">
            Chưa có hoạt động cá nhân nào trong sổ. Hãy thêm lịch Gym, Tự học, Đọc sách hoặc Làm thêm để hệ thống tự động đối chiếu và bảo vệ khung giờ cho bạn.
          </div>
        ) : (
          <div className="space-y-3">
            {activities.map((act) => {
              let days: number[] = [];
              try {
                days = JSON.parse(act.daysOfWeek);
              } catch {
                days = [];
              }
              const stripeColor =
                !act.color || act.color.toLowerCase() === '#6366f1' ? '#234236' : act.color;

              return (
                <article
                  key={act.id}
                  className="ledger-shadow flex items-center justify-between gap-4 rounded-md border border-hairline bg-surface p-4"
                  style={{ borderLeftWidth: '4px', borderLeftColor: stripeColor }}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-semibold text-ink">{act.title}</h3>
                      <span className="rounded border border-hairline bg-subtle px-2 py-0.5 font-ui text-[11px] font-medium text-ink-secondary">
                        {act.category}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-ui text-[11px] font-semibold ${
                          act.flexibility === 'FIXED'
                            ? 'border-crimson/30 bg-crimson-soft text-crimson'
                            : act.flexibility === 'FLEXIBLE'
                              ? 'border-brass/35 bg-brass-soft text-brass'
                              : 'border-hairline bg-subtle text-ink-secondary'
                        }`}
                      >
                        {act.flexibility === 'FIXED' ? (
                          <Shield className="h-3 w-3" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        {act.flexibility === 'FIXED'
                          ? 'Cố định'
                          : act.flexibility === 'FLEXIBLE'
                            ? 'Linh hoạt'
                            : 'Không bắt buộc'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5 font-mono-ledger text-[13px] tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-ink-muted" />
                        <span>
                          {act.startTime} – {act.endTime}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium">
                        <Repeat className="h-3.5 w-3.5 text-ink-muted" />
                        <span>
                          {act.recurrenceRule === 'DAILY'
                            ? 'Mỗi ngày'
                            : act.recurrenceRule === 'NONE'
                              ? 'Một lần'
                              : days.map((d) => (d === 7 ? 'CN' : `T${d + 1}`)).join(', ')}
                        </span>
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDelete(act.id)}
                    type="button"
                    className="shrink-0 rounded border border-hairline bg-canvas p-2 text-ink-muted transition-colors hover:border-crimson hover:bg-crimson-soft hover:text-crimson"
                    title="Xóa hoạt động"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
