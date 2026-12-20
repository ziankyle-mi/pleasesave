export type GoalStatus = 'active' | 'queued' | 'funded' | 'bought';

export type ScheduleType = 'weekdays' | 'monthly';

export interface BudgetExpense {
  label: string;
  amount: number;
}

export interface HabitBudget {
  enabled: boolean;
  income: number;
  expenses: BudgetExpense[];
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  startingBalance: number;
  imageId: string | null;
  status: GoalStatus;
  createdAt: string;
  fundedAt: string | null;
  boughtAt: string | null;
}

export interface Habit {
  id: string;
  name: string;
  amount: number;
  scheduleType: ScheduleType;
  weekdays: number[];
  dayOfMonth: number | null;
  active: boolean;
  budget: HabitBudget;
}

export interface DepositAllocation {
  goalId: string;
  goalTitle: string;
  amount: number;
}

export interface DepositLog {
  id: string;
  timestamp: string;
  dateKey: string;
  habitId: string | null;
  label: string;
  totalAmount: number;
  kind?: 'deposit' | 'withdrawal';
  allocations: DepositAllocation[];
}

export interface AppState {
  version: 1;
  currency: string;
  goals: Goal[];
  habits: Habit[];
  logs: DepositLog[];
}

export interface ProjectionResult {
  status: 'funded' | 'projected' | 'no_habits' | 'unreachable';
  targetDate: Date | null;
  targetDateKey: string | null;
  savingDaysLeft: number | null;
  calendarDaysLeft: number | null;
  weeksLeft: number | null;
  carryOver: number;
}

export interface VelocitySummary {
  activeCount: number;
  weeklyTotal: number;
  monthlyTotal: number;
  savingWeekdaysCount: number;
}
