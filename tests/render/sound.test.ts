import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPlayer, type SoundSettings } from '../../src/render/audio';
import { MIX, SEA, SOUNDS, growOf, marchOf, type SoundId } from '../../src/render/sounds';
import { sound } from '../../src/render/sound';

const DIR = 'src/assets/audio';
const files = readdirSync(DIR);

interface Measured {
  readonly group: string;
  readonly peak: number;
  readonly loud: number;
}

describe('the sound files', () => {
  it('are all there, all used, and small together', () => {
    const wanted = new Set([SEA.file, ...Object.values(SOUNDS).flatMap((s) => s.files)]);
    expect(files.map((f) => f.replace('.m4a', '')).sort()).toEqual([...wanted].sort());
    const bytes = files.reduce((n, f) => n + statSync(`${DIR}/${f}`).size, 0);
    expect(bytes).toBeLessThanOrEqual(1.2 * 1024 * 1024);
  });

  it('were measured: no peak over -1 dBFS, no group with more than 3 dB between its sounds', () => {
    const all = Object.entries(
      JSON.parse(readFileSync('docs/design/sounds/measured.json', 'utf8')) as Record<
        string,
        Measured
      >,
    );
    expect(all.length).toBe(files.length);
    for (const [, m] of all) expect(m.peak).toBeLessThanOrEqual(-1);
    for (const g of new Set(all.map(([, m]) => m.group))) {
      const loud = all.filter(([, m]) => m.group === g).map(([, m]) => m.loud);
      expect(Math.max(...loud) - Math.min(...loud)).toBeLessThanOrEqual(3);
    }
  });

  it('have three takes of whatever is heard often', () => {
    const often: SoundId[] = [
      ...(['dice', 'knock1', 'road', 'settlement', 'ship', 'knight', 'deal', 'card'] as const),
      ...(['robber', 'turn', 'page', 'press'] as const),
    ];
    for (const id of often) expect(SOUNDS[id].files.length).toBe(3);
  });

  it('grow with the city and with the danger', () => {
    const volumes = (ids: readonly SoundId[]) => ids.map((id) => SOUNDS[id].volume);
    for (const v of [volumes([1, 2, 3, 4, 5].map(growOf)), volumes([1, 3, 5].map(marchOf))])
      expect(v).toEqual([...new Set(v)].sort((a, b) => a - b));
  });
});

// ---------- the player, on a context that only writes down what it was asked ----------
interface Started {
  readonly file: string;
  readonly at: number;
  readonly gain: number;
  readonly rate: number;
  readonly loop: boolean;
}

function param(value = 1) {
  const p = {
    value,
    set: [] as number[],
    setValueAtTime: (v: number) => (p.set.push(v), p),
    linearRampToValueAtTime: (v: number) => (p.set.push(v), p),
    setTargetAtTime: (v: number) => (p.set.push(v), p),
    cancelScheduledValues: () => p,
  };
  return p;
}

function stage(o: { broken?: 'context' | 'files' | 'decode' } = {}) {
  const started: Started[] = [];
  const asked: string[] = [];
  const gains: ReturnType<typeof param>[] = [];
  const shaper = { curve: null as Float32Array | null, connect: (to: unknown) => to };
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    suspend: async () => void (context.state = 'suspended'),
    resume: async () => void (context.state = 'running'),
    createGain: () => {
      const gain = param();
      gains.push(gain);
      return { gain, connect: (to: unknown) => to, disconnect: () => undefined };
    },
    createWaveShaper: () => shaper,
    createBufferSource: () => {
      const s = {
        buffer: null as { file: string } | null,
        playbackRate: param(),
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null,
        out: null as { gain: ReturnType<typeof param> } | null,
        connect: (to: { gain: ReturnType<typeof param> }) => (s.out = to),
        disconnect: () => undefined,
        stop: () => undefined,
        start: (at: number) =>
          started.push({
            file: s.buffer?.file ?? '',
            at,
            gain: s.out?.gain.value ?? 0,
            rate: s.playbackRate.value,
            loop: s.loop,
          }),
      };
      return s;
    },
    decodeAudioData: async (data: { file: string }) => {
      if (o.broken === 'decode') throw new Error('not a sound');
      return {
        file: data.file,
        duration: 1,
        sampleRate: 1000,
        getChannelData: () => new Float32Array(1000).fill(0.5),
      };
    },
  };
  const player = createPlayer({
    context: () => {
      if (o.broken === 'context') throw new Error('no audio here');
      return context as unknown as AudioContext;
    },
    load: async (file) => {
      asked.push(file);
      if (o.broken === 'files') throw new Error('404');
      return { file } as unknown as ArrayBuffer;
    },
  });
  return { player, started, asked, context, gains, shaper };
}
const ON: SoundSettings = { sound: true, volume: 70, sea: true };
const loaded = () => new Promise((r) => setTimeout(r));
const own = { quiet: false, pace: 1 };

