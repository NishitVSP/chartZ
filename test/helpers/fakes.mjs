// Plain-object fakes: a recording CanvasRenderingContext2D and a minimal DOM. No DOM library.

export function recordingCtx() {
  const ops = [];
  const props = {};
  const ctx = new Proxy(
    {},
    {
      get(_, name) {
        if (name === 'ops') return ops;
        if (name === 'props') return props;
        if (name === 'measureText') return (text) => ({ width: String(text).length * 6 });
        if (name === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (typeof name === 'symbol') return undefined;
        if (name in props) return props[name];
        return (...args) => {
          ops.push([name, ...args]);
        };
      },
      set(_, name, value) {
        props[name] = value;
        ops.push(['set:' + name, value]);
        return true;
      },
    },
  );
  return ctx;
}

export function count(ctx, name) {
  return ctx.ops.filter((o) => o[0] === name).length;
}

export function fakeDom({ width = 800, height = 400 } = {}) {
  const docListeners = new Map();
  const doc = {
    visibilityState: 'visible',
    createElement(tag) {
      return fakeEl(tag, doc);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    listenerCount() {
      let n = 0;
      for (const set of docListeners.values()) n += set.size;
      return n;
    },
  };
  const container = fakeEl('div', doc);
  container.rect = { width, height, left: 0, top: 0, right: width, bottom: height };
  return { doc, container };
}

export function fakeEl(tag, doc) {
  const listeners = new Map();
  const el = {
    tag,
    ownerDocument: doc,
    style: { setProperty() {}, cssText: '' },
    children: [],
    parent: null,
    attrs: {},
    _text: '',
    get textContent() {
      return el._text;
    },
    set textContent(v) {
      el._text = v;
      for (const c of el.children) c.parent = null;
      el.children = [];
    },
    tabIndex: -1,
    rect: { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 },
    width: 300,
    height: 150,
    ctx: null,
    append(...nodes) {
      for (const n of nodes) el.appendChild(n);
    },
    appendChild(n) {
      n.parent = el;
      el.children.push(n);
      return n;
    },
    remove() {
      if (el.parent) el.parent.children = el.parent.children.filter((c) => c !== el);
      el.parent = null;
    },
    setAttribute(k, v) {
      el.attrs[k] = v;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    listenerCount() {
      let n = 0;
      for (const set of listeners.values()) n += set.size;
      return n;
    },
    fire(type, event) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
    },
    getBoundingClientRect() {
      return el.rect;
    },
    getContext() {
      if (!el.ctx) el.ctx = recordingCtx();
      return el.ctx;
    },
    setPointerCapture() {},
    releasePointerCapture() {},
    focus() {},
  };
  return el;
}

/** Installs rAF/timer globals the chart expects; `flush(n)` runs queued animation frames. */
export function installBrowserGlobals() {
  const queue = new Map();
  let nextId = 1;
  let clock = 1000;
  const intervals = new Set();
  const saved = {};
  const set = (k, v) => {
    saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  };
  set('requestAnimationFrame', (cb) => {
    const id = nextId++;
    queue.set(id, cb);
    return id;
  });
  set('cancelAnimationFrame', (id) => queue.delete(id));
  set('devicePixelRatio', 1);
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  set('setInterval', (fn, ms) => {
    const h = realSetInterval(fn, ms);
    intervals.add(h);
    return h;
  });
  set('clearInterval', (h) => {
    intervals.delete(h);
    realClearInterval(h);
  });
  return {
    pending: () => queue.size,
    liveIntervals: () => intervals.size,
    now: () => clock,
    /** Run queued frames, advancing the clock by `stepMs` each. */
    flush(max = 20, stepMs = 16) {
      let n = 0;
      while (queue.size > 0 && n < max) {
        const [id, cb] = [...queue][0];
        queue.delete(id);
        clock += stepMs;
        cb(clock);
        n++;
      }
      return n;
    },
    restore() {
      for (const h of intervals) realClearInterval(h);
      for (const [k, d] of Object.entries(saved)) {
        if (d) Object.defineProperty(globalThis, k, d);
        else delete globalThis[k];
      }
    },
  };
}
