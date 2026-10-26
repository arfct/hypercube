// Shortcut tags show the letter the user's layout puts on each physical key: <kbd data-code="KeyF">
// reads the layout map where the browser offers it (Chromium), and keeps its QWERTY text elsewhere.
export async function labelShortcuts() {
  const map = await navigator.keyboard?.getLayoutMap?.().catch(() => null);
  if (!map) return;
  for (const el of document.querySelectorAll("kbd[data-code]")) {
    const ch = map.get(el.dataset.code);
    if (ch) el.textContent = ch.length === 1 ? ch.toUpperCase() : ch;
  }
}
