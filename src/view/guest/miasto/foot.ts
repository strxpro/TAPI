/** Where a message stands on a screen whose own buttons lie at the bottom: just above them, never on them. `say(text, { …overFoot() })`. */
export function overFoot(): { over?: number } {
  const foot = [...document.querySelectorAll('.layer:not([data-away]) .k-footer')].findLast((one) => !one.closest('.sheet-body') && one.clientHeight > 0);
  return foot ? { over: foot.getBoundingClientRect().top } : {};
}
