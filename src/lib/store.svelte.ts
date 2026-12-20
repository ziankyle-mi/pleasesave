import { formatMoney } from './format';
import { isGoalIconId } from './icons';
import { computeVelocitySummary, projectQueue } from './projection';
import {
  DepositInputSchema,
  GoalInputSchema,
  HabitInputSchema,
  MAX_GOALS,
  MAX_HABITS
} from './security';
import {
  addGoal as addGoalState,
  addHabit as addHabitState,
  createInitialState,
  deleteGoal as deleteGoalState,
  deleteHabit as deleteHabitState,
  getLoggedHabitIdsForDate,
  getPrimaryGoal,
  logDeposit as logDepositState,
  logWithdrawal as logWithdrawalState,
  markGoalBought as markGoalBoughtState,
  setActiveGoal as setActiveGoalState,
  toggleHabitActive as toggleHabitActiveState,
  undoLog as undoLogState,
  updateGoal as updateGoalState,
  updateHabit as updateHabitState,
  type AddHabitInput
} from './state';
import {
  deleteLocalImage,
  loadLocalImage,
  loadLocalState,
  saveLocalImage,
  saveLocalState
} from './storage';
import type { AppState, Habit } from './types';

export interface ToastState {
  id: number;
  message: string;
  onUndo: (() => void) | null;
  tone: 'default' | 'success';
}

export interface DepositFlash {
  id: number;
  amount: number;
  kind: 'add' | 'undo';
}

class PleaseSaveStore {
  data = $state<AppState>(loadLocalState(createInitialState));
  imageUrls = $state<Record<string, string>>({});
  toast = $state<ToastState | null>(null);
  lastDepositFlash = $state<DepositFlash | null>(null);
  etaPulseKey = $state(0);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  primaryGoal = $derived(getPrimaryGoal(this.data));
  queuedGoals = $derived(this.data.goals.filter((g) => g.status === 'queued'));
  boughtGoals = $derived(this.data.goals.filter((g) => g.status === 'bought'));
  activeGoalCount = $derived(this.data.goals.filter((g) => g.status !== 'bought').length);
  loggedTodayIds = $derived(getLoggedHabitIdsForDate(this.data, new Date()));
  projections = $derived(projectQueue(this.data.goals, this.data.habits, this.loggedTodayIds, new Date()));
  velocity = $derived(computeVelocitySummary(this.data.habits));

  async init(): Promise<void> {
    try {
      localStorage.removeItem('pleasesave_svelte_v1');
      localStorage.removeItem('pleasesave_seeded_v1');
    } catch {
      // ignore
    }
    await this.hydrateLocalImages();
  }

  private async hydrateLocalImages(): Promise<void> {
    const nextMap: Record<string, string> = { ...this.imageUrls };
    let changed = false;
    for (const g of this.data.goals) {
      if (g.imageId && !isGoalIconId(g.imageId) && !nextMap[g.imageId]) {
        const url = await loadLocalImage(g.imageId);
        if (url) {
          nextMap[g.imageId] = url;
          changed = true;
        }
      }
    }
    if (changed) {
      this.imageUrls = nextMap;
    }
  }

  private commit(next: AppState): void {
    this.data = next;
    const saved = saveLocalState(next);
    if (!saved) {
      this.showToast('Browser storage is full. Free up space so changes keep saving');
    }
  }

