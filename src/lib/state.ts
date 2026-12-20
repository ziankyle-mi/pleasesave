import { computeBudgetNet, toDateKey } from './projection';
import { MAX_LOGS } from './security';
import type { AppState, DepositAllocation, DepositLog, Goal, Habit, HabitBudget, ScheduleType } from './types';

function createId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createInitialState(): AppState {
  return {
    version: 1,
    currency: '₱',
    goals: [],
    habits: [],
    logs: []
  };
}

function cloneState(state: AppState): AppState {
  // JSON round-trip safely unwraps Svelte 5 $state Proxy objects (structuredClone throws DataCloneError on Proxies)
  return JSON.parse(JSON.stringify(state)) as AppState;
}

export function getPrimaryGoal(state: AppState): Goal | null {
  return state.goals.find((g) => g.status === 'active' || g.status === 'funded') ?? null;
}

export function getLoggedHabitIdsForDate(state: AppState, date: Date = new Date()): Set<string> {
  const key = toDateKey(date);
  const set = new Set<string>();
  for (const log of state.logs) {
    if (log.dateKey === key && log.habitId) {
      set.add(log.habitId);
    }
  }
  return set;
}

function normalizeActiveGoal(state: AppState): AppState {
  const primary = getPrimaryGoal(state);
  if (!primary) {
    const nextQueued = state.goals.find((g) => g.status === 'queued');
    if (nextQueued) {
      nextQueued.status = nextQueued.savedAmount >= nextQueued.targetAmount ? 'funded' : 'active';
      if (nextQueued.status === 'funded' && !nextQueued.fundedAt) {
        nextQueued.fundedAt = new Date().toISOString();
      }
    }
  }
  return state;
}

export interface AddGoalInput {
  id?: string;
  title: string;
  targetAmount: number;
  startingBalance?: number;
  imageId?: string | null;
}

export function addGoal(state: AppState, input: AddGoalInput): { state: AppState; goal: Goal } {
  const next = cloneState(state);
  const targetAmount = Math.max(1, Math.round(input.targetAmount * 100) / 100);
  const startingBalance = Math.max(0, Math.round((input.startingBalance ?? 0) * 100) / 100);
  const hasPrimary = Boolean(getPrimaryGoal(next));

  let status: Goal['status'] = hasPrimary ? 'queued' : 'active';
  let fundedAt: string | null = null;
  if (status === 'active' && startingBalance >= targetAmount) {
    status = 'funded';
    fundedAt = new Date().toISOString();
  }

  const goal: Goal = {
    id: input.id ?? createId('g'),
    title: input.title.trim() || 'Untitled goal',
    targetAmount,
    savedAmount: startingBalance,
    startingBalance,
    imageId: input.imageId ?? null,
    status,
    createdAt: new Date().toISOString(),
    fundedAt,
    boughtAt: null
  };

  next.goals.push(goal);
  return { state: normalizeActiveGoal(next), goal };
}

export interface UpdateGoalPatch {
  title?: string;
  targetAmount?: number;
  startingBalance?: number;
  imageId?: string | null;
}

export function updateGoal(state: AppState, goalId: string, patch: UpdateGoalPatch): { state: AppState; goal: Goal | null } {
  const next = cloneState(state);
  const goal = next.goals.find((g) => g.id === goalId);
  if (!goal) return { state: next, goal: null };

  if (patch.title !== undefined) {
    goal.title = patch.title.trim() || goal.title;
  }
  if (patch.targetAmount !== undefined) {
    goal.targetAmount = Math.max(1, Math.round(patch.targetAmount * 100) / 100);
  }
  if (patch.startingBalance !== undefined) {
    const newStart = Math.max(0, Math.round(patch.startingBalance * 100) / 100);
    const diff = newStart - goal.startingBalance;
    goal.startingBalance = newStart;
    goal.savedAmount = Math.max(0, Math.round((goal.savedAmount + diff) * 100) / 100);
  }
  if (patch.imageId !== undefined) {
    goal.imageId = patch.imageId;
  }

  if (goal.status === 'active' && goal.savedAmount >= goal.targetAmount) {
    goal.status = 'funded';
    goal.fundedAt = goal.fundedAt ?? new Date().toISOString();
  } else if (goal.status === 'funded' && goal.savedAmount < goal.targetAmount) {
    goal.status = 'active';
    goal.fundedAt = null;
  }

  return { state: normalizeActiveGoal(next), goal };
}

export function deleteGoal(state: AppState, goalId: string): { state: AppState; removed: Goal | null } {
  const next = cloneState(state);
  const removed = next.goals.find((g) => g.id === goalId) ?? null;
  next.goals = next.goals.filter((g) => g.id !== goalId);
  return { state: normalizeActiveGoal(next), removed };
}

