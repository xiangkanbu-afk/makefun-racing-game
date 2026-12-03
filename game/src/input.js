// Keyboard and mouse input: the held driving keys become a throttle/steer pair each step,
// and one-shot actions (confirm, pause) are latched until the game loop takes them.
// Arrows and WASD both drive; Space is the handbrake, P or Esc pauses, M mutes, R restarts.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'handbrake',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, handbrake: false };
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
    }
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYMAP[event.code];
    if (name) held[name] = false;
  });
  window.addEventListener('blur', () => {
    for (const key of Object.keys(held)) held[key] = false;
  });
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The player's driving input for this step: throttle and steer in -1..1, plus handbrake. */
    driving() {
      return {
        throttle: (held.up ? 1 : 0) + (held.down ? -1 : 0),
        steer: (held.right ? 1 : 0) + (held.left ? -1 : 0),
        handbrake: held.handbrake,
      };
    },
    /** Take the latched one-shot actions (confirm, pause, restart, mute) and clear them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
