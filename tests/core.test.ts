import { describe, expect, it } from 'vitest';
import {
  computeBudgetNet,
  projectGoal,
  projectQueue
} from '../src/lib/projection';
import {
  formatErrorMessage,
  GoalInputSchema,
  HabitInputSchema,
  isSafeImageDataUrl,
  isSafeImageId,
  MAX_LOGS,
  PersistedStateSchema,
  validateImageMagicBytes
} from '../src/lib/security';
import {
  addGoal,
  createInitialState,
  deleteGoal,
  logDeposit,
  logWithdrawal,
  markGoalBought,
  undoLog,
  updateGoal
} from '../src/lib/state';
import type { Habit } from '../src/lib/types';

describe('Projection & Budget Engine', () => {
  it('computes realistic net savings from ₱200 baon minus ₱150 expenses', () => {
    const res = computeBudgetNet(200, [
      { label: 'Transpo', amount: 80 },
      { label: 'Lunch', amount: 70 }
    ]);
    expect(res.income).toBe(200);
    expect(res.totalExpenses).toBe(150);
    expect(res.net).toBe(50);
    expect(res.isPositive).toBe(true);
  });

  it('simulates Mon–Fri school days accurately and skips weekends', () => {
    const monday = new Date(2026, 0, 5);
    const baonHabit: Habit = {
      id: 'h_baon',
      name: 'School Baon',
      amount: 50,
      scheduleType: 'weekdays',
      weekdays: [1, 2, 3, 4, 5],
      dayOfMonth: null,
      active: true,
      budget: { enabled: false, income: 0, expenses: [] }
    };

    const fiveDays = projectGoal(250, [baonHabit], { today: monday });
    expect(fiveDays.targetDateKey).toBe('2026-01-09');
    expect(fiveDays.savingDaysLeft).toBe(5);

    const sixDays = projectGoal(300, [baonHabit], { today: monday });
    expect(sixDays.targetDateKey).toBe('2026-01-12');
    expect(sixDays.savingDaysLeft).toBe(6);

    const fullGpu = projectGoal(7000, [baonHabit], { today: monday });
    expect(fullGpu.savingDaysLeft).toBe(140);
    expect(fullGpu.targetDateKey).toBe('2026-07-17');
  });

  it('keeps ETA steady when today’s scheduled habit is already logged', () => {
    const monday = new Date(2026, 0, 5);
    const baonHabit: Habit = {
      id: 'h_baon',
      name: 'School Baon',
      amount: 50,
      scheduleType: 'weekdays',
      weekdays: [1, 2, 3, 4, 5],
      dayOfMonth: null,
      active: true,
      budget: { enabled: false, income: 0, expenses: [] }
    };

    const before = projectGoal(250, [baonHabit], { today: monday });
    const after = projectGoal(200, [baonHabit], {
      today: monday,
      loggedHabitIdsToday: ['h_baon']
    });

    expect(before.targetDateKey).toBe('2026-01-09');
    expect(after.targetDateKey).toBe('2026-01-09');
    expect(after.savingDaysLeft).toBe(4);
  });

  it('combines Mon–Fri baon, Saturday sideline, and clamped monthly 31st', () => {
    const start = new Date(2026, 1, 23);
    const habits: Habit[] = [
      { id: 'h1', name: 'Baon', amount: 50, scheduleType: 'weekdays', weekdays: [1, 2, 3, 4, 5], dayOfMonth: null, active: true, budget: { enabled: false, income: 0, expenses: [] } },
      { id: 'h2', name: 'Sideline', amount: 200, scheduleType: 'weekdays', weekdays: [6], dayOfMonth: null, active: true, budget: { enabled: false, income: 0, expenses: [] } },
      { id: 'h3', name: 'Monthly', amount: 300, scheduleType: 'monthly', weekdays: [], dayOfMonth: 31, active: true, budget: { enabled: false, income: 0, expenses: [] } }
    ];

    const proj = projectGoal(750, habits, { today: start });
    expect(proj.targetDateKey).toBe('2026-02-28');
    expect(proj.savingDaysLeft).toBe(6);
  });

  it('projects sequential wishlist queue accurately', () => {
    const monday = new Date(2026, 0, 5);
    const habit: Habit = {
      id: 'h1',
      name: 'Baon',
      amount: 50,
      scheduleType: 'weekdays',
      weekdays: [1, 2, 3, 4, 5],
      dayOfMonth: null,
      active: true,
      budget: { enabled: false, income: 0, expenses: [] }
    };

    let s = createInitialState();
    s = addGoal(s, { id: 'g1', title: 'GPU', targetAmount: 250 }).state;
    s = addGoal(s, { id: 'g2', title: 'Keyboard', targetAmount: 250 }).state;

    const queue = projectQueue(s.goals, [habit], [], monday);
    expect(queue.g1.targetDateKey).toBe('2026-01-09');
    expect(queue.g2.targetDateKey).toBe('2026-01-16');
  });
});

