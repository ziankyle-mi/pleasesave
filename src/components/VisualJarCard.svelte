<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Check, ChevronDown, ChevronUp, ImagePlus, Pencil, Plus, Undo2 } from 'lucide-svelte';
  import GoalIcon from './GoalIcon.svelte';
  import { formatMoney, formatShortDate, formatTargetDate } from '../lib/format';
  import { isGoalIconId } from '../lib/icons';
  import { getScheduledHabitsForDate } from '../lib/projection';
  import { store } from '../lib/store.svelte';

  interface Props {
    onAddGoal: () => void;
    onEditGoal: (goalId: string) => void;
    onAddHabit: () => void;
    onOpenDeposit: () => void;
  }

  let { onAddGoal, onEditGoal, onAddHabit, onOpenDeposit }: Props = $props();
  let activityOpen = $state(false);
  let showAllLogs = $state(false);
  let justSavedId = $state<string | null>(null);
  let savedPulseTimer: ReturnType<typeof setTimeout> | null = null;

  function logHabitDeposit(habitId: string, amount: number, name: string): void {
    store.recordDeposit(amount, habitId, name);
    justSavedId = habitId;
    if (savedPulseTimer) clearTimeout(savedPulseTimer);
    savedPulseTimer = setTimeout(() => {
      justSavedId = null;
    }, 1100);
  }

  onDestroy(() => {
    if (savedPulseTimer) clearTimeout(savedPulseTimer);
  });

  const currency = $derived(store.data.currency);
  const goal = $derived(store.primaryGoal);
  const proj = $derived(goal ? store.projections[goal.id] : undefined);
  const imgSrc = $derived(goal?.imageId && !isGoalIconId(goal.imageId) ? store.imageUrls[goal.imageId] : null);
  const iconId = $derived(goal?.imageId && isGoalIconId(goal.imageId) ? goal.imageId : null);

  const remaining = $derived(
    goal ? Math.max(0, Math.round((goal.targetAmount - goal.savedAmount) * 100) / 100) : 0
  );
  const pct = $derived(
    goal ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100)) : 0
  );
  const isFunded = $derived(Boolean(goal && (goal.status === 'funded' || remaining <= 0)));

  // Cross-browser GPU-composited translateY on a single seamless SVG wave (zero seam on all engines)
  const liquidOffsetPct = $derived(pct <= 0 ? 102 : pct >= 100 ? -4 : Math.round((100 - pct) * 0.92));

  const orderedHabits = $derived.by(() => {
    const active = store.data.habits.filter((h) => h.active && h.amount > 0);
    const todayIds = new Set(getScheduledHabitsForDate(active, new Date()).map((h) => h.id));
    return [
      ...active.filter((h) => todayIds.has(h.id)),
      ...active.filter((h) => !todayIds.has(h.id))
    ];
  });

  const primaryHabit = $derived(orderedHabits[0] ?? null);
  const secondaryHabits = $derived(orderedHabits.slice(1));
  const primaryLoggedToday = $derived(
    Boolean(primaryHabit && store.loggedTodayIds.has(primaryHabit.id))
  );
  const nextQueued = $derived(store.queuedGoals[0] ?? null);
  const visibleLogs = $derived(showAllLogs ? store.data.logs : store.data.logs.slice(0, 5));
</script>

