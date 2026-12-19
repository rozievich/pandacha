// The body language shared by both characters: eyes follow the cursor with quick saccades like real
// eyes, blinks, breathing, hops on clicks, dozing off when nobody is around, tiredness over the day.
// Only input *timings* and the cursor position are used.
import { ease } from './kit.js';

const rand = (a, b) => a + Math.random() * (b - a);

/** How tired the user is from today's screen time (0 fresh … 1 worn out), kept per day. */
class Fatigue {
  constructor() {
    const saved = JSON.parse(localStorage.getItem('fatigue') || '{}');
    this.day = new Date().toDateString();
    this.level = saved.day === this.day ? saved.level : 0;
    this.lastWall = performance.now();
    this.lastSave = 0;
  }
  update(idle) {
    const now = performance.now();
    let dt = (now - this.lastWall) / 1000;
    this.lastWall = now;
    const day = new Date().toDateString();
    if (day !== this.day) { this.day = day; this.level = 0; }
    let resting = idle > 150 || dt > 60;
    dt = Math.min(dt, 4 * 3600);
    if (idle < 45 && !resting) this.level += dt / (3.5 * 3600);   // ~3.5 h of steady work → fully tired
    else if (resting) this.level -= dt / (25 * 60);               // a 25-minute break brings it back
    this.level = Math.min(1, Math.max(0, this.level));
    if (now - this.lastSave > 30000) {
      this.lastSave = now;
      localStorage.setItem('fatigue', JSON.stringify({ day: this.day, level: this.level }));
    }
    return this.level;
  }
}

// where the eyes go while busy (x right, y up, screen px from the eyes)
const ACT_GAZE = {
  phone: () => ({ x: 40, y: -120 }),
  paper: (t) => ({ x: -90 + ((t * 45) % 180), y: -70 - Math.floor((t * 45) / 180) % 3 * 12 }),   // reading lines
  laptop: (t) => ({ x: Math.sin(t * 0.7) * 40, y: -110 }),
  coffee: () => ({ x: 70, y: -40 }),
  eat: () => ({ x: 60, y: -50 }),
  lookaround: (t) => ({ x: Math.sin(t * 0.9) * 320 + (Math.sin(t * 2.3) > 0.7 ? 120 : 0), y: Math.sin(t * 0.55) * 90 }),
  think: (t) => ({ x: 110 + Math.sin(t * 0.4) * 20, y: 200 }),
};

export class Brain {
  constructor() {
    this.t = 0;
    this.hover = 0; this.sx = 1; this.sy = 1; this.lean = 0; this.nod = 0;
    this.gaze = { x: 0, y: 0 }; this.gazeTarget = { x: 0, y: 0 }; this.nextSaccade = 0;
    this.eyeOpen = 1; this.eyeSize = 1; this.happy = 0; this.glow = 1; this.jiggle = 0;
    this.blink = 0; this.nextBlink = 2; this.wink = 0;
    this.fatigue = new Fatigue();
    this.tired = this.fatigue.level;
    this.lastMouse = null; this.mouseSpeed = 0;
    this.keyPulse = 0; this.hopPulse = 0; this.surprise = 0; this.wasIdle = 0;
    this.glance = null;
    this.joyK = 0; this.sadK = 0; this.angryK = 0; this.sulkK = 0; this.vanishK = 0;
    this.hitPulse = 0; this.hitSide = 1; this.ouch = 0; this.knock = 0;
    this.music = 0;             // 0…1: how loud the music is (0 when nothing plays)
  }

  /** Got hit: squash, eyes squeezed shut, knocked away from the side it was hit on (-1 left, 1 right). */
  hit(side) { this.hitPulse = 1; this.hitSide = side || (Math.random() < 0.5 ? -1 : 1); this.surprise = 0; }
  /** Landed on the floor: squash by k (0…1), eyes squeezed if it was hard. */
  land(k) { this.hitPulse = Math.max(this.hitPulse, Math.min(1, k)); this.hitSide = 0; }

  /** Make it hop (a click, a new message…). */
  hop() { this.hopPulse = 1; this.blink = 0.12; }
  startle() { this.surprise = 1; this.hopPulse = 1; }

