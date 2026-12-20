const STORAGE_KEY = 'color-scheme';

/**
 * Two-state comfort theme toggle following Modern Web Guidance:
 * - Follows system color scheme by default (no stored value, meta="light dark").
 * - Toggling pins the opposite of the currently rendered scheme.
 * - Toggling back to match system removes the stored override instead of pinning it.
 */
export function toggleColorScheme(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) return;

  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }

  const systemScheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const renderedScheme = stored === 'light' || stored === 'dark' ? stored : systemScheme;
  const targetScheme = renderedScheme === 'dark' ? 'light' : 'dark';

  if (targetScheme === systemScheme) {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    meta.content = 'light dark';
  } else {
    try { localStorage.setItem(STORAGE_KEY, targetScheme); } catch {}
    meta.content = targetScheme;
  }
}

/**
 * Keep color-scheme in sync across open browser tabs.
 */
export function subscribeColorSchemeSync(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark';
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
