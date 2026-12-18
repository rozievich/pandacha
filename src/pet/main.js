import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBlob } from './blob.js';
import { createSpark } from './spark.js';
import { createGhost } from './ghost.js';
import { Brain } from './brain.js';
import { Mood, ACTIVITY_CLIPS } from './mood.js';
import { createProps } from './props.js';
import { appText } from './lines.js';
import { platform, isTauri } from './platform.js';
import { invoke } from '@tauri-apps/api/core';
import './pet.css';

const FOOT = 10;                                   // feet above the window's bottom edge (CSS px)
const BASE = { blob: 0.75, spark: 0.75, ghost: 0.75 };         // character scale at size 1: about 60 px wide
const WALK_SPEED = { blob: 22, spark: 30, ghost: 26 };        // CSS px per second

const canvas = document.getElementById('stage');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubble-text');
const chat = document.getElementById('chat');
const input = document.getElementById('chat-input');
const screenBtn = document.getElementById('screen-btn');

// ---------- scene
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
key.position.set(-0.45, 0.75, 0.55);
scene.add(key);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6);
fill.position.set(0.7, 0.1, 0.6);
scene.add(fill);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
camera.position.z = 500;
const tilt = new THREE.Group();   // whole-body lean (pivot at the feet)
scene.add(tilt);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.left = -w / 2; camera.right = w / 2;
  camera.top = h - FOOT; camera.bottom = -FOOT;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- state
let settings;
let pet = null;          // the current character
let scale = 1;
const brain = new Brain();
const mood = new Mood();
let yaw = 0;
let forcedClip = null;   // preview: ?clip=sad
let history = [];
let speakingUntil = 0;
let chatOpen = false;
let screenOn = false;
let text = appText('uz');

function applySettings(s) {
  const changed = !settings || s.character !== settings.character;
  settings = s;
  mood.character = ['spark', 'ghost'].includes(s.character) ? s.character : 'blob';
  mood.lang = s.language;
  mood.wander = !!s.wander && isTauri;
  mood.chatter = !!s.chatter;
  text = appText(s.language);
  input.placeholder = text.placeholder;
  screenBtn.title = text.screen;
  screenBtn.hidden = !s.screen_enabled;
  if (!s.screen_enabled) setScreen(false);
  scale = (BASE[mood.character] || 0.75) * Math.min(1.6, Math.max(0.6, +s.size || 1));
  if (changed) {
    if (pet) { tilt.remove(pet.root); scene.remove(pet.shadow); }
    pet = mood.character === 'spark' ? createSpark() : mood.character === 'ghost' ? createGhost() : createBlob();
    tilt.add(pet.root);
    scene.add(pet.shadow);
    props?.dispose();
    props = createProps(pet.root, pet.box, pet.eyeHeight);
    history = [];
    brain.hop();
  }
  pet.root.scale.setScalar(scale);
  tilt.scale.setScalar(1);
}

// ---------- layout / hit-testing (CSS px, origin top-left of the window)
function charRect() {
  const w = pet.box.w * scale, h = pet.box.h * scale + brain.hover * scale;
  return { x: innerWidth / 2 - w / 2, y: innerHeight - FOOT - h - lift, w, h };
}
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
function domRect(el) {
  if (el.hidden || el.classList.contains('gone')) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left - 4, y: r.top - 4, w: r.width + 8, h: r.height + 8 };
}
function layoutUi() {
  const top = innerHeight - FOOT - pet.box.h * scale - 10;
  chat.style.bottom = `${innerHeight - top}px`;
  const chatH = chatOpen ? chat.offsetHeight + 8 : 0;
  bubble.style.bottom = `${innerHeight - top + chatH}px`;
}

// ---------- speech bubble
function say(msg, { seconds, error = false, onClick = null } = {}) {
  bubbleText.textContent = msg;
  bubble.classList.toggle('error', error);
  bubble.classList.remove('gone', 'thinking');
  bubble.onclick = onClick || (() => hideBubble());
  const dur = seconds ?? Math.min(25, 4 + msg.length * 0.06);
  speakingUntil = performance.now() + dur * 1000;
  bubble.scrollTop = 0;
}
function thinkingBubble() {
  bubbleText.textContent = text.thinking;
  bubble.classList.remove('gone', 'error');
  bubble.classList.add('thinking');
  bubble.onclick = null;
  speakingUntil = Infinity;
}
function hideBubble() { bubble.classList.add('gone'); speakingUntil = 0; }

