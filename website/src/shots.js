// where the camera stands for each part of the page
// p position, t target, f vertical field of view, spin follows the spindle, ride follows the table,
// x and y move the picture inside the frame, need is the width to height ratio the subject asks for
// go turns the camera and pushes it in while the chapter is on screen, key and lamp dim the lights, blur softens the hall behind
export const SHOTS = {
  dark: { p: [-3, -5.6, 40], t: [0, 1.5, 0], f: 26, need: 1.1, go: [0.1, 0.9] },
  hero: { p: [18, 1.4, 48.5], t: [0, -1.2, -0.6], f: 34, y: 0.225, need: 0.95, go: [-0.2, 0.72], blur: 0.35 },
  brief: { p: [-15, -4.8, 33], t: [0, 0.2, -0.6], f: 25, x: 0.23, need: 1.1, go: [0.3, 0.92], blur: 0.5, lamp: 0.7 },
  load: { p: [-15, 5.2, 15], t: [-1.6, 0.8, 0.4], f: 22, x: 0.14, need: 1.2, go: [0.25, 0.85], blur: 0.7 },
  travel: { p: [6.5, 6.2, 11], t: [0, 1.6, 0], f: 24, x: -0.14, need: 1.2, go: [-0.3, 0.9], blur: 0.8 },
  drill: { p: [1.7, 1.6, 3.6], t: [0, 1.25, 0], f: 25, spin: 1, x: 0.14, need: 1.0, go: [-0.3, 0.8], blur: 1.1 },
  apart: { p: [21, 8, 41], t: [0, 2.6, 1], f: 28, need: 1.2, go: [-0.18, 0.96], blur: 0.6, apart: 1, lamp: 0.75 },
  pStone: { p: [17, 3.6, 24], t: [0, 0.6, -0.6], f: 26, x: 0.16, need: 1.1, blur: 0.7, apart: 1, lamp: 0.75 },
  pBridge: { p: [-8, 7.6, 19], t: [0, 9.1, -5], f: 28, x: 0.16, need: 1.2, blur: 0.8, apart: 1, lamp: 0.75 },
  pTable: { p: [7, 10.5, 15], t: [0, 5.4, 2.6], f: 26, x: 0.16, need: 1.1, blur: 0.8, apart: 1, lamp: 0.75 },
  pSpindle: { p: [6.5, 10.0, 17.5], t: [0, 9.2, 4], f: 23, x: 0.16, need: 1.0, blur: 0.9, apart: 1, lamp: 0.75 },
  pBoard: { p: [-3.6, 11.5, 11.5], t: [0, 7.15, 2.3], f: 22, x: 0.16, need: 1.0, blur: 1, apart: 1, lamp: 0.75 },
  pTools: { p: [-4.6, 7.2, 8.6], t: [-0.4, 5.3, 4.2], f: 20, x: 0.16, need: 1.2, blur: 1, apart: 1, lamp: 0.75 },
  work: { p: [-3.4, 9.6, 6.2], t: [0, 0.95, 0.15], f: 21, need: 0.95, blur: 1, lamp: 0.8 },
  close: { p: [0.9, 1.7, 1.7], t: [0, 1.0, -0.05], f: 26, spin: 1, need: 0.9, blur: 1.2, key: 0.5, lamp: 0.6 },
  whole: { p: [-17, 5, 34], t: [0, 0.4, -0.4], f: 27, need: 0.95, blur: 0.4 },
  plan: { p: [0, 14.4, 5.2], t: [0, 0.95, 1.1], f: 10.6, need: 0.95, blur: 1, lamp: 0.6 },
  sign: { p: [-9, -3.4, 49], t: [0, 0.6, -0.6], f: 40, need: 1.3, blur: 0.5, sign: 1, lamp: 0.55, go: [0.2, 0.94] },
  job: { p: [13, -2.6, 45], t: [0, 4.2, -0.6], f: 32, need: 1.3, blur: 0.5, sign: 1, lamp: 0.55 },
  end: { p: [15, 20, 62], t: [-3, -5, -24], f: 36, need: 0.95, blur: 0.06, go: [-0.22, 1.25] },
};

export const TIERS = {
  low: { dpr: 1, alt: true, ao: 0, mirror: 0, shadow: 1024, bloom: false, hall: 0.45 },
  mid: { dpr: 1, alt: true, ao: 1, mirror: 512, shadow: 2048, bloom: true, hall: 0.55 },
  high: { dpr: 1.5, ao: 2, mirror: 1024, shadow: 2048, bloom: true, hall: 0.6 },
};

// label offsets in mm that keep the numbers clear of the route
export const LABEL = { 1: [4.5, -3], 5: [-14, 1], 8: [-3, -7], 17: [-11, 3], 18: [-6, -7.5], 16: [4.5, 0], 19: [2, -7], 20: [2.5, 5], 14: [4.5, 1], 3: [4, 5], 11: [3.5, -6], 9: [-3, -7.5], 6: [-2, -7.5], 2: [-7.5, 5], 10: [-5, 7] };
