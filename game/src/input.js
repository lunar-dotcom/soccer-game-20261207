// input.js — keyboard and mouse state for the match and the menus.
// Movement is WASD/arrows; the mouse aims passes and shots; buttons are
// clickable, and every menu also answers to arrows + Enter.

import { VIEW, screenToWorldX, screenToWorldY } from './config.js';

export const keys = new Set();
export const pressed = new Set(); // keys that went down this frame
export const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, clicked: false, rightClicked: false };
let canvasEl = null;

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'KeyP', 'KeyM', 'KeyU', 'KeyB', 'KeyT', 'Enter', 'Escape',
]);

export function attachInput(canvas, onFirstGesture) {
  canvasEl = canvas;
  let gestured = false;
  const gesture = () => {
    if (!gestured) {
      gestured = true;
      if (onFirstGesture) onFirstGesture();
    }
  };
  window.addEventListener('keydown', (event) => {
    gesture();
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  });
  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    if (event.button === 2) mouse.rightClicked = true;
    else {
      mouse.down = true;
      mouse.clicked = true;
    }
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

export function endInputFrame() {
  pressed.clear();
  mouse.clicked = false;
  mouse.rightClicked = false;
}

export function moveVector() {
  let x = 0;
  let y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x, y, active: len > 0 };
}

export function sprintHeld() {
  return keys.has('ShiftLeft') || keys.has('ShiftRight');
}
export function passPressed() {
  return pressed.has('KeyJ') || mouse.clicked;
}
export function throughPressed() {
  return pressed.has('KeyL') || mouse.rightClicked;
}
export function shootHeld() {
  return keys.has('KeyK');
}
export function shootReleased() {
  return pressed.has('__shootReleased');
}
export function tacklePressed() {
  return pressed.has('Space');
}
export function switchPressed() {
  return pressed.has('KeyQ') || pressed.has('Tab');
}

// The point on the pitch the mouse is aiming at, in metres.
export function aimPoint() {
  return { x: screenToWorldX(mouse.x), y: screenToWorldY(mouse.y) };
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export function skillPressed() {
  return pressed.has('KeyU');
}
export function subPressed() {
  return pressed.has('KeyB');
}
export function tacticsPressed() {
  return pressed.has('KeyT');
}
