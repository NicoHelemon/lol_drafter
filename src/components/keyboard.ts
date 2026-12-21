export function modalOpen() {
  return !!document.querySelector('dialog[open],[aria-modal="true"]:not(dialog)');
}
export function editing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || !!target.closest('input,textarea,select,[contenteditable],[role="textbox"]'))
  );
}
export function historyKey(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    !(e.ctrlKey || e.metaKey) ||
    e.altKey ||
    editing(e.target) ||
    modalOpen()
  )
    return;
  const k = e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (k === 'y' && !e.shiftKey) return 'redo';
}
