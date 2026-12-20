import type { BudgetExpense, Goal, Habit, ProjectionResult, VelocitySummary } from './types';

const MAX_SIMULATION_DAYS = 3650; // 10-year safety cap

export function toDateKey(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDay(date: Date | string | number): Date {
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function computeBudgetNet(income: number, expenses: BudgetExpense[]) {
  const cleanIncome = Math.max(0, Number(income) || 0);
  const totalExpenses = (expenses || []).reduce((sum, item) => {
    return sum + Math.max(0, Number(item.amount) || 0);
  }, 0);
  const net = Math.round((cleanIncome - totalExpenses) * 100) / 100;
  return {
    income: cleanIncome,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    net,
    isPositive: net > 0
  };
}

export function isHabitScheduledOnDate(habit: Habit, date: Date): boolean {
  if (!habit.active || habit.amount <= 0) return false;
  const d = startOfLocalDay(date);

  if (habit.scheduleType === 'monthly') {
    const targetDay = Math.max(1, Math.min(31, Math.floor(habit.dayOfMonth ?? 1)));
    const clamped = Math.min(targetDay, daysInMonth(d.getFullYear(), d.getMonth()));
    return d.getDate() === clamped;
  }

  return habit.weekdays.includes(d.getDay());
}

export function getScheduledHabitsForDate(habits: Habit[], date: Date): Habit[] {
  return habits.filter((h) => isHabitScheduledOnDate(h, date));
}

export function computeVelocitySummary(habits: Habit[]): VelocitySummary {
  const active = habits.filter((h) => h.active && h.amount > 0);
  let weeklyTotal = 0;
  let monthlyTotal = 0;
  const weekdaySet = new Set<number>();

  for (const h of active) {
    if (h.scheduleType === 'monthly') {
      monthlyTotal += h.amount;
      weeklyTotal += h.amount / 4.345;
    } else {
      const uniqueDays = [...new Set(h.weekdays)];
      uniqueDays.forEach((d) => weekdaySet.add(d));
      weeklyTotal += h.amount * uniqueDays.length;
      monthlyTotal += h.amount * uniqueDays.length * 4.345;
    }
  }

  return {
    activeCount: active.length,
    weeklyTotal: Math.round(weeklyTotal),
    monthlyTotal: Math.round(monthlyTotal),
    savingWeekdaysCount: weekdaySet.size
  };
}

export interface ProjectGoalOptions {
  today?: Date;
  startDate?: Date;
  loggedHabitIdsToday?: Set<string> | string[];
  initialCarry?: number;
}

export function projectGoal(
  remainingAmount: number,
  habits: Habit[],
  options: ProjectGoalOptions = {}
): ProjectionResult {
  const remaining = Math.max(0, Number(remainingAmount) || 0);
  const today = startOfLocalDay(options.today ?? new Date());
  const todayKey = toDateKey(today);
  const startDate = startOfLocalDay(options.startDate ?? today);
  const loggedSet = options.loggedHabitIdsToday instanceof Set
    ? options.loggedHabitIdsToday
    : new Set(options.loggedHabitIdsToday ?? []);
  const initialCarry = Math.max(0, Number(options.initialCarry) || 0);

  if (remaining <= 0) {
    return {
      status: 'funded',
      targetDate: startDate,
      targetDateKey: toDateKey(startDate),
      savingDaysLeft: 0,
      calendarDaysLeft: 0,
      weeksLeft: 0,
      carryOver: initialCarry
    };
  }

  const activeHabits = habits.filter(
    (h) => h.active && h.amount > 0 && (h.scheduleType === 'monthly' || h.weekdays.length > 0)
  );

  if (activeHabits.length === 0) {
    return {
      status: 'no_habits',
      targetDate: null,
      targetDateKey: null,
      savingDaysLeft: null,
      calendarDaysLeft: null,
      weeksLeft: null,
      carryOver: 0
    };
  }

  let accumulated = initialCarry;
  if (accumulated >= remaining) {
    return {
      status: 'projected',
      targetDate: startDate,
      targetDateKey: toDateKey(startDate),
      savingDaysLeft: 0,
      calendarDaysLeft: Math.max(0, Math.round((startDate.getTime() - today.getTime()) / 86_400_000)),
      weeksLeft: 0,
      carryOver: Math.round((accumulated - remaining) * 100) / 100
    };
  }

  const cursor = new Date(startDate.getTime());
  let savingDays = 0;

  for (let step = 0; step < MAX_SIMULATION_DAYS; step++) {
    const cursorKey = toDateKey(cursor);
    const isToday = cursorKey === todayKey;
    let dayTotal = 0;

    for (const habit of activeHabits) {
      if (isToday && loggedSet.has(habit.id)) continue;
      if (isHabitScheduledOnDate(habit, cursor)) {
        dayTotal += habit.amount;
      }
    }

    if (dayTotal > 0) {
      savingDays += 1;
      accumulated += dayTotal;
      if (accumulated >= remaining) {
        const targetDate = new Date(cursor.getTime());
        const calendarDaysLeft = Math.max(0, Math.round((targetDate.getTime() - today.getTime()) / 86_400_000));
        return {
          status: 'projected',
          targetDate,
          targetDateKey: toDateKey(targetDate),
          savingDaysLeft: savingDays,
          calendarDaysLeft,
          weeksLeft: Math.max(1, Math.ceil(calendarDaysLeft / 7)),
          carryOver: Math.round((accumulated - remaining) * 100) / 100
        };
      }
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    status: 'unreachable',
    targetDate: null,
    targetDateKey: null,
    savingDaysLeft: null,
    calendarDaysLeft: null,
    weeksLeft: null,
    carryOver: 0
  };
}

export function projectQueue(
  goals: Goal[],
  habits: Habit[],
  loggedHabitIdsToday: Set<string> | string[],
  todayInput?: Date
): Record<string, ProjectionResult> {
  const today = startOfLocalDay(todayInput ?? new Date());
  const results: Record<string, ProjectionResult> = {};
  const ordered: Goal[] = [];

  const primary = goals.find((g) => g.status === 'active' || g.status === 'funded');
  if (primary) ordered.push(primary);
  for (const g of goals) {
    if (g.status === 'queued') ordered.push(g);
  }

  let cursorDate = today;
  let carry = 0;
  const usedToday = loggedHabitIdsToday instanceof Set
    ? new Set(loggedHabitIdsToday)
    : new Set(loggedHabitIdsToday);

  for (const goal of ordered) {
    const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
    const proj = projectGoal(remaining, habits, {
      today,
      startDate: cursorDate,
      loggedHabitIdsToday: usedToday,
      initialCarry: carry
    });

    results[goal.id] = proj;

    if (proj.status === 'projected' && proj.targetDate) {
      carry = proj.carryOver;
      const nextStart = new Date(proj.targetDate.getTime());
      nextStart.setDate(nextStart.getDate() + 1);
      cursorDate = nextStart;
    } else if (proj.status === 'funded') {
      carry = proj.carryOver;
    } else {
      carry = 0;
    }
  }

  return results;
}
