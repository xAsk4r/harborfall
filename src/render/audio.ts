import type { Playing } from './sound';
import { MIX, SEA, SOUNDS, type SoundId, type SoundSpec } from './sounds';

/**
 * Plays the sounds with the Web Audio API. Nothing is asked for before `start`, which belongs to the
 * first tap; and whatever fails, the game goes on without a sound and without an error.
 */
export interface SoundSettings {
  readonly sound: boolean;
  /** 0 to 100. */
  readonly volume: number;
  readonly sea: boolean;
}

export interface Player {
  /** The first tap. Later ones wake a context that the device put to sleep. */
  start(): void;
  set(s: SoundSettings): void;
  play(id: SoundId, how: Playing): void;
  pace(pace: number): void;
  /** Nobody looks at the page. */
  rest(on: boolean): void;
}

export interface PlayerOptions {
  readonly context: () => AudioContext;
  /** The bytes of a file of `src/assets/audio`, by its name. */
  readonly load: (file: string) => Promise<ArrayBuffer>;
}

interface Take {
  readonly buffer: AudioBuffer;
  /** Seconds of silence before it begins. */
  readonly from: number;
}

interface Voice {
  readonly id: SoundId;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly level: number;
  readonly rate: number;
  /** Seconds it lasts at normal speed, and when it began and will end. */
  readonly at: number;
  ends: number;
}

interface Desk {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly sea: GainNode;
}

/** What a hurried sound does to its pitch: far less than to its length. */
const pitch = (pace: number): number => Math.max(1, Math.min(MIX.hurried, pace ** 0.3));
/** The setting in percent as a factor: half way sounds about half as loud. */
const loudness = (percent: number): number => (Math.max(0, Math.min(100, percent)) / 100) ** 1.5;

/** Leaves everything below the knee alone and bends the rest under the ceiling, however many sound. */
function ceiling(): Float32Array<ArrayBuffer> {
  const n = 4097;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const room = MIX.ceiling - MIX.knee;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * REACH;
    const over = Math.abs(x) - MIX.knee;
    curve[i] = over <= 0 ? x : Math.sign(x) * (MIX.knee + room * Math.tanh(over / room));
  }
  return curve;
}
/** A shaper only looks at -1 to 1, so four times that is brought down before it. */
const REACH = 4;

