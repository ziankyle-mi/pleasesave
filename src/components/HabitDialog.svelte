<script lang="ts">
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
  let saving = $state(false);

  const existingHabit = $derived(
    editingHabitId ? store.data.habits.find((h) => h.id === editingHabitId) ?? null : null
  );

  const budgetCalc = $derived(
    computeBudgetNet(Number(budgetIncome) || 0, budgetExpenses)
  );

  const effectiveAmount = $derived(useBudget ? budgetCalc.net : Number(amount) || 0);

  const dayButtons = [
    { day: 1, label: 'M' },
    { day: 2, label: 'T' },
    { day: 3, label: 'W' },
    { day: 4, label: 'T' },
    { day: 5, label: 'F' },
    { day: 6, label: 'S' },
    { day: 0, label: 'S' }
  ];

  export function openFor(habitId: string | null): void {
    const found = habitId ? store.data.habits.find((h) => h.id === habitId) ?? null : null;
    formError = null;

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
      useBudget = false;
      budgetIncome = '200';
      budgetExpenses = [
        { label: 'Transpo', amount: 80 },
        { label: 'Lunch', amount: 70 }
      ];
    }

    dialogEl?.showModal();
  }

  function toggleWeekday(day: number): void {
    if (weekdays.includes(day)) {
      weekdays = weekdays.filter((d) => d !== day);
    } else {
      weekdays = [...weekdays, day].sort((a, b) => a - b);
    }
    formError = null;
  }

  function addExpenseRow(): void {
    budgetExpenses = [...budgetExpenses, { label: '', amount: 0 }];
  }

  function removeExpenseRow(index: number): void {
    budgetExpenses = budgetExpenses.filter((_, idx) => idx !== index);
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;

    if (scheduleType === 'weekdays' && weekdays.length === 0) {
      formError = 'Select at least one day of the week';
      return;
    }

    if (effectiveAmount <= 0) {
      formError = useBudget
        ? 'Your spending uses up the whole allowance. Lower an expense so there is something left to save'
        : 'Saving amount must be greater than 0';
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
    onClose();
  }}