// ---------- chat
function openChat() {
  chatOpen = true;
  chat.classList.remove('gone');
  platform.setIgnoreCursor(false);
  platform.focus();
  setTimeout(() => input.focus(), 30);
  mood.attention();
}
function closeChat() {
  chatOpen = false;
  chat.classList.add('gone');
  input.blur();
}
function setScreen(v) {
  screenOn = v;
  screenBtn.classList.toggle('on', v);
}
screenBtn.addEventListener('click', () => setScreen(!screenOn));

// ---------- voice: the mic button (Windows speech recognizer) and reading answers aloud
const micBtn = document.getElementById('mic-btn');
if (isTauri) invoke('voice_supported').then((v) => { micBtn.hidden = !v; }).catch(() => {});
micBtn.addEventListener('click', async () => {
  if (micBtn.classList.contains('listening')) return;
  micBtn.classList.add('listening');
  input.placeholder = text.listening;
  try {
    const heard = (await platform.listen(settings?.language || 'uz')).trim();
    if (heard) { input.value = heard; send(); }
  } catch (e) {
    const msg = String(e);
    say(msg.includes('SPEECH_PRIVACY') ? text.speechPrivacy : msg.includes('NO_MIC') ? text.noMic : text.error + msg.slice(0, 120),
      { error: true, seconds: 10 });
  } finally {
    micBtn.classList.remove('listening');
    input.placeholder = text.placeholder;
  }
});
function speak(msg) {
  if (!settings?.speak || !('speechSynthesis' in window)) return;
  const want = { uz: ['uz', 'tr'], ru: ['ru'], en: ['en'] }[settings.language] || ['en'];
  const voices = speechSynthesis.getVoices();
  const voice = want.map((l) => voices.find((v) => v.lang.toLowerCase().startsWith(l))).find(Boolean);
  if (!voice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(msg.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
  u.voice = voice; u.lang = voice.lang;
  u.pitch = { spark: 1.35, ghost: 1.5 }[mood.character] || 1.15;
  u.rate = { spark: 1.12, ghost: 0.95 }[mood.character] || 1;
  speechSynthesis.speak(u);
}

async function send() {
  const q = input.value.trim();
  if (!q) return;
  input.value = '';
  const withScreen = screenOn;
  setScreen(false);
  closeChat();
  mood.thinking(true);
  thinkingBubble();
  try {
    const reply = await platform.ask(q, history, mood.clip, withScreen);
    history.push({ role: 'user', text: withScreen ? `${q} (ekran rasmi bilan)` : q }, { role: 'assistant', text: reply.text });
    history = history.slice(-12);
    mood.replied(reply.mood, reply.text.length);
    say(reply.text);
    speak(reply.text);
    brain.hop();
  } catch (e) {
    mood.thinking(false);
    const msg = String(e);
    if (msg.includes('QUOTA')) {
      say(text.quota, { error: true, seconds: 10 });
    } else if (msg.includes('NO_KEY') || msg.includes('BAD_KEY') || msg.toLowerCase().includes('api key') || msg.includes('401')) {
      say(text.noKey, { error: true, seconds: 12, onClick: () => { platform.openSettings(); hideBubble(); } });
    } else if (msg.includes('SCREEN_OFF')) {
      say(text.screenOff, { error: true, seconds: 8 });
    } else {
      say(text.error + msg.slice(0, 160), { error: true, seconds: 12 });
    }
  }
}
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  if (e.key === 'Escape') closeChat();
});
document.getElementById('send-btn').addEventListener('click', send);

