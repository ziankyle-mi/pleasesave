import { defineConfig, presetUno, presetWebFonts } from 'unocss';

export default defineConfig({
  presets: [
    presetUno(),
    presetWebFonts({
      provider: 'google',
      fonts: {
        sans: {
          name: 'Plus Jakarta Sans',
          weights: ['400', '500', '600', '700']
        }
      }
    })
  ],
  theme: {
    colors: {
      canvas: 'var(--canvas)',
      sheet: 'var(--sheet)',
      raised: 'var(--raised)',
      inset: 'var(--inset)',
      ink: {
        DEFAULT: 'var(--ink)',
        secondary: 'var(--ink-secondary)',
        muted: 'var(--ink-muted)'
      },
      line: {
        DEFAULT: 'var(--line)',
        strong: 'var(--line-strong)'
      },
      pine: {
        DEFAULT: 'var(--pine)',
        deep: 'var(--pine-deep)',
        soft: 'var(--pine-soft)',
        ink: 'var(--pine-ink)'
      },
      danger: {
        DEFAULT: 'var(--danger)',
        soft: 'var(--danger-soft)'
      },
      action: {
        bg: 'var(--action-bg)',
        ink: 'var(--action-ink)'
      }
    }
  },
  shortcuts: {
    'ps-pill': 'inline-flex items-center justify-center gap-2 rounded-full px-5 h-12 text-[14px] font-semibold cursor-pointer border border-transparent transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)]) disabled:(opacity-45 cursor-not-allowed)',
    'ps-pill-primary': 'ps-pill bg-action-bg text-action-ink hover:opacity-92',
    'ps-pill-secondary': 'ps-pill bg-sheet text-ink border-line-strong hover:bg-raised',
    'ps-pill-pine': 'ps-pill bg-pine-deep text-white hover:opacity-94',
    'ps-btn': 'inline-flex items-center justify-center gap-2 rounded-[10px] px-4 h-10 text-[13px] font-semibold cursor-pointer border border-transparent transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)]) disabled:(opacity-45 cursor-not-allowed)',
    'ps-btn-primary': 'ps-btn bg-action-bg text-action-ink hover:opacity-92',
    'ps-btn-secondary': 'ps-btn bg-sheet text-ink border-line-strong hover:bg-raised',
    'ps-btn-sm': 'inline-flex items-center justify-center gap-1.5 rounded-full px-3 h-8 text-[12px] font-semibold cursor-pointer border border-transparent transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])',
    'ps-input': 'w-full rounded-[10px] border border-line-strong bg-sheet px-3.5 h-10 text-[14px] text-ink placeholder:text-ink-muted transition-[border-color,box-shadow,background-color] duration-150 focus:(outline-none border-pine)',
    'ps-icon-btn': 'inline-flex items-center justify-center w-9 h-9 rounded-full border border-transparent bg-transparent text-ink-muted cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-[0.94] hover:(bg-raised text-ink) focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])',
    'ps-chip': 'inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-sheet px-3 h-8 text-[12px] font-medium text-ink-secondary cursor-pointer transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] hover:(bg-raised text-ink) focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])',
    'ps-chip-active': 'inline-flex items-center gap-1.5 rounded-full border border-[var(--pine-border)] bg-pine-soft px-3 h-8 text-[12px] font-semibold text-pine-ink cursor-pointer transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:(outline-2 outline-offset-2 outline-[var(--pine)])'
  }
});
