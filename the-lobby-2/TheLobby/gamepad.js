// © B34N5 2026. All rights reserved.
// Standard Gamepad API: left stick walk, right stick look, A jump, X interact, B/Y view.
const DEAD = 0.18;
const axis = v => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)));

export function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null;
  for (const p of pads) if (p && p.connected) { gp = p; break; }
  if (!gp) return { mx: 0, mz: 0, lookX: 0, lookY: 0, jump: false, use: false, view: false, any: false };
  const mx = axis(gp.axes[0] || 0);
  const mz = -axis(gp.axes[1] || 0);
  const lookX = axis(gp.axes[2] || 0);
  const lookY = axis(gp.axes[3] || 0);
  const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  return {
    mx, mz, lookX, lookY,
    jump: btn(0),
    use: btn(2),
    view: btn(3) || btn(1),
    any: Math.hypot(mx, mz) > 0 || Math.hypot(lookX, lookY) > 0 || btn(0) || btn(1) || btn(2) || btn(3)
  };
}

export function edge(prev, now) {
  return !!now && !prev;
}
