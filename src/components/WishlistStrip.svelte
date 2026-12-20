<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Check, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-svelte';
  import GoalIcon from './GoalIcon.svelte';
  import { formatMoney, formatTargetDate } from '../lib/format';
  import { isGoalIconId } from '../lib/icons';
  import { store } from '../lib/store.svelte';

  interface Props {
    onAddGoal: () => void;
    onEditGoal: (goalId: string) => void;
  }

  let { onAddGoal, onEditGoal }: Props = $props();
  let boughtOpen = $state(false);
  let confirmDeleteId = $state<string | null>(null);
  let confirmTimer: ReturnType<typeof setTimeout> | null = null;

  const currency = $derived(store.data.currency);
  const showSection = $derived(Boolean(store.primaryGoal || store.boughtGoals.length > 0));

  const queuedRows = $derived(
    store.queuedGoals.map((goal) => ({
      goal,
      proj: store.projections[goal.id],
      pct: Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100)),
      imgSrc: goal.imageId && !isGoalIconId(goal.imageId) ? store.imageUrls[goal.imageId] : null,
      iconId: goal.imageId && isGoalIconId(goal.imageId) ? goal.imageId : null
    }))
  );

  function handleFocusGoal(goalId: string): void {
    store.focusGoal(goalId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleRemoveBought(goalId: string): void {
    if (confirmDeleteId !== goalId) {
      confirmDeleteId = goalId;
      if (confirmTimer) clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        confirmDeleteId = null;
      }, 3500);
      return;
    }
    confirmDeleteId = null;
    if (confirmTimer) clearTimeout(confirmTimer);
    store.removeGoal(goalId);
  }

  onDestroy(() => {
    if (confirmTimer) clearTimeout(confirmTimer);
  });
</script>

{#if showSection}
  <section class="flex flex-col gap-3 pt-2 border-t border-line" aria-label="Wishlist queue">
    <div class="flex items-center justify-between gap-2 px-0.5">
      <h2 class="m-0 text-[15px] font-bold text-ink">
        Next up{queuedRows.length > 0 ? ` (${queuedRows.length})` : ''}
      </h2>
      <button
        type="button"
        class="ps-btn-sm h-9 px-3.5 bg-sheet text-ink border-line hover:bg-raised"
        onclick={onAddGoal}
      >
        <Plus size={13} strokeWidth={2} />
        <span>Add goal</span>
      </button>
    </div>

    {#if queuedRows.length > 0}
      <div class="flex flex-col gap-2">
        {#each queuedRows as { goal, proj, pct, imgSrc, iconId } (goal.id)}
          <article
            class="p-3 rounded-[16px] bg-sheet border border-line flex items-center gap-3"
            style="box-shadow: var(--card-shadow);"
          >
            <div class="w-12 h-10 rounded-[10px] bg-raised border border-line overflow-hidden shrink-0 flex items-center justify-center text-ink-secondary">
              {#if imgSrc}
                <img src={imgSrc} alt={goal.title} class="w-full h-full object-cover block" />
              {:else if iconId}
                <GoalIcon {iconId} size={18} strokeWidth={1.6} />
              {:else}
                <img src="/logo.png" alt="" class="h-5 w-auto object-contain select-none opacity-80" aria-hidden="true" />
              {/if}
            </div>

            <div class="min-w-0 flex-1">
              <div class="text-[14px] font-semibold text-ink truncate">{goal.title}</div>
              <div class="text-[12px] text-ink-muted tabular truncate mt-0.5">
                {formatMoney(goal.savedAmount, currency)} / {formatMoney(goal.targetAmount, currency)} ({pct}%) · {proj?.status === 'projected' ? `Est. ${formatTargetDate(proj)}` : 'Queued'}
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                class="ps-btn-sm h-9 px-3 bg-pine-soft text-pine-ink hover:opacity-85"
                onclick={() => handleFocusGoal(goal.id)}
              >
                Save next
              </button>
              <button
                type="button"
                class="ps-icon-btn w-9 h-9 -mr-1"
                aria-label="Edit {goal.title}"
                onclick={() => onEditGoal(goal.id)}
              >
                <Pencil size={14} strokeWidth={1.75} />
              </button>
            </div>
          </article>
        {/each}
      </div>
    {/if}

    {#if store.boughtGoals.length > 0}
      <div class="pt-1">
        <button
          type="button"
          class="w-full flex items-center justify-between bg-transparent border-0 px-0.5 py-1.5 text-[12px] font-medium text-ink-muted hover:text-ink cursor-pointer transition-colors duration-150"
          aria-expanded={boughtOpen}
          onclick={() => (boughtOpen = !boughtOpen)}
        >
          <span>Bought ({store.boughtGoals.length})</span>
          <span class="inline-flex items-center gap-1">
            {boughtOpen ? 'Hide' : 'Show'}
            {#if boughtOpen}
              <ChevronUp size={14} strokeWidth={1.75} />
            {:else}
              <ChevronDown size={14} strokeWidth={1.75} />
            {/if}
          </span>
        </button>

        {#if boughtOpen}
          <div class="flex flex-col gap-1.5 mt-2 ps-fade-up">
            {#each store.boughtGoals as g (g.id)}
              <div class="px-3.5 py-2.5 rounded-[14px] bg-sheet border border-line flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <Check size={14} strokeWidth={2.2} class="text-pine-ink shrink-0" />
                  <span class="text-[13px] font-medium text-ink truncate">{g.title}</span>
                  <span class="text-[12px] text-ink-muted tabular shrink-0">{formatMoney(g.targetAmount, currency)}</span>
                </div>
                {#if confirmDeleteId === g.id}
                  <button
                    type="button"
                    class="ps-btn-sm h-8 px-3 bg-danger-soft text-danger ps-pop"
                    onclick={() => handleRemoveBought(g.id)}
                  >
                    Confirm
                  </button>
                {:else}
                  <button
                    type="button"
                    class="ps-icon-btn w-9 h-9 -mr-1 hover:(bg-danger-soft text-danger)"
                    aria-label="Remove {g.title}"
                    onclick={() => handleRemoveBought(g.id)}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </section>
{/if}