// ---------- clicks on the character: click = hit ("Voy!"), double-click = chat, drag = move,
// stroking it with the mouse = petting
let down = null;
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !inside({ x: e.clientX, y: e.clientY }, charRect())) return;
  down = { x: e.clientX, y: e.clientY, dragging: false };
});
addEventListener('mousemove', (e) => {
  if (!down || down.dragging) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) {
    down.dragging = true;
    grab();
  }
});
addEventListener('mouseup', (e) => {
  if (!down) return;
  upX = e.clientX;
  const wasDrag = down.dragging;
  down = null;
  if (wasDrag) { release(); return; }
  const now = performance.now();
  if (now - lastClick < 320) {           // second click of a double-click: open the chat instead
    lastClick = 0;
    clearTimeout(clickTimer);
    if (chatOpen) closeChat(); else openChat();
    return;
  }
  lastClick = now;
  const side = upX < innerWidth / 2 ? -1 : 1;
  clickTimer = setTimeout(() => hitPet(side), 240);
});
let lastClick = 0, clickTimer = 0, upX = 0;

const dizzy = document.getElementById('dizzy');
let dizzyUntil = 0;
function hitPet(side) {
  hitTimes.push(performance.now());
  brain.hit(side);
  const line = mood.hit();
  if (line && !chatOpen) say(line, { seconds: 3.5 });
  if (mood.leaving) { mood.leaving = false; setTimeout(() => leaveOffended(), 1400); }
  if (mood.dodge) { mood.dodge = false; dodge = (Math.random() < 0.5 ? -1 : 1) * 90; }   // Arvohcha slips away
  if (mood.sore >= 3.5) dizzyUntil = performance.now() + 2600;
}
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (inside({ x: e.clientX, y: e.clientY }, charRect())) platform.openSettings();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeChat(); hideBubble(); } });

// ---------- held and thrown: the window follows the cursor, then flies with gravity and lands on
// the bottom of the screen (bouncing off the screen edges)
let held = null;       // { offX, offY } cursor offset from the window corner, physical px
let flight = null;     // { vx, vy } physical px / s
let vel = { x: 0, y: 0 };
let spin = 0;
function grab() {
  if (trip) { trip = null; tripScale = 1; lift = 0; }
  mood.walk = null;
  flight = null;
  if (!isTauri) { platform.startDrag(); return; }
  held = { offX: platform.cursor.x - platform.pos.x, offY: platform.cursor.y - platform.pos.y };
  vel = { x: 0, y: 0 };
  if (speakingUntil < performance.now() && !chatOpen) say(mood.line('held'), { seconds: 2.5 });
}
function release() {
  if (!held) { setTimeout(() => platform.savePosition(), 600); return; }
  held = null;
  const k = platform.scale;
  const cap = 4200 * k;
  flight = { vx: Math.max(-cap, Math.min(cap, vel.x)), vy: Math.max(-cap, Math.min(cap, vel.y)), bounces: 0 };
  if (Math.hypot(vel.x, vel.y) > 1300 * k) {
    brain.surprise = 0.8;
    if (!chatOpen) say(mood.line('thrown'), { seconds: 2 });
  }
}
function physics(dt) {
  const k = platform.scale, a = platform.area;
  if (held) {
    const x = platform.cursor.x - held.offX, y = platform.cursor.y - held.offY;
    const vx = (x - platform.pos.x) / Math.max(dt, 1e-3), vy = (y - platform.pos.y) / Math.max(dt, 1e-3);
    vel.x += (vx - vel.x) * 0.45; vel.y += (vy - vel.y) * 0.45;
    if (x !== platform.pos.x || y !== platform.pos.y) platform.setPos(x, y);
    spin += (vel.x / k * -0.00012 - spin) * Math.min(1, dt * 10);      // swings against the motion
    return 'held';
  }
  if (!flight || !a) { spin *= Math.max(0, 1 - dt * 8); return null; }
  const W = innerWidth * k, H = innerHeight * k;
  const minX = a.x - W * 0.3, maxX = a.x + a.w - W * 0.7;
  const floor = a.y + a.h - H, ceil = a.y - H * 0.7;
  let { x, y } = platform.pos;
  flight.vy += 2600 * k * dt;
  x += flight.vx * dt; y += flight.vy * dt;
  spin += flight.vx / k * dt * -0.004;
  if (x < minX || x > maxX) {
    x = x < minX ? minX : maxX;
    if (Math.abs(flight.vx) > 900 * k) {
      brain.hit(x <= minX ? -1 : 1);
      if (!chatOpen) say(mood.line('wall'), { seconds: 2 });
    }
    flight.vx *= -0.55;
  }
  if (y < ceil) { y = ceil; flight.vy = Math.abs(flight.vy) * 0.4; }
  if (y >= floor) {
    y = floor;
    const impact = flight.vy / k;
    if (impact > 260) {
      brain.land(Math.min(1, impact / 1500));
      if (flight.bounces++ === 0 && !chatOpen) {
        if (impact > 1250) { say(mood.line('hardLanding'), { seconds: 3 }); mood.sore += 1; }
        else if (impact > 600 && Math.random() < 0.5) say(mood.line('softLanding'), { seconds: 2.5 });
      }
      flight.vy = -flight.vy * 0.33;
      flight.vx *= 0.7;
    } else {
      flight = null;
      spin = 0;
      platform.setPos(x, y);
      platform.savePosition();
      return null;
    }
  }
  platform.setPos(x, y);
  return 'fly';
}

