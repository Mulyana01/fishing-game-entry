// input.js — keyboard, mouse and touch, unified into three verbs the
// game understands: press (and hold), release, and button clicks.
// Hold SPACE / mouse / finger to charge a cast and to reel; tap to
// strike. Buttons drawn by the renderer are hit-tested here.

export class Input {
  // handlers: { press(), release(), button(id), move(x, y), key(code) }
  // getButtons(): the renderer's current clickable rectangles.
  constructor(canvas, handlers, getButtons) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.getButtons = getButtons;
    this.pointerDown = false;
    this.spaceDown = false;

    const toGame = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / rect.width * 1280,
        y: (event.clientY - rect.top) / rect.height * 800,
      };
    };

    canvas.addEventListener('pointermove', (event) => {
      const p = toGame(event);
      handlers.move(p.x, p.y);
    });

    canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const p = toGame(event);
      handlers.move(p.x, p.y);
      const hit = [...getButtons()].reverse()
        .find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      this.pointerDown = true;
      if (hit && hit.id !== 'action') {
        handlers.button(hit.id);
      } else {
        // The big action button — or anywhere on the water — is the
        // press-and-hold verb: charge, strike, reel.
        handlers.press();
      }
    });

    const endPointer = (event) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      handlers.release();
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (event.code === 'Space') {
        event.preventDefault();
        this.spaceDown = true;
        handlers.press();
      } else {
        handlers.key(event.code);
      }
    });
    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space' && this.spaceDown) {
        this.spaceDown = false;
        handlers.release();
      }
    });
  }

  get holding() {
    return this.pointerDown || this.spaceDown;
  }
}
