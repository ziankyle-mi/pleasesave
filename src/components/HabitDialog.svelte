<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Plus, Trash2, X } from 'lucide-svelte';
  import { formatMoney } from '../lib/format';
  import { computeBudgetNet } from '../lib/projection';
  import { formatErrorMessage } from '../lib/security';
  import { store } from '../lib/store.svelte';
  import type { BudgetExpense, ScheduleType } from '../lib/types';

  interface Props {
    dialogEl?: HTMLDialogElement | null;
    editingHabitId: string | null;
    onClose: () => void;
  }

  let { dialogEl = $bindable(null), editingHabitId, onClose }: Props = $props();

  let name = $state('');
  let amount = $state('50');
  let scheduleType = $state<ScheduleType>('weekdays');
  let weekdays = $state<number[]>([1, 2, 3, 4, 5]);
  let dayOfMonth = $state('15');
  let useBudget = $state(false);
  let budgetIncome = $state('200');
  let budgetExpenses = $state<BudgetExpense[]>([
    { label: 'Transpo', amount: 80 },
    { label: 'Lunch', amount: 70 }
  ]);
  let formError = $state<string | null>(null);
  let errorSeq = $state(0);
  let saving = $state(false);
  let confirmingDelete = $state(false);
  let confirmTimer: ReturnType<typeof setTimeout> | null = null;
  let nameInputEl: HTMLInputElement | null = $state(null);
  let expenseListEl: HTMLDivElement | null = $state(null);

  function resetDeleteConfirm(): void {
    confirmingDelete = false;
    if (confirmTimer) clearTimeout(confirmTimer);
  }

  onDestroy(() => {
    if (confirmTimer) clearTimeout(confirmTimer);
  });

  const existingHabit = $derived(
    editingHabitId ? store.data.habits.find((h) => h.id === editingHabitId) ?? null : null
  );

  const budgetCalc = $derived(
    computeBudgetNet(Number(budgetIncome) || 0, budgetExpenses)
  );

  const effectiveAmount = $derived(useBudget ? budgetCalc.net : Number(amount) || 0);

  const weeklyPreview = $derived(
    scheduleType === 'weekdays' && effectiveAmount > 0 && weekdays.length > 0
      ? effectiveAmount * weekdays.length
      : null
  );

  const isMonFri = $derived(
    weekdays.length === 5 && [1, 2, 3, 4, 5].every((d) => weekdays.includes(d))
  );
  const isEveryDay = $derived(weekdays.length === 7);
  const isWeekends = $derived(
    weekdays.length === 2 && weekdays.includes(0) && weekdays.includes(6)
  );

  const dayButtons = [
    { day: 1, label: 'M', full: 'Monday' },
    { day: 2, label: 'T', full: 'Tuesday' },
    { day: 3, label: 'W', full: 'Wednesday' },
    { day: 4, label: 'T', full: 'Thursday' },
    { day: 5, label: 'F', full: 'Friday' },
    { day: 6, label: 'S', full: 'Saturday' },
    { day: 0, label: 'S', full: 'Sunday' }
  ];

  export function openFor(habitId: string | null): void {
    const found = habitId ? store.data.habits.find((h) => h.id === habitId) ?? null : null;
    formError = null;
    resetDeleteConfirm();

    if (found) {
      name = found.name;
      amount = String(found.amount);
      scheduleType = found.scheduleType;
      weekdays = found.weekdays.length ? [...found.weekdays] : [1, 2, 3, 4, 5];
      dayOfMonth = String(found.dayOfMonth ?? 15);
      useBudget = found.budget.enabled;
      budgetIncome = found.budget.enabled ? String(found.budget.income) : '200';
      budgetExpenses = found.budget.enabled && found.budget.expenses.length
        ? found.budget.expenses.map((e) => ({ label: e.label, amount: e.amount }))
        : [{ label: 'Transpo', amount: 80 }, { label: 'Lunch', amount: 70 }];
    } else {
      name = '';
      amount = '50';
      scheduleType = 'weekdays';
      weekdays = [1, 2, 3, 4, 5];
      dayOfMonth = '15';
      useBudget = store.data.habits.length === 0;
      budgetIncome = '200';
      budgetExpenses = [
        { label: 'Transpo', amount: 80 },
        { label: 'Lunch', amount: 70 }
      ];
    }

    dialogEl?.showModal();
    requestAnimationFrame(() => nameInputEl?.focus({ preventScroll: true }));
  }

  function toggleWeekday(day: number): void {
    if (weekdays.includes(day)) {
      weekdays = weekdays.filter((d) => d !== day);
    } else {
      weekdays = [...weekdays, day].sort((a, b) => a - b);
    }
    formError = null;
  }

  function setFormError(msg: string): void {
    formError = msg;
    errorSeq += 1;
  }

  function addExpenseRow(): void {
    budgetExpenses = [...budgetExpenses, { label: '', amount: 0 }];
    requestAnimationFrame(() => {
      const inputs = expenseListEl?.querySelectorAll<HTMLInputElement>('input[aria-label="Expense name"]');
      inputs?.[inputs.length - 1]?.focus();
    });
  }

  function removeExpenseRow(index: number): void {
    budgetExpenses = budgetExpenses.filter((_, idx) => idx !== index);
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;

    if (!name.trim()) {
      setFormError('Give this habit a name');
      return;
    }

    if (scheduleType === 'weekdays' && weekdays.length === 0) {
      setFormError('Pick at least one saving day');
      return;
    }

    if (effectiveAmount <= 0) {
      setFormError(
        useBudget
          ? 'Spending uses up the whole allowance. Lower an expense so something is left to save'
          : 'Saving amount must be greater than 0'
      );
      return;
    }

    saving = true;
    try {
      await store.saveHabit({
        id: existingHabit?.id,
        name,
        amount: effectiveAmount,
        scheduleType,
        weekdays: scheduleType === 'weekdays' ? weekdays : [],
        dayOfMonth: scheduleType === 'monthly' ? Number(dayOfMonth) || 15 : null,
        budget: useBudget
          ? {
              enabled: true,
              income: Number(budgetIncome) || 0,
              expenses: budgetExpenses
                .map((e) => ({ label: e.label.trim() || 'Expense', amount: Math.max(0, Number(e.amount) || 0) }))
                .filter((e) => e.amount > 0)
            }
          : { enabled: false, income: 0, expenses: [] }
      });
      dialogEl?.close();
      onClose();
    } catch (err) {
      formError = formatErrorMessage(err, 'Could not save habit');
    } finally {
      saving = false;
    }
  }

  async function handleDelete(): Promise<void> {
    if (!existingHabit) return;
    if (!confirmingDelete) {
      confirmingDelete = true;
      if (confirmTimer) clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        confirmingDelete = false;
      }, 4000);
      return;
    }
    resetDeleteConfirm();
    await store.removeHabit(existingHabit.id);
    dialogEl?.close();
    onClose();
  }
