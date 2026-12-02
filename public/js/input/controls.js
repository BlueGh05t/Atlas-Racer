// On-screen buttons (multi-touch) + mouse + keyboard.
// Produces { steer, gas, brake } each frame.
//
// Touch: on every touch event we look at where ALL fingers currently are
// (document.elementFromPoint), so a finger can slide from ◀ to ▶ and
// buttons never get "stuck". This is the most reliable approach on iOS Safari.

const CRUISE = 0.7;   // auto-gas cruising speed (fraction of top speed); GO = full speed

export function createControls(root, { autoGas = false } = {}) {
  const buttons = [...root.querySelectorAll('[data-action]')];
  let touchHeld = new Set();
  let mouseHeld = null;
  const keys = { left: false, right: false, gas: false, brake: false };
  const state = { autoGas };

  const actionAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('[data-action]')?.dataset.action;

  function onTouch(e) {
    const inGame = e.target.closest?.('#controls, #game');
    if (!inGame) return;
    e.preventDefault();
    const next = new Set();
    for (const t of e.touches) {
      const a = actionAt(t.clientX, t.clientY);
      if (a) next.add(a);
    }
    touchHeld = next;
    paint();
  }
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    document.addEventListener(type, onTouch, { passive: false });
  }

  // Mouse (computer testing) via pointer events, ignoring touch pointers.
  for (const b of buttons) {
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { mouseHeld = b.dataset.action; paint(); } });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') { mouseHeld = null; paint(); } });

  const keyMap = {
    ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
    ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake', ' ': 'brake',
  };
  const onKey = (isDown) => (e) => {
    const a = keyMap[e.key];
    if (!a) return;
    keys[a] = isDown;
    e.preventDefault();
    paint();
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  const isHeld = (a) => touchHeld.has(a) || mouseHeld === a || keys[a];

  function paint() {
    for (const b of buttons) b.classList.toggle('pressed', isHeld(b.dataset.action));
  }

  return {
    setAutoGas(v) { state.autoGas = v; },
    reset() { touchHeld = new Set(); mouseHeld = null; for (const k in keys) keys[k] = false; paint(); },
    read() {
      const brake = isHeld('brake') ? 1 : 0;
      let gas = isHeld('gas') ? 1 : state.autoGas ? CRUISE : 0;
      if (brake) gas = 0;
      return { steer: (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0), gas, brake };
    },
  };
}
