import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, it } from 'vitest';
import SessionsHistory from './SessionsHistory.svelte';
import { sessionReviewWeek } from './sessionsReviewFixture';

afterEach(cleanup);

it('keeps unavailable history separate from observed zero', () => {
  render(SessionsHistory);
  expect(screen.getByText('Completed work history is unavailable from Grace.')).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Daily time in session' })).toBeNull();
});

it('inspects Wednesday without selecting it; activation replaces Friday rounds', async () => {
  render(SessionsHistory, { week: sessionReviewWeek });
  const fri = screen.getByRole('button', { name: /^Fri, Dec 4, 74 minutes/, pressed: true });
  const tue = screen.getByRole('button', { name: /^Tue, Dec 1, 32 minutes/ });
  const wed = screen.getByRole('button', { name: /^Wed, Dec 2, 80 minutes/ });
  expect(screen.getByText('4 days')).toBeTruthy();
  expect(tue.querySelector('.fillbar')).toHaveProperty('style.height', '40%');
  expect(wed.querySelector('.fillbar')).toHaveProperty('style.height', '100%');
  await fireEvent.focus(wed);
  expect(within(screen.getByRole('tooltip')).getByText('80 min')).toBeTruthy();
  expect(fri.getAttribute('aria-pressed')).toBe('true');
  await fireEvent.keyDown(wed, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  await fireEvent.click(wed);
  expect(wed.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('1:30 – 1:55 PM')).toBeTruthy();
  expect(screen.queryByText('10:00 – 10:25 AM')).toBeNull();
});

it('counts completed-work days across Monday, but stops at a break-only day', () => {
  const exemplar = sessionReviewWeek.days[1];
  render(SessionsHistory, { week: { today: '2026-11-30', days: [
    { date: '2026-11-27', minutes: [0, 5, 0, 0], rounds: [] },
    ...['28', '29', '30'].map(date => ({
      ...exemplar, date: `2026-11-${date}`, rounds: [{ ...exemplar.rounds[0], id: date }],
    })),
  ] } });
  expect(screen.getByText('3 days')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Tue.*upcoming/ })).toHaveProperty('disabled', true);
});

it('does not present missing observed days as zeros', () => {
  render(SessionsHistory, { week: { ...sessionReviewWeek, days: sessionReviewWeek.days.filter(day => day.date !== '2026-12-02') } });
  expect(screen.getByText('Completed work history is unavailable from Grace.')).toBeTruthy();
});
