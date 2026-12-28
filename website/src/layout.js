// Where the parts sit on the finished board, in mm. The 20 holes and the gold route are the real ones from sim.js.
export const EDGE = { x0: -10, x1: 165, y0: -10, y1: 185 };
export const MOUNTS = [[-3.5, 178.5], [158.5, 178.5], [158.5, -3.5]];
export const NAME = { x: 84, y: 51, w: 92, h: 30 }; // clear area for the name
// QFP chips carry the three methods
export const QFP = [
  { t: 'ACO', x: 108, y: 92, s: 20, n: 16 },
  { t: 'PSO', x: 106, y: 143, s: 14, n: 11 },
  { t: 'GA', x: 43, y: 98, s: 14, n: 11 },
];
export const SOIC = [{ x: 38, y: 146, n: 8, w: 6, l: 11 }, { x: 148, y: 90, n: 4, w: 5, l: 6 }];
export const CANS = [[152, 120, 4.6, 9], [156, 134, 3.6, 7.5], [147.5, 12, 4.6, 9]]; // electrolytic capacitors: x, y, radius, height
export const XTAL = [122, 119, 10, 4];
export const USB = { x: 161.5, y: 34 };
export const HEADER = { x: 72, y: 178, n: 16, p: 2.54 };
export const FINGERS = { x: 26, n: 28, p: 2.8, w: 1.7, h: 7 };
export const LEDS = [[8, 175], [13, 175], [18, 175]];
// small resistors and capacitors: x, y, turned, kind
export const CHIPS = [
  ...[86, 90, 94].map((x) => [x, 108.5, 0, 0]), ...[93.5, 89.5].map((x) => [x, 82, 1, 1]), ...[97, 101, 105, 109, 113, 117].map((x, i) => [x, 74, 1, i & 1]), ...[86, 92, 98, 104].map((y, i) => [124.5, y - 3, 0, i & 1]),
  ...[95, 99, 103, 107, 111].map((x, i) => [x, 129.5, 1, i & 1]), ...[97, 102, 107, 112].map((x, i) => [x, 156.5, 1, i & 1]), ...[137, 142, 147].map((y, i) => [122, y, 0, i & 1]), [88, 143, 0, 1], [88, 147, 0, 0], [84, 138, 0, 1],
  ...[36, 40, 44, 48].map((x, i) => [x, 83.5, 1, i & 1]), ...[93, 97, 101].map((y, i) => [60, y, 0, i & 1]), [28.5, 100, 0, 1], [28.5, 104, 0, 0], ...[62, 67, 72].map((x, i) => [x, 90, 1, i & 1]), [70, 98, 0, 1], [70, 102, 0, 0], [72, 110, 1, 1], [77, 110, 1, 0],
  ...[27, 31].map((x) => [x, 137, 1, 1]), [55, 147, 0, 0], [55, 151, 0, 1], [55, 143, 0, 1], ...[42, 48].map((y) => [150, y, 0, 1]), ...[22, 27].map((y) => [146, y, 0, 0]), [147, 78, 0, 1], [152, 78, 0, 0], [152, 101, 0, 1], [145, 101, 0, 1],
  [24, 50, 1, 0], [28, 50, 1, 1], [20, 44, 0, 1], [30, 60, 0, 0], [32, 12, 0, 1], [38, 12, 0, 0], [62, 12, 0, 1], [68, 12, 0, 0], [112, 175, 0, 1], [118, 175, 0, 0], [124, 175, 0, 1], [132, 176, 0, 0],
];
