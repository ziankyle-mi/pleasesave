<script lang="ts">
  import { onMount } from 'svelte';
  import { Check, Moon, Sun, Undo2 } from 'lucide-svelte';
  import DepositDialog from './components/DepositDialog.svelte';
  import GoalDialog from './components/GoalDialog.svelte';
  import HabitBuilderCard from './components/HabitBuilderCard.svelte';
  import HabitDialog from './components/HabitDialog.svelte';
  import VisualJarCard from './components/VisualJarCard.svelte';
  import WishlistStrip from './components/WishlistStrip.svelte';
  import { installLightDismissFallback } from './lib/dialog';
  import { store } from './lib/store.svelte';
  import { subscribeColorSchemeSync, toggleColorScheme } from './lib/theme';

  let goalDialogRef: ReturnType<typeof GoalDialog> | null = $state(null);
  let habitDialogRef: ReturnType<typeof HabitDialog> | null = $state(null);
  let depositDialogRef: ReturnType<typeof DepositDialog> | null = $state(null);

  let goalDialogEl: HTMLDialogElement | null = $state(null);
  let habitDialogEl: HTMLDialogElement | null = $state(null);
  let depositDialogEl: HTMLDialogElement | null = $state(null);

  let editingGoalId = $state<string | null>(null);
  let editingHabitId = $state<string | null>(null);
  let themePulseKey = $state(0);

  function handleThemeToggle(): void {
    toggleColorScheme();
    themePulseKey += 1;
  }

  onMount(() => {
    void store.init();
    const stopLightDismiss = installLightDismissFallback([
      goalDialogEl,
      habitDialogEl,
      depositDialogEl
    ]);
    const stopThemeSync = subscribeColorSchemeSync();

    return () => {
      stopLightDismiss();
      stopThemeSync();
    };
  });

  function openAddGoal(): void {
    editingGoalId = null;
    goalDialogRef?.openFor(null);
  }

  function openEditGoal(id: string): void {
    editingGoalId = id;
    goalDialogRef?.openFor(id);
  }

  function openAddHabit(): void {
    editingHabitId = null;
    habitDialogRef?.openFor(null);
  }

  function openEditHabit(id: string): void {
    editingHabitId = id;
    habitDialogRef?.openFor(id);
  }
</script>

<div class="min-h-dvh bg-canvas text-ink flex flex-col">
  <header class="sticky top-0 z-20 bg-sheet/95 backdrop-blur-md border-b border-line">
    <div class="max-w-[430px] mx-auto px-5 h-14 flex items-center justify-between">
      <div class="flex items-center gap-2">
        {#key store.lastDepositFlash?.kind === 'add' ? store.lastDepositFlash.id : 0}
          <img
            src="/logo.png"
            alt=""
            class="h-7 w-auto object-contain select-none shrink-0 {store.lastDepositFlash?.kind === 'add' ? 'ps-piggy-hop' : ''}"
            aria-hidden="true"
          />
        {/key}
        <span class="text-[19px] font-bold tracking-[-0.03em] text-ink">PleaseSave</span>
      </div>

      <button type="button" class="ps-icon-btn text-ink" onclick={handleThemeToggle}>
        {#key themePulseKey}
          <span class="theme-to-dark {themePulseKey > 0 ? 'ps-pop' : ''}">
            <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span class="visually-hidden">Switch to dark theme</span>
          </span>
          <span class="theme-to-light {themePulseKey > 0 ? 'ps-pop' : ''}">
            <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
            <span class="visually-hidden">Switch to light theme</span>
          </span>
        {/key}
      </button>
    </div>
  </header>

  <main class="w-full max-w-[430px] mx-auto px-5 pt-5 pb-12 flex flex-col gap-7">
    <VisualJarCard
      onAddGoal={openAddGoal}
      onEditGoal={openEditGoal}
      onAddHabit={openAddHabit}
      onOpenDeposit={() => depositDialogRef?.open()}
    />

    <HabitBuilderCard onAddHabit={openAddHabit} onEditHabit={openEditHabit} />
    <WishlistStrip onAddGoal={openAddGoal} onEditGoal={openEditGoal} />
  </main>

  {#if store.toast}
    {#key store.toast.id}
      <div
        role="status"
        aria-live="polite"
        class="ps-toast fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[min(390px,calc(100vw-32px))] px-4 py-3 rounded-full bg-action-bg text-action-ink text-[13px] font-medium shadow-lg flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2 min-w-0">
          {#if store.toast.tone === 'success'}
            <span class="w-4.5 h-4.5 rounded-full bg-pine text-white inline-flex items-center justify-center shrink-0" aria-hidden="true">
              <Check size={11} strokeWidth={2.5} />
            </span>
          {/if}
          <span class="truncate">{store.toast.message}</span>
        </div>
        {#if store.toast.undoTxId}
          <button
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/16 dark:bg-black/16 border-0 text-inherit text-[12px] font-semibold cursor-pointer shrink-0 hover:opacity-85 active:scale-95 transition-[opacity,transform] duration-150"
            onclick={() => store.toast?.undoTxId && store.undoDeposit(store.toast.undoTxId)}
          >
            <Undo2 size={12} strokeWidth={2} />
            <span>Undo</span>
          </button>
        {/if}
      </div>
    {/key}
  {/if}
</div>

<GoalDialog
  bind:this={goalDialogRef}
  bind:dialogEl={goalDialogEl}
  {editingGoalId}
  onClose={() => (editingGoalId = null)}
/>

<HabitDialog
  bind:this={habitDialogRef}
  bind:dialogEl={habitDialogEl}
  {editingHabitId}
  onClose={() => (editingHabitId = null)}
/>

<DepositDialog bind:this={depositDialogRef} bind:dialogEl={depositDialogEl} />