<section class="flex flex-col gap-5" aria-label="Active savings jar">
  {#if !goal}
    <div
      class="bg-sheet rounded-[24px] border border-line p-7 flex flex-col items-center text-center gap-4 ps-fade-up"
      style="box-shadow: var(--card-shadow);"
    >
      <img
        src="/logo.png"
        alt="PleaseSave"
        class="h-14 w-auto object-contain select-none"
      />
      <h2 class="m-0 text-[18px] font-bold tracking-[-0.02em] text-ink">
        What are you saving for?
      </h2>
      <button type="button" class="ps-pill-primary w-full max-w-[240px]" onclick={onAddGoal}>
        <Plus size={16} strokeWidth={2} />
        <span>Add a goal</span>
      </button>
    </div>
  {:else}
    <!-- Signature Square White-Framed Visual Jar -->
    {#key store.lastDepositFlash?.kind === 'add' ? store.lastDepositFlash.id : 0}
      <div class="jar-outer-frame {store.lastDepositFlash?.kind === 'add' ? 'jar-frame-pulse' : ''}">
        <div
          class="jar-glass-well"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="{goal.title} savings progress: {pct}% funded"
        >
          {#if imgSrc}
            <img
              src={imgSrc}
              alt={goal.title}
              class="w-full h-full object-cover block select-none"
            />
          {:else if iconId}
            <div class="w-full h-full flex items-center justify-center text-ink/80">
              <GoalIcon {iconId} size={112} strokeWidth={1.25} />
            </div>
          {:else}
            <button
              type="button"
              class="w-full h-full bg-transparent border-0 flex flex-col items-center justify-center gap-2 text-ink-muted hover:text-ink cursor-pointer transition-colors duration-150 focus-visible:(outline-2 outline-offset--4 outline-[var(--pine)])"
              onclick={() => onEditGoal(goal.id)}
            >
              <ImagePlus size={28} strokeWidth={1.5} />
              <span class="text-[13px] font-medium">Tap to add a photo or icon</span>
            </button>
          {/if}

          {#if pct > 0}
            <svg
              class="jar-liquid-svg"
              style="transform: translateY({liquidOffsetPct}%);"
              viewBox="0 0 400 440"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="jarLiquidGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--jar-top)" />
                  <stop offset="100%" stop-color="var(--jar-bottom)" />
                </linearGradient>
              </defs>
              <path
                d="M 0 36 C 110 10, 250 62, 400 24 L 400 440 L 0 440 Z"
                fill="url(#jarLiquidGrad)"
              />
              {#if pct < 100}
                <path
                  d="M 0 36 C 110 10, 250 62, 400 24"
                  fill="none"
                  stroke="var(--jar-rim)"
                  stroke-width="2.5"
                  stroke-linecap="round"
                />
              {/if}
            </svg>
          {/if}

          {#if store.lastDepositFlash}
            {#key store.lastDepositFlash.id}
              <div
                class="pointer-events-none absolute left-1/2 bottom-6 z-10 px-3.5 py-1.5 rounded-full text-[13px] font-semibold tabular shadow-md {store.lastDepositFlash.kind === 'add' ? 'jar-deposit-pop bg-pine-deep text-white' : 'jar-undo-pop bg-sheet/95 text-ink border border-line-strong'}"
                aria-hidden="true"
              >
                {store.lastDepositFlash.kind === 'add' ? '+' : '−'}{formatMoney(store.lastDepositFlash.amount, currency)}
              </div>
            {/key}
          {/if}
        </div>
      </div>
    {/key}

    <!-- Clean Uncluttered Hierarchy -->
    <div class="flex flex-col gap-1 px-0.5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="m-0 text-[20px] font-bold tracking-[-0.02em] text-ink truncate">
          {goal.title}
        </h2>
        <div class="flex items-center gap-1 shrink-0">
          <span class="text-[13px] font-semibold text-ink-muted tabular">{pct}%</span>
          <button
            type="button"
            class="ps-icon-btn w-9 h-9 -mr-1.5 shrink-0"
            aria-label="Edit {goal.title}"
            title="Edit goal"
            onclick={() => onEditGoal(goal.id)}
          >
            <Pencil size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {#key store.etaPulseKey}
        <div
          class="text-[31px] leading-[1.1] font-bold tracking-[-0.03em] tabular {store.etaPulseKey > 0 ? 'ps-num-bump' : ''} {isFunded ? 'text-pine-ink' : proj?.status === 'no_habits' ? 'text-ink-muted text-[20px] font-semibold' : 'text-ink'}"
        >
          {formatTargetDate(proj)}
        </div>
      {/key}

      <div class="text-[14px] text-ink-secondary tabular mt-1">
        {formatMoney(goal.savedAmount, currency)} of {formatMoney(goal.targetAmount, currency)}{#if !isFunded}
          <span> · {formatMoney(remaining, currency)} left</span>{#if proj?.status === 'projected'}
            <span> · {proj.savingDaysLeft} {proj.savingDaysLeft === 1 ? 'day' : 'days'}</span>
          {:else if proj?.status === 'no_habits'}
            <span> · add a habit below</span>
          {/if}
        {:else}
          <span> · ready to buy</span>
        {/if}
      </div>
    </div>

    <!-- Action Pills or Funded Confirmation -->
    {#if isFunded}
      <div class="rounded-[18px] p-4 bg-pine-soft border border-[var(--pine-border)] flex flex-col gap-3 ps-fade-up ps-pill-flash">
        <div class="space-y-0.5">
          <div class="text-[14px] font-semibold text-pine-ink">
            You saved {formatMoney(goal.targetAmount, currency)}
          </div>
          <div class="text-[12px] text-ink-secondary">
            {#if nextQueued}
              Next up: {nextQueued.title} ({formatMoney(nextQueued.savedAmount, currency)} of {formatMoney(nextQueued.targetAmount, currency)})
            {:else}
              Add your next goal below whenever you're ready
            {/if}
          </div>
        </div>
        <button
          type="button"
          class="ps-pill-pine w-full"
          onclick={() => store.buyFundedGoal(goal.id)}
        >
          <Check size={16} strokeWidth={2} />
          <span>{nextQueued ? 'Bought it, start next' : 'Bought it'}</span>
        </button>
      </div>
    {:else if primaryHabit}
      <div class="flex flex-col gap-2.5">
        <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
          <button
            type="button"
            class="min-w-0 px-4 {justSavedId === primaryHabit.id ? 'ps-pill-pine' : primaryLoggedToday ? 'ps-pill bg-pine-soft text-pine-ink border-[var(--pine-border)] hover:opacity-90' : 'ps-pill-primary'}"
            onclick={() => logHabitDeposit(primaryHabit.id, primaryHabit.amount, primaryHabit.name)}
          >
            {#if justSavedId === primaryHabit.id}
              <Check size={16} strokeWidth={2.4} class="shrink-0" />
              <span class="truncate tabular">Saved {formatMoney(primaryHabit.amount, currency)}</span>
            {:else if primaryLoggedToday}
              <Check size={16} strokeWidth={2.4} class="shrink-0" />
              <span class="truncate tabular">
                Saved today · +{formatMoney(primaryHabit.amount, currency)}
              </span>
            {:else}
              <Plus size={16} strokeWidth={2} class="shrink-0" />
              <span class="truncate tabular">
                Save {formatMoney(primaryHabit.amount, currency)}{#if orderedHabits.length > 1} · {primaryHabit.name}{/if}
              </span>
            {/if}
          </button>

          <button type="button" class="ps-pill-secondary px-5 shrink-0" onclick={onOpenDeposit}>
            <Plus size={15} strokeWidth={2} />
            <span>Extra</span>
          </button>
        </div>

        {#if secondaryHabits.length > 0}
          <div class="flex flex-wrap gap-1.5">
            {#each secondaryHabits as h (h.id)}
              <button
                type="button"
                class="{justSavedId === h.id ? 'ps-chip-active' : 'ps-chip'} tabular"
                onclick={() => logHabitDeposit(h.id, h.amount, h.name)}
              >
                {#if justSavedId === h.id}
                  <Check size={12} strokeWidth={2.4} />
                  <span>Saved {formatMoney(h.amount, currency)}</span>
                {:else}
                  <Plus size={12} strokeWidth={2} />
                  <span>{formatMoney(h.amount, currency)} {h.name}</span>
                  {#if store.loggedTodayIds.has(h.id)}
                    <Check size={12} strokeWidth={2.2} class="text-pine-ink" />
                  {/if}
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {:else}
      <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
        <button type="button" class="ps-pill-primary" onclick={onAddHabit}>
          <Plus size={16} strokeWidth={2} />
          <span>Add a saving habit</span>
        </button>
        <button type="button" class="ps-pill-secondary px-5" onclick={onOpenDeposit}>
          <Plus size={15} strokeWidth={2} />
          <span>Extra</span>
        </button>
      </div>
    {/if}

    <!-- Quiet Recent Deposits Drawer -->
    {#if store.data.logs.length > 0}
      <div class="pt-1">
        <button
          type="button"
          class="w-full flex items-center justify-between bg-transparent border-0 px-0.5 py-1.5 text-[12px] font-medium text-ink-muted hover:text-ink cursor-pointer transition-colors duration-150"
          aria-expanded={activityOpen}
          onclick={() => {
            activityOpen = !activityOpen;
            if (!activityOpen) showAllLogs = false;
          }}
        >
          <span class="tabular">History ({store.data.logs.length})</span>
          <span class="inline-flex items-center gap-1">
            {activityOpen ? 'Hide' : 'Show'}
            {#if activityOpen}
              <ChevronUp size={14} strokeWidth={1.75} />
            {:else}
              <ChevronDown size={14} strokeWidth={1.75} />
            {/if}
          </span>
        </button>

        {#if activityOpen}
          <ul class="list-none m-0 mt-2 p-0 flex flex-col gap-1.5 ps-fade-up">
            {#each visibleLogs as log (log.id)}
              <li class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[14px] bg-sheet border border-line">
                <div class="min-w-0">
                  <div class="text-[13px] font-semibold text-ink truncate">{log.label}</div>
                  <div class="text-[11px] text-ink-muted">
                    {formatShortDate(log.timestamp)}{log.allocations.length > 1 ? ` · split between ${log.allocations.length} goals` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-[13px] font-semibold tabular {log.kind === 'withdrawal' ? 'text-danger' : 'text-pine-ink'}">
                    {log.kind === 'withdrawal' ? '−' : '+'}{formatMoney(log.totalAmount, currency)}
                  </span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 bg-transparent border-0 px-2 h-8 rounded-[8px] text-[12px] text-ink-muted hover:(bg-danger-soft text-danger) cursor-pointer transition-colors duration-150"
                    aria-label="Undo {log.label}"
                    onclick={() => store.undoDeposit(log.id)}
                  >
                    <Undo2 size={13} strokeWidth={1.75} />
                    <span>Undo</span>
                  </button>
                </div>
              </li>
            {/each}
          </ul>

          {#if store.data.logs.length > 5}
            <button
              type="button"
              class="w-full mt-2 py-2 rounded-[12px] border border-line bg-sheet text-[12px] font-medium text-ink-secondary hover:(bg-raised text-ink) cursor-pointer transition-colors duration-150"
              onclick={() => (showAllLogs = !showAllLogs)}
            >
              {showAllLogs ? 'Show recent 5' : `Show all (${store.data.logs.length})`}
            </button>
          {/if}
        {/if}
      </div>
    {/if}
  {/if}
</section>
