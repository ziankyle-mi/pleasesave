/**
 * Progressive-enhancement light-dismiss fallback for <dialog closedby="any">
 * on browsers without native HTMLDialogElement.prototype.closedBy support.
 */
export function installLightDismissFallback(dialogs: Array<HTMLDialogElement | null>): () => void {
  if (typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }

  const activeDialogs = dialogs.filter((d): d is HTMLDialogElement => Boolean(d));
  const cleanups: Array<() => void> = [];

  const isOutside = (e: PointerEvent, dlg: HTMLDialogElement): boolean => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  for (const dlg of activeDialogs) {
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e, dlg);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e, dlg)) dlg.close();
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    cleanups.push(() => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    });
  }

  return () => cleanups.forEach((fn) => fn());
}
