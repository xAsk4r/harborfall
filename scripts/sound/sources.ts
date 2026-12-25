/** Where each recording in `sound/source` is from. Every one of them is CC0 1.0 (checked 2026-12-26). */
export interface Source {
  readonly title: string;
  readonly author: string;
  readonly url: string;
}

const bank = (id: string, title: string, author = 'Joseph SARDIN'): Source => ({
  title,
  author,
  url: `https://bigsoundbank.com/s${id}.html`,
});
const free = (id: number, title: string, author: string): Source => ({
  title,
  author,
  url: `https://freesound.org/s/${id}/`,
});
const kenney = (title: string, url: string): Source => ({
  title,
  author: 'Kenney Vleugels (kenney.nl)',
  url,
});
const ROPES = 'Joseph SARDIN & Axeline T.';

const FILES: Readonly<Record<string, Source>> = {
  '0005.wav': bank('0005', 'Nail and hammer'),
  '0129.wav': bank('0129', 'Sword slide'),
  '0265.wav': bank('0265', 'Beach, small waves', 'DenisChardonnet'),
  '1519.flac': bank('1519', 'Big splash'),
  '1529.flac': bank('1529', 'Small splash'),
  '1530.flac': bank('1530', 'Splash'),
  '1588.flac': bank('1588', 'Gavel'),
  '1634.flac': bank('1634', 'Limestone tipped from a wheelbarrow'),
  '2703.flac': bank('2703', 'Bronze bell #1', 'Pierre SIBANARCO'),
  '3420.flac': bank('3420', 'Rope', ROPES),
  '3421.flac': bank('3421', 'Rope', ROPES),
  '3589.flac': bank('3589', 'Anvil', 'Pablo BERGEL'),
  '345620.mp3': free(345620, 'Frame drum RAW_03', 'cabled_mess'),
  '345629.mp3': free(345629, 'Frame drum RAW_11', 'cabled_mess'),
  '345635.mp3': free(345635, 'Frame drum RAW_15', 'cabled_mess'),
  '345636.mp3': free(345636, 'Frame drum RAW_13', 'cabled_mess'),
  '392180.mp3': free(392180, 'Battle_horn_1', 'kirmm'),
  '448975.mp3': free(448975, 'flag.wav', 'GeorgeHopkins'),
  '456814.mp3': free(456814, 'Creaking Wood', 'Breviceps'),
  '558204.mp3': free(558204, 'Dice on wood', 'jakubp.jp'),
  '569498.mp3': free(569498, 'Stone Impact Rubble Debris 2', 'Sheyvan'),
  '569501.mp3': free(569501, 'Stone Impact Rubble Debris 5', 'Sheyvan'),
  '569502.mp3': free(569502, 'Stone Impact Rubble Debris 6', 'Sheyvan'),
  '577452.mp3': free(577452, 'Wood Falling - 4 Drops', 'Manim8'),
  '704440.mp3': free(704440, 'Viking Horn in D', 'roemergruft'),
};
const PACKS: Readonly<Record<string, Source>> = {
  casino: kenney(
    'Casino Audio',
    'https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips',
  ),
  rpg: kenney('RPG Audio', 'https://opengameart.org/content/50-rpg-sound-effects'),
};

export function sourceOf(file: string): Source {
  const [pack = '', name] = file.split('/');
  const s = name === undefined ? FILES[file] : PACKS[pack];
  if (!s) throw new Error(`where is ${file} from?`);
  return name === undefined ? s : { ...s, title: `${s.title}: ${name}` };
}
