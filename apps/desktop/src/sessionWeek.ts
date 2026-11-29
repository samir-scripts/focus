type Minutes = readonly [number, number, number, number];
type Round = { id: string; range: string; minutes: number };
type Day = { date: string; minutes: Minutes; rounds: readonly Round[] };
export type SessionWeek = {
  today: string;
  // Contiguous, fully observed local dates, potentially starting before this week.
  days: readonly Day[];
};

function offset(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function sessionWeekView(week: SessionWeek) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week.today) || !Number.isFinite(Date.parse(week.today))) return;
  const index = (new Date(week.today).getUTCDay() + 6) % 7;
  const monday = offset(week.today, -index);
  const days = new Map<string, Day>();
  const ids = new Set<string>();
  let expected = week.days[0]?.date;
  if (!expected || !/^\d{4}-\d{2}-\d{2}$/.test(expected) || !Number.isFinite(Date.parse(expected)) || expected > monday) return;
  for (const day of week.days) {
    if (day.date !== expected || day.date > week.today || day.minutes.length !== 4 ||
        day.minutes.some(value => !Number.isSafeInteger(value) || value < 0) || !Number.isSafeInteger(total(day.minutes))) return;
    for (const round of day.rounds) {
      if (!round.id || ids.has(round.id) || !Number.isSafeInteger(round.minutes) || round.minutes <= 0) return;
      ids.add(round.id);
    }
    days.set(day.date, day);
    expected = offset(expected, 1);
  }
  if (!days.has(week.today)) return;
  let cursor = days.get(week.today)?.rounds.length ? week.today : offset(week.today, -1);
  let streak = 0;
  while (days.get(cursor)?.rounds.length) {
    streak++;
    cursor = offset(cursor, -1);
  }
  const columns = Array.from({ length: 7 }, (_, i) => {
    const date = offset(monday, i);
    const day = days.get(date);
    return { date, day, total: day ? total(day.minutes) : null };
  });
  return { columns, index, streak: days.has(cursor) ? streak : null, maximum: Math.max(0, ...columns.map(day => day.total ?? 0)) };
}

function total(minutes: Minutes) {
  return minutes[0] + minutes[1] + minutes[2] + minutes[3];
}
