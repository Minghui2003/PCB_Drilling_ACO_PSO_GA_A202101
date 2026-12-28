// where the camera stands for each part of the page
// p position, t target, f vertical field of view, spin follows the spindle, ride follows the table,
// x and y move the picture inside the frame, need is the width to height ratio the subject asks for
export const SHOTS = {
  hero: { p: [13, 6.6, 33], t: [0, -0.9, -0.6], f: 26, x: 0.13, y: 0.115, need: 0.95 },
  base: { p: [7, -0.2, 19], t: [0.2, -0.7, -0.4], f: 25, x: 0.17, need: 1.35 },
  motors: { p: [0, 3.5, 14], t: [0, 3.0, -1.2], f: 27, x: 0, y: -0.06, need: 1.5 },
  table: { p: [0, 14, 5.2], t: [0, 0.6, 0.5], f: 28, x: -0.1, need: 1.3 },
  spindle: { p: [2.3, 1.75, 4.9], t: [0, 1.85, 0], f: 26, spin: 1, x: 0.12, need: 1.2 },
  tools: { p: [-4.6, 2.3, 3.6], t: [-0.5, 0.98, 0.7], f: 21, ride: 1, x: 0.1, need: 1.4 },
  work: { p: [-3.6, 9.4, 6.6], t: [0, 0.95, 0.15], f: 23, need: 0.95 },
  close: { p: [0.9, 1.7, 1.7], t: [0, 1.0, -0.05], f: 26, spin: 1, need: 0.9 },
  plan: { p: [0, 14.4, 5.2], t: [0, 0.95, 1.1], f: 10.6, need: 0.95 },
  order: { p: [0, 3.6, 33], t: [0, -0.9, 0], f: 27.5, need: 0.95 },
  end: { p: [-9.5, 2.0, 12], t: [0, 1.0, -0.6], f: 25, need: 0.95 },
};

export const TIERS = {
  low: { dpr: 1, alt: true, ao: 0, mirror: 0, shadow: 1024, bloom: false },
  mid: { dpr: 1, alt: true, ao: 1, mirror: 512, shadow: 2048, bloom: true },
  high: { dpr: 1.5, ao: 2, mirror: 1024, shadow: 2048, bloom: true },
};

// label offsets in mm that keep the numbers clear of the route
export const LABEL = { 1: [4.5, -3], 5: [-14, 1], 8: [-3, -7], 17: [-11, 3], 18: [-6, -7.5], 16: [4.5, 0], 19: [2, -7], 20: [2.5, 5], 14: [4.5, 1], 3: [4, 5], 11: [3.5, -6], 9: [-3, -7.5], 6: [-2, -7.5], 2: [-7.5, 5], 10: [-5, 7] };