describe('State Rollover & Undo Integrity', () => {
  it('auto-rolls excess cash to next queued goal and reverses completely on Undo', () => {
    let s = createInitialState();
    s = addGoal(s, { id: 'g_gpu', title: 'RTX GPU', targetAmount: 7000, startingBalance: 6970 }).state;
    s = addGoal(s, { id: 'g_kb', title: 'Keyboard', targetAmount: 2400, startingBalance: 0 }).state;

    const res = logDeposit(s, {
      amount: 100,
      habitId: null,
      label: 'Birthday cash',
      now: new Date(2026, 0, 5)
    });

    expect(res.newlyFunded).toBe(true);
    expect(res.rolledOver).toEqual([{ goalId: 'g_kb', goalTitle: 'Keyboard', amount: 70 }]);
    expect(res.state.goals.find((g) => g.id === 'g_gpu')?.status).toBe('funded');
    expect(res.state.goals.find((g) => g.id === 'g_kb')?.savedAmount).toBe(70);

    const undone = undoLog(res.state, res.log!.id);
    expect(undone.state.goals.find((g) => g.id === 'g_gpu')?.status).toBe('active');
    expect(undone.state.goals.find((g) => g.id === 'g_gpu')?.savedAmount).toBe(6970);
    expect(undone.state.goals.find((g) => g.id === 'g_kb')?.savedAmount).toBe(0);
  });

  it('archives bought goal and activates next queued item', () => {
    let s = createInitialState();
    s = addGoal(s, { id: 'g1', title: 'GPU', targetAmount: 100, startingBalance: 100 }).state;
    s = addGoal(s, { id: 'g2', title: 'Mouse', targetAmount: 500, startingBalance: 50 }).state;

    const bought = markGoalBought(s, 'g1').state;
    expect(bought.goals[0].status).toBe('bought');
    expect(bought.goals[1].status).toBe('active');
  });

  it('promotes goal status when target price changes and promotes next goal on delete', () => {
    let s = createInitialState();
    s = addGoal(s, { id: 'g1', title: 'GPU', targetAmount: 1000, startingBalance: 500 }).state;
    s = addGoal(s, { id: 'g2', title: 'Mouse', targetAmount: 500, startingBalance: 0 }).state;

    const funded = updateGoal(s, 'g1', { targetAmount: 400 }).state;
    expect(funded.goals[0].status).toBe('funded');

    const afterDelete = deleteGoal(funded, 'g1').state;
    expect(afterDelete.goals).toHaveLength(1);
    expect(afterDelete.goals[0].id).toBe('g2');
    expect(afterDelete.goals[0].status).toBe('active');
  });

  it('caps deposit history at MAX_LOGS so persisted state always remains schema-valid', () => {
    let s = createInitialState();
    s = addGoal(s, { id: 'g1', title: 'Big Goal', targetAmount: 1_000_000 }).state;
    s.logs = Array.from({ length: MAX_LOGS }, (_, i) => ({
      id: `tx_${i}`,
      timestamp: '2026-01-01T00:00:00.000Z',
      dateKey: '2026-01-01',
      habitId: null,
      label: 'Seed',
      totalAmount: 10,
      allocations: [{ goalId: 'g1', goalTitle: 'Big Goal', amount: 10 }]
    }));

    const res = logDeposit(s, {
      amount: 50,
      habitId: null,
      label: 'Latest',
      now: new Date(2026, 0, 5)
    });

    expect(res.state.logs).toHaveLength(MAX_LOGS);
    expect(res.state.logs[0].label).toBe('Latest');
    expect(PersistedStateSchema.safeParse(res.state).success).toBe(true);
  });

  it('records withdrawals safely and restores balance completely on Undo', () => {
    let s = createInitialState();
    s = addGoal(s, { id: 'g1', title: 'GPU', targetAmount: 1000, startingBalance: 1000 }).state;
    expect(s.goals[0].status).toBe('funded');

    const w = logWithdrawal(s, { amount: 250, label: 'Emergency load', now: new Date(2026, 0, 6) });
    expect(w.appliedAmount).toBe(250);
    expect(w.state.goals[0].savedAmount).toBe(750);
    expect(w.state.goals[0].status).toBe('active');
    expect(w.log?.kind).toBe('withdrawal');
    expect(PersistedStateSchema.safeParse(w.state).success).toBe(true);

    const restored = undoLog(w.state, w.log!.id);
    expect(restored.state.goals[0].savedAmount).toBe(1000);
    expect(restored.state.goals[0].status).toBe('funded');
  });
});

