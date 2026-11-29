import type { SessionWeek } from './sessionWeek';

// Frozen packet 09 review week, not Grace records.
export const sessionReviewWeek: SessionWeek = {
  today: '2026-12-04',
  days: [
    { date: '2026-11-30', minutes: [0, 0, 0, 0], rounds: [] },
    { date: '2026-12-01', minutes: [25, 5, 0, 2], rounds: [{ id: 'tue', range: '9:00 – 9:25 AM', minutes: 25 }] },
    { date: '2026-12-02', minutes: [50, 5, 15, 10], rounds: [
      { id: 'wed-am', range: '9:00 – 9:25 AM', minutes: 25 }, { id: 'wed-pm', range: '1:30 – 1:55 PM', minutes: 25 },
    ] },
    { date: '2026-12-03', minutes: [45, 5, 0, 4], rounds: [{ id: 'thu', range: '10:00 – 10:45 AM', minutes: 45 }] },
    { date: '2026-12-04', minutes: [50, 5, 15, 4], rounds: [
      { id: 'fri-late', range: '10:00 – 10:25 AM', minutes: 25 }, { id: 'fri-early', range: '9:00 – 9:25 AM', minutes: 25 },
    ] },
  ],
};
