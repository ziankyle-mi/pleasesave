<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ImagePlus, Trash2, Upload, X } from 'lucide-svelte';
  import GoalIcon from './GoalIcon.svelte';
  import { formatTargetDate } from '../lib/format';
  import { GOAL_ICONS, isGoalIconId } from '../lib/icons';
  import { projectGoal } from '../lib/projection';
  import { formatErrorMessage, validateAndCompressImage } from '../lib/security';
  import { store } from '../lib/store.svelte';

  interface Props {
    dialogEl?: HTMLDialogElement | null;
    editingGoalId: string | null;
    onClose: () => void;
  }

  let { dialogEl = $bindable(null), editingGoalId, onClose }: Props = $props();

  let title = $state('');
  let targetAmount = $state('');
  let startingBalance = $state('0');
  let previewUrl = $state<string | null>(null);
  let newPhoto = $state<{ file: File; dataUrl: string } | null>(null);
  let selectedIconId = $state<string | null>(null);
  let removePhoto = $state(false);
  let formError = $state<string | null>(null);
  let errorSeq = $state(0);
  let uploading = $state(false);
  let saving = $state(false);
  let confirmingDelete = $state(false);
  let confirmTimer: ReturnType<typeof setTimeout> | null = null;
  let titleInputEl: HTMLInputElement | null = $state(null);

  function resetDeleteConfirm(): void {
    confirmingDelete = false;
    if (confirmTimer) clearTimeout(confirmTimer);
  }

  onDestroy(() => {
    if (confirmTimer) clearTimeout(confirmTimer);
  });

  const existingGoal = $derived(
    editingGoalId ? store.data.goals.find((g) => g.id === editingGoalId) ?? null : null
  );

  export function openFor(goalId: string | null): void {
    const found = goalId ? store.data.goals.find((g) => g.id === goalId) ?? null : null;
    title = found ? found.title : '';
    targetAmount = found ? String(found.targetAmount) : '';
    startingBalance = found ? String(found.startingBalance) : '0';

    if (found?.imageId && isGoalIconId(found.imageId)) {
      selectedIconId = found.imageId;
      previewUrl = null;
    } else {
      selectedIconId = null;
      previewUrl = found?.imageId ? store.imageUrls[found.imageId] ?? null : null;
    }

    newPhoto = null;
    removePhoto = false;
    formError = null;
    resetDeleteConfirm();
    dialogEl?.showModal();
    requestAnimationFrame(() => titleInputEl?.focus({ preventScroll: true }));
  }

  const liveEtaText = $derived.by(() => {
    const price = Number(targetAmount) || 0;
    const start = Math.max(0, Number(startingBalance) || 0);
    if (price <= 0) return null;
    const rem = Math.max(0, price - start);
    const proj = projectGoal(rem, store.data.habits, {
      today: new Date(),
      loggedHabitIdsToday: store.loggedTodayIds
    });
    if (proj.status === 'funded') return 'You already have enough saved for this';
    if (proj.status === 'projected') {
      return `Around ${formatTargetDate(proj)} · ${proj.savingDaysLeft} saving ${proj.savingDaysLeft === 1 ? 'day' : 'days'}`;
    }
    if (proj.status === 'no_habits') return 'Add a habit next to see your target date';
    return 'Takes over 10 years at this pace';
  });

  async function handleFileChange(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    formError = null;
    uploading = true;
    try {
      const safe = await validateAndCompressImage(file);
      newPhoto = { file: safe.file, dataUrl: safe.dataUrl };
      previewUrl = safe.dataUrl;
      selectedIconId = null;
      removePhoto = false;
    } catch (err) {
      formError = formatErrorMessage(err, 'Could not validate image');
    } finally {
      uploading = false;
    }
  }

  function pickIcon(id: string): void {
    selectedIconId = selectedIconId === id ? null : id;
    if (selectedIconId) {
      previewUrl = null;
      newPhoto = null;
      removePhoto = false;
    } else {
      removePhoto = true;
    }
  }

  function handleRemoveVisual(): void {
    previewUrl = null;
    newPhoto = null;
    selectedIconId = null;
    removePhoto = true;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;
    if (!title.trim()) {
      formError = 'Enter what you are saving for';
      errorSeq += 1;
      return;
    }
    const numericPrice = Number(targetAmount);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      formError = 'Enter a target price greater than 0';
      errorSeq += 1;
      return;
    }

    saving = true;
    try {
      await store.saveGoal({
        id: existingGoal?.id,
        title,
        targetAmount: numericPrice,
        startingBalance: Math.max(0, Number(startingBalance) || 0),
        newPhoto,
        selectedIconId,
        removePhoto
      });
      dialogEl?.close();
      onClose();
    } catch (err) {
      formError = formatErrorMessage(err, 'Could not save goal');
    } finally {
      saving = false;
    }
  }

  function handleDelete(): void {
    if (!existingGoal) return;
    if (!confirmingDelete) {
      confirmingDelete = true;
      if (confirmTimer) clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        confirmingDelete = false;
      }, 4000);
      return;
    }
    resetDeleteConfirm();
    store.removeGoal(existingGoal.id);
    dialogEl?.close();
    onClose();
  }
</script>

<dialog
  bind:this={dialogEl}
  class="ps-dialog"
  closedby="any"
  aria-labelledby="goal-dialog-heading"
  onclose={() => {
    if (dialogEl) dialogEl.returnValue = '';
    resetDeleteConfirm();
    onClose();
  }}
