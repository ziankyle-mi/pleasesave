<script lang="ts">
  import {
    Bike,
    Camera,
    Cpu,
    Gamepad2,
    Gift,
    Headphones,
    Keyboard,
    Laptop,
    PiggyBank,
    Smartphone,
    Watch
  } from 'lucide-svelte';

  interface Props {
    iconId: string;
    size?: number;
    strokeWidth?: number;
  }

  let { iconId, size = 84, strokeWidth = 1.35 }: Props = $props();
</script>

{#if iconId === 'icon:cpu'}
  <Cpu {size} {strokeWidth} />
{:else if iconId === 'icon:laptop'}
  <Laptop {size} {strokeWidth} />
{:else if iconId === 'icon:smartphone'}
  <Smartphone {size} {strokeWidth} />
{:else if iconId === 'icon:keyboard'}
  <Keyboard {size} {strokeWidth} />
{:else if iconId === 'icon:headphones'}
  <Headphones {size} {strokeWidth} />
{:else if iconId === 'icon:gamepad'}
  <Gamepad2 {size} {strokeWidth} />
{:else if iconId === 'icon:camera'}
  <Camera {size} {strokeWidth} />
{:else if iconId === 'icon:watch'}
  <Watch {size} {strokeWidth} />
{:else if iconId === 'icon:bike'}
  <Bike {size} {strokeWidth} />
{:else if iconId === 'icon:gift'}
  <Gift {size} {strokeWidth} />
{:else}
  <PiggyBank {size} {strokeWidth} />
{/if}
