// The colour method of the lights step (setlist-controller#247): the hue a song's colour lights take from the picture of
// its ProPresenter background, and that hue as the red, green and blue Eos is sent. The backgrounds are pale, and their
// mean is close to white (dark teal water under white surf averages to hue 358 at 3% saturation), so the mean is never
// used: the opaque pixels are grouped into five colours, and among the groups that hold at least 5% of the pixels and
// are not near black the one with the highest saturation gives the hue. A picture whose chosen group is under 5%
// saturation has no colour to take a hue from, and neither has one with no such group or with no opaque pixel: all
// three are no picture (setlist-controller#502).

export type Rgb = [number, number, number];

// How many colours the pixels are grouped into, and the share of the pixels a group needs to count as a large area.
const GROUPS = 5;
const LARGE = 0.05;
// The saturation, from 0 to 1, the chosen group needs for the picture to have a colour. ProPresenter's grey placeholder
// and the checkerboard it draws for a slide with no background are at 0, and the palest recorded background, a grey city
// in rain, was at 0.077, and its made stand-in is at 0.078 (test/fixtures/propresenter/README.md, "The 2026-11-12
// session").
const COLOURED = 0.05;
// The level, of 255, the brightest of a group's red, green and blue needs for the group to give a hue. Saturation does
// not fall with brightness (red 3, green 2, blue 1 is 67% saturated), so a near-black area would win as the most
// saturated one. The darkest area a recorded background takes its hue from, the water of Ancient Gates, is at 41, as in
// its made stand-in.
const DARK = 20;
// The grouping is k-means in red, green and blue. It starts from the pixels at these places among the pixels ordered
// from dark to light, so the same picture gives the same hue on every run, and stops when no group's colour moves, or
// after this many rounds.
const STARTS = [0.1, 0.3, 0.5, 0.7, 0.9];
const ROUNDS = 20;

// The hue of a picture, a whole number of degrees from 0 to 359, or undefined when there is no picture: no opaque
// pixel, no large group that is not near black, or a chosen group under 5% saturation. `rgba` is the picture's pixels,
// four bytes each: red, green, blue, alpha.
export function pictureHue(rgba: Buffer): number | undefined {
  // The opaque pixels, each by the place of its first byte, in picture order, and the luminance of each. A picture has
  // tens of thousands of pixels, so they are held in typed arrays and the loops below build no object per pixel.
  const places = new Uint32Array(rgba.length >> 2);
  const luminances = new Float64Array(rgba.length >> 2);
  let count = 0;
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    if (rgba[at + 3] !== 255) continue;
    places[count] = at;
    luminances[count] = 0.299 * rgba[at]! + 0.587 * rgba[at + 1]! + 0.114 * rgba[at + 2]!;
    count += 1;
  }
  if (count === 0) return undefined;
  // From dark to light, two pixels of one luminance in picture order: the pixel at a place in that order is found from
  // the ordered luminances, as the one that many pixels of its own luminance into the picture.
  const ordered = luminances.slice(0, count).sort();
  const pixelAt = (place: number): number => {
    const luminance = ordered[place]!;
    let before = place - ordered.indexOf(luminance);
    let pixel = luminances.indexOf(luminance);
    for (; before > 0; before -= 1) pixel = luminances.indexOf(luminance, pixel + 1);
    return places[pixel]!;
  };
  let groups = STARTS.map((share) => {
    const at = pixelAt(Math.min(count - 1, Math.floor(share * count)));
    return { colour: [rgba[at]!, rgba[at + 1]!, rgba[at + 2]!] as Rgb, count: 0 };
  });
  for (let round = 0; round < ROUNDS; round += 1) {
    // Each pixel joins the group whose colour is nearest, the first of them on a tie, and each group's colour becomes
    // the mean of its pixels. A group no pixel joined keeps its colour. `colours` holds each group's red, green and
    // blue in turn, and `sums` the same of its pixels with their count.
    const colours = Float64Array.from(groups.flatMap(({ colour }) => colour));
    const sums = new Float64Array(GROUPS * 4);
    for (let pixel = 0; pixel < count; pixel += 1) {
      const at = places[pixel]!;
      const red = rgba[at]!;
      const green = rgba[at + 1]!;
      const blue = rgba[at + 2]!;
      let nearest = 0;
      let least = Infinity;
      for (let group = 0; group < GROUPS; group += 1) {
        const byRed = red - colours[group * 3]!;
        const byGreen = green - colours[group * 3 + 1]!;
        const byBlue = blue - colours[group * 3 + 2]!;
        const distance = byRed * byRed + byGreen * byGreen + byBlue * byBlue;
        if (distance < least) {
          nearest = group;
          least = distance;
        }
      }
      sums[nearest * 4]! += red;
      sums[nearest * 4 + 1]! += green;
      sums[nearest * 4 + 2]! += blue;
      sums[nearest * 4 + 3]! += 1;
    }
    const next = groups.map(({ colour }, group) => {
      const [red, green, blue, joined] = sums.subarray(group * 4, group * 4 + 4) as unknown as [number, number, number, number];
      return { colour: joined === 0 ? colour : ([red / joined, green / joined, blue / joined] as Rgb), count: joined };
    });
    const moved = next.some(({ colour }, group) => colour.some((part, at) => part !== groups[group]!.colour[at]));
    groups = next;
    if (!moved) break;
  }
  // Of the large groups that are not near black, the most saturated, the first of them on a tie. Five groups cannot all
  // hold under 5%, but every large one can be near black.
  const large = groups.filter(({ count: joined, colour }) => joined >= LARGE * count && Math.max(...colour) >= DARK).map(({ colour }) => hueAndSaturation(colour));
  if (large.length === 0) return undefined;
  const chosen = large.reduce((best, group) => (group.saturation > best.saturation ? group : best));
  return chosen.saturation < COLOURED ? undefined : Math.round(chosen.hue) % 360;
}

// A colour's hue in degrees, from 0 up to 360, and its saturation from 0 to 1, as HSV has them. A grey has hue 0.
function hueAndSaturation([red, green, blue]: Rgb): { hue: number; saturation: number } {
  const most = Math.max(red, green, blue);
  const spread = most - Math.min(red, green, blue);
  if (spread === 0) return { hue: 0, saturation: 0 };
  const sector = most === red ? ((green - blue) / spread + 6) % 6 : most === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
  return { hue: sector * 60, saturation: spread / most };
}

// A hue in degrees, at a saturation from 0 to 100 and full value, as red, green and blue percentages from 0 to 100,
// the three floats Eos takes for a channel's colour.
export function colourAt(hue: number, saturation: number): Rgb {
  const sector = (((hue % 360) + 360) % 360) / 60;
  // The share of full saturation each of red, green and blue has at that hue.
  const part = (shift: number) => {
    const at = (sector + shift) % 6;
    return Math.max(0, Math.min(1, Math.abs(at - 3) - 1));
  };
  const colour = (shift: number) => 100 - saturation * (1 - part(shift));
  return [colour(0), colour(4), colour(2)];
}
