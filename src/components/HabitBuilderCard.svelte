<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Pencil, Plus, Wallet, X } from 'lucide-svelte';
  import { formatMoney, formatScheduleLabel } from '../lib/format';
  import { computeBudgetNet } from '../lib/projection';
  import { store } from '../lib/store.svelte';
  import type { Habit } from '../lib/types';

  interface Props {
    onAddHabit: () => void;
    onEditHabit: (habitId: string) => void;
  }

  let { onAddHabit, onEditHabit }: Props = $props();
  const currency = $derived(store.data.currency);
  const primaryGoal = $derived(store.primaryGoal);
  const primaryProj = $derived(primaryGoal ? store.projections[primaryGoal.id] : undefined);

  let bouncedDayKey = $state<string | null>(null);
  let shakenDayKey = $state<string | null>(null);
  let flashedHabitId = $state<string | null>(null);
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  function clearFeedbackSoon(): void {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      bouncedDayKey = null;
      shakenDayKey = null;
      flashedHabitId = null;
    }, 520);
  }

  onDestroy(() => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
  });

  const dayCircles = [
    { day: 1, label: 'M', full: 'Monday' },
    { day: 2, label: 'T', full: 'Tuesday' },
    { day: 3, label: 'W', full: 'Wednesday' },
    { day: 4, label: 'T', full: 'Thursday' },
    { day: 5, label: 'F', full: 'Friday' },
    { day: 6, label: 'S', full: 'Saturday' },
    { day: 0, label: 'S', full: 'Sunday' }
  ];

  const habitRows = $derived(
    store.data.habits.map((habit) => ({
      habit,
      budgetCalc: habit.budget.enabled ? computeBudgetNet(habit.budget.income, habit.budget.expenses) : null
    }))
  );

  function toggleDayDirectly(habit: Habit, day: number): void {
    if (habit.scheduleType !== 'weekdays') return;
    const exists = habit.weekdays.includes(day);
    if (exists && habit.weekdays.length <= 1) {
      shakenDayKey = `${habit.id}-${day}-${Date.now()}`;
      clearFeedbackSoon();
      store.showToast('Keep at least one saving day');
      return;
    }
    const nextDays = exists
      ? habit.weekdays.filter((d) => d !== day)
      : [...habit.weekdays, day].sort((a, b) => a - b);

    bouncedDayKey = `${habit.id}-${day}`;
    clearFeedbackSoon();

    const dayCountLabel =
      nextDays.length === 7
        ? 'Saving every day'
        : `Saving ${nextDays.length} ${nextDays.length === 1 ? 'day' : 'days'} a week`;

    store.saveHabit(
      {
        id: habit.id,
        name: habit.name,
        amount: habit.amount,
        scheduleType: 'weekdays',
        weekdays: nextDays,
        dayOfMonth: null,
        budget: habit.budget
      },
      dayCountLabel
    );
  }

  function removeExpenseDirectly(habit: Habit, expIndex: number): void {
    if (!habit.budget.enabled) return;
    const removed = habit.budget.expenses[expIndex];
    const prevExpenses = habit.budget.expenses.map((e) => ({ ...e }));
    const prevAmount = habit.amount;
    const nextExpenses = habit.budget.expenses.filter((_, i) => i !== expIndex);
    const calc = computeBudgetNet(habit.budget.income, nextExpenses);
    if (calc.net <= 0) {
      store.showToast('Spending is still over your allowance');
      return;
    }

    flashedHabitId = habit.id;
    clearFeedbackSoon();

    const restoreExpense = () => {
      store.saveHabit(
        {
          id: habit.id,
          name: habit.name,
          amount: prevAmount,
          scheduleType: habit.scheduleType,
          weekdays: habit.weekdays,
          dayOfMonth: habit.dayOfMonth,
          budget: {
            enabled: true,
            income: habit.budget.income,
            expenses: prevExpenses
          }
        },
        `Restored ${removed?.label ?? 'expense'}`
      );
    };

    store.saveHabit(
      {
        id: habit.id,
        name: habit.name,
        amount: calc.net,
        scheduleType: habit.scheduleType,
        weekdays: habit.weekdays,
        dayOfMonth: habit.dayOfMonth,
        budget: {
          enabled: true,
          income: habit.budget.income,
          expenses: nextExpenses
        }
      },
      `Removed ${removed?.label ?? 'expense'} · ${formatMoney(calc.net, currency)} a day`,
      restoreExpense
    );
  }
</script>

