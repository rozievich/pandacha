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

addEventListener('securitypolicyviolation', (e) => platform.log(`CSP pet: ${e.violatedDirective} ${e.blockedURI}`));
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
  if (s.music_dance === false) { mood.music = false; brain.music = 0; }
  if (s.perch === false && perch) dropFromPerch(false);
  text = appText(s.language);
  input.placeholder = text.placeholder;
  screenBtn.title = text.screen;
  trBtn.title = mood.actLine('translate');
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
  const head = FOOT + lift + pet.box.h * scale + 10;                // from the window's bottom edge
  const chatH = chatOpen ? chat.offsetHeight + 8 : 0;
  const bubH = bubble.classList.contains('gone') ? 0 : bubble.offsetHeight;
  if (head + chatH + bubH > innerHeight - 4 && lift > chatH + bubH + 24) {
    // no room above (it is on a high window): the chat and the bubble go under its feet
    const under = FOOT + lift - 12;
    chat.style.bottom = `${under - chat.offsetHeight}px`;
    bubble.style.bottom = `${under - chatH - bubH}px`;
  } else {
    chat.style.bottom = `${head}px`;
    bubble.style.bottom = `${head + chatH}px`;
  }
}

// ---------- speech bubble
function say(msg, { seconds, error = false, onClick = null, important = false } = {}) {
  if (!msg) return;
  // at home in the island there is nobody on screen to speak: reminders show as a note under the
  // island, its own chatter is skipped
  if (trip && ['enter', 'inside', 'shake'].includes(trip.phase)) {
    if (important || error) fx('say', { text: msg });
    return;
  }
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

// ---------- its name: the user can give each character one, and call it by that name
function petName() {
  const n = (settings?.names?.[mood.character] || '').trim();
  return n || null;
}
const norm = (t) => t.toLowerCase().replace(/[‘’ʼ`']/g, "'").replace(/[!?.,:;…)(\-—"«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const COME = ['kel', 'bu yoqqa kel', 'bu yerga kel', 'qayerdasan', 'qanisan', 'chiq', 'tush', 'yonimga kel', 'come', 'come here', 'here',
  'where are you', 'иди сюда', 'иди', 'сюда', 'где ты', 'ко мне', 'бери', 'hoy', 'hey', 'salom', 'привет', 'hi'];
/** "Momiq!" or "Momiq, kel" → it comes (down from the island, or runs to the cursor). Anything longer goes to the AI. */
function isCall(q) {
  const n = petName();
  if (!n) return false;
  const t = norm(q), name = norm(n);
  if (!t.startsWith(name) && !t.endsWith(name)) return false;
  const rest = (t.startsWith(name) ? t.slice(name.length) : t.slice(0, t.length - name.length)).trim();
  return rest === '' || COME.includes(rest);
}
function answerCall() {
  mood.attention();
  if (trip?.phase === 'inside') { callPet(); return; }
  if (trip || held || flight) return;
  comeHere = true;
  chasing = true;
  cursorMovedAt = performance.now();
  brain.hop();
  setTimeout(() => { if (comeHere && !chasing) { comeHere = false; say(mood.actLine('here'), { seconds: 2.5 }); } }, 400);
}

async function send() {
  const q = input.value.trim();
  if (!q) return;
  if (isCall(q)) { input.value = ''; closeChat(); answerCall(); return; }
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
    aiError(e);
  }
}
function aiError(e) {
  mood.thinking(false);
  const msg = String(e);
  if (msg.includes('QUOTA')) {
    say(text.quota, { error: true, seconds: 10 });
  } else if (msg.includes('NO_TEXT')) {
    say(mood.actLine('noClip'), { seconds: 7 });
  } else if (msg.includes('NO_KEY') || msg.includes('BAD_KEY') || msg.toLowerCase().includes('api key') || msg.includes('401')) {
    say(text.noKey, { error: true, seconds: 12, onClick: () => { platform.openSettings(); hideBubble(); } });
  } else if (msg.includes('SCREEN_OFF')) {
    say(text.screenOff, { error: true, seconds: 8 });
  } else {
    say(text.error + msg.slice(0, 160), { error: true, seconds: 12 });
  }
}
// ---------- translate what is on the clipboard (copy a text, press the button); click the answer to copy it
const trBtn = document.getElementById('tr-btn');
trBtn.addEventListener('click', async () => {
  closeChat();
  mood.thinking(true);
  thinkingBubble();
  try {
    const out = isTauri ? await invoke('translate_clipboard') : await Promise.reject('NO_TEXT');
    mood.replied('neutral', out.length);
    say(out, { seconds: Math.min(60, 8 + out.length * 0.08), onClick: () => {
      invoke('copy_text', { text: out }).catch(() => {});
      say(mood.actLine('copied'), { seconds: 1.6 });
    } });
    brain.hop();
  } catch (e) {
    aiError(e);
  }
});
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
  if (trip) { trip = null; tripScale = 1; }
  lift = 0; perch = null; hop = null;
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
  scanLedges();                                                    // it may land on a window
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
  if (lift > 0) {                                                   // it was drawn above its window: fall inside it first
    flight.vy += 2600 * k * dt;
    lift = Math.max(0, lift - (flight.vy * dt) / k);
    return 'fly';
  }
  const W = innerWidth * k, H = innerHeight * k;
  const minX = a.x - W * 0.3, maxX = a.x + a.w - W * 0.7;
  let floor = a.y + a.h - H;
  const ceil = a.y - H * 0.7;
  let { x, y } = platform.pos;
  flight.vy += 2600 * k * dt;
  x += flight.vx * dt; y += flight.vy * dt;
  // the top edge of a window catches it on the way down
  let landOn = null;
  if (flight.vy > 0 && settings?.perch !== false) {
    const c = x + W / 2;
    for (const L of ledges) {
      const ly = yForFeet(L.y);
      if (ly >= a.y && ly < floor && platform.pos.y <= ly + 1 && y >= ly && c > L.x0 && c < L.x1) { floor = ly; landOn = L; }
    }
  }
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
        if (flight.soft) { /* it fell off a window: startled, not hurt */ }
        else if (impact > 1250) { say(mood.line('hardLanding'), { seconds: 3 }); mood.sore += 1; }
        else if (impact > 600 && Math.random() < 0.5) say(mood.line('softLanding'), { seconds: 2.5 });
      }
      flight.vy = -flight.vy * 0.33;
      flight.vx *= 0.7;
    } else {
      flight = null;
      spin = 0;
      platform.setPos(x, y);
      platform.savePosition();
      if (landOn) { perch = landOn; perchClock = rand(90, 240); if (!chatOpen && Math.random() < 0.6) say(mood.actLine('perchUp'), { seconds: 3 }); }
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
    const { text: msg, mood: m, focus, remind } = e.payload || {};
    if (typeof focus === 'boolean') focusing = focus;
    if (!msg || (chatOpen && !remind)) return;
    if (m) mood.replied(m, msg.length); else brain.hop();
    if (remind) { mood.asleep = false; brain.startle(); }
    say(msg, { seconds: remind ? 20 : Math.min(14, 5 + msg.length * 0.06), important: true });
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
  return { character: mood.character, where, offended: !!visit?.offended && grudgeLeft > 0, grudgeLeft, hungry: isHungry(), name: petName() };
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
    listen('pet-feed', feed);
    listen('music', (e) => onMusic(e.payload || {}));
    listen('weather', (e) => { weather = e.payload || null; localStorage.setItem('weather', JSON.stringify(weather)); });
    setInterval(() => emit('pet-state', petState()).catch(() => {}), 1000);
  });
}
const floorY = () => platform.area.y + platform.area.h - innerHeight * platform.scale;
const xForCenter = (cx) => cx - (innerWidth * platform.scale) / 2;
const yForFeet = (fy) => fy - (innerHeight - FOOT) * platform.scale;
function canTrip() {
  return isTauri && platform.area && !trip && !held && !flight && !hop && !chatOpen && !mood.asleep && !mood.busy && !mood.override
    && settings?.island !== false && speakingUntil < performance.now();
}
function startTrip(opts = {}) {
  visit = opts.stay ? { stay: true, offended: !!opts.offended, grudgeUntil: opts.offended ? Date.now() + mood.p.grudge * 1000 : 0 } : null;
  saveVisit();
  trip = { phase: 'launch', t: 0 };
  perch = null; hop = null;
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
      trip = { phase: 'up', t: 0, x0: platform.pos.x, y0: platform.pos.y - lift * k,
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
      hideBubble();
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

// ---------- windows as platforms: it jumps onto another app's window and walks along its top edge.
// When that window moves, closes or gets covered, the pet falls down with a yelp.
let ledges = [];          // [{ id, y, x0, x1 }] physical px: visible top edges of other windows
let perch = null;         // the ledge it stands on
let hop = null;           // { t, dur, x0, y0, x1, y1, h, target }: a jump onto a ledge or back to the floor
let perchClock = rand(3, 6) * 60;
// like NotchIsland's Bulutcha: it lives along the bottom of the window the user is working in
let home = null;          // { id, y, x0, x1, front: true } or null (the bottom of the screen)
let homeSeen = 0;
async function readHome() {
  if (!isTauri || !platform.area || settings?.follow_window === false) return (home = null);
  const a = platform.area, k = platform.scale;
  let r = await invoke('front_rect').catch(() => null);
  if (dev?.perch === 'home') {                                         // testing aid: a stand-in window that moves, then closes
    const t = performance.now() / 1000;
    r = t < 18 ? null : t < 40 ? { id: 2, x: a.x + a.w * 0.25, y: a.y + a.h * 0.2, w: a.w * 0.4, h: a.h * 0.45 }
      : t < 55 ? { id: 2, x: a.x + a.w * 0.3, y: a.y + a.h * 0.2 + 40 * k, w: a.w * 0.4, h: a.h * 0.45 }
      : t < 70 ? { id: 3, x: a.x + a.w * 0.55, y: a.y + a.h * 0.1, w: a.w * 0.35, h: a.h * 0.4 } : null;
  }
  if (!r) return (home = null);
  const bottom = Math.min(r.y + r.h, a.y + a.h), cx = r.x + r.w / 2;
  const x0 = Math.max(r.x, a.x) + 16 * k, x1 = Math.min(r.x + r.w, a.x + a.w) - 16 * k;
  // the window must be on this screen, wide enough, with room above its bottom, and not reach the screen's bottom
  if (cx < a.x || cx > a.x + a.w || x1 - x0 < 150 * k || bottom < a.y + 150 * k || bottom > a.y + a.h - 36 * k) return (home = null);
  return (home = { id: `front:${r.id}`, win: r.id, y: bottom, x0, x1, front: true });
}
async function scanLedges() {
  if (!isTauri || !platform.area || settings?.perch === false) return (ledges = []);
  const list = await invoke('window_rects').catch(() => []);
  const a = platform.area, k = platform.scale, out = [];
  if (dev?.perch) platform.log(`windows ${JSON.stringify(list)} area ${JSON.stringify(a)} k ${k}`);
  list.forEach((w, i) => {
    if (w.y < a.y + 150 * k || w.y > a.y + a.h - 150 * k) return;   // room for the pet above, and not at the very bottom
    let segs = [[Math.max(w.x, a.x) + 14 * k, Math.min(w.x + w.w, a.x + a.w) - 14 * k]];
    for (let j = 0; j < i; j++) {                                   // windows in front hide parts of the edge
      const f = list[j];
      if (f.y > w.y + 3 * k || f.y + f.h < w.y) continue;
      segs = segs.flatMap(([s, e]) => [[s, Math.min(e, f.x - 6 * k)], [Math.max(s, f.x + f.w + 6 * k), e]]).filter(([s, e]) => e - s > 20 * k);
    }
    for (const [x0, x1] of segs) if (x1 - x0 >= 110 * k) out.push({ id: w.id, y: w.y, x0, x1 });
  });
  if ((dev?.perch === 'fake' && performance.now() < 70_000) || (dev?.perch === 'fall' && performance.now() < 21_000)) {   // testing aid
    out.push({ id: -1, y: a.y + a.h * 0.42, x0: a.x + a.w * 0.3, x1: a.x + a.w * 0.62 });
  }
  if (home) out.push(home);
  ledges = out;
  return out;
}
function startHop(target) {
  const k = platform.scale, a = platform.area, W = innerWidth * k;
  const x0 = platform.pos.x, y0 = platform.pos.y - lift * k;
  let x1, y1;
  if (target) {
    const c = Math.max(target.x0 + 34 * k, Math.min(target.x1 - 34 * k, x0 + W / 2 + rand(-160, 160) * k));
    x1 = xForCenter(c); y1 = yForFeet(target.y);
  } else {
    x1 = Math.max(a.x - W * 0.3, Math.min(a.x + a.w - W * 0.7, x0 + rand(-180, 180) * k)); y1 = floorY();
  }
  const dist = Math.hypot(x1 - x0, y1 - y0);
  hop = { t: 0, dur: Math.max(0.65, Math.min(1.4, dist / (650 * k))), x0, y0, x1, y1, target, h: 110 * k + Math.max(0, y0 - y1) * 0.25 };
  perch = null; mood.walk = null; mood.act = null;
  brain.hop();
  if (dev?.perch) platform.log(`hop ${target ? 'up to ' + JSON.stringify(target) : 'down'}`);
}
function hopStep(dt) {
  if (dev?.perch && hop && hop.t === 0) platform.log(`hop to ${hop.target ? hop.target.id : 'floor'}`);
  if (!hop) return null;
  hop.t += dt;
  const u = Math.min(1, hop.t / hop.dur);
  const x = hop.x0 + (hop.x1 - hop.x0) * u;
  const y = hop.y0 + (hop.y1 - hop.y0) * u - hop.h * 4 * u * (1 - u);
  placeAt(x, y);
  if (u >= 1) {
    const { target } = hop;
    hop = null;
    perch = target;
    perchClock = target ? rand(90, 240) : rand(3, 7) * 60;
    brain.land(0.45); dust = true;
    if (!target) { lift = 0; platform.savePosition(); }
    if (!chatOpen && speakingUntil < performance.now() && Math.random() < 0.7) say(mood.actLine(target ? 'perchUp' : 'perchDown'), { seconds: 3 });
    return 'hit';
  }
  return 'fly';
}
/** The window under it is gone (or it was told to come down): it falls to the bottom of the screen. */
function dropFromPerch(yelp = true) {
  perch = null;
  flight = { vx: 0, vy: 0, bounces: 0, soft: true };
  if (yelp) {
    brain.surprise = 1;
    if (!chatOpen) say(mood.actLine('fall'), { seconds: 2.5 });
  }
  if (dev?.perch) platform.log('fell off the window');
}
// is the window still under its feet?
setInterval(async () => {
  if (!perch || perch.front || hop || held || flight || trip) return;
  const was = perch, k = platform.scale;
  const list = await scanLedges();
  if (perch !== was || hop || held || flight || trip) return;
  const c = platform.pos.x + (innerWidth * k) / 2;
  const still = list.find((L) => L.id === was.id && Math.abs(L.y - was.y) < 3 * k && c > L.x0 - 4 * k && c < L.x1 + 4 * k);
  if (still) perch = still; else dropFromPerch(true);
}, 700);
// follows the window the user works in: hops onto its bottom edge, moves with it, comes down when it is gone
setInterval(async () => {
  if (!isTauri || !platform.area || trip || held) return;
  const before = home;
  await readHome();
  if ((before?.win ?? null) !== (home?.win ?? null)) { homeSeen = performance.now(); if (dev?.perch) platform.log(`home ${JSON.stringify(home)}`); }
  if (hop || flight || trip || held || chatOpen) return;
  const k = platform.scale, c = platform.pos.x + (innerWidth * k) / 2;
  if (perch && !perch.front) return;                                 // visiting a window's top edge: home later
  if (perch?.front) {
    if (home && home.win === perch.win) {
      const dy = home.y - perch.y;
      if (Math.abs(dy) > 1) {
        if (Math.abs(dy) > 90 * k) { dropFromPerch(true); return; }   // the window was dragged far: it slips off
        placeAt(platform.pos.x, platform.pos.y - lift * k + dy);    // moves along with the window
      }
      perch = home;
      if (c < home.x0 || c > home.x1) startHop(home);                  // the window got narrower or moved sideways
      return;
    }
    if (performance.now() - homeSeen < 1200) return;                 // ignore a short focus flicker
    startHop(home);                                                  // another window (or none): hop there / down
    return;
  }
  // on the floor
  if (home && performance.now() - homeSeen > 1200 && (!mood.asleep || dev?.perch === 'home') && speakingUntil < performance.now()) startHop(home);
}, 600);
function perchTick(dt, clip) {
  if (settings?.perch === false || !isTauri || !platform.area) return;
  if ((clip !== 'idle' && clip !== 'walk') || trip || held || flight || hop || chatOpen || mood.asleep || speakingUntil > performance.now()) return;
  perchClock -= dt;
  if (perchClock > 0) return;
  perchClock = 60;                                                  // try again in a minute if nothing is found
  if (perch && !perch.front) { startHop(home); return; }
  scanLedges().then((list) => {
    list = list.filter((L) => !L.front);
    if (dev?.perch) platform.log(`ledges ${JSON.stringify(list)}`);
    if (!list.length || trip || held || flight || hop || chatOpen || (perch && !perch.front)) return;
    startHop(list[Math.floor(Math.random() * list.length)]);
  });
}

// ---------- music: it dances while a song plays (the island tells us), to the real loudness on Windows
let musicKey = '';
function onMusic({ playing, key }) {
  const on = !!playing && settings?.music_dance !== false;
  if (on && !mood.music) mood.nextAct = Math.min(mood.nextAct, rand(1.5, 4));
  if (on && key && key !== musicKey && mood.chatter && !chatOpen && !trip && speakingUntil < performance.now() && Math.random() < 0.5) {
    say(mood.actLine('music'), { seconds: 3 });
  }
  if (key) musicKey = key;
  mood.music = on;
  if (!on && (mood.act?.name === 'dance' || mood.act?.name === 'danceBig')) mood.act.left = Math.min(mood.act.left, 1.2);
}
let level = 0;
setInterval(async () => {
  if (!mood.music) { level = 0; return; }
  const v = isTauri ? await invoke('audio_level').catch(() => null) : null;
  level = typeof v === 'number' ? Math.min(1, v * 5) : 0.55;       // no loudness on this system: a steady beat
}, 120);

// ---------- dressed for the weather (the island tells us) and for holidays
let weather = JSON.parse(localStorage.getItem('weather') || 'null');   // { temp, code, night }
const WEAR_FIT = { blob: {}, spark: { hatY: 0.9, scarfY: 0.5, scarfW: 0.8 }, ghost: { hatY: 0.95, scarfY: 0.45 } };
function outfit() {
  if (settings?.outfits === false) return null;
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate(), w = weather;
  const o = { ...WEAR_FIT[mood.character] };
  if ((m === 12 && day >= 15) || (m === 1 && day <= 7)) o.hat = 'santa';
  else if ((m === 3 && day >= 20 && day <= 22) || (m === 9 && day === 1)) o.hat = 'doppi';
  if (w) {
    const rain = (w.code >= 51 && w.code <= 67) || (w.code >= 80 && w.code <= 82) || w.code >= 95;
    const snow = (w.code >= 71 && w.code <= 77) || w.code === 85 || w.code === 86;
    if (rain) o.umbrella = true;
    if (w.temp <= 5 || snow) { o.scarf = true; if (!o.hat) o.hat = 'beanie'; }
    if (w.temp >= 30 && w.code <= 1 && !w.night) o.glasses = true;
  }
  return o;
}
let wear = null;
function refreshOutfit() {
  wear = forcedWear || outfit();
  if (!wear || forcedWear) return;
  // says what it put on, once a day per thing
  const key = ['umbrella', 'scarf', 'glasses'].filter((n) => wear[n]).concat(wear.hat && wear.hat !== 'beanie' ? [wear.hat] : []).join(',');
  const mark = `${new Date().toDateString()}:${key}`;
  if (!key || localStorage.getItem('outfit-said') === mark) return;
  if (chatOpen || trip || mood.asleep || speakingUntil > performance.now()) return;
  localStorage.setItem('outfit-said', mark);
  const line = wear.umbrella ? 'rain' : wear.glasses ? 'hot' : wear.scarf ? 'cold' : wear.hat;
  setTimeout(() => { if (!chatOpen && !trip) say(mood.actLine(line), { seconds: 4 }); }, 4000);
}
let forcedWear = null;
setInterval(refreshOutfit, 20_000);

// ---------- hungry now and then: feed it from the island
const FOOD = { blob: 'cookie', spark: 'pepper', ghost: 'candy' };
const care = { fedAt: +localStorage.getItem('pet-fed') || Date.now() - 3 * 3600_000, nextAsk: 0, meal: 4.2 };
function isHungry() {
  if (settings?.care === false) return false;
  const h = new Date().getHours();
  return Date.now() - care.fedAt > 5 * 3600_000 && h >= 8 && h < 23;
}
function feed() {
  if (trip || held || flight || hop) return;
  mood.asleep = false; mood.lonely = 0;
  if (!isHungry() && Date.now() - care.fedAt < 30 * 60_000) {      // just ate
    brain.hop();
    if (!chatOpen) say(mood.actLine('full'), { seconds: 3 });
    return;
  }
  care.fedAt = Date.now();
  localStorage.setItem('pet-fed', String(care.fedAt));
  mood.sore = 0; mood.walk = null; mood.act = null;
  mood.override = { clip: 'eat', left: care.meal, then: { clip: 'laugh', left: 2.2 } };
  setTimeout(() => { if (!chatOpen) say(mood.actLine('fed'), { seconds: 3.5 }); }, care.meal * 1000);
}
setInterval(() => {
  const now = Date.now();
  if (!isHungry() || now < care.nextAsk || trip || chatOpen || mood.asleep || mood.busy || idle > 120 || speakingUntil > performance.now()) return;
  care.nextAsk = now + 25 * 60_000;
  const long = now - care.fedAt > 7 * 3600_000;                     // asked for two hours already
  if (long) mood.override = { clip: 'sad', left: 25 };
  say(mood.actLine(long ? 'starving' : 'hungry'), { seconds: 6 });
}, 20_000);

// ---------- health: rest your eyes (every 20 min of work), drink water (hourly), stand up (every 50 min)
const health = { eyes: 0, water: 0, move: 0 };
setInterval(() => {
  if (settings?.health === false || !isTauri) return;
  if (idle < 60) { health.eyes += 5; health.water += 5; health.move += 5; }
  else if (idle > 180) { health.eyes = 0; health.move = 0; }       // a real break
  if (trip || chatOpen || mood.asleep || mood.busy || held || flight || speakingUntil > performance.now()) return;
  let what = null;
  if (health.move >= 50 * 60) { what = 'move'; health.move = 0; health.eyes = 0; }
  else if (health.water >= 60 * 60) { what = 'water'; health.water = 0; }
  else if (health.eyes >= 20 * 60) { what = 'eyes'; health.eyes = 0; }
  if (!what) return;
  say(mood.actLine(what), { seconds: 9 });
  if (!mood.override) mood.act = { move: { name: 'stretch', left: 5.1 }, water: { name: 'coffee', left: 8 }, eyes: { name: 'lookaround', left: 8 } }[what];
  mood.walk = null;
}, 5000);

// ---------- it runs after the mouse cursor (like NotchIsland's Bulutcha): not onto it, it stops a
// little short and looks at it; a comfortable trot, quicker when the cursor is far
let chasing = false;
let comeHere = false;       // called by its name: it runs to the cursor and answers
let cursorSeen = { x: 0, y: 0 }, cursorMovedAt = 0;
function chase(dt, clip, now) {
  const c = platform.cursor;
  if (Math.hypot(c.x - cursorSeen.x, c.y - cursorSeen.y) > 3 * platform.scale) { cursorSeen = { x: c.x, y: c.y }; cursorMovedAt = now; }
  const free = isTauri && platform.area && settings?.chase !== false && mood.wander && !trip && !hop && !held && !flight && !chatOpen && !down
    && (clip === 'idle' || clip === 'walk' || ACTIVITY_CLIPS.has(clip) || (comeHere && !mood.asleep)) && (speakingUntil < now || comeHere);
  if (!free) { chasing = false; comeHere = false; return 0; }
  const k = platform.scale, a = platform.area;
  if (c.x < a.x || c.x > a.x + a.w || c.y < a.y - 80 * k || c.y > a.y + a.h + 80 * k) { chasing = false; return 0; }   // another screen
  const dx = (c.x - (platform.pos.x + (innerWidth * k) / 2)) / k;      // CSS px from the pet to the cursor
  const dist = Math.abs(dx), dir = Math.sign(dx);
  if (!chasing) {
    if (dist > 200 && now - cursorMovedAt < 500) chasing = true; else return 0;
  }
  if (dist < 100 || now - cursorMovedAt > (comeHere ? 15000 : 5000)) {
    chasing = false; platform.savePosition();
    if (comeHere) { comeHere = false; brain.hop(); say(mood.actLine('here'), { seconds: 2.5 }); }
    return 0;
  }
  const speed = Math.min(210, 95 + dist * 0.3);                        // CSS px / s
  const move = dir * Math.min(speed * dt, dist - 100);
  if (perch) {                                                         // not off the window's edge
    const nc = platform.pos.x + (innerWidth / 2 + move) * k;
    if (nc < perch.x0 + 22 * k || nc > perch.x1 - 22 * k) return 0;
  }
  if (!platform.walkBy(move, innerWidth)) return 0;
  mood.walk = null; mood.act = null; mood.lonely = Math.max(0, mood.lonely - dt * 4);
  return dir;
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
  perchTick(dt, clip);
  const hp = hopStep(dt);
  if (hp) { clip = hp; mood.walk = null; }
  brain.music += ((mood.music ? level : 0) - brain.music) * Math.min(1, dt * 10);
  platform.flying = !!(held || flight || trip || hop);
  pet.shadow.visible = !trip;
  if (forcedClip) clip = forcedClip;
  if (line && speakingUntil < now && !chatOpen) say(line, { seconds: 6 });

  // walking moves the whole window along the bottom of the screen
  let yawTarget = 0;
  const runDir = chase(dt, clip, now);
  if (runDir) { clip = 'run'; yawTarget = runDir * 1.4; }
  if (clip === 'walk' && mood.walk) {
    const step = (WALK_SPEED[mood.character] || 32) * dt;
    if (perch) {                                                    // stay on the window's top edge
      const c = platform.pos.x + (innerWidth / 2 + mood.walk.dir * step) * platform.scale;
      if (c < perch.x0 + 22 * platform.scale || c > perch.x1 - 22 * platform.scale) mood.walk.dir *= -1;
    }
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
  const eating = clip === 'eat' && mood.override?.clip === 'eat' ? { kind: FOOD[mood.character], k: 1 - Math.max(0, mood.override.left) / care.meal }
    : forcedClip === 'eat' ? { kind: FOOD[mood.character], k: (now / 4200) % 1 } : null;
  const dressed = wear && !tr ? { ...wear, back: Math.abs(turn) > Math.PI / 2, umbrella: wear.umbrella && !air && !hp } : null;
  props?.update(ACTIVITY_CLIPS.has(clip) ? clip : null, dt, { eat: eating, wear: dressed, gazeX: brain.gaze.x * 2, stroking: mood.stroking > 0 || forcedClip === 'petting', chute: forcedClip === 'chute' ? 1 : tr?.chute || 0, rocket: tr?.rocket || 0, flame: tr?.flame || 0, dust });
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
if (dev.perch === 'home') setInterval(() => {                   // testing aid: keep it awake and report where it stands
  mood.asleep = false; mood.attention?.();
  platform.log(`pos ${Math.round(platform.pos.x)},${Math.round(platform.pos.y)} lift ${Math.round(lift)} feet ${Math.round(platform.pos.y + (innerHeight - FOOT - lift) * platform.scale)} perch ${perch?.id ?? '-'} hop ${hop ? 1 : 0}`);
}, 3000);
if (dev.perch) {                                                  // testing aid: PANDACHA_PERCH=1 jumps onto a window, then back down
  setTimeout(async () => {
    const list = await scanLedges();
    platform.log(`ledges ${JSON.stringify(list)} trip ${trip?.phase || '-'} visit ${JSON.stringify(visit)}`);
    if (trip?.phase === 'inside') { visit = null; saveVisit(); trip.until = 0; } 
    for (let i = 0; i < 60 && trip; i++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 3000));
    if (list.length && !trip && !hop) { startHop(list[0]); setTimeout(() => { platform.log(`perched ${JSON.stringify(perch)} pos ${JSON.stringify(platform.pos)} lift ${Math.round(lift)}`); if (perch && dev.perch !== 'stay') startHop(null); }, 9000); }
  }, 14000);
}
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
if (isTauri) invoke('chat_history').then((h) => { history = (h || []).map((t) => ({ role: t.role, text: t.text })).slice(-12); }).catch(() => {});
applySettings({ ...s, character: dev.character || s.character, size: +(params.get('size') || s.size) });
if (params.get('wear')) {                                         // preview: ?wear=umbrella,scarf,santa
  const list = params.get('wear').split(',');
  forcedWear = { ...WEAR_FIT[mood.character] };
  for (const n of list) { if (['santa', 'doppi', 'beanie'].includes(n)) forcedWear.hat = n; else forcedWear[n] = true; }
}
if (params.has('music')) { mood.music = true; }
refreshOutfit();
// it was left standing in mid-air (on a window) when the app closed, and there is no island entrance: drop
setTimeout(() => { if (isTauri && settings?.island === false && platform.area && !trip && platform.pos.y < floorY() - 4) flight = { vx: 0, vy: 0, bounces: 0, soft: true }; }, 2500);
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
window.__pet = { mood, brain, say, feed, isCall, setSettings: (x) => applySettings({ ...settings, ...x }), care, health, onMusic, hit: hitPet, setClip: (c) => { forcedClip = c; }, trip: () => startTrip(), props: () => props };