// ---------- companion: now and then a remark about what you're doing; in the evening, the day's summary
let hitTimes = [];
const rand = (a, b) => a + Math.random() * (b - a);
let nextQuip = performance.now() + rand(4, 8) * 60_000;
let quipping = false;
async function companionTick() {
  const now = performance.now();
  hitTimes = hitTimes.filter((t) => now - t < 5 * 60_000);
  if (!isTauri || quipping || chatOpen || held || flight) return;
  if (speakingUntil > now || mood.asleep || mood.busy || idle > 90) return;
  // evening summary (once a day, after 18:00)
  if (settings?.summary !== false && now > nextSummaryCheck) {
    nextSummaryCheck = now + 10 * 60_000;
    const hour = await platform.localHour().catch(() => 0);
    if (hour >= 18) {
      quipping = true;
      try {
        const text = await platform.daySummary(false);
        if (text) { mood.replied('happy', 40); say(text, { seconds: 45 }); brain.hop(); return; }
      } catch { /* no key, offline, … */ } finally { quipping = false; }
    }
  }
  if (settings?.companion === false || focusing || now < nextQuip) return;
  nextQuip = now + rand(settings?.companion_every_min || 7, (settings?.companion_every_min || 7) * 2) * 60_000;
  quipping = true;
  try {
    const q = await platform.quip(mood.clip, hitTimes.length);
    if (q?.text && !chatOpen && speakingUntil < performance.now()) {
      mood.replied(q.mood, q.text.length);
      say(q.text, { seconds: Math.min(12, 4 + q.text.length * 0.07) });
      speak(q.text);
      history.push({ role: 'assistant', text: q.text });
      history = history.slice(-12);
    }
  } catch { /* quiet: no key, limit reached, nothing in front */ } finally { quipping = false; }
}
let nextSummaryCheck = performance.now() + 60_000;
setInterval(companionTick, 15_000);
window.__companion = { quipNow: () => { nextQuip = 0; return companionTick(); }, summary: () => platform.daySummary(true).then((t) => t && say(t, { seconds: 45 })) };

// ---------- the island asks the pet to say something (prayer / meeting reminders, focus)
let focusing = false;
if (isTauri) {
  import('@tauri-apps/api/event').then(({ listen }) => listen('pet-say', (e) => {
    const { text: msg, mood: m, focus } = e.payload || {};
    if (typeof focus === 'boolean') focusing = focus;
    if (!msg || chatOpen) return;
    if (m) mood.replied(m, msg.length); else brain.hop();
    say(msg, { seconds: Math.min(14, 5 + msg.length * 0.06) });
    speak(msg);
  }));
}

