// input.js — mouse and keyboard, translated into the plain input record the
// world consumes: a pointer heading (or null) and a keyboard turn direction.

import { VIEW } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.pointerAngle = null;
    this.keys = new Set();
    this.pressed = new Set(); // keys that went down since the last frame
    this.clicked = false;

    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
      const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
      this.pointerAngle = Math.atan2(y - VIEW.centerY, x - VIEW.centerX);
    });
    canvas.addEventListener('pointerdown', () => {
      this.clicked = true;
    });
    window.addEventListener('keydown', (event) => {
      if (['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  // The record world.stepWorld reads each frame.
  frame() {
    let turn = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) turn -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) turn += 1;
    return { pointerAngle: this.pointerAngle, turn };
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  takeClick() {
    const was = this.clicked;
    this.clicked = false;
    return was;
  }

  // Called once per frame after the world and UI have read the edges.
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }
}
