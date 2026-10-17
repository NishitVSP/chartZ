/** The one place the package writes to the console. */
export function warn(message: string): void {
  console.warn(`[zuttora-charts] ${message}`);
}