// ---------- trips to the island, like NotchIsland's companion going in and out of the notch:
// a rocket up → it slips inside → peeks out of the island → the island shakes → parachute down.
let props = null;
let dodge = 0;            // CSS px still to slide (Arvohcha slipping away from the cursor)
let turn = 0;             // radians: turned away from you
let trip = null;          // { phase, t, ... }
let tripScale = 1;
let lift = 0;            // CSS px: the pet drawn higher inside its window (macOS keeps windows below the menu bar)
function placeAt(x, y) {
  const wy = Math.max(y, platform.area.y);
  lift = Math.max(0, (wy - y) / platform.scale);
  platform.setPos(x, wy);
}
let dust = false;
const ISLAND_H = 32;      // collapsed island height, CSS px
function fx(kind, extra = {}) {
  if (!isTauri) return;
  import('@tauri-apps/api/event').then(({ emit }) => emit('island-fx', { kind, character: mood.character, ...extra })).catch(() => {});
}
// what this visit is: a short trip (it comes back by itself), or it stays until called —
// because it was hidden from the island, or because it left offended (then it refuses for a while)
let visit = null;         // { stay, offended, grudgeUntil }
function saveVisit() {
  if (visit?.stay) localStorage.setItem('pet-away', JSON.stringify({ ...visit, character: mood.character }));
  else localStorage.removeItem('pet-away');
}
function petState() {
  const where = !trip ? 'desk' : trip.phase === 'inside' || trip.phase === 'shake' ? 'island' : 'travel';
  const grudgeLeft = visit?.grudgeUntil ? Math.max(0, Math.round((visit.grudgeUntil - Date.now()) / 1000)) : 0;
  return { character: mood.character, where, offended: !!visit?.offended && grudgeLeft > 0, grudgeLeft };
}
/** The island's "call" button, or a click on the pet peeking out of the island. */
function callPet() {
  if (!trip) return;
  if (trip.phase !== 'inside') return;
  const st = petState();
  if (st.offended) {                                            // still hurt: it won't come out yet
    fx('say', { text: mood.line('refuse'), offended: true });
    fx('shake');
    return;
  }
  trip.until = 0;
  trip.called = true;
}
/** The island's "hide" button: off it goes to the island until called. */
function hidePet() {
  if (trip || held || flight || !platform.area) return;
  startTrip({ stay: true, offended: false, line: mood.line('hideBye') });
}
if (isTauri) {
  import('@tauri-apps/api/event').then(({ listen, emit }) => {
    listen('pet-out', () => { if (trip?.phase === 'inside' && !visit?.stay) { trip.until = 0; trip.found = true; } else callPet(); });
    listen('pet-call', callPet);
    listen('pet-hide', hidePet);
    setInterval(() => emit('pet-state', petState()).catch(() => {}), 1000);
  });
}
const floorY = () => platform.area.y + platform.area.h - innerHeight * platform.scale;
const xForCenter = (cx) => cx - (innerWidth * platform.scale) / 2;
const yForFeet = (fy) => fy - (innerHeight - FOOT) * platform.scale;
function canTrip() {
  return isTauri && platform.area && !trip && !held && !flight && !chatOpen && !mood.asleep && !mood.busy && !mood.override
    && settings?.island !== false && speakingUntil < performance.now();
}
function startTrip(opts = {}) {
  visit = opts.stay ? { stay: true, offended: !!opts.offended, grudgeUntil: opts.offended ? Date.now() + mood.p.grudge * 1000 : 0 } : null;
  saveVisit();
  trip = { phase: 'launch', t: 0 };
  mood.walk = null; mood.act = null;
  const l = opts.line ?? mood.actLine('tripGo');
  if (l && !chatOpen) say(l, { seconds: 2.5 });
}
/** Fed up after too many hits: it says so, then leaves for the island. */
function leaveOffended(tries = 0) {
  if (trip || !isTauri || !platform.area) return;
  if (held || flight) { if (tries < 20) setTimeout(() => leaveOffended(tries + 1), 500); return; }
  startTrip({ stay: true, offended: true, line: '' });
}
function startDrop(hello) {
  const k = platform.scale, a = platform.area;
  const x = xForCenter(a.x + a.w / 2), y = yForFeet(a.y + (ISLAND_H + 2) * k + pet.box.h * scale * k);
  placeAt(x, y);
  trip = { phase: 'drop', t: 0, x, y, hello };
  tripScale = 0;
  fx('drop');
}
let lastPhase = null;
let tripClock = 0;
function tripStep(dt) {
  if ((dev?.trip || dev?.leave) && (trip?.phase || null) !== lastPhase) {
    lastPhase = trip?.phase || null;
    const ph = lastPhase;
    platform.win?.outerPosition().then((p) => platform.log(`trip ${ph} at ${p.x},${p.y} (wanted ${Math.round(platform.pos.x)},${Math.round(platform.pos.y)}, lift ${Math.round(lift)}) area ${JSON.stringify(platform.area)}`)).catch(() => {});
  }
  if (!trip) { tripClock = 0; return null; }
  // the trip runs on real time: frames can be slowed down while the pet is hidden or off-screen
  const nowT = performance.now();
  dt = tripClock ? Math.min(0.5, (nowT - tripClock) / 1000) : dt;
  tripClock = nowT;
  const k = platform.scale, a = platform.area;
  trip.t += dt;
  const out = { clip: null, chute: 0, rocket: 0, flame: 0 };
  if (trip.phase === 'launch') {                                // crouch on a little rocket
    const ghost = mood.character === 'ghost';
    out.clip = ghost ? 'vanish' : visit?.offended && mood.character === 'blob' ? 'sad' : 'squats';
    out.rocket = ghost ? 0 : Math.min(1, trip.t / 0.3); out.flame = !ghost && trip.t > 0.6 ? 1 : 0;
    if (trip.t > 0.9) {
      trip = { phase: 'up', t: 0, x0: platform.pos.x, y0: platform.pos.y,
        x1: xForCenter(a.x + a.w / 2), y1: yForFeet(a.y + (ISLAND_H * 0.6) * k + pet.box.h * scale * k * 0.35) };
      trip.dur = Math.max(0.9, Math.hypot(trip.x1 - trip.x0, trip.y1 - trip.y0) / (900 * k));
    }
  } else if (trip.phase === 'up') {                             // whoosh up to the island
    const ghost = mood.character === 'ghost';
    out.clip = ghost ? 'vanish' : 'fly'; out.rocket = ghost ? 0 : 1; out.flame = ghost ? 0 : 1;
    if (ghost && trip.t === dt) trip.dur *= 1.8;                // drifts up slowly
    const u = Math.min(1, trip.t / trip.dur), e = u * u * (3 - 2 * u);
    placeAt(trip.x0 + (trip.x1 - trip.x0) * e, trip.y0 + (trip.y1 - trip.y0) * (u * u));
    if (u >= 1) { trip = { phase: 'enter', t: 0 }; fx('open'); }
  } else if (trip.phase === 'enter') {                          // slips inside
    const ghost = mood.character === 'ghost';
    out.clip = ghost ? 'vanish' : 'fly'; out.rocket = ghost ? 0 : Math.max(0, 1 - trip.t * 3);
    tripScale = Math.max(0, 1 - trip.t / 0.4);
    if (trip.t > 0.45) {
      tripScale = 0;
      trip = { phase: 'inside', t: 0, until: visit?.stay ? Infinity : performance.now() + (20 + Math.random() * 30) * 1000 };
      fx('peek', { offended: !!visit?.offended });
    }
  } else if (trip.phase === 'inside') {                         // peeking out of the island
    out.clip = 'idle';
    // wall-clock: while nothing is drawn the window's timers may be slowed down
    if (performance.now() >= trip.until) {
      const { found, called } = trip;
      fx('shake');
      trip = { phase: 'shake', t: 0, found, called, until: performance.now() + 700 };
    }
  } else if (trip.phase === 'shake') {
    out.clip = 'idle';
    if (performance.now() >= trip.until) { const { found, called } = trip; startDrop(false); trip.found = found; trip.called = called; }
  } else if (trip.phase === 'drop') {                           // parachute down to the bottom of the screen
    out.clip = 'idle'; out.chute = Math.min(1, trip.t / 0.5);
    tripScale = Math.min(1, trip.t / 0.35);
    const vy = (trip.t < 0.6 ? 220 : 85) * k;
    trip.y += vy * dt;
    const x = trip.x + Math.sin(trip.t * 1.6) * 14 * k;
    if (trip.y >= floorY()) {
      platform.setPos(trip.x, floorY());
      platform.savePosition();
      const l = visit?.offended ? mood.line('forgive') : trip.called ? mood.line('called')
        : trip.hello ? mood.actLine('hello') : trip.found ? mood.actLine('found') : mood.actLine('back');
      if (l && !chatOpen) setTimeout(() => say(l, { seconds: 3.5 }), 250);
      const wasOffended = visit?.offended;
      trip = null; tripScale = 1; dust = true; lift = 0; visit = null; saveVisit();
      brain.land(0.55);
      mood.sore = 0; mood.upsetHits = 0;
      // a little dance after landing (Bulutcha still a bit shy, Uchqun still grumbling, if it was hurt)
      mood.override = wasOffended ? { clip: mood.character === 'spark' ? 'sulk' : 'sad', left: 6 } : { clip: 'danceBig', left: 2.6 };
      return { clip: 'hit', chute: 0, rocket: 0, flame: 0 };
    }
    placeAt(x, trip.y);
  }
  return out;
}
// the entrance: it parachutes down from the island when the app starts
if (isTauri) {
  setTimeout(function tryEnter() {
    if (forcedClip || snapshotting) return;
    if (!platform.area || !pet) return setTimeout(tryEnter, 500);
    if (settings?.island === false) return;
    // it was hidden or left offended last time: it is still on the island
    const saved = JSON.parse(localStorage.getItem('pet-away') || 'null');
    if (saved && saved.character === mood.character) {
      visit = { stay: true, offended: saved.offended, grudgeUntil: saved.grudgeUntil };
      startDrop(false);
      trip = { phase: 'inside', t: 0, until: Infinity };
      tripScale = 0;
      setTimeout(() => fx('peek', { offended: petState().offended }), 1500);   // once the island is up
      return;
    }
    startDrop(true);
  }, 1400);
}

