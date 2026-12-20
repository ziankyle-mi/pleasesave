<script lang="ts">
  import { Check, Pencil, Plus, Trash2 } from 'lucide-svelte';
  import GoalIcon from './GoalIcon.svelte';
  import { formatMoney, formatTargetDate } from '../lib/format';
  import { isGoalIconId } from '../lib/icons';
  import { store } from '../lib/store.svelte';

  interface Props {
    onAddGoal: () => void;
    onEditGoal: (goalId: string) => void;
  }

  let { onAddGoal, onEditGoal }: Props = $props();
  const currency = $derived(store.data.currency);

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
</script>

<section class="flex flex-col gap-3 pt-2 border-t border-line" aria-label="Wishlist queue">
  <div class="flex items-center justify-between gap-2 px-0.5">
    <h2 class="m-0 text-[15px] font-bold text-ink">
      Next up{queuedRows.length > 0 ? ` (${queuedRows.length})` : ''}
    </h2>
    <button
      type="button"
      class="ps-btn-sm bg-sheet text-ink border-line hover:bg-raised"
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

          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              class="ps-btn-sm h-7 px-2.5 bg-pine-soft text-pine-ink hover:opacity-85"
              onclick={() => handleFocusGoal(goal.id)}
            >
              Save next
            </button>
            <button
              type="button"
              class="ps-icon-btn w-7 h-7"
              aria-label="Edit {goal.title}"
              onclick={() => onEditGoal(goal.id)}
            >
              <Pencil size={13} strokeWidth={1.75} />
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}

  {#if store.boughtGoals.length > 0}
    <details class="pt-1">
      <summary class="text-[12px] font-semibold text-ink-muted cursor-pointer select-none flex items-center justify-between list-none px-0.5">
        <span>Bought ({store.boughtGoals.length})</span>
        <span>Show</span>
      </summary>
      <div class="flex flex-col gap-1.5 mt-2">
        {#each store.boughtGoals as g (g.id)}
          <div class="px-3.5 py-2.5 rounded-[14px] bg-sheet border border-line flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <Check size={14} strokeWidth={2.2} class="text-pine-ink shrink-0" />
              <span class="text-[13px] font-medium text-ink truncate">{g.title}</span>
              <span class="text-[12px] text-ink-muted tabular shrink-0">{formatMoney(g.targetAmount, currency)}</span>
            </div>
            <button
              type="button"
              class="ps-icon-btn w-7 h-7 hover:(bg-danger-soft text-danger)"
              aria-label="Remove {g.title}"
              onclick={() => store.removeGoal(g.id)}
            >
              <Trash2 size={13} strokeWidth={1.75} />
            </button>
          </div>
        {/each}
      </div>
    </details>
  {/if}
</section>