>
  <div class="ps-dialog-inner">
    <div class="flex items-center justify-between mb-4">
      <h1 id="goal-dialog-heading" class="m-0 text-[16px] font-semibold tracking-[-0.01em] text-ink">
        {existingGoal ? 'Edit goal' : 'Add goal'}
      </h1>
      <button type="button" class="ps-icon-btn w-8 h-8" aria-label="Close" onclick={() => dialogEl?.close()}>
        <X size={16} strokeWidth={1.6} />
      </button>
    </div>

    <form class="flex flex-col gap-4" onsubmit={handleSubmit} novalidate>
      <!-- Photo Upload with Magic-Byte Verification -->
      <div class="flex flex-col gap-2">
        <label for="goal-photo-input" class="text-[12px] font-medium text-ink-secondary">
          Photo or icon
        </label>
        <div class="relative aspect-[16/9] rounded-[16px] border border-dashed border-line-strong bg-canvas overflow-hidden flex items-center justify-center hover:border-pine transition-colors duration-150">
          {#if previewUrl}
            <img src={previewUrl} alt="Selected goal" class="w-full h-full object-cover block ps-fade-up" />
          {:else if selectedIconId}
            {#key selectedIconId}
              <div class="flex items-center justify-center text-ink ps-pop">
                <GoalIcon iconId={selectedIconId} size={56} strokeWidth={1.4} />
              </div>
            {/key}
          {:else}
            <div class="flex flex-col items-center gap-1.5 text-ink-muted text-center px-4">
              {#if uploading}
                <Upload size={18} strokeWidth={1.6} />
                <span class="text-[13px] font-medium">Checking photo...</span>
              {:else}
                <ImagePlus size={22} strokeWidth={1.5} />
                <span class="text-[13px] font-medium text-ink-secondary">Upload a photo</span>
              {/if}
            </div>
          {/if}
          <input
            id="goal-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="absolute inset-0 opacity-0 cursor-pointer"
            onchange={handleFileChange}
          />
        </div>

        <!-- Open-source Lucide SVG Icon Picker -->
        <div class="flex flex-col gap-1.5 pt-0.5">
          <div class="flex items-center justify-between">
            <span class="text-[12px] font-medium text-ink-muted">Or pick an icon</span>
            {#if previewUrl || selectedIconId}
              <button
                type="button"
                class="bg-transparent border-0 p-0 text-[12px] font-medium text-danger hover:underline cursor-pointer"
                onclick={handleRemoveVisual}
              >
                Clear
              </button>
            {/if}
          </div>
          <div class="grid grid-cols-5 gap-2">
            {#each GOAL_ICONS as item (item.id)}
              <button
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-pressed={selectedIconId === item.id}
                class="h-10 rounded-[10px] border flex items-center justify-center cursor-pointer transition-[background-color,border-color,color,transform] duration-150 active:scale-95 focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)]) {selectedIconId === item.id ? 'bg-pine-deep text-white border-pine-deep' : 'bg-sheet text-ink-secondary border-line-strong hover:(bg-raised text-ink)'}"
                onclick={() => pickIcon(item.id)}
              >
                <GoalIcon iconId={item.id} size={18} strokeWidth={1.6} />
              </button>
            {/each}
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="goal-title-field" class="text-[12px] font-medium text-ink-secondary">
          What do you want to buy?
        </label>
        <input
          bind:this={titleInputEl}
          id="goal-title-field"
          type="text"
          class="ps-input"
          placeholder="RTX 3060 GPU"
          maxlength="60"
          required
          bind:value={title}
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="goal-price-field" class="text-[12px] font-medium text-ink-secondary">
            Target price
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-medium text-ink-muted" aria-hidden="true">
              {store.data.currency}
            </span>
            <input
              id="goal-price-field"
              type="number"
              inputmode="decimal"
              class="ps-input pl-8 tabular font-medium"
              placeholder="7000"
              min="1"
              step="any"
              required
              bind:value={targetAmount}
            />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="goal-start-field" class="text-[12px] font-medium text-ink-secondary">
            Already saved
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-medium text-ink-muted" aria-hidden="true">
              {store.data.currency}
            </span>
            <input
              id="goal-start-field"
              type="number"
              inputmode="decimal"
              class="ps-input pl-8 tabular font-medium"
              placeholder="0"
              min="0"
              step="any"
              bind:value={startingBalance}
            />
          </div>
        </div>
      </div>

      {#if liveEtaText}
        <div class="px-3.5 py-2.5 rounded-[12px] bg-pine-soft text-[13px] font-medium text-pine-ink tabular text-center">
          {liveEtaText}
        </div>
      {/if}

      {#if formError}
        {#key errorSeq}
          <div role="alert" class="ps-shake px-3.5 py-2.5 rounded-[10px] bg-danger-soft text-danger text-[12px] font-medium">
            {formError}
          </div>
        {/key}
      {/if}

      <div class="flex items-center justify-between gap-2 pt-2 border-t border-line">
        {#if existingGoal}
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
          <button type="submit" class="ps-btn-primary h-10 px-4.5 text-[13px]" disabled={saving || uploading}>
            {existingGoal ? 'Update' : 'Save goal'}
          </button>
        </div>
      </div>
    </form>
  </div>
</dialog>
