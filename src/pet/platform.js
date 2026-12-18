// The desktop side (Tauri): cursor, window moves, click-through, settings, AI.
// In a plain browser (for previews) everything falls back to in-page behaviour.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow, cursorPosition, currentMonitor, PhysicalPosition } from '@tauri-apps/api/window';

export const isTauri = '__TAURI_INTERNALS__' in window;

const DEFAULTS = {
  character: 'blob', size: 1, api_key: '', model: 'claude-opus-5-5', language: 'uz',
  screen_enabled: true, wander: true, chatter: true, autostart: false, pos: null,
};

class Platform {
  constructor() {
    this.win = isTauri ? getCurrentWindow() : null;
    this.pos = { x: 0, y: 0 };       // window position, physical px
    this.scale = window.devicePixelRatio || 1;
    this.mouse = { x: -9999, y: -9999 }; // cursor relative to the window, CSS px
    this.cursor = { x: 0, y: 0 };        // cursor on the screen, physical px
    this.ignoring = null;
    this.lastInput = performance.now();
    this.area = null;                 // monitor work area, physical px
    this.moved = false;
    if (!isTauri) {
      const mark = () => { this.lastInput = performance.now(); };
      addEventListener('mousemove', (e) => { this.mouse = { x: e.clientX, y: e.clientY }; mark(); });
      addEventListener('keydown', mark);
      addEventListener('mousedown', mark);
    }
  }

  async init() {
    if (!isTauri) return { ...DEFAULTS, ...Object.fromEntries(new URLSearchParams(location.search)) };
    this.scale = await this.win.scaleFactor();
    await this.refreshPosition();
    await this.refreshArea();
    setInterval(() => this.refreshPosition(), 400);
    setInterval(() => this.refreshArea(), 3000);
    return invoke('get_settings');
  }

  async refreshPosition() {
    if (this.moving || this.flying) return;   // we are moving it ourselves
    const p = await this.win.outerPosition();
    if (p.x !== this.pos.x || p.y !== this.pos.y) this.moved = true;
    this.pos = { x: p.x, y: p.y };
  }

  async refreshArea() {
    const m = await currentMonitor();
    if (!m) return;
    this.scale = m.scaleFactor;
    const wa = m.workArea || { position: m.position, size: m.size };
    this.area = { x: wa.position.x, y: wa.position.y, w: wa.size.width, h: wa.size.height };
  }

  /** Cursor relative to the window (CSS px). */
  async pollCursor() {
    if (!isTauri || this.polling) return this.mouse;
    this.polling = true;
    try {
      const c = await cursorPosition();
      this.cursor = { x: c.x, y: c.y };
      this.mouse = { x: (c.x - this.pos.x) / this.scale, y: (c.y - this.pos.y) / this.scale };
    } catch { /* ignore */ } finally { this.polling = false; }
    return this.mouse;
  }

  async idleSeconds() {
    if (!isTauri) return (performance.now() - this.lastInput) / 1000;
    try { return await invoke('idle_seconds'); } catch { return 0; }
  }

  /** Let clicks pass through the transparent parts of the window. */
  setIgnoreCursor(v) {
    if (!isTauri || this.ignoring === v) return;
    this.ignoring = v;
    this.win.setIgnoreCursorEvents(v);
  }

  startDrag() { if (isTauri) this.win.startDragging(); }

  /** Put the window at (x, y) physical px (used while held and flying). */
  setPos(x, y) {
    if (!isTauri) return;
    this.pos = { x, y };
    this.moving = true;
    this.moved = true;
    this.win.setPosition(new PhysicalPosition(Math.round(x), Math.round(y))).finally(() => { this.moving = false; });
  }

  /** Walk sideways by dx CSS px. Returns false if it hit the edge of the screen. */
  walkBy(dx, widthCss) {
    if (!isTauri || !this.area) return true;
    const nx = this.pos.x + dx * this.scale;
    const minX = this.area.x - widthCss * this.scale * 0.3;
    const maxX = this.area.x + this.area.w - widthCss * this.scale * 0.7;
    if (nx < minX || nx > maxX) return false;
    this.pos.x = nx;
    this.moving = true;
    this.win.setPosition(new PhysicalPosition(Math.round(this.pos.x), Math.round(this.pos.y))).finally(() => { this.moving = false; });
    this.moved = true;
    return true;
  }

  savePosition() {
    if (!isTauri || !this.moved) return;
    this.moved = false;
    invoke('save_position', { x: Math.round(this.pos.x), y: Math.round(this.pos.y) });
  }

  async devOptions() {
    if (!isTauri) return {};
    try { return await invoke('dev_options'); } catch { return {}; }
  }
  log(msg) { if (isTauri) invoke('dev_log', { msg: String(msg) }); }
  devSnapshot(dataUrl) { if (isTauri) invoke('dev_snapshot', { dataUrl }); }

  focus() { if (isTauri) this.win.setFocus(); }
  openSettings() { if (isTauri) invoke('open_settings'); }
  onSettings(cb) { if (isTauri) listen('settings-changed', (e) => cb(e.payload)); }

  quip(mood, hits) {
    if (!isTauri) return Promise.reject('OFF');
    return invoke('quip', { mood, hits });
  }
  daySummary(force = false) {
    if (!isTauri) return Promise.resolve(null);
    return invoke('day_summary', { force });
  }
  localHour() { return isTauri ? invoke('local_hour') : Promise.resolve(new Date().getHours()); }
  listen(lang) {
    if (!isTauri) return Promise.reject('UNSUPPORTED');
    return invoke('listen', { lang });
  }

  ask(question, history, mood, screen) {
    if (!isTauri) return Promise.reject('NO_KEY');
    return invoke('ask', { question, history, mood, screen });
  }
}

export const platform = new Platform();