describe('Bulletproof Local Security Layer', () => {
  it('validates genuine JPEG, PNG, and WebP magic bytes and rejects spoofed files', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
    const spoofedHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>');

    expect(validateImageMagicBytes(jpeg)).toEqual({ valid: true, ext: 'jpg', mime: 'image/jpeg' });
    expect(validateImageMagicBytes(png)).toEqual({ valid: true, ext: 'png', mime: 'image/png' });
    expect(validateImageMagicBytes(webp)).toEqual({ valid: true, ext: 'webp', mime: 'image/webp' });
    expect(validateImageMagicBytes(spoofedHtml).valid).toBe(false);
  });

  it('rejects unknown/injected fields via Zod .strict() schemas', () => {
    const polluted = GoalInputSchema.safeParse({
      title: 'RTX GPU',
      targetAmount: 7000,
      startingBalance: 0,
      injected: true
    });
    expect(polluted.success).toBe(false);

    const emptyDays = HabitInputSchema.safeParse({
      name: 'Baon',
      amount: 50,
      scheduleType: 'weekdays',
      weekdays: [],
      dayOfMonth: null,
      budget: { enabled: false, income: 0, expenses: [] }
    });
    expect(emptyDays.success).toBe(false);
  });

  it('rejects tampered localStorage state and formats Zod errors cleanly', () => {
    const tampered = PersistedStateSchema.safeParse({
      version: 1,
      currency: '₱',
      goals: [{ id: 'g1', title: 'Hack', targetAmount: -500, savedAmount: 0, startingBalance: 0, imageId: null, status: 'active', createdAt: '', fundedAt: null, boughtAt: null }],
      habits: [],
      logs: []
    });
    expect(tampered.success).toBe(false);

    try {
      GoalInputSchema.parse({ title: '', targetAmount: 0, startingBalance: 0 });
    } catch (err) {
      const msg = formatErrorMessage(err);
      expect(msg).toBe('Enter a name for your goal');
      expect(msg.startsWith('[')).toBe(false);
    }
  });

  it('blocks SVG, javascript:, path traversal, and remote URLs in image guards', () => {
    expect(isSafeImageId('img_m9abc1_xy12')).toBe(true);
    expect(isSafeImageId('icon:cpu')).toBe(true);
    expect(isSafeImageId('javascript:alert(1)')).toBe(false);
    expect(isSafeImageId('../../etc/passwd')).toBe(false);
    expect(isSafeImageId('https://evil.example/tracker.png')).toBe(false);
    expect(isSafeImageId('data:image/svg+xml,<svg onload=alert(1)>')).toBe(false);

    expect(isSafeImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(true);
    expect(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeImageDataUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageDataUrl('https://evil.example/x.png')).toBe(false);
  });
});