</script>

<dialog
  bind:this={dialogEl}
  class="ps-dialog"
  closedby="any"
  aria-labelledby="habit-dialog-heading"
  onclose={() => {
    if (dialogEl) dialogEl.returnValue = '';
    resetDeleteConfirm();
    onClose();
  }}
>
  <div class="ps-dialog-inner">
    <div class="flex items-center justify-between mb-4">
      <h1 id="habit-dialog-heading" class="m-0 text-[16px] font-semibold tracking-[-0.01em] text-ink">
        {existingHabit ? 'Edit habit' : 'New saving habit'}
      </h1>
      <button type="button" class="ps-icon-btn w-8 h-8" aria-label="Close" onclick={() => dialogEl?.close()}>
        <X size={16} strokeWidth={1.6} />
      </button>
    </div>

    <form class="flex flex-col gap-4" onsubmit={handleSubmit} novalidate>
      <div class="flex flex-col gap-1.5">
        <label for="habit-name-field" class="text-[12px] font-medium text-ink-secondary">
          Habit name
        </label>
        <input
          bind:this={nameInputEl}
          id="habit-name-field"
          type="text"
          class="ps-input"
          placeholder="School baon"
          maxlength="48"
          required
          bind:value={name}
        />
      </div>

      <!-- Baon Budget Calculator -->
      <div class="rounded-[16px] border border-line bg-canvas p-4 flex flex-col gap-3">
        <div class="flex items-center justify-between gap-3">
          <button
            type="button"
            class="bg-transparent border-0 p-0 text-left cursor-pointer flex-1"
            onclick={() => (useBudget = !useBudget)}
          >
            <span class="block text-[13px] font-semibold text-ink">Calculate from my baon</span>
            <span class="block text-[12px] text-ink-muted mt-0.5">Subtract daily costs first</span>
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={useBudget}
            aria-label="Calculate from my baon"
            class="ps-switch"
            onclick={() => (useBudget = !useBudget)}
          >
            <span class="ps-switch-thumb" aria-hidden="true"></span>
          </button>
        </div>

        {#if useBudget}
          <div class="pt-3 border-t border-line flex flex-col gap-3">
            <div class="flex flex-col gap-1.5">
              <label for="budget-income-field" class="text-[12px] font-medium text-ink-secondary">
                Daily baon or allowance
              </label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-medium text-ink-muted" aria-hidden="true">
                  {store.data.currency}
                </span>
                <input
                  id="budget-income-field"
                  type="number"
                  inputmode="decimal"
                  class="ps-input pl-8 tabular font-medium"
                  min="0"
                  step="any"
                  bind:value={budgetIncome}
                />
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between">
                <span class="text-[12px] font-medium text-ink-secondary">Daily expenses</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[12px] font-semibold text-pine-ink hover:underline cursor-pointer"
                  onclick={addExpenseRow}
                >
                  <Plus size={13} strokeWidth={2} />
                  <span>Add expense</span>
                </button>
              </div>

              <div bind:this={expenseListEl} class="flex flex-col gap-2">
                {#each budgetExpenses as exp, idx (idx)}
                  <div class="grid grid-cols-[1fr_92px_32px] gap-2 items-center">
                    <input
                      type="text"
                      class="ps-input h-9 px-3 text-[13px]"
                      placeholder="Expense"
                      aria-label="Expense name"
                      bind:value={exp.label}
                    />
                    <div class="relative">
                      <span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-ink-muted" aria-hidden="true">
                        {store.data.currency}
                      </span>
                      <input
                        type="number"
                        inputmode="decimal"
                        class="ps-input h-9 pl-7 pr-2.5 text-[13px] tabular font-medium"
                        min="0"
                        step="any"
                        aria-label="Expense amount"
                        bind:value={exp.amount}
                      />
                    </div>
                    <button
                      type="button"
                      class="ps-icon-btn w-8 h-8"
                      aria-label="Remove expense"
                      onclick={() => removeExpenseRow(idx)}
                    >
                      <X size={14} strokeWidth={1.6} />
                    </button>
                  </div>
                {/each}
              </div>
            </div>

            <div
              class="flex items-center justify-between px-3.5 py-2.5 rounded-[12px] text-[13px] transition-colors duration-150 {budgetCalc.isPositive ? 'bg-pine-soft text-pine-ink' : 'bg-danger-soft text-danger'}"
            >
              <span class="font-medium">
                {budgetCalc.isPositive ? 'Left to save' : 'Over allowance'}
              </span>
              <span class="font-semibold tabular">
                {formatMoney(budgetCalc.net, store.data.currency)}{budgetCalc.isPositive ? ' / day' : ''}
              </span>
            </div>
          </div>
        {/if}
      </div>

      {#if !useBudget}
        <div class="flex flex-col gap-1.5">
          <label for="habit-amount-field" class="text-[12px] font-medium text-ink-secondary">
            Save each time
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-medium text-ink-muted" aria-hidden="true">
              {store.data.currency}
            </span>
            <input
              id="habit-amount-field"
              type="number"
              inputmode="decimal"
              class="ps-input pl-8 tabular font-medium"
              placeholder="50"
              min="1"
              step="any"
              required
              bind:value={amount}
            />
          </div>
        </div>
      {/if}

      <!-- Schedule Picker -->
      <div class="flex flex-col gap-2.5">
        <div class="flex items-center justify-between">
          <span class="text-[12px] font-medium text-ink-secondary">Schedule</span>
          {#if weeklyPreview}
            <span class="text-[12px] font-medium text-ink-muted tabular">
              {formatMoney(weeklyPreview, store.data.currency)} / week
            </span>
          {/if}
        </div>

        <div class="grid grid-cols-2 p-1 rounded-[12px] bg-canvas border border-line gap-1" role="group" aria-label="Schedule frequency">
          <button
            type="button"
            class="h-8 rounded-[8px] border-0 text-[12px] font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-150 {scheduleType === 'weekdays' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={scheduleType === 'weekdays'}
            onclick={() => (scheduleType = 'weekdays')}
          >
            Specific days
          </button>
          <button
            type="button"
            class="h-8 rounded-[8px] border-0 text-[12px] font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-150 {scheduleType === 'monthly' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={scheduleType === 'monthly'}
            onclick={() => (scheduleType = 'monthly')}
          >
            Monthly
          </button>
        </div>

        {#if scheduleType === 'weekdays'}
          <div class="flex flex-wrap gap-1.5">
            <button
              type="button"
              class={isMonFri ? 'ps-chip-active' : 'ps-chip'}
              aria-pressed={isMonFri}
              onclick={() => (weekdays = [1, 2, 3, 4, 5])}
            >
              Mon–Fri
            </button>
            <button
              type="button"
              class={isEveryDay ? 'ps-chip-active' : 'ps-chip'}
              aria-pressed={isEveryDay}
              onclick={() => (weekdays = [0, 1, 2, 3, 4, 5, 6])}
            >
              Every day
            </button>
            <button
              type="button"
              class={isWeekends ? 'ps-chip-active' : 'ps-chip'}
              aria-pressed={isWeekends}
              onclick={() => (weekdays = [0, 6])}
            >
              Weekends
            </button>
          </div>

          <div class="grid grid-cols-7 gap-1.5 pt-0.5" role="group" aria-label="Days of the week">
            {#each dayButtons as btn (btn.day)}
              <button
                type="button"
                aria-label={btn.full}
                aria-pressed={weekdays.includes(btn.day)}
                class="h-10 w-10 mx-auto rounded-full border-0 flex items-center justify-center text-[13px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-95 focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)]) {weekdays.includes(btn.day) ? 'bg-pine-deep text-white' : 'bg-raised text-ink-muted hover:text-ink'}"
                onclick={() => toggleWeekday(btn.day)}
              >
                {btn.label}
              </button>
            {/each}
          </div>
        {:else}
          <div class="flex flex-col gap-1.5">
            <label for="habit-dom-field" class="text-[12px] text-ink-secondary">
              Day of each month (1–31)
            </label>
            <input
              id="habit-dom-field"
              type="number"
              inputmode="numeric"
              class="ps-input tabular font-medium"
              min="1"
              max="31"
              bind:value={dayOfMonth}
            />
          </div>
        {/if}
      </div>

      {#if formError}
        {#key errorSeq}
          <div role="alert" class="ps-shake px-3.5 py-2.5 rounded-[10px] bg-danger-soft text-danger text-[12px] font-medium">
            {formError}
          </div>
        {/key}
      {/if}

      <div class="flex items-center justify-between gap-2 pt-2 border-t border-line">
        {#if existingHabit}
          <button
            type="button"
            class="ps-btn-sm h-9 px-3 {confirmingDelete ? 'bg-danger-soft text-danger ps-pop' : 'bg-transparent text-danger hover:bg-danger-soft'}"
            onclick={handleDelete}
          >
            <Trash2 size={14} strokeWidth={1.6} />
            <span>{confirmingDelete ? 'Tap to delete' : 'Delete'}</span>
          </button>
        {:else}
          <span></span>
        {/if}

        <div class="flex items-center gap-2">
          <button type="button" class="ps-btn-secondary h-10 px-4 text-[13px]" onclick={() => dialogEl?.close()}>
            Cancel
          </button>
          <button type="submit" class="ps-btn-primary h-10 px-4.5 text-[13px]" disabled={saving}>
            {existingHabit ? 'Update' : 'Save habit'}
          </button>
        </div>
      </div>
    </form>
  </div>
</dialog>
