export interface EnvironmentHooks {
  /** The container's size may have changed. */
  resize(): void;
  /** The screen density changed (another monitor, page zoom). */
  densityChanged(): void;
  /** One second passed while the chart is visible and on screen (redraw the countdown). */
  second(): void;
  /** The tab became visible again. */
  visible(): void;
}

export interface Environment {
  dpr(): number;
  dispose(): void;
}

const currentDpr = (): number => (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

/**
 * Everything the chart watches outside itself: its container's size, the screen density, whether it
 * is on screen and the tab visible, and a one-second timer. `dispose` removes all of it.
 */
export function watchEnvironment(container: HTMLElement, doc: Document, hooks: EnvironmentHooks): Environment {
  let dpr = currentDpr();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => hooks.resize()) : null;
  ro?.observe(container);

  let stopDpr: (() => void) | null = null;
  const watchDpr = (): void => {
    stopDpr?.();
    stopDpr = null;
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(`(resolution: ${dpr}dppx)`);
    const onChange = (): void => {
      dpr = currentDpr();
      hooks.densityChanged();
      watchDpr();
    };
    mq.addEventListener('change', onChange);
    stopDpr = () => mq.removeEventListener('change', onChange);
  };
  watchDpr();

  let onScreen = true;
  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          for (const e of entries) onScreen = e.isIntersecting;
        })
      : null;
  io?.observe(container);

  const timer = setInterval(() => {
    if (onScreen && doc.visibilityState !== 'hidden') hooks.second();
  }, 1000);
  const onVisible = (): void => {
    if (doc.visibilityState !== 'hidden') hooks.visible();
  };
  doc.addEventListener('visibilitychange', onVisible);

  return {
    dpr: () => dpr,
    dispose() {
      clearInterval(timer);
      ro?.disconnect();
      io?.disconnect();
      stopDpr?.();
      doc.removeEventListener('visibilitychange', onVisible);
    },
  };
}