<section class="flex flex-col gap-4" aria-label="Saving habits">
  <div class="flex items-center justify-between gap-2 px-0.5">
    <h2 class="m-0 text-[20px] font-bold tracking-[-0.02em] text-ink">
      {habitRows.length === 1 ? habitRows[0].habit.name : 'How you save'}
    </h2>
    <button
      type="button"
      class="ps-btn-sm bg-sheet text-ink border-line hover:bg-raised"
      onclick={onAddHabit}
    >
      <Plus size={13} strokeWidth={2} />
      <span>Add</span>
    </button>
  </div>

  {#if habitRows.length === 0}
    <div
      class="bg-sheet rounded-[20px] border border-line p-5 flex items-center justify-between gap-3"
      style="box-shadow: var(--card-shadow);"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full bg-pine-soft text-pine-ink flex items-center justify-center shrink-0">
          <Wallet size={18} strokeWidth={1.7} />
        </div>
        <div class="min-w-0">
          <div class="text-[14px] font-semibold text-ink">Set your baon</div>
        </div>
      </div>
      <button type="button" class="ps-btn-sm bg-action-bg text-action-ink shrink-0" onclick={onAddHabit}>
        Set up
      </button>
    </div>
  {:else}
    <div class="flex flex-col gap-5">
      {#each habitRows as { habit, budgetCalc } (habit.id)}
        <article class="flex flex-col gap-4 transition-opacity duration-150 {habit.active ? '' : 'opacity-55'}">
          <!-- Elevated Pure-White Budget Card with Vertically Aligned Tabular Figures -->
          <div
            class="bg-sheet rounded-[20px] border border-line p-5 flex flex-col gap-3.5"
            style="box-shadow: var(--card-shadow);"
          >
            {#if budgetCalc}
              <div class="grid grid-cols-[1fr_auto_36px] items-center gap-x-2 pb-2.5 border-b border-line">
                <span class="text-[15px] font-bold text-ink">Daily Baon</span>
                <span class="text-[16px] font-bold text-ink tabular text-right">
                  {formatMoney(budgetCalc.income, currency)}
                </span>
                <button
                  type="button"
                  class="w-9 h-9 -mr-1.5 rounded-full bg-transparent border-0 text-ink-muted hover:(bg-raised text-ink) inline-flex items-center justify-center cursor-pointer transition-colors duration-150 focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])"
                  aria-label="Edit {habit.name}"
                  onclick={() => onEditHabit(habit.id)}
                >
                  <Pencil size={14} strokeWidth={1.75} />
                </button>
              </div>

              <div class="flex flex-col gap-1">
                {#each habit.budget.expenses as exp, idx (idx)}
                  <div class="grid grid-cols-[1fr_auto_36px] items-center gap-x-2 text-[14px] text-ink-secondary">
                    <span class="truncate">{exp.label}</span>
                    <span class="tabular font-medium text-ink text-right">{formatMoney(exp.amount, currency)}</span>
                    <button
                      type="button"
                      class="w-9 h-9 -mr-1.5 rounded-full bg-transparent border-0 text-ink-muted hover:(bg-raised text-ink) inline-flex items-center justify-center cursor-pointer transition-colors duration-150 focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])"
                      aria-label="Remove {exp.label}"
                      title="Remove {exp.label}"
                      onclick={() => removeExpenseDirectly(habit, idx)}
                    >
                      <X size={14} strokeWidth={1.6} />
                    </button>
                  </div>
                {/each}
              </div>

              <div
                class="mt-1 px-4 py-3 rounded-[12px] bg-pine-soft text-pine-ink text-[14px] font-bold text-center tabular {flashedHabitId === habit.id ? 'ps-pill-flash' : ''}"
              >
                You can save {formatMoney(habit.amount, currency)} a day
              </div>
            {:else}
              <div class="flex items-center justify-between gap-2">
                <div>
                  <div class="text-[15px] font-bold text-ink">{habit.name}</div>
                  <div class="text-[12px] text-ink-muted mt-0.5">{formatScheduleLabel(habit)}</div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="px-3 py-1.5 rounded-[10px] bg-pine-soft text-pine-ink text-[14px] font-bold tabular">
                    {formatMoney(habit.amount, currency)}
                  </span>
                  <button
                    type="button"
                    class="ps-icon-btn w-8 h-8"
                    aria-label="Edit {habit.name}"
                    onclick={() => onEditHabit(habit.id)}
                  >
                    <Pencil size={14} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            {/if}
          </div>

          <!-- Active Days Directly on Canvas Below the Card -->
          {#if habit.scheduleType === 'weekdays'}
            <div class="flex flex-col gap-2.5 px-0.5">
              <span class="text-[14px] font-semibold text-ink">Saving days</span>

              <div class="grid grid-cols-7 gap-2" role="group" aria-label="Saving days for {habit.name}">
                {#each dayCircles as c (c.day)}
                  <button
                    type="button"
                    aria-label={c.full}
                    aria-pressed={habit.weekdays.includes(c.day)}
                    class="h-10 w-10 mx-auto rounded-full border-0 flex items-center justify-center text-[13px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)]) {habit.weekdays.includes(c.day) ? 'bg-pine-deep text-white' : 'bg-raised text-ink-muted hover:text-ink'} {bouncedDayKey === `${habit.id}-${c.day}` ? 'ps-pop' : ''} {shakenDayKey?.startsWith(`${habit.id}-${c.day}-`) ? 'ps-shake' : ''}"
                    onclick={() => toggleDayDirectly(habit, c.day)}
                  >
                    {c.label}
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </article>
      {/each}

      {#if primaryGoal && primaryProj?.status === 'projected'}
        {#key store.etaPulseKey}
          <div class="text-[14px] text-ink-secondary tabular px-0.5 -mt-1 {store.etaPulseKey > 0 ? 'ps-num-bump' : ''}">
            You'll hit {primaryGoal.title} in
            <span class="font-bold text-pine-ink">{primaryProj.savingDaysLeft} saving {primaryProj.savingDaysLeft === 1 ? 'day' : 'days'}</span>
          </div>
        {/key}
      {/if}
    </div>
  {/if}
</section>