// ---------- main loop
let last = performance.now();
let idle = 0;
let idleClock = 0;
let saveClock = 0;

let frameErrors = 0;
let frameCount = 0;
function frame(now) {
  frameCount++;
  try { step(now); } catch (e) {
    if (frameErrors++ < 3) platform.log('frame error: ' + (e && e.stack || e));
  }
}
function step(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!pet) return;

  platform.pollCursor();
  const mouse = platform.mouse;
  idleClock -= dt;
  if (idleClock <= 0) { idleClock = 0.5; platform.idleSeconds().then((v) => { idle = v; }); }

  // feelings → what the body does
  let { clip, say: line } = mood.update(dt, idle);
  const air = physics(dt);
  if (air) { clip = air; mood.walk = null; }
  if (!trip && !air && canTrip() && mood.wantsTrip()) startTrip();
  const tr = tripStep(dt);
  if (tr?.clip) { clip = tr.clip; mood.walk = null; }
  platform.flying = !!(held || flight || trip);
  pet.shadow.visible = !trip;
  if (forcedClip) clip = forcedClip;
  if (line && speakingUntil < now && !chatOpen) say(line, { seconds: 6 });

  // walking moves the whole window along the bottom of the screen
  let yawTarget = 0;
  if (clip === 'walk' && mood.walk) {
    const step = (WALK_SPEED[mood.character] || 32) * dt;
    if (!platform.walkBy(mood.walk.dir * step, innerWidth)) mood.walk.dir *= -1;
    mood.walk.left -= step;
    if (mood.walk.left <= 0) { mood.walk = null; platform.savePosition(); }
    yawTarget = (mood.walk?.dir ?? 0) * 1.4;
  }
  yaw += (yawTarget - yaw) * Math.min(1, dt * 5);
  if (dodge && !trip && !held && !flight) {
    const stepX = Math.sign(dodge) * Math.min(Math.abs(dodge), 600 * dt);
    if (!platform.walkBy(stepX, innerWidth)) dodge = -dodge; else dodge -= stepX;
    if (Math.abs(dodge) < 1) { dodge = 0; platform.savePosition(); }
  }
  turn += ((clip === 'away' ? Math.PI : 0) - turn) * Math.min(1, dt * 4);

  const eyes = { x: innerWidth / 2, y: innerHeight - FOOT - (brain.hover + pet.eyeHeight) * scale };
  brain.update(dt, clip, { mouse, eyes, idle });

  pet.root.position.y = brain.hover * scale + lift;
  pet.root.rotation.set(brain.nod, yaw * pet.yawK + (brain.spinY || 0) + turn, brain.lean + brain.knock + spin);
  pet.root.scale.setScalar(scale * tripScale);
  pet.root.visible = tripScale > 0.01;
  pet.update(brain, clip, dt);
  props?.update(ACTIVITY_CLIPS.has(clip) ? clip : null, dt, { stroking: mood.stroking > 0 || forcedClip === 'petting', chute: forcedClip === 'chute' ? 1 : tr?.chute || 0, rocket: tr?.rocket || 0, flame: tr?.flame || 0, dust });
  dust = false;
  mood.stroking = Math.max(0, (mood.stroking || 0) - dt);
  mood.typing = !!brain.typing;

  // click-through everywhere except the character and the open UI
  const petHit = trip && trip.phase !== 'drop' ? null : charRect();
  const hits = [petHit, domRect(bubble), chatOpen ? domRect(chat) : null].filter(Boolean);
  const overPet = petHit ? inside(mouse, petHit) : false;
  platform.setIgnoreCursor(!hits.some((r) => inside(mouse, r)) && !down);

  // petting: the cursor gently strokes back and forth over it (no button held)
  if (overPet && !down && brain.mouseSpeed > 60 && brain.mouseSpeed < 1500) {
    const l = mood.petting(dt);
    if (l && !chatOpen) say(l, { seconds: 3 });
  } else if (overPet && !down && brain.mouseSpeed >= 1500) {     // fast wiggle = tickling
    const l = mood.tickling(dt);
    if (l && !chatOpen) say(l, { seconds: 3 });
  }

  // dizzy stars over its head after a lot of hits
  dizzy.classList.toggle('gone', now > dizzyUntil);
  dizzy.style.bottom = `${FOOT + (pet.box.h + brain.hover) * scale - 4}px`;

  if (speakingUntil && now > speakingUntil) hideBubble();
  layoutUi();
  saveClock += dt;
  if (saveClock > 5) { saveClock = 0; platform.savePosition(); }

  const hidden = [];
  if (Math.abs(turn) > Math.PI / 2) {
    pet.root.traverse((o) => {
      if (o.userData.props) return;
      if (o.isMesh && o.visible && o.material && o.material.depthTest === false && !o.userData.inProps) { hidden.push(o); o.visible = false; }
    });
  }
  renderer.render(scene, camera);
  for (const o of hidden) o.visible = true;
}

