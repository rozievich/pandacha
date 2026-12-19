// Feelings: what the pet does and says by itself.
// - ignored while you work → sad, later sulks (Uchqun sooner, Bulutcha later)
// - hit (clicked) → "Voy!", then "Urmang!", then upset, then it sulks (Bulutcha) or flares up (Uchqun)
// - stroked with the mouse → it forgives
// - talking to it → happy; the AI's answer sets the mood too
// - you go idle → it falls asleep; you come back → it wakes up startled
// - long work without a break / late night → it says so
import { LINES, ACT_LINES } from './lines.js';

const PERSONALITY = {
  // style: how it shows it is fed up. leaveAfter: hits while upset before it leaves for the island.
  // grudge: seconds it refuses to come back when called.
  blob: { sadAfter: 12 * 60, sulkAfter: Infinity, fedUp: 'away', fedUpHold: 40, hurtHold: 25, chatterEvery: [110, 240], wanderEvery: [30, 80],
    ouchUntil: 2.5, stopUntil: 3.5, hurtUntil: 4.5, leaveAfter: 3, grudge: 3 * 60 },
  ghost: { sadAfter: 10 * 60, sulkAfter: 25 * 60, fedUp: 'vanish', fedUpHold: 25, hurtHold: 20, chatterEvery: [90, 200], wanderEvery: [20, 60],
    ouchUntil: 1.5, stopUntil: 2.5, hurtUntil: 2.5, leaveAfter: 3, grudge: 90 },
  spark: { sadAfter: 8 * 60, sulkAfter: 20 * 60, fedUp: 'angry', fedUpHold: 14, hurtHold: 15, chatterEvery: [80, 180], wanderEvery: [15, 45],
    ouchUntil: 1.5, stopUntil: 2.5, hurtUntil: 2.5, leaveAfter: 3, grudge: 8 * 60 },
};

