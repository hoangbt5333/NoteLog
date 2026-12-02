const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatTimeHM(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateDMY(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatAbsoluteTimestamp(iso: string): string {
  return `${formatTimeHM(iso)} · ${formatDateDMY(iso)}`;
}

export function formatRelativeTimeVi(iso: string, nowMs = Date.now()): string {
  const diffSec = Math.floor((nowMs - Date.parse(iso)) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 45) return 'vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'hôm qua';
  if (diffDay < 7) return `${diffDay} ngày trước`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek} tuần trước`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} tháng trước`;
  const diffYear = Math.floor(diffDay / 365);
  return `${diffYear} năm trước`;
}

export function formatEntryTimestamp(iso: string, nowMs = Date.now()): string {
  return `${formatAbsoluteTimestamp(iso)} · ${formatRelativeTimeVi(iso, nowMs)}`;
}

export function formatDayGroupLabel(dateKey: string, now = new Date()): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const target = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  const dmy = `${pad2(d)}/${pad2(m)}/${y}`;

  if (diffDays === 0) return `Hôm nay · ${dmy}`;
  if (diffDays === 1) return `Hôm qua · ${dmy}`;
  const weekday = WEEKDAYS_VI[target.getDay()] ?? '';
  return `${weekday}, ${dmy}`;
}