>
  <div class="ps-dialog-inner">
    <div class="flex items-center justify-between mb-4">
      <h1 id="habit-dialog-heading" class="m-0 text-[16px] font-medium text-ink">
        {existingHabit ? 'Edit habit' : 'New saving habit'}
      </h1>
      <button type="button" class="ps-icon-btn" aria-label="Close" onclick={() => dialogEl?.close()}>
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>

    <form class="flex flex-col gap-3.5" onsubmit={handleSubmit} novalidate>
      <div class="flex flex-col gap-1.5">
        <label for="habit-name-field" class="text-[12px] font-medium text-ink-secondary">
          Where does this come from?
        </label>
        <input
          id="habit-name-field"
          type="text"
          class="ps-input"
          placeholder="School baon"
          maxlength="48"
          required
          bind:value={name}
        />
      </div>

      <!-- Realistic Budget Helper -->
      <div class="rounded-[10px] border border-line bg-raised p-3 flex flex-col gap-3">
        <label class="flex items-center justify-between gap-3 cursor-pointer">
          <div class="text-[13px] font-medium text-ink">Calculate from my baon</div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-[var(--pine)] cursor-pointer shrink-0"
            bind:checked={useBudget}
          />
        </label>

        {#if useBudget}
          <div class="pt-3 border-t border-line flex flex-col gap-2.5">
            <div class="flex flex-col gap-1">
              <label for="budget-income-field" class="text-[12px] text-ink-secondary">
                Allowance or baon ({store.data.currency})
              </label>
              <input
                id="budget-income-field"
                type="number"
                class="ps-input font-mono tabular bg-sheet"
                min="0"
                step="any"
                bind:value={budgetIncome}
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between">
                <span class="text-[12px] text-ink-secondary">Daily spending</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[12px] font-medium text-pine-ink hover:underline cursor-pointer"
                  onclick={addExpenseRow}
                >
                  <Plus size={12} strokeWidth={1.5} />
                  <span>Add expense</span>
                </button>
              </div>

              <div class="flex flex-col gap-1.5">
                {#each budgetExpenses as exp, idx (idx)}
                  <div class="grid grid-cols-[1fr_88px_28px] gap-1.5 items-center">
                    <input
                      type="text"
                      class="ps-input h-8 text-[13px] bg-sheet"
                      placeholder="Expense"
                      aria-label="Expense name"
                      bind:value={exp.label}
                    />
                    <input
                      type="number"
                      class="ps-input h-8 text-[13px] font-mono tabular bg-sheet"
                      min="0"
                      step="any"
                      aria-label="Expense amount"
                      bind:value={exp.amount}
                    />
                    <button
                      type="button"
                      class="ps-icon-btn w-7 h-7"
                      aria-label="Remove expense"
                      onclick={() => removeExpenseRow(idx)}
                    >
                      <X size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                {/each}
              </div>
            </div>

            <div
              class="flex items-center justify-between px-3 py-2 rounded-[8px] font-mono text-[12px] font-medium tabular {budgetCalc.isPositive ? 'bg-pine-soft text-pine-ink' : 'bg-danger-soft text-danger'}"
            >
              <span>{budgetCalc.isPositive ? 'Left to save' : 'Spending is higher than allowance'}</span>
              <span>{formatMoney(budgetCalc.net, store.data.currency)}</span>
            </div>
          </div>
        {/if}
      </div>

      {#if !useBudget}
        <div class="flex flex-col gap-1.5">
          <label for="habit-amount-field" class="text-[12px] font-medium text-ink-secondary">
            How much will you save each time? ({store.data.currency})
          </label>
          <input
            id="habit-amount-field"
            type="number"
            class="ps-input font-mono tabular"
            placeholder="50"
            min="1"
            step="any"
            required
            bind:value={amount}
          />
        </div>
      {/if}

      <!-- Schedule Picker -->
      <div class="flex flex-col gap-2">
        <span class="text-[12px] font-medium text-ink-secondary">Schedule</span>
        <div class="grid grid-cols-2 p-1 rounded-[8px] bg-inset border border-line gap-1" role="group" aria-label="Schedule frequency">
          <button
            type="button"
            class="h-8 rounded-[6px] border-0 text-[12px] font-medium cursor-pointer transition-[background-color,color] duration-150 {scheduleType === 'weekdays' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={scheduleType === 'weekdays'}
            onclick={() => (scheduleType = 'weekdays')}
          >
            Specific days
          </button>
          <button
            type="button"
            class="h-8 rounded-[6px] border-0 text-[12px] font-medium cursor-pointer transition-[background-color,color] duration-150 {scheduleType === 'monthly' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={scheduleType === 'monthly'}
            onclick={() => (scheduleType = 'monthly')}
          >
            Monthly
          </button>
        </div>

        {#if scheduleType === 'weekdays'}
          <div class="flex flex-wrap gap-1.5">
            <button type="button" class="ps-chip" onclick={() => (weekdays = [1, 2, 3, 4, 5])}>Mon–Fri</button>
            <button type="button" class="ps-chip" onclick={() => (weekdays = [0, 1, 2, 3, 4, 5, 6])}>Every day</button>
            <button type="button" class="ps-chip" onclick={() => (weekdays = [0, 6])}>Weekends</button>
          </div>
          <div class="grid grid-cols-7 gap-1.5" role="group" aria-label="Days of the week">
            {#each dayButtons as btn (btn.day)}
              <button
                type="button"
                class="h-9 rounded-[8px] border text-[12px] font-mono font-medium cursor-pointer transition-[background-color,border-color,color] duration-150 {weekdays.includes(btn.day) ? 'bg-pine text-white border-pine' : 'bg-sheet text-ink-muted border-line-strong hover:text-ink'}"
                aria-pressed={weekdays.includes(btn.day)}
                onclick={() => toggleWeekday(btn.day)}
              >
                {btn.label}
              </button>
            {/each}
          </div>
        {:else}
          <div class="flex flex-col gap-1">
            <label for="habit-dom-field" class="text-[12px] text-ink-secondary">
              Day of each month (1–31)
            </label>
            <input
              id="habit-dom-field"
              type="number"
              class="ps-input font-mono tabular"
              min="1"
              max="31"
              bind:value={dayOfMonth}
            />
          </div>
        {/if}
      </div>

      {#if formError}
        <div role="alert" class="px-3 py-2 rounded-[8px] bg-danger-soft text-danger text-[12px] font-medium">
          {formError}
        </div>
      {/if}

      <div class="flex items-center justify-between gap-2 pt-2">
        {#if existingHabit}
          <button
            type="button"
            class="ps-btn-sm bg-transparent text-danger hover:bg-danger-soft"
            onclick={handleDelete}
          >
            <Trash2 size={14} strokeWidth={1.5} />
            <span>Delete</span>
          </button>
        {:else}
          <span></span>
        {/if}

        <div class="flex items-center gap-2">
          <button type="button" class="ps-btn-secondary h-9 px-3.5 text-[13px]" onclick={() => dialogEl?.close()}>
            Cancel
          </button>
          <button type="submit" class="ps-btn-primary h-9 px-4 text-[13px]" disabled={saving}>
            {existingHabit ? 'Update' : 'Save habit'}
          </button>
        </div>
      </div>
    </form>
  </div>
</dialog>
