// On-screen buttons (multi-touch) + keyboard (for testing on a computer).
// Produces { steer, gas, brake } each frame.

export function createControls(root, { autoGas = false } = {}) {
  const held = { left: 0, right: 0, gas: 0, brake: 0 };
  const keys = { left: false, right: false, gas: false, brake: false };
  const active = new Map(); // pointerId -> action

  for (const btn of root.querySelectorAll('[data-action]')) {
    const action = btn.dataset.action;
    const down = (e) => {
      e.preventDefault();
      active.set(e.pointerId, action);
      held[action]++;
      btn.classList.add('pressed');
    };
    const up = (e) => {
      if (active.get(e.pointerId) !== action) return;
      active.delete(e.pointerId);
      held[action] = Math.max(0, held[action] - 1);
      if (!held[action]) btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const keyMap = {
    ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
    ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake',
  };
  const onKey = (isDown) => (e) => {
    const a = keyMap[e.key];
    if (!a) return;
    keys[a] = isDown;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  const state = { autoGas };
  return {
    setAutoGas(v) { state.autoGas = v; },
    read() {
      const L = held.left || keys.left, R = held.right || keys.right;
      const brake = held.brake || keys.brake ? 1 : 0;
      const gas = brake ? 0 : (state.autoGas || held.gas || keys.gas ? 1 : 0);
      return { steer: (R ? 1 : 0) - (L ? 1 : 0), gas, brake };
    },
  };
}