// ---------- start
const s = await platform.init();
const params = new URLSearchParams(location.search);
const dev = await platform.devOptions();
const snapshotting = !!dev.snapshot;
if (dev.trip) setTimeout(() => { mood.nextTrip = 0; }, 6000);   // testing aid: PANDACHA_TRIP=1
if (dev.leave) {                                                  // testing aid: PANDACHA_LEAVE=1 hits it until it leaves
  let n = 0;
  const id = setInterval(() => {
    if (trip) {
      if (!n && !visit?.stay) return;
      clearInterval(id);
      // then: call it while it is still hurt (it refuses), forgive the grudge, call again (it comes down)
      const wait = setInterval(() => {
        if (trip?.phase !== 'inside') return;
        clearInterval(wait);
        callPet(); platform.log(`call 1: ${JSON.stringify(petState())}`);
        visit.grudgeUntil = Date.now();
        setTimeout(() => { callPet(); platform.log(`call 2: ${JSON.stringify(petState())}`); }, 1500);
      }, 500);
      return;
    }
    if (n++ > 12) { clearInterval(id); return; }
    hitPet(1); platform.log(`hit ${n}: ${mood.override?.clip || '-'} ${bubble.textContent.trim()}`);
  }, 1600);
}
forcedClip = params.get('clip') || dev.clip;
applySettings({ ...s, character: dev.character || s.character, size: +(params.get('size') || s.size) });
platform.onSettings(applySettings);
renderer.setAnimationLoop(frame);
// WebKit stops requestAnimationFrame when it thinks the window is hidden (screen locked, another
// Space…); a timer keeps the pet's feelings and walking going until frames come back.
setInterval(() => { const n = performance.now(); if (n - last > 120) frame(n); }, 100);
const intro = params.get('say') || dev.say;
if (intro) say(intro, { seconds: 999 });
if (dev.snapshot) {
  // testing aid: draw one frame after things settle and hand it to the app
  setTimeout(() => {
    platform.log(`frames: ${frameCount}`);
    for (let i = 0; i < 90; i++) frame(last + 33);   // let the moods settle
    renderer.render(scene, camera);
    platform.devSnapshot(canvas.toDataURL('image/png'));
  }, 2500);
}
window.__pet = { mood, brain, say, hit: hitPet, setClip: (c) => { forcedClip = c; }, trip: () => startTrip(), props: () => props };
