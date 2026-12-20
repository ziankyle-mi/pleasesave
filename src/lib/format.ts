import type { Habit, ProjectionResult } from './types';
import { toDateKey } from './projection';

export function formatMoney(amount: number, currency = '₱'): string {
  const num = Number(amount) || 0;
  const hasCents = Math.abs(num % 1) > 0.001;
  return (
    currency +
    num.toLocaleString('en-PH', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0
    })
  );
}

export function formatTargetDate(proj: ProjectionResult | undefined): string {
  if (!proj) return '—';
  if (proj.status === 'funded') return 'Goal reached';
  if (proj.status === 'no_habits') return 'Add a habit below';
  if (proj.status === 'unreachable' || !proj.targetDate) return 'Over 10 years away';
  if (proj.calendarDaysLeft === 0) return 'Today';
  if (proj.calendarDaysLeft === 1) return 'Tomorrow';
  return proj.targetDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (toDateKey(d) === toDateKey(new Date())) return 'Today';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatScheduleLabel(habit: Habit): string {
  if (habit.scheduleType === 'monthly') {
    const d = habit.dayOfMonth ?? 1;
    const suffix = d % 10 === 1 && d !== 11 ? 'st'
      : d % 10 === 2 && d !== 12 ? 'nd'
      : d % 10 === 3 && d !== 13 ? 'rd' : 'th';
    return `Monthly on the ${d}${suffix}`;
  }

  const days = [...new Set(habit.weekdays)].sort((a, b) => a - b);
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && days.join(',') === '1,2,3,4,5') return 'Mon–Fri';
  if (days.length === 2 && days.join(',') === '0,6') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days.map((d) => names[d]).join(', ') || 'No days';
}
