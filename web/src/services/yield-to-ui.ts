/** Give the browser a chance to paint between chunks of heavy work. */
export function yieldToUI(ms = 0): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