export function createPlayer(o: PlayerOptions): Player {
  let desk: Desk | null = null;
  let tapped = false;
  let dead = false;
  let resting = false;
  let settings: SoundSettings = { sound: true, volume: 100, sea: true };
  let tide: AudioBufferSourceNode | null = null;
  const takes = new Map<string, Take | 'coming' | 'missing'>();
  const lastTake = new Map<SoundId, string>();
  const nextFree = new Map<SoundId, number>();
  let voices: Voice[] = [];

  function open(): void {
    if (desk || dead) return;
    try {
      const ctx = o.context();
      const master = ctx.createGain();
      const down = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      const sea = ctx.createGain();
      down.gain.value = 1 / REACH;
      shaper.curve = ceiling();
      sea.gain.value = 0;
      sea.connect(master);
      master.connect(down);
      down.connect(shaper);
      shaper.connect(ctx.destination);
      desk = { ctx, master, sea };
    } catch {
      // no audio on this device
      dead = true;
    }
  }

  async function fetchTake(d: Desk, file: string): Promise<void> {
    if (takes.has(file)) return;
    takes.set(file, 'coming');
    try {
      const buffer = await d.ctx.decodeAudioData(await o.load(file));
      takes.set(file, { buffer, from: leadOf(buffer) });
      if (file === SEA.file) flow();
    } catch {
      takes.set(file, 'missing');
    }
  }

  /** Whatever the settings ask for and is not here yet. */
  function fetchAll(): void {
    if (!desk || !settings.sound) return;
    for (const spec of Object.values(SOUNDS)) for (const f of spec.files) void fetchTake(desk, f);
    if (settings.sea) void fetchTake(desk, SEA.file);
  }

  function wake(): void {
    if (!desk) return;
    const { ctx } = desk;
    const on = !resting && settings.sound;
    try {
      if (on && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
      if (!on && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } catch {
      // a context that was closed by the browser stays silent
    }
  }

  /** Starts or ends the sea, as the settings say. */
  function flow(): void {
    if (!desk) return;
    const { ctx, sea } = desk;
    const take = takes.get(SEA.file);
    const now = ctx.currentTime;
    if (!settings.sea) {
      if (!tide) return;
      sea.gain.cancelScheduledValues(now);
      sea.gain.setTargetAtTime(0, now, MIX.cut);
      tide.stop(now + MIX.back);
      tide = null;
      return;
    }
    if (tide || typeof take !== 'object') return;
    tide = ctx.createBufferSource();
    tide.buffer = take.buffer;
    tide.loop = true;
    tide.loopStart = MIX.seaFrom;
    tide.loopEnd = MIX.seaFrom + MIX.seaLoop;
    tide.connect(sea);
    sea.gain.cancelScheduledValues(now);
    sea.gain.setValueAtTime(0, now);
    sea.gain.linearRampToValueAtTime(SEA.volume, now + MIX.tide);
    tide.start(now, MIX.seaFrom);
  }

  /** The sea steps back until `until`, and returns slowly. */
  function dip(d: Desk, until: number): void {
    if (!tide) return;
    const { gain } = d.sea;
    const now = d.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(SEA.volume * SEA.dipped, now, MIX.dip);
    gain.setTargetAtTime(SEA.volume, until, MIX.back);
  }

  function choose(id: SoundId, spec: SoundSpec): Take | null {
    const ready = spec.files.filter((f) => typeof takes.get(f) === 'object');
    const fresh = ready.length > 1 ? ready.filter((f) => f !== lastTake.get(id)) : ready;
    const file = fresh[Math.floor(Math.random() * fresh.length)];
    if (file === undefined) return null;
    lastTake.set(id, file);
    return takes.get(file) as Take;
  }

  function cut(d: Desk, v: Voice, at: number): void {
    v.ends = at + MIX.cut;
    v.gain.gain.cancelScheduledValues(at);
    v.gain.gain.setValueAtTime(v.level, at);
    v.gain.gain.linearRampToValueAtTime(0, v.ends);
    v.source.stop(v.ends);
    voices = voices.filter((x) => x !== v && x.ends > d.ctx.currentTime);
  }

  function play(id: SoundId, how: Playing): void {
    if (!desk || !settings.sound || resting) return;
    const d = desk;
    const spec = SOUNDS[id];
    const now = d.ctx.currentTime;
    const at = Math.max(now, nextFree.get(id) ?? 0);
    if (spec.gap !== undefined) {
      if (at - now > spec.gap * ((spec.row ?? 1) - 1) + spec.gap / 2) return;
      nextFree.set(id, at + spec.gap);
    }
    const take = choose(id, spec);
    if (!take) return;
    voices = voices.filter((v) => v.ends > now);
    for (const v of voices.filter((x) => spec.ends?.includes(x.id))) cut(d, v, now);
    const oldest = voices[0];
    if (voices.length >= MIX.voices && oldest) cut(d, oldest, now);

    const source = d.ctx.createBufferSource();
    const gain = d.ctx.createGain();
    const own = spec.own === true || spec.files.length < 2;
    const rate = own ? 1 : 1 + (Math.random() * 2 - 1) * MIX.detune;
    const level = spec.volume * (how.quiet && !spec.own && !spec.shared ? MIX.quiet : 1);
    source.buffer = take.buffer;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain);
    gain.connect(d.master);
    const seconds = (take.buffer.duration - take.from) / rate;
    const v: Voice = { id, source, gain, level, rate, at, ends: at + seconds };
    voices.push(v);
    if (!spec.own && how.pace > 1) hurry(v, how.pace, at);
    source.start(at, take.from);
    if (spec.dip) dip(d, v.ends);
  }

  /** From `now` on what is left of a sound goes by faster, and a little higher. */
  function hurry(v: Voice, pace: number, now: number): void {
    const left = v.ends - now;
    if (left <= MIX.shortest) return;
    const quicker = pitch(pace);
    v.source.playbackRate.value = v.rate * quicker;
    const keep = Math.max(MIX.shortest, left / pace);
    if (keep >= left / quicker) {
      v.ends = now + left / quicker;
      return;
    }
    v.ends = now + keep;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(v.level, now + keep / 2);
    v.gain.gain.linearRampToValueAtTime(0, v.ends);
    v.source.stop(v.ends);
  }

  /** Brings everything in line with the settings, once somebody has tapped. */
  function follow(): void {
    if (!tapped) return;
    if (settings.sound) open();
    if (!desk) return;
    desk.master.gain.value = loudness(settings.volume);
    wake();
    fetchAll();
    flow();
  }

  /** Audio must never stop a game: whatever goes wrong in here ends as silence. */
  const safely =
    <A extends unknown[]>(f: (...a: A) => void) =>
    (...a: A): void => {
      try {
        f(...a);
      } catch {
        // this sound is not heard
      }
    };

  return {
    start: safely(() => {
      tapped = true;
      follow();
    }),
    set: safely((s: SoundSettings) => {
      settings = s;
      follow();
    }),
    play: safely(play),
    pace: safely((pace: number) => {
      if (!desk || pace <= 1) return;
      const now = desk.ctx.currentTime;
      for (const v of voices) if (!SOUNDS[v.id].own) hurry(v, pace, Math.max(now, v.at));
    }),
    rest: safely((on: boolean) => {
      resting = on;
      wake();
    }),
  };
}

function leadOf(b: AudioBuffer): number {
  const x = b.getChannelData(0);
  const n = Math.min(x.length, Math.round(MIX.lead * b.sampleRate));
  for (let i = 0; i < n; i++) if (Math.abs(x[i] ?? 0) > MIX.silence) return i / b.sampleRate;
  return 0;
}
