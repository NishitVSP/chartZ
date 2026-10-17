export type Layer = 'main' | 'overlay';
export interface Flags {
  main: boolean;
  overlay: boolean;
}

/**
 * Batches redraws: `invalidate` marks a layer dirty and asks for one animation frame. The frame draws
 * the dirty layers; if the draw says an animation is still running it asks for the next frame itself.
 */
export class Scheduler {
  private flags: Flags = { main: false, overlay: false };
  private handle: number | null = null;
  private draw: (flags: Flags, now: number) => boolean;
  private raf: (cb: (now: number) => void) => number;
  private caf: (handle: number) => void;
  private stopped = false;

  constructor(
    draw: (flags: Flags, now: number) => boolean,
    raf: (cb: (now: number) => void) => number = (cb) => requestAnimationFrame(cb),
    caf: (handle: number) => void = (h) => cancelAnimationFrame(h),
  ) {
    this.draw = draw;
    this.raf = raf;
    this.caf = caf;
  }

  invalidate(layer: Layer): void {
    if (this.stopped) return;
    this.flags[layer] = true;
    if (this.handle === null) this.handle = this.raf(this.frame);
  }

  stop(): void {
    this.stopped = true;
    if (this.handle !== null) this.caf(this.handle);
    this.handle = null;
  }

  private frame = (now: number): void => {
    this.handle = null;
    if (this.stopped) return;
    const flags: Flags = { main: this.flags.main, overlay: this.flags.overlay };
    this.flags.main = false;
    this.flags.overlay = false;
    const again = this.draw(flags, now);
    if (again) {
      this.flags.main = true;
      this.flags.overlay = true;
      if (this.handle === null) this.handle = this.raf(this.frame);
    }
  };
}