  showToast(
    message: string,
    onUndo: (() => void) | null = null,
    tone: 'default' | 'success' = 'default'
  ): void {
    this.seq += 1;
    this.toast = { id: this.seq, message, onUndo, tone };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
    }, onUndo ? 6500 : 3200);
  }

  dismissToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast = null;
  }

  private triggerDepositFlash(amount: number, kind: 'add' | 'undo' = 'add'): void {
    this.seq += 1;
    this.lastDepositFlash = { id: this.seq, amount, kind };
    this.etaPulseKey += 1;
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.lastDepositFlash = null;
    }, 1050);
  }

  async saveGoal(params: {
    id?: string;
    title: string;
    targetAmount: number;
    startingBalance: number;
    newPhoto?: { file: File; dataUrl: string } | null;
    selectedIconId?: string | null;
    removePhoto?: boolean;
  }): Promise<void> {
    const validated = GoalInputSchema.parse({
      title: params.title,
      targetAmount: params.targetAmount,
      startingBalance: params.startingBalance
    });

    if (!params.id && this.data.goals.length >= MAX_GOALS) {
      throw new Error(`You can keep up to ${MAX_GOALS} goals at once`);
    }

    let imageId: string | null | undefined = undefined;
    if (params.newPhoto) {
      imageId = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const saved = await saveLocalImage(imageId, params.newPhoto.dataUrl);
      if (!saved) {
        throw new Error('Could not save photo to browser storage');
      }
      this.imageUrls = { ...this.imageUrls, [imageId]: params.newPhoto.dataUrl };
    } else if (isGoalIconId(params.selectedIconId)) {
      imageId = params.selectedIconId;
    } else if (params.removePhoto) {
      imageId = null;
    }

    if (params.id) {
      const prev = this.data.goals.find((g) => g.id === params.id);
      const { state: next, goal } = updateGoalState(this.data, params.id, {
        title: validated.title,
        targetAmount: validated.targetAmount,
        startingBalance: validated.startingBalance,
        ...(imageId !== undefined ? { imageId } : {})
      });
      if (!goal) return;
      if (prev?.imageId && !isGoalIconId(prev.imageId) && imageId !== undefined && prev.imageId !== imageId) {
        const { [prev.imageId]: _drop, ...rest } = this.imageUrls;
        this.imageUrls = rest;
        void deleteLocalImage(prev.imageId);
      }
      this.commit(next);
      this.showToast(`Updated ${validated.title}`, null, 'success');
    } else {
      const { state: next } = addGoalState(this.data, {
        title: validated.title,
        targetAmount: validated.targetAmount,
        startingBalance: validated.startingBalance,
        imageId: imageId ?? null
      });
      this.commit(next);
      this.showToast(`Added ${validated.title}`, null, 'success');
    }
  }

  removeGoal(goalId: string): void {
    const { state: next, removed } = deleteGoalState(this.data, goalId);
    if (!removed) return;
    if (removed.imageId && !isGoalIconId(removed.imageId)) {
      const { [removed.imageId]: _drop, ...rest } = this.imageUrls;
      this.imageUrls = rest;
      void deleteLocalImage(removed.imageId);
    }
    this.commit(next);
    this.showToast(`Removed ${removed.title}`);
  }

  focusGoal(goalId: string): void {
    const target = this.data.goals.find((g) => g.id === goalId);
    const { state: next } = setActiveGoalState(this.data, goalId);
    this.commit(next);
    this.showToast(target ? `Now saving for ${target.title}` : 'Now saving for that goal', null, 'success');
  }

  buyFundedGoal(goalId: string): void {
    const { state: next } = markGoalBoughtState(this.data, goalId);
    this.commit(next);
    this.showToast('Marked as bought', null, 'success');
  }

  saveHabit(
    input: AddHabitInput & { id?: string },
    customToast?: string,
    onUndo?: (() => void) | null
  ): void {
    const validated = HabitInputSchema.parse({
      name: input.name,
      amount: input.amount,
      scheduleType: input.scheduleType,
      weekdays: input.weekdays ?? [],
      dayOfMonth: input.dayOfMonth ?? null,
      budget: input.budget ?? { enabled: false, income: 0, expenses: [] }
    });

    if (!input.id && this.data.habits.length >= MAX_HABITS) {
      throw new Error(`You can keep up to ${MAX_HABITS} habits at once`);
    }

    if (input.id) {
      const { state: next, habit } = updateHabitState(this.data, input.id, validated);
      if (!habit) return;
      this.commit(next);
      this.etaPulseKey += 1;
      this.showToast(customToast ?? `Updated ${habit.name}`, onUndo ?? null, 'success');
    } else {
      const { state: next, habit } = addHabitState(this.data, validated);
      this.commit(next);
      this.etaPulseKey += 1;
      this.showToast(
        customToast ?? `Added ${habit.name} (${formatMoney(habit.amount, this.data.currency)})`,
        onUndo ?? null,
        'success'
      );
    }
  }

  toggleHabit(habitId: string): void {
    const { state: next } = toggleHabitActiveState(this.data, habitId);
    this.commit(next);
  }

  removeHabit(habitId: string): void {
    const { state: next } = deleteHabitState(this.data, habitId);
    this.commit(next);
    this.showToast('Habit removed');
  }

  recordDeposit(amount: number, habitId: string | null, label: string): void {
    const validated = DepositInputSchema.parse({ amount, habitId, label });
    const res = logDepositState(this.data, {
      amount: validated.amount,
      habitId: validated.habitId,
      label: validated.label,
      now: new Date()
    });
    if (!res.log) return;

    this.commit(res.state);
    this.triggerDepositFlash(validated.amount);
    const currency = this.data.currency;
    const undoFn = () => this.undoDeposit(res.log!.id);
    if (res.newlyFunded && res.rolledOver.length > 0) {
      const roll = res.rolledOver[0];
      this.showToast(
        `Goal reached · extra ${formatMoney(roll.amount, currency)} went to ${roll.goalTitle}`,
        undoFn,
        'success'
      );
    } else if (res.newlyFunded) {
      this.showToast(`Goal reached · added ${formatMoney(validated.amount, currency)}`, undoFn, 'success');
    } else {
      this.showToast(`Saved ${formatMoney(validated.amount, currency)}`, undoFn, 'success');
    }
  }

  recordWithdrawal(amount: number, label: string): void {
    const validated = DepositInputSchema.parse({ amount, habitId: null, label });
    const res = logWithdrawalState(this.data, {
      amount: validated.amount,
      label: validated.label,
      now: new Date()
    });
    if (!res.log) {
      throw new Error('Nothing saved in this jar yet');
    }

    this.commit(res.state);
    this.triggerDepositFlash(res.appliedAmount, 'undo');
    const currency = this.data.currency;
    this.showToast(
      `Took out ${formatMoney(res.appliedAmount, currency)}`,
      () => this.undoDeposit(res.log!.id),
      'default'
    );
  }

  undoDeposit(txId: string): void {
    const res = undoLogState(this.data, txId);
    if (!res.undone) return;
    this.commit(res.state);
    const wasWithdrawal = res.undone.kind === 'withdrawal';
    this.triggerDepositFlash(res.undone.totalAmount, wasWithdrawal ? 'add' : 'undo');
    this.showToast(
      wasWithdrawal
        ? `Restored ${formatMoney(res.undone.totalAmount, this.data.currency)}`
        : `Undid ${formatMoney(res.undone.totalAmount, this.data.currency)}`
    );
  }
}

export const store = new PleaseSaveStore();
export type { Habit };

