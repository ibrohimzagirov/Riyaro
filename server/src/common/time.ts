// Даты в поясе бизнеса (CONFIG.businessTz). В базе — timestamptz в UTC; «сегодня», «эта неделя», границы отчётов
// считаются здесь, а не через new Date().setHours(0) — тот берёт пояс сервера (UTC) и сдвигает отчёт на 3 часа.
//   const { from, to } = dayRange(today());            // WHERE "createdAt" >= from AND "createdAt" < to
import { CONFIG } from '../config.js';

// Календарный день YYYY-MM-DD, который сейчас (или в момент at) идёт в поясе tz.
export function today(at: Date = new Date(), tz = CONFIG.businessTz): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Смещение пояса относительно UTC в минутах в момент at (Asia/Riyadh → 180).
export function tzOffsetMinutes(at: Date, tz = CONFIG.businessTz): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

// Начало дня day (YYYY-MM-DD) в поясе tz — как момент UTC.
export function startOfDay(day: string, tz = CONFIG.businessTz): Date {
  const [y, m, d] = day.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d));
  const first = new Date(guess.getTime() - tzOffsetMinutes(guess, tz) * 60000);
  // Второй проход — на случай перехода на летнее время в этот день.
  return new Date(guess.getTime() - tzOffsetMinutes(first, tz) * 60000);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Полуинтервал [from, to) дня или нескольких дней подряд в поясе бизнеса.
export function dayRange(day: string, days = 1, tz = CONFIG.businessTz) {
  return { from: startOfDay(day, tz), to: startOfDay(addDays(day, days), tz) };
}
