// Things over the canvas (a building's name, a finder pin) pass a scroll or a drag on to the camera; a press that stays is
// still their own click. (2026-12-17: they are DOM elements over the canvas, so a wheel or a drag that started on one never
// reached flycam; at a 1440 x 900 laptop view the names alone cover much of the middle of the picture.)
//
// The wheel goes on to the canvas. A press that moves more than DRAG_PX becomes the canvas's drag: the canvas is handed the
// press where it began (flycam.js captures the pointer there), then this move. The press is followed on the window, not by
// capturing the pointer, so a click still lands on the element that was pressed (a pin's button sits inside its wrapper).

export const PASS = {
  DRAG_PX: 6,                          // a press that moves more than this is a drag of the camera, not a click (main.js: 6)
};

const pointer = (type, e, at) => new PointerEvent(type, { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary,
  clientX: at.x, clientY: at.y, screenX: e.screenX, screenY: e.screenY, button: type === 'pointermove' ? -1 : e.button, buttons: e.buttons || 1,
  width: e.width, height: e.height, pressure: e.pressure, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey,
  bubbles: true, cancelable: true, composed: true });

export function passGestures(el, canvas) {
  el.style.touchAction = 'none';
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: e.deltaY, deltaZ: e.deltaZ, deltaMode: e.deltaMode,
      clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey,
      altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true }));
  }, { passive: false });
  el.addEventListener('pointerdown', (down) => {
    const id = down.pointerId, x = down.clientX, y = down.clientY;
    const off = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true); };
    const move = (e) => {
      if (e.pointerId !== id || Math.hypot(e.clientX - x, e.clientY - y) <= PASS.DRAG_PX) return;
      off();
      canvas.dispatchEvent(pointer('pointerdown', down, { x, y }));
      canvas.dispatchEvent(pointer('pointermove', e, { x: e.clientX, y: e.clientY }));
    };
    const end = (e) => { if (e.pointerId === id) off(); };
    addEventListener('pointermove', move, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  });
}