describe('the player', () => {
  it('asks for nothing before the first tap, and for nothing that is switched off', async () => {
    const { player, asked, started } = stage();
    player.set(ON);
    player.play('road', own);
    await loaded();
    expect([asked, started]).toEqual([[], []]);

    player.set({ ...ON, sound: false });
    player.start();
    await loaded();
    expect(asked).toEqual([]);
    player.set({ ...ON, sea: false });
    await loaded();
    expect(asked.length).toBe(files.length - 1);
    player.set(ON);
    await loaded();
    expect(asked.at(-1)).toBe(SEA.file);
    expect(started).toMatchObject([{ file: SEA.file, loop: true }]);
  });

  it('never repeats a take, keeps opponents softer and hurries with the board', async () => {
    const { player, started } = stage();
    player.set({ ...ON, sea: false });
    player.start();
    await loaded();
    for (let i = 0; i < 12; i++) player.play('road', own);
    started.forEach((s, i) => expect(s.file).not.toBe(started[i - 1]?.file));
    const last = () => started.at(-1) as Started;
    const loud = last().gain;
    player.play('road', { quiet: true, pace: 4 });
    expect(last().gain).toBeCloseTo(loud * MIX.quiet);
    expect(last().rate).toBeGreaterThan(1.2);
    // what the person does and what concerns everybody stays as it is
    player.play('win', { quiet: true, pace: 1 });
    expect(last().gain).toBe(SOUNDS.win.volume);
  });

  it('sets the volume with the first tap, and never passes -1 dBFS however much sounds', () => {
    const { player, gains, shaper } = stage();
    player.set(ON);
    player.start();
    expect(gains[0]?.value).toBeCloseTo(0.7 ** 1.5);
    const top = Math.max(...[...(shaper.curve ?? [])].map(Math.abs));
    expect(top).toBeGreaterThan(0.8);
    expect(20 * Math.log10(top)).toBeLessThanOrEqual(-1);
  });

  it('deals cards one after another, and drops what comes too late', async () => {
    const { player, started } = stage();
    player.set({ ...ON, sea: false });
    player.start();
    await loaded();
    for (let i = 0; i < 9; i++) player.play('deal', own);
    expect(started.length).toBe(4);
    const { gap } = SOUNDS.deal;
    started.forEach((s, i) => expect(s.at).toBeCloseTo(i * (gap as number)));
  });

  it('rests in a hidden tab', async () => {
    const { player, started, context } = stage();
    player.set({ ...ON, sea: false });
    player.start();
    await loaded();
    player.rest(true);
    player.play('road', own);
    expect([context.state, started.length]).toEqual(['suspended', 0]);
    player.rest(false);
    player.play('road', own);
    expect([context.state, started.length]).toEqual(['running', 1]);
  });

  it('lets the sea step back for a raid', async () => {
    const { player, gains } = stage();
    player.set(ON);
    player.start();
    await loaded();
    player.play('raid', own);
    const sea = gains.find((g) => g.set.includes(SEA.volume * SEA.dipped));
    expect(sea?.set.at(-1)).toBe(SEA.volume);
  });

  it.each(['context', 'files', 'decode'] as const)(
    'is silent when the %s fails',
    async (broken) => {
      const { player, started } = stage({ broken });
      player.set(ON);
      player.start();
      await loaded();
      for (const id of Object.keys(SOUNDS) as SoundId[]) player.play(id, own);
      player.pace(4);
      player.rest(true);
      player.rest(false);
      expect(started).toEqual([]);
    },
  );

  it('hears how the board is played through the one entry', () => {
    const heard: unknown[] = [];
    const off = sound.on({ play: (id, how) => heard.push([id, how]) });
    sound.quiet = true;
    sound.pace = 4;
    sound.play('road');
    sound.quiet = false;
    sound.pace = 1;
    off();
    sound.play('road');
    expect(heard).toEqual([['road', { quiet: true, pace: 4 }]]);
  });
});