// what each character likes to do when it has nothing to do (NotchIsland-style activities)
const ACTIVITIES = {
  blob: ['coffee', 'coffee', 'paper', 'laptop', 'phone', 'stretch', 'lookaround', 'think', 'dance'],
  spark: ['dance', 'danceBig', 'squats', 'squats', 'phone', 'coffee', 'stretch', 'lookaround', 'laptop'],
  ghost: ['lookaround', 'lookaround', 'think', 'paper', 'phone', 'coffee', 'dance', 'stretch'],
};
const ACT_LENGTH = { stretch: [5, 5.2], danceBig: [5, 7], dance: [7, 11], squats: [6, 9], lookaround: [6, 10], think: [6, 10] };
export const ACTIVITY_CLIPS = new Set(['coffee', 'paper', 'laptop', 'phone', 'stretch', 'lookaround', 'think', 'dance', 'danceBig', 'squats']);

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Mood {
  constructor() {
    this.character = 'blob';
    this.activities = true;
    this.act = null;
    this.nextAct = rand(12, 30);
    this.nextTrip = rand(8, 16) * 60;
    this.typing = false;
    this.lang = 'uz';
    this.wander = true;
    this.chatter = true;
    this.lonely = 0;            // seconds of being ignored while the user is active
    this.sore = 0;              // how much it has been hit lately (fades)
    this.flinch = 0;            // seconds left of the "ouch" pose
    this.pets = 0;              // seconds of being stroked
    this.override = null;       // { clip, left }: a mood from the AI's answer, a laugh, anger…
    this.busy = null;           // 'think' while waiting for the AI, 'talk' while showing a reply
    this.walk = null;           // { dir, left } pixels left to walk
    this.nextWander = rand(15, 30);
    this.nextChatter = rand(60, 120);
    this.asleep = false;
    this.workStreak = 0;        // seconds of continuous activity
    this.saidLongWork = false;
    this.saidNight = false;
    this.music = false;         // a song is playing: it dances much more
    this.clip = 'idle';
  }

  get p() { return PERSONALITY[this.character] || PERSONALITY.blob; }
  /** Time to visit the island? (asked by the main loop, which knows whether it can) */
  wantsTrip() {
    if (this.nextTrip > 0) return false;
    this.nextTrip = rand(12, 25) * 60;
    return true;
  }

  actLine(name) {
    const set = (ACT_LINES[this.lang] || ACT_LINES.uz)[name];
    return set ? pick(set) : undefined;
  }

  line(key) {
    const set = (LINES[this.lang] || LINES.uz)[this.character] || LINES.uz.blob;
    return pick(set[key] || LINES.uz.blob[key]);
  }

  /**
   * The user hit (clicked) the pet. Returns what it says.
   * Bulutcha only gets sad: it turns its back, then says it is hurt and flies away to the island.
   * Uchqun flares up fast, scolds you, and leaves in a huff (and stays away longer).
   * Arvohcha goes see-through and slips away from your cursor, then vanishes into the island.
   */
  hit() {
    this.lonely = 0;
    this.walk = null;
    this.act = null;
    this.flinch = 0.7;
    this.pets = 0;
    if (this.asleep) { this.asleep = false; this.sore += 1; return this.line('wakeHit'); }
    const p = this.p;
    const o = this.override?.clip;
    if (['away', 'angry', 'vanish', 'sulk'].includes(o)) {          // already upset: one hit closer to leaving
      this.upsetHits = (this.upsetHits || 0) + 1;
      if (this.upsetHits >= p.leaveAfter) {
        this.upsetHits = 0; this.sore = 0; this.afterAnger = false;
        this.override = { clip: o === 'angry' ? 'angry' : o, left: 3 };
        this.leaving = true;                                           // the main loop sends it off to the island
        if (o === 'away' || o === 'vanish') this.flinch = 0;
        return this.line('leave');
      }
      this.override.left = Math.max(this.override.left, p.fedUpHold);
      if (o === 'away' || o === 'vanish') this.flinch = 0;             // keeps its back turned / stays faded
      if (o === 'vanish') this.dodge = true;
      return this.line({ away: 'awayPoke', angry: 'angry', vanish: 'vanishPoke', sulk: 'sulkPoke' }[o]);
    }
    this.sore += 1;
    if (this.sore < p.ouchUntil) return this.line('ouch');
    if (this.sore < p.stopUntil) return this.line('stop');
    if (this.sore < p.hurtUntil) {
      this.override = { clip: 'sad', left: p.hurtHold };
      return this.line('hurt');
    }
    this.sore = 2;
    this.upsetHits = 0;
    this.override = { clip: p.fedUp, left: p.fedUpHold };
    if (p.fedUp === 'angry') this.afterAnger = true;                  // Uchqun cools down into a sulk
    if (p.fedUp === 'away' || p.fedUp === 'vanish') this.flinch = 0;
    if (p.fedUp === 'vanish') this.dodge = true;
    return this.line('fedUp');
  }

  /** The cursor is shaking fast over it: it laughs. */
  tickling(dt) {
    if (this.asleep || this.busy) return null;
    this.tickles = (this.tickles || 0) + dt;
    if (this.tickles < 0.5) return null;
    this.tickles = -3;
    this.sore = 0;
    this.lonely = 0;
    this.override = { clip: 'tickle', left: 2.2 };
    return this.line('tickle');
  }

  /**
   * The mouse is stroking it (cursor gently moving over it, no button). Returns a line once it has
   * been stroked long enough. It always forgives in the end and cheers up with a little dance;
   * Uchqun just needs a bit more stroking when it is angry.
   */
  petting(dt) {
    if (this.asleep || this.busy) return null;
    this.pets += dt;
    this.stroking = 0.3;                                              // hearts while being stroked
    if (this.pets < 1.4) return null;
    this.pets = -2.5;                                                 // don't repeat right away
    if (this.override?.clip === 'angry' && (this.calmTries = (this.calmTries || 0) + 1) < 2) {
      this.override.left = Math.max(4, this.override.left - 6);     // Uchqun: "don't touch me!"… then softens
      return this.line('sulkPoke');
    }
    this.calmTries = 0;
    const upset = this.sore > 0.5 || ['sad', 'sulk', 'angry', 'away', 'vanish'].includes(this.override?.clip) || this.lonely > this.p.sadAfter;
    this.sore = 0;
    this.lonely = 0;
    this.upsetHits = 0;
    this.afterAnger = false;
    this.override = upset
      ? { clip: 'laugh', left: 1.8, then: { clip: this.character === 'spark' ? 'danceBig' : 'dance', left: 4 } }
      : { clip: 'laugh', left: 2.5 };
    if (upset) return this.line('forgiven');
    return Math.random() < 0.5 ? this.line('petted') : null;
  }

  /** The user opened the chat. */
  attention() {
    this.lonely = 0;
    this.asleep = false;
    if (this.override && ['sad', 'sulk', 'away'].includes(this.override.clip) && this.character === 'blob') { this.override = null; this.sore = 0; }
  }

  thinking(on) { this.busy = on ? 'think' : null; }

  /** The AI answered with a mood tag; show it for a while. */
  replied(mood, textLength) {
    this.lonely = 0;
    const talk = Math.min(6, 1.5 + textLength / 30);
    this.busy = null;
    const clip = { happy: 'laugh', sad: 'sad', angry: 'angry', sulk: 'sulk', think: 'think' }[mood];
    this.override = clip ? { clip, left: talk + 3 } : { clip: 'talk', left: talk };
    if (clip === 'sulk' || clip === 'angry') this.sore = 0;
  }

  /**
   * @returns {{clip: string, say?: string}}
   */
  update(dt, idle) {
    const p = this.p;
    let say;
    this.sore = Math.max(0, this.sore - dt * 0.12);     // forgets a hit in ~8 s
    this.flinch = Math.max(0, this.flinch - dt);
    if (this.pets > 0) this.pets = Math.max(0, this.pets - dt * 0.5);
    if (this.tickles > 0) this.tickles = Math.max(0, this.tickles - dt * 0.7);
    else if (this.tickles < 0) this.tickles = Math.min(0, this.tickles + dt);
    else if (this.pets < 0) this.pets = Math.min(0, this.pets + dt);

    // sleep when nobody is around, wake up when they come back
    if (idle > 150 && !this.busy) {
      this.asleep = true;
      this.walk = null;
    } else if (this.asleep && idle < 1) {
      this.asleep = false;
      if (this.chatter && Math.random() < 0.6) say = this.line('wake');
    }

    // being ignored while the user works
    if (idle < 60 && !this.asleep) this.lonely += dt;
    if (idle < 60) this.workStreak += dt;
    else if (idle > 300) { this.workStreak = 0; this.saidLongWork = false; }

    if (this.override) {
      this.override.left -= dt;
      if (this.override.left <= 0) {
        const was = this.override.clip;
        this.override = this.override.then || null;                 // e.g. laugh → happy dance
        if (was === 'angry' && this.afterAnger) {
          this.afterAnger = false;
          this.override = { clip: 'sulk', left: 20 };
          if (this.chatter) say = this.line('sulk');
        }
      }
    }

    let clip = 'idle';
    if (this.asleep) clip = 'sleep';
    else if (this.flinch > 0) clip = 'hit';
    else if (this.busy) clip = this.busy;
    else if (this.override) clip = this.override.clip;
    else if (this.lonely > p.sulkAfter) clip = 'sulk';
    else if (this.lonely > p.sadAfter) clip = 'sad';

    // a mood change from being ignored speaks up once
    if (clip !== this.clip && this.chatter && !say && this.clip !== 'hit') {
      if (clip === 'sad' && !this.override) say = this.line('sad');
      if (clip === 'sulk' && !this.override) say = this.line('sulk');
    }

    // wandering around
    if (clip === 'idle' && this.wander) {
      if (this.walk) {
        clip = 'walk';
      } else {
        this.nextWander -= dt;
        if (this.nextWander <= 0 && !this.act) {
          this.walk = { dir: Math.random() < 0.5 ? -1 : 1, left: rand(80, 320) };
          this.nextWander = rand(...p.wanderEvery);
        }
      }
    } else if (clip !== 'walk') {
      this.walk = null;
    }

    // doing something by itself now and then (coffee, reading, a dance…); a trip to the island rarely
    if (clip === 'idle' && !this.walk && this.activities) {
      if (this.act) {
        this.act.left -= dt;
        if (this.act.left <= 0) this.act = null;
        else clip = this.act.name;
      } else {
        this.nextAct -= dt;
        if (this.nextAct <= 0) {
          this.nextAct = this.music ? rand(2, 6) : rand(20, 55);
          const list = ACTIVITIES[this.character] || ACTIVITIES.blob;
          const name = this.music && Math.random() < 0.85 ? (Math.random() < 0.3 ? 'danceBig' : 'dance')
            : this.typing && Math.random() < 0.4 ? 'laptop' : pick(list);   // copies you when you type
          this.act = { name, left: rand(...(ACT_LENGTH[name] || [9, 16])) };
          clip = name;
          if (this.chatter && !this.music && Math.random() < 0.3) say = this.actLine(name);
        }
      }
      this.nextTrip -= dt;
    } else if (clip !== 'idle' && !ACTIVITY_CLIPS.has(clip)) {
      this.act = null;
    }

    // small talk now and then
    if (this.chatter && !this.asleep && !this.busy && !say) {
      this.nextChatter -= dt;
      if (this.nextChatter <= 0) {
        this.nextChatter = rand(...p.chatterEvery);
        const h = new Date().getHours();
        if ((h >= 23 || h < 5) && !this.saidNight) { say = this.line('night'); this.saidNight = true; }
        else if (this.workStreak > 100 * 60 && !this.saidLongWork) { say = this.line('longWork'); this.saidLongWork = true; }
        else if (clip === 'idle' && Math.random() < 0.35) say = this.line('idle');
      }
    }

    this.clip = clip;
    return { clip, say };
  }
}