export function setActiveGoal(state: AppState, goalId: string): { state: AppState } {
  const next = cloneState(state);
  const target = next.goals.find((g) => g.id === goalId);
  if (!target || target.status === 'bought') return { state: next };

  for (const g of next.goals) {
    if (g.id !== goalId && (g.status === 'active' || g.status === 'funded')) {
      g.status = 'queued';
    }
  }

  target.status = target.savedAmount >= target.targetAmount ? 'funded' : 'active';
  if (target.status === 'funded' && !target.fundedAt) {
    target.fundedAt = new Date().toISOString();
  }
  return { state: next };
}

export function markGoalBought(state: AppState, goalId: string): { state: AppState } {
  const next = cloneState(state);
  const target = next.goals.find((g) => g.id === goalId);
  if (!target) return { state: next };

  target.status = 'bought';
  target.boughtAt = new Date().toISOString();
  return { state: normalizeActiveGoal(next) };
}

export interface AddHabitInput {
  id?: string;
  name: string;
  amount: number;
  scheduleType: ScheduleType;
  weekdays?: number[];
  dayOfMonth?: number | null;
  active?: boolean;
  budget?: HabitBudget;
}

export function addHabit(state: AppState, input: AddHabitInput): { state: AppState; habit: Habit } {
  const next = cloneState(state);
  const scheduleType: ScheduleType = input.scheduleType === 'monthly' ? 'monthly' : 'weekdays';
  const weekdays = scheduleType === 'weekdays'
    ? [...new Set(input.weekdays ?? [1, 2, 3, 4, 5])].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b)
    : [];
  const dayOfMonth = scheduleType === 'monthly'
    ? Math.max(1, Math.min(31, Math.floor(input.dayOfMonth ?? 15)))
    : null;

  let budget: HabitBudget = { enabled: false, income: 0, expenses: [] };
  let amount = Math.max(1, Math.round(input.amount * 100) / 100);

  if (input.budget?.enabled) {
    const expenses = input.budget.expenses
      .map((e) => ({
        label: e.label.trim() || 'Expense',
        amount: Math.max(0, Math.round(e.amount * 100) / 100)
      }))
      .filter((e) => e.amount > 0 || e.label.length > 0);
    const calc = computeBudgetNet(input.budget.income, expenses);
    budget = { enabled: true, income: calc.income, expenses };
    if (calc.net > 0) amount = calc.net;
  }

  const habit: Habit = {
    id: input.id ?? createId('h'),
    name: input.name.trim() || 'Saving habit',
    amount,
    scheduleType,
    weekdays,
    dayOfMonth,
    active: input.active !== false,
    budget
  };

  next.habits.push(habit);
  return { state: next, habit };
}

export function updateHabit(state: AppState, habitId: string, patch: Partial<AddHabitInput>): { state: AppState; habit: Habit | null } {
  const next = cloneState(state);
  const idx = next.habits.findIndex((h) => h.id === habitId);
  if (idx === -1) return { state: next, habit: null };

  const merged: AddHabitInput = {
    ...next.habits[idx],
    ...patch,
    id: habitId
  };
  const { habit } = addHabit({ ...next, habits: [] }, merged);
  next.habits[idx] = habit;
  return { state: next, habit };
}

export function deleteHabit(state: AppState, habitId: string): { state: AppState } {
  const next = cloneState(state);
  next.habits = next.habits.filter((h) => h.id !== habitId);
  return { state: next };
}

export function toggleHabitActive(state: AppState, habitId: string): { state: AppState } {
  const next = cloneState(state);
  const habit = next.habits.find((h) => h.id === habitId);
  if (habit) habit.active = !habit.active;
  return { state: next };
}

export interface LogDepositInput {
  amount: number;
  habitId: string | null;
  label: string;
  now?: Date;
}

export interface LogDepositResult {
  state: AppState;
  log: DepositLog | null;
  newlyFunded: boolean;
  rolledOver: DepositAllocation[];
  touchedGoalIds: string[];
}

