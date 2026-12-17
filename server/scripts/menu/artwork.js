import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

// Small original menu illustrations. Embed WebP so existing clients can render
// the sample catalogue without a new deployment or any third-party requests.
const oval = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#${c}"/>`;
const path = (d, c) => `<path fill="#${c}" d="${d}"/>`;
const cream = 'fff8db';
const leaf = '437536';
const garnish = [
  [64, 71],
  [82, 76],
  [72, 94],
  [97, 86],
  [102, 66],
  [53, 85],
]
  .map(([x, y], i) => oval(x, y, 4, 2, [leaf, 'be4b16', 'fff4a6'][i % 3]))
  .join('');
const plate =
  oval(80, 83, 57, 44, 'e4c696') + oval(80, 80, 57, 44, 'fffaf0') + oval(80, 80, 48, 36, 'f4e3c7');
const fills = {
  poha: 'ffc33d',
  rice: 'fff0bc',
  spicyRice: 'ed7933',
  upma: 'ffe5a4',
  soup: 'ffc953',
  paneer: 'd8521f',
  curry: 'b9481e',
  manchurian: '933720',
  jamun: 'ef9643',
  shrikhand: 'ffcf55',
  kheer: 'fff7d7',
};

function draw(kind) {
  if (Object.hasOwn(fills, kind)) {
    const cubes = kind === 'paneer';
    const balls = ['jamun', 'manchurian'].includes(kind);
    const topping = [
      [60, 77],
      [80, 67],
      [101, 78],
      [79, 85],
    ]
      .map(([x, y]) =>
        cubes
          ? path(`M${x} ${y - 6}l13 2-3 12-13-2Z`, cream)
          : balls
            ? oval(x, y, 11, 10, '923717') + oval(x - 3, y - 3, 4, 2, 'd67a42')
            : kind === 'curry'
              ? oval(x, y, 6, 5, 'ffa43d')
              : '',
      )
      .join('');
    return (
      path('M27 78Q32 126 80 126Q128 126 133 78Z', '267477') +
      oval(80, 77, 53, 32, 'fffcf0') +
      oval(80, 77, 47, 26, fills[kind]) +
      topping +
      garnish
    );
  }
  switch (kind) {
    case 'chaas':
    case 'lassi':
    case 'kokum':
    case 'chai': {
      const drink = { chaas: 'fffcec', lassi: 'ffcf58', kokum: 'ba2250', chai: 'ae5423' }[kind];
      return (
        path('M49 47H111L102 128H58Z', '65a6a0') +
        path('M54 53H106L98 123H62Z', drink) +
        oval(80, 47, 31, 12, cream) +
        oval(80, 47, 27, 9, drink) +
        path('M60 65L65 65L69 111L65 111Z', 'ffefbe') +
        (kind === 'chai'
          ? path('M77 35Q58 25 79 13Q69 24 83 31Z', 'ffffff')
          : oval(78, 47, 7, 3, leaf) + oval(87, 43, 3, 6, '80af41'))
      );
    }
    case 'kulfi':
      return (
        path('M76 98H84V139H76Z', 'ac6030') +
        path('M52 111L62 43Q80 23 98 43L108 111Z', 'ffbf34') +
        path('M60 105L69 49L76 46L69 105Z', 'ffedac') +
        garnish
      );
    case 'bun':
      return (
        plate +
        oval(80, 93, 40, 18, 'd2731e') +
        oval(80, 86, 44, 17, leaf) +
        oval(80, 80, 40, 18, 'bc4119') +
        oval(80, 69, 41, 22, 'f7a337') +
        oval(71, 58, 13, 4, 'ffd776')
      );
    case 'flatbread':
    case 'paratha':
    case 'uttapam':
      return (
        plate +
        oval(80, 85, 43, 29, 'ad571e') +
        oval(80, 79, 43, 30, kind === 'uttapam' ? cream : 'f8bf59') +
        oval(65, 61, 5, 3, 'b66928') +
        oval(88, 96, 6, 3, 'c6792a') +
        garnish
      );
    case 'thali':
      return (
        plate +
        oval(61, 86, 26, 19, 'bf6d27') +
        oval(61, 81, 26, 19, 'f9ba50') +
        oval(98, 94, 23, 16, cream) +
        oval(81, 57, 18, 13, 'de671d') +
        oval(114, 71, 14, 12, '66903b') +
        garnish
      );
    case 'idli':
    case 'vada':
      return (
        plate +
        [
          [59, 72],
          [98, 72],
          [78, 92],
        ]
          .map(
            ([x, y]) =>
              oval(x, y + 4, 21, 15, 'c78441') +
              oval(x, y, 21, 15, kind === 'idli' ? 'fffef6' : 'eb8a22') +
              (kind === 'vada' ? oval(x, y, 7, 5, '8c4119') : ''),
          )
          .join('') +
        oval(112, 96, 13, 11, 'cc521a')
      );
    case 'sticks':
      return (
        plate +
        Array.from({ length: 6 }, (_, i) =>
          path(`M40 ${62 + i * 8}l75 -9 3 6-74 11Z`, i % 2 ? 'ffbc1b' : 'dd8612'),
        ).join('') +
        oval(102, 100, 16, 7, leaf)
      );
    case 'rolls':
    case 'khaman':
    case 'barfi':
      return (
        plate +
        [
          [46, 60],
          [82, 60],
          [46, 86],
          [82, 86],
        ]
          .map(
            ([x, y]) =>
              path(`M${x} ${y + 6}h29v19h-29Z`, 'd58312') +
              path(`M${x} ${y}h29v19h-29Z`, kind === 'barfi' ? 'e8a555' : 'ffda39') +
              (kind === 'rolls'
                ? oval(x + 2, y + 11, 7, 11, 'ffef76') + oval(x + 2, y + 11, 4, 6, 'e49b19')
                : ''),
          )
          .join('') +
        garnish
      );
    default:
      throw new Error('Unknown illustration');
  }
}

export async function picture(artwork) {
  if (Number.isInteger(artwork)) {
    const image = '/food/' + artwork + '.webp';
    const buffer = await readFile(new URL('../../../client/public' + image, import.meta.url));
    return { image, buffer };
  }
  const background = ['fff0cb', 'ffddc6', 'd9ede3', 'ffe4df'][artwork.length % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" viewBox="0 0 160 160">
    <rect width="160" height="160" fill="#${background}"/>${oval(80, 79, 68, 68, 'fff5dd')}
    ${oval(80, 121, 44, 7, 'eccba0')}${draw(artwork)}</svg>`;
  for (const width of [192, 144, 112, 80]) {
    const bytes = await sharp(Buffer.from(svg)).resize(width).webp({ quality: 78 }).toBuffer();
    const image = 'data:image/webp;base64,' + bytes.toString('base64');
    if (image.length <= 2048) return { image };
  }
  throw new Error('Illustration exceeds the image field limit');
}