  /**
   * @param dt seconds
   * @param clip what the body does: idle, walk, run, laugh, dance, wave, sleep, angry, sad, sulk, hit, think, talk
   * @param input { mouse: {x, y} screen px (y down), eyes: {x, y} screen px of the eyes, idle: seconds since any input }
   */
  update(dt, clip, input) {
    this.t += dt;
    const t = this.t;
    const { mouse, eyes, idle } = input;

    if (this.lastMouse) {
      const mv = Math.hypot(mouse.x - this.lastMouse.x, mouse.y - this.lastMouse.y) / Math.max(dt, 1e-3);
      this.mouseSpeed += (mv - this.mouseSpeed) * Math.min(1, dt * 8);
    }
    this.lastMouse = { ...mouse };
    const toMouse = { x: mouse.x - eyes.x, y: eyes.y - mouse.y };   // y up
    const dist = Math.hypot(toMouse.x, toMouse.y);

    // input without the mouse moving = typing
    const typing = idle < 1.2 && this.mouseSpeed < 40;
    this.typing = typing;
    if (typing && Math.random() < dt * 4) this.keyPulse = 1;
    if (this.wasIdle > 40 && idle < 1) this.startle();       // "oh! you're back"
    this.wasIdle = idle;

    const asleep = clip === 'sleep';
    const drowsy = idle > 40 && !asleep;
    const near = dist < 90;
    const fast = this.mouseSpeed > 1800;

    // ---- gaze target (quick jumps, then hold)
    let target;
    if (this.glance && this.glance.left > 0) {
      this.glance.left -= dt;
      target = { x: this.glance.x - eyes.x, y: eyes.y - this.glance.y };
    } else if (ACT_GAZE[clip]) {
      target = ACT_GAZE[clip](t);                                  // busy with something: looks at it
    } else if (typing) {
      target = { x: toMouse.x * 0.3, y: -260 };                   // down at the keyboard
    } else {
      target = toMouse;
    }
    const tx = Math.max(-1, Math.min(1, target.x / (Math.abs(target.x) + 260)));
    const ty = Math.max(-1, Math.min(1, target.y / (Math.abs(target.y) + 260)));
    this.nextSaccade -= dt;
    const jump = Math.hypot(tx - this.gazeTarget.x, ty - this.gazeTarget.y);
    if (jump > 0.06 || this.nextSaccade <= 0) {
      const micro = jump > 0.06 ? 0 : 0.035;
      this.gazeTarget = { x: tx + rand(-micro, micro), y: ty + rand(-micro, micro) };
      this.nextSaccade = rand(0.25, 0.9);
    }
    this.gaze.x += (this.gazeTarget.x - this.gaze.x) * Math.min(1, dt * 26);
    this.gaze.y += (this.gazeTarget.y - this.gaze.y) * Math.min(1, dt * 26);

    // ---- expression + body
    let hover = 0, sx = 1, sy = 1, eyeOpen = 1, eyeSize = 1, happy = 0, glow = 1, jig = 0.012;
    const breathe = Math.sin(t * (asleep ? 1.0 : 1.7));
    sy += breathe * (asleep ? 0.035 : 0.022);
    sx -= breathe * 0.012;

    switch (clip) {
      case 'walk': case 'run': {
        const f = clip === 'run' ? 9 : 6;
        const ph = Math.abs(Math.sin(t * f));
        hover = ph * (clip === 'run' ? 20 : 13);
        sy += ph < 0.25 ? -0.12 : 0.06;
        sx += ph < 0.25 ? 0.1 : -0.04;
        jig = 0.03;
        break;
      }
      case 'laugh': case 'dance': case 'wave':
        happy = 1; hover = Math.abs(Math.sin(t * 6)) * 7; jig = 0.035; glow = 1.12; break;
      case 'talk':
        happy = 0.4; sy += Math.sin(t * 14) * 0.02; jig = 0.02; break;
      case 'sleep': eyeOpen = 0.06; glow = 0.8; break;
      case 'angry':
        eyeOpen = 0.7; sx += 0.05; sy -= 0.05; jig = 0.02;
        hover = Math.max(0, Math.sin(t * 13)) * 2.5;          // stomping
        break;
      case 'hit': eyeOpen = 0.1; sx += 0.04; sy -= 0.04; jig = 0.015; break;
      case 'held':                                            // dangling from the cursor
        sy += 0.03 + Math.sin(t * 5) * 0.01; sx -= 0.015; eyeSize = 1.15; jig = 0.012; break;
      case 'fly': sy += 0.025; sx -= 0.015; eyeSize = 1.25; jig = 0.012; break;
      case 'tickle':
        happy = 1; jig = 0.02; hover = Math.abs(Math.sin(t * 14)) * 4; sx += Math.sin(t * 22) * 0.015; glow = 1.15; break;
      case 'think': eyeOpen = 0.85; break;
      // ---- things it does by itself (NotchIsland-style activities)
      case 'coffee': {
        const cyc = t % 4.2, sip = cyc > 2.8 ? Math.sin(((cyc - 2.8) / 1.4) * Math.PI) : 0;
        happy = 0.35 + 0.5 * sip; eyeOpen = 1 - 0.75 * sip; sy += 0.03 * sip; break;
      }
      case 'eat': {                                             // munching
        const chew = Math.abs(Math.sin(t * 9));
        happy = 0.8; sy += -0.035 * chew; sx += 0.025 * chew; eyeOpen = 0.75; jig = 0.02; break;
      }
      case 'phone': eyeOpen = 0.8; happy = Math.sin(t * 0.8) > 0.85 ? 0.8 : 0.1; break;
      case 'paper': eyeOpen = 0.85; break;
      case 'laptop':
        eyeOpen = 0.78; sy += Math.abs(Math.sin(t * 11)) * 0.015; jig = 0.016; break;
      case 'stretch': {
        const k = Math.max(0, Math.sin((t % 5) / 5 * Math.PI));     // slowly up, hold, down
        sy += 0.24 * k; sx -= 0.1 * k; eyeOpen = 1 - 0.95 * k; happy = 0.4 * k; hover = 2 * k; break;
      }
      case 'squats': {
        const ph = (Math.sin(t * 3.4) + 1) / 2;
        sy -= 0.16 * ph; sx += 0.09 * ph; hover = (1 - ph) * 3; jig = 0.02; break;
      }
      case 'lookaround': eyeSize = 1.08; break;
      case 'dance': {
        happy = 1; glow = 1.12; jig = 0.035;
        const beat = Math.abs(Math.sin(t * 5.2));
        hover = beat * (8 + 9 * this.music);                     // jumps higher when the music is loud sy += beat < 0.2 ? -0.1 : 0.04; sx += beat < 0.2 ? 0.08 : -0.02;
        break;
      }
      case 'danceBig': {
        happy = 1; glow = 1.15; jig = 0.045;
        const ph = (t * 1.3) % 1, jump = Math.sin(Math.min(1, ph / 0.55) * Math.PI);
        hover = ph < 0.55 ? jump * 26 : 0; sy += ph > 0.55 && ph < 0.65 ? -0.16 : 0.08 * jump; sx += ph > 0.55 && ph < 0.65 ? 0.12 : 0;
        break;
      }
      case 'sad': eyeOpen = 0.8; sy -= 0.04; glow = 0.92; break;
      case 'sulk': sx += 0.03; sy -= 0.03; break;
      case 'away': sy -= 0.04; glow = 0.9; break;                 // turned its back on you
      case 'vanish': eyeOpen = 0.6; glow = 0.85; break;
    }

    // music is playing: it nods along even when it is just standing there
    if (this.music > 0.02 && (clip === 'idle' || clip === 'think' || clip === 'lookaround')) {
      const beat = Math.abs(Math.sin(t * 5.2));
      hover += beat * 3.5 * this.music; sy += (beat < 0.25 ? -0.04 : 0.015) * this.music; happy = Math.max(happy, 0.5 * this.music);
    }
    const tired = this.fatigue.update(idle);
    this.tired += (tired - this.tired) * Math.min(1, dt * 0.5);
    if (this.tired > 0.55) eyeOpen = Math.min(eyeOpen, 1 - 0.45 * (this.tired - 0.55) / 0.45);
    glow *= 1 - 0.1 * this.tired;
    if (asleep) { eyeOpen = 0.05; glow = 0.72; jig = 0.006; }
    else if (drowsy) { eyeOpen = Math.min(eyeOpen, 0.45 + 0.1 * Math.sin(t * 0.7)); glow = 0.9; }
    if (typing && !asleep) eyeOpen = Math.min(eyeOpen, 0.82);
    const calm = clip === 'idle' || clip === 'walk' || clip === 'think';
    if (near && !asleep && calm) { happy = Math.max(happy, 0.85); glow = 1.15; jig = Math.max(jig, 0.025); }
    if (fast && !asleep) eyeSize = Math.max(eyeSize, 1.18);

    // impulses
    this.keyPulse = Math.max(0, this.keyPulse - dt * 7);
    this.hopPulse = Math.max(0, this.hopPulse - dt * 1.7);
    this.surprise = Math.max(0, this.surprise - dt * 1.4);
    if (this.keyPulse > 0) { sy -= 0.03 * this.keyPulse; sx += 0.02 * this.keyPulse; }
    if (this.hopPulse > 0) {
      // crouch → spring up about its own height → land with a squash
      const p = 1 - this.hopPulse;                                 // 0 → 1 over ~0.6 s
      if (p < 0.12) { sy -= 0.16 * (p / 0.12); sx += 0.1 * (p / 0.12); }
      else if (p < 0.88) {
        const u = (p - 0.12) / 0.76;
        hover += 4 * u * (1 - u) * 38;
        sy += 0.1 * Math.sin(u * Math.PI); sx -= 0.05 * Math.sin(u * Math.PI);
      } else { const q = (p - 0.88) / 0.12; sy -= 0.14 * Math.sin(q * Math.PI); sx += 0.09 * Math.sin(q * Math.PI); }
      jig = Math.max(jig, 0.03 * this.hopPulse);
    }
    this.hitPulse = Math.max(0, this.hitPulse - dt * 1.6);
    if (this.hitPulse > 0) {
      const k = this.hitPulse;
      const squash = k > 0.8 ? (1 - k) / 0.2 : k / 0.8;            // quick squash, slow spring back
      sx += 0.06 * squash; sy -= 0.07 * squash;                    // a small, firm squash: it keeps its shape
      sy += 0.015 * Math.sin((1 - k) * 18) * k;
      jig = Math.max(jig, 0.015 * k);
      eyeOpen = Math.min(eyeOpen, 0.08);
      happy = 0;
    }
    eyeSize += 0.28 * this.surprise;
    if (this.surprise > 0.3) { eyeOpen = Math.max(eyeOpen, 1); happy = 0; }

    // blinking (more often when sleepy, never while startled)
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.14;
      this.nextBlink = drowsy ? rand(1.2, 2.5) : rand(2.0, 5.5);
      if (Math.random() < 0.5 && !drowsy) this.nextBlink = 0.3;   // sometimes a double blink
    }
    if (this.blink > 0) { this.blink -= dt; if (this.surprise < 0.3) eyeOpen = Math.min(eyeOpen, 0.06); }

