<script lang="ts">
  import { X } from 'lucide-svelte';
  import { formatErrorMessage } from '../lib/security';
  import { store } from '../lib/store.svelte';

  interface Props {
    dialogEl?: HTMLDialogElement | null;
  }

  let { dialogEl = $bindable(null) }: Props = $props();

  let amount = $state('');
  let note = $state('');
  let formError = $state<string | null>(null);
  let saving = $state(false);

  const quickPresets = [20, 50, 100, 500];

  export function open(): void {
    amount = '';
    note = '';
    formError = null;
    dialogEl?.showModal();
  }

  function addQuick(val: number): void {
    const current = Number(amount) || 0;
    amount = String(current + val);
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      formError = 'Enter an amount greater than 0';
      return;
    }

    saving = true;
    try {
      await store.recordDeposit(numeric, null, note.trim() || 'Extra deposit');
      dialogEl?.close();
    } catch (err) {
      formError = formatErrorMessage(err, 'Could not log deposit');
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
      <h1 id="deposit-dialog-heading" class="m-0 text-[16px] font-medium text-ink">
        Add extra cash
      </h1>
      <button type="button" class="ps-icon-btn" aria-label="Close" onclick={() => dialogEl?.close()}>
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>

    <form class="flex flex-col gap-3.5" onsubmit={handleSubmit} novalidate>
      <div class="flex flex-col gap-1.5">
        <label for="deposit-amount-field" class="text-[12px] font-medium text-ink-secondary">
          Amount ({store.data.currency})
        </label>
        <input
          id="deposit-amount-field"
          type="number"
          class="ps-input h-12 text-[18px] font-mono font-medium tabular"
          placeholder="100"
          min="1"
          step="any"
          required
          bind:value={amount}
        />
        <div class="flex flex-wrap gap-1.5 pt-1">
          {#each quickPresets as preset (preset)}
            <button type="button" class="ps-chip font-mono tabular" onclick={() => addQuick(preset)}>
              +{store.data.currency}{preset}
            </button>
          {/each}
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="deposit-note-field" class="text-[12px] font-medium text-ink-secondary">
          Where's it from? (optional)
        </label>
        <input
          id="deposit-note-field"
          type="text"
          class="ps-input"
          placeholder="Birthday money, side gig, or leftover baon"
          maxlength="48"
          bind:value={note}
        />
      </div>

      {#if formError}
        <div role="alert" class="px-3 py-2 rounded-[8px] bg-danger-soft text-danger text-[12px] font-medium">
          {formError}
        </div>
      {/if}

      <div class="flex items-center justify-end gap-2 pt-2">
        <button type="button" class="ps-btn-secondary h-9 px-3.5 text-[13px]" onclick={() => dialogEl?.close()}>
          Cancel
        </button>
        <button type="submit" class="ps-btn-primary h-9 px-4 text-[13px]" disabled={saving}>
          Add to jar
        </button>
      </div>
    </form>
  </div>
</dialog>