export function logDeposit(state: AppState, input: LogDepositInput): LogDepositResult {
  const next = cloneState(state);
  const depositAmount = Math.round(input.amount * 100) / 100;
  if (depositAmount <= 0) {
    return { state: next, log: null, newlyFunded: false, rolledOver: [], touchedGoalIds: [] };
  }

  const now = input.now ?? new Date();
  const primary = getPrimaryGoal(next);
  if (!primary) {
    return { state: next, log: null, newlyFunded: false, rolledOver: [], touchedGoalIds: [] };
  }

  const wasActive = primary.status === 'active';
  const allocations: DepositAllocation[] = [];
  const rolledOver: DepositAllocation[] = [];
  let remainingToAllocate = depositAmount;

  if (primary.status === 'active') {
    const needed = Math.max(0, Math.round((primary.targetAmount - primary.savedAmount) * 100) / 100);
    if (needed > 0) {
      const applied = Math.min(remainingToAllocate, needed);
      primary.savedAmount = Math.round((primary.savedAmount + applied) * 100) / 100;
      remainingToAllocate = Math.round((remainingToAllocate - applied) * 100) / 100;
      allocations.push({ goalId: primary.id, goalTitle: primary.title, amount: applied });
    }
    if (primary.savedAmount >= primary.targetAmount) {
      primary.status = 'funded';
      primary.fundedAt = now.toISOString();
    }
  }

  if (remainingToAllocate > 0) {
    const queuedGoals = next.goals.filter((g) => g.status === 'queued');
    for (const qGoal of queuedGoals) {
      if (remainingToAllocate <= 0) break;
      const needed = Math.max(0, Math.round((qGoal.targetAmount - qGoal.savedAmount) * 100) / 100);
      if (needed <= 0) continue;
      const applied = Math.min(remainingToAllocate, needed);
      qGoal.savedAmount = Math.round((qGoal.savedAmount + applied) * 100) / 100;
      remainingToAllocate = Math.round((remainingToAllocate - applied) * 100) / 100;
      const alloc: DepositAllocation = { goalId: qGoal.id, goalTitle: qGoal.title, amount: applied };
      allocations.push(alloc);
      rolledOver.push(alloc);
    }
  }

  if (remainingToAllocate > 0) {
    primary.savedAmount = Math.round((primary.savedAmount + remainingToAllocate) * 100) / 100;
    const existing = allocations.find((a) => a.goalId === primary.id);
    if (existing) {
      existing.amount = Math.round((existing.amount + remainingToAllocate) * 100) / 100;
    } else {
      allocations.push({ goalId: primary.id, goalTitle: primary.title, amount: remainingToAllocate });
    }
  }

  const log: DepositLog = {
    id: createId('tx'),
    timestamp: now.toISOString(),
    dateKey: toDateKey(now),
    habitId: input.habitId,
    label: input.label.trim() || 'Extra deposit',
    totalAmount: depositAmount,
    allocations
  };

  next.logs.unshift(log);
  if (next.logs.length > MAX_LOGS) {
    next.logs.length = MAX_LOGS;
  }

  return {
    state: next,
    log,
    newlyFunded: wasActive && primary.status === 'funded',
    rolledOver,
    touchedGoalIds: allocations.map((a) => a.goalId)
  };
}

export function logWithdrawal(
  state: AppState,
  input: { amount: number; label: string; now?: Date }
): { state: AppState; log: DepositLog | null; appliedAmount: number } {
  const next = cloneState(state);
  const requested = Math.round(input.amount * 100) / 100;
  if (requested <= 0) {
    return { state: next, log: null, appliedAmount: 0 };
  }

  const primary = getPrimaryGoal(next);
  if (!primary || primary.savedAmount <= 0) {
    return { state: next, log: null, appliedAmount: 0 };
  }

  const applied = Math.min(requested, primary.savedAmount);
  primary.savedAmount = Math.max(0, Math.round((primary.savedAmount - applied) * 100) / 100);
  if (primary.status === 'funded' && primary.savedAmount < primary.targetAmount) {
    primary.status = 'active';
    primary.fundedAt = null;
  }

  const now = input.now ?? new Date();
  const log: DepositLog = {
    id: createId('tx'),
    timestamp: now.toISOString(),
    dateKey: toDateKey(now),
    habitId: null,
    label: input.label.trim() || 'Taken out',
    totalAmount: applied,
    kind: 'withdrawal',
    allocations: [{ goalId: primary.id, goalTitle: primary.title, amount: applied }]
  };

  next.logs.unshift(log);
  if (next.logs.length > MAX_LOGS) {
    next.logs.length = MAX_LOGS;
  }

  return { state: next, log, appliedAmount: applied };
}

export function undoLog(state: AppState, txId: string): { state: AppState; undone: DepositLog | null; touchedGoalIds: string[] } {
  const next = cloneState(state);
  const idx = next.logs.findIndex((l) => l.id === txId);
  if (idx === -1) return { state: next, undone: null, touchedGoalIds: [] };

  const [log] = next.logs.splice(idx, 1);
  const touchedGoalIds: string[] = [];
  const isWithdrawal = log.kind === 'withdrawal';

  for (const alloc of log.allocations) {
    const goal = next.goals.find((g) => g.id === alloc.goalId);
    if (!goal) continue;
    touchedGoalIds.push(goal.id);
    if (isWithdrawal) {
      goal.savedAmount = Math.round((goal.savedAmount + alloc.amount) * 100) / 100;
      if (goal.status === 'active' && goal.savedAmount >= goal.targetAmount) {
        goal.status = 'funded';
        goal.fundedAt = goal.fundedAt ?? new Date().toISOString();
      }
    } else {
      goal.savedAmount = Math.max(0, Math.round((goal.savedAmount - alloc.amount) * 100) / 100);
      if (goal.status === 'funded' && goal.savedAmount < goal.targetAmount) {
        goal.status = 'active';
        goal.fundedAt = null;
      }
    }
  }

  return { state: normalizeActiveGoal(next), undone: log, touchedGoalIds };
}