    ease(this, 'hover', hover, 14, dt); ease(this, 'sx', sx, 12, dt); ease(this, 'sy', sy, 12, dt);
    ease(this, 'eyeOpen', eyeOpen, 22, dt); ease(this, 'eyeSize', eyeSize, 12, dt);
    ease(this, 'happy', happy, 8, dt); ease(this, 'glow', glow, 4, dt); ease(this, 'jiggle', jig, 6, dt);
    const sway = clip === 'dance' ? Math.sin(this.t * 2.6) * 0.22 : clip === 'idle' ? Math.sin(this.t * 2.6) * 0.09 * this.music : 0;
    ease(this, 'lean', -this.gaze.x * 0.1 + sway, 6, dt);
    // a full turn in the air for the big dance
    this.spinY = clip === 'danceBig' ? ((this.t * 1.3) % 1 < 0.55 ? ((this.t * 1.3) % 1) / 0.55 * Math.PI * 2 : 0) : 0;
    ease(this, 'nod', -this.gaze.y * 0.08 + (typing ? 0.06 : 0) + this.keyPulse * 0.04, 8, dt);

    ease(this, 'ouch', this.hitPulse > 0.15 ? 1 : 0, 18, dt);
    ease(this, 'knock', this.hitPulse > 0 ? -this.hitSide * 0.3 * Math.sin(this.hitPulse * Math.PI) : 0, 20, dt);
    ease(this, 'joyK', ['laugh', 'dance', 'danceBig', 'wave', 'tickle'].includes(clip) || this.happy > 0.6 ? 1 : 0, 6, dt);
    ease(this, 'sadK', clip === 'sad' || clip === 'away' ? 1 : 0, 5, dt);
    ease(this, 'vanishK', clip === 'vanish' ? 1 : 0, 4, dt);
    ease(this, 'angryK', clip === 'angry' ? 1 : 0, 6, dt);
    ease(this, 'sulkK', clip === 'sulk' ? 1 : 0, 5, dt);
  }
}
