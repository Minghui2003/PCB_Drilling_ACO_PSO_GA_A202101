// where the camera stands for each part of the page: position, target, vertical field of view, and how much it follows the spindle
export const SHOTS = {
  hero: [[12.5, 7.6, 22], [0, -1.7, -0.6], 30],
  base: [[-12.5, 4.6, 14.5], [0, 0.1, -0.8], 26],
  motors: [[4.6, 5.6, 7.2], [0.5, 3.0, -1.2], 28, 0.35],
  table: [[-4.6, 5.0, 7.4], [-0.2, 0.7, 0.3], 28],
  spindle: [[1.7, 2.5, 4.2], [0.0, 1.75, 0.1], 26, 1],
  tools: [[-2.6, 2.6, 5.2], [-0.4, 0.95, 1.3], 24],
  work: [[2.6, 5.6, 5.6], [0, 0.75, -0.25], 27],
  close: [[1.0, 1.75, 1.5], [0, 1.0, -0.08], 26, 1],
  plan: [[0.0, 7.4, 4.6], [0, 0.95, 1.1], 23],
  order: [[11.5, 7.5, 9.5], [0.8, -0.6, 0.6], 30],
  end: [[-6.8, 3.0, 9.6], [0, 1.3, -0.6], 26],
};

export const TIERS = {
  low: { dpr: 1, alt: true, ao: 0, mirror: 0, shadow: 1024, bloom: false },
  mid: { dpr: 1, alt: true, ao: 1, mirror: 512, shadow: 2048, bloom: true },
  high: { dpr: 1.5, ao: 2, mirror: 1024, shadow: 2048, bloom: true },
};

// label offsets in mm that keep the numbers clear of the route
export const LABEL = { 1: [4.5, -3], 5: [-14, 1], 8: [-3, -7], 17: [-9, -7], 18: [-6, -7.5], 16: [4.5, 0], 19: [2, -7], 20: [2.5, 5], 14: [4.5, 1], 3: [4, 5], 11: [3.5, -6], 9: [-3, -7.5], 6: [-2, -7.5], 2: [-7.5, 5], 10: [-5, 7] };
