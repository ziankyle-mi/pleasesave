<script lang="ts">
  import { X } from 'lucide-svelte';
  import { formatMoney } from '../lib/format';
  import { formatErrorMessage } from '../lib/security';
  import { store } from '../lib/store.svelte';

  interface Props {
    dialogEl?: HTMLDialogElement | null;
  }

  let { dialogEl = $bindable(null) }: Props = $props();

  let mode = $state<'add' | 'withdraw'>('add');
  let amount = $state('');
  let note = $state('');
  let formError = $state<string | null>(null);
  let errorSeq = $state(0);
  let chipTapSeq = $state(0);
  let saving = $state(false);
  let amountInputEl: HTMLInputElement | null = $state(null);

  const quickPresets = [20, 50, 100, 500];
  const canWithdraw = $derived(Boolean(store.primaryGoal && store.primaryGoal.savedAmount > 0));

  const previewText = $derived.by(() => {
    const goal = store.primaryGoal;
    const numeric = Number(amount);
    if (!goal || !Number.isFinite(numeric) || numeric <= 0) return null;

    if (mode === 'withdraw') {
      const deducted = Math.min(numeric, goal.savedAmount);
      const nextSaved = Math.max(0, goal.savedAmount - deducted);
      const nextPct = Math.min(100, Math.round((nextSaved / goal.targetAmount) * 100));
      const rem = Math.max(0, goal.targetAmount - nextSaved);
      return `Leaves ${goal.title} at ${nextPct}% · ${formatMoney(rem, store.data.currency)} left`;
    }

    const nextSaved = goal.savedAmount + numeric;
    const nextPct = Math.min(100, Math.round((nextSaved / goal.targetAmount) * 100));
    const rem = Math.max(0, goal.targetAmount - nextSaved);
    if (rem <= 0) {
      return `Fills ${goal.title} to 100%`;
    }
    return `Brings ${goal.title} to ${nextPct}% · ${formatMoney(rem, store.data.currency)} left`;
  });

  export function open(): void {
    mode = 'add';
    amount = '';
    note = '';
    formError = null;
    dialogEl?.showModal();
    requestAnimationFrame(() => amountInputEl?.focus({ preventScroll: true }));
  }

  function addQuick(val: number): void {
    const current = Number(amount) || 0;
    amount = String(current + val);
    formError = null;
    chipTapSeq += 1;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      formError = 'Enter an amount greater than 0';
      errorSeq += 1;
      return;
    }

    saving = true;
    try {
      if (mode === 'withdraw') {
        store.recordWithdrawal(numeric, note.trim() || 'Taken out');
      } else {
        store.recordDeposit(numeric, null, note.trim() || 'Extra deposit');
      }
      dialogEl?.close();
    } catch (err) {
      formError = formatErrorMessage(err, 'Could not update jar');
      errorSeq += 1;
    } finally {
      saving = false;
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  class="ps-dialog"
  closedby="any"
  aria-labelledby="deposit-dialog-heading"
  onclose={() => {
    if (dialogEl) dialogEl.returnValue = '';
  }}
>
  <div class="ps-dialog-inner">
    <div class="flex items-center justify-between mb-4">
      <h1 id="deposit-dialog-heading" class="m-0 text-[16px] font-semibold tracking-[-0.01em] text-ink">
        {mode === 'withdraw' ? 'Take out cash' : 'Add extra cash'}
      </h1>
      <button type="button" class="ps-icon-btn w-8 h-8" aria-label="Close" onclick={() => dialogEl?.close()}>
        <X size={16} strokeWidth={1.6} />
      </button>
    </div>

    <form class="flex flex-col gap-4" onsubmit={handleSubmit} novalidate>
      {#if canWithdraw}
        <div class="grid grid-cols-2 p-1 rounded-[12px] bg-canvas border border-line gap-1" role="group" aria-label="Transaction type">
          <button
            type="button"
            class="h-8 rounded-[8px] border-0 text-[12px] font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-150 {mode === 'add' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={mode === 'add'}
            onclick={() => {
              mode = 'add';
              formError = null;
            }}
          >
            Add cash
          </button>
          <button
            type="button"
            class="h-8 rounded-[8px] border-0 text-[12px] font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-150 {mode === 'withdraw' ? 'bg-sheet text-ink shadow-sm' : 'bg-transparent text-ink-muted hover:text-ink'}"
            aria-pressed={mode === 'withdraw'}
            onclick={() => {
              mode = 'withdraw';
              formError = null;
            }}
          >
            Take out
          </button>
        </div>
      {/if}

      <div class="flex flex-col gap-2">
        <label for="deposit-amount-field" class="text-[12px] font-medium text-ink-secondary">
          Amount
        </label>
        <div class="relative">
          <span class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[18px] font-semibold text-ink-muted" aria-hidden="true">
            {store.data.currency}
          </span>
          <input
            bind:this={amountInputEl}
            id="deposit-amount-field"
            type="number"
            inputmode="decimal"
            class="ps-input h-12 pl-9 text-[20px] font-semibold tabular"
            placeholder="100"
            min="1"
            step="any"
            required
            bind:value={amount}
          />
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each quickPresets as preset (preset)}
            <button type="button" class="ps-chip tabular" onclick={() => addQuick(preset)}>
              {mode === 'withdraw' ? '−' : '+'}{store.data.currency}{preset}
            </button>
          {/each}
        </div>
      </div>

      {#if previewText}
        {#key chipTapSeq}
          <div class="px-3.5 py-2.5 rounded-[12px] text-[13px] font-medium tabular text-center {mode === 'withdraw' ? 'bg-danger-soft text-danger' : 'bg-pine-soft text-pine-ink'} {chipTapSeq > 0 ? 'ps-pop' : 'ps-fade-up'}">
            {previewText}
          </div>
        {/key}
      {/if}

      <div class="flex flex-col gap-1.5">
        <label for="deposit-note-field" class="text-[12px] font-medium text-ink-secondary">
          Note (optional)
        </label>
        <input
          id="deposit-note-field"
          type="text"
          class="ps-input"
          placeholder={mode === 'withdraw' ? 'School project, load, or emergency' : 'Birthday money, side gig, or leftover baon'}
          maxlength="48"
          bind:value={note}
        />
      </div>

      {#if formError}
        {#key errorSeq}
          <div role="alert" class="ps-shake px-3.5 py-2.5 rounded-[10px] bg-danger-soft text-danger text-[12px] font-medium">
            {formError}
          </div>
        {/key}
      {/if}

      <div class="flex items-center justify-end gap-2 pt-2 border-t border-line">
        <button type="button" class="ps-btn-secondary h-10 px-4 text-[13px]" onclick={() => dialogEl?.close()}>
          Cancel
        </button>
        <button type="submit" class="ps-btn-primary h-10 px-4.5 text-[13px]" disabled={saving}>
          {mode === 'withdraw' ? 'Take out' : 'Add to jar'}
        </button>
      </div>
    </form>
  </div>
</dialog>
