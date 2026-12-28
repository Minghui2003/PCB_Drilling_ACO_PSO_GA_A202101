// where the camera stands for each part of the page
// p position, t target, f vertical field of view, x and y move the picture inside the frame, need is the width to height ratio the subject asks for
// set is what is on show, follow lets the camera ride with the drill, go turns the camera and pushes it in while the chapter is on screen
// sh is half the width the sharp shadows cover, ao the reach of contact shading, spread slides the four stations apart, m holds changes for phones
export const SHOTS = {
  hero: { set: 'pcb', p: [-0.9, 0.35, 5.0], t: [0, 0, 0], f: 28, x: 0.2, y: 0.02, need: 1.02, go: [0.5, 0.7], blur: 0.55, sh: 1.7, ao: 0.05, m: { f: 28, need: 1.18, y: -0.12 } },
  brief: { set: 'mach', p: [-15, -4.8, 33], t: [0, 0.2, -0.6], f: 25, x: 0.23, need: 1.1, go: [0.3, 0.92], blur: 0.5, lamp: 0.7, m: { y: -0.14 } },
  plan: { set: 'lab', p: [0, 14.4, 3.3], t: [0, 0.95, 0], f: 11, x: 0.21, need: 0.98, go: [0, 0.97], blur: 1, lamp: 0.65, sh: 2.4, ao: 0.16, m: { y: -0.22 } },
  drill: { set: 'lab', p: [0.9, 3.9, 3.1], t: [0, 0.98, 0], f: 21, x: 0.2, need: 0.95, go: [-0.35, 0.8], follow: 0.72, blur: 1, lamp: 0.75, sh: 1.9, ao: 0.12, m: { y: -0.22 } },
  race: { set: 'lab', p: [0, 11.6, 5.6], t: [0, 0.95, 0.12], f: 25, y: -0.045, need: 1.6, blur: 1, lamp: 0.7, sh: 6, ao: 0.2, m: { p: [0, 14.6, 7.0], t: [0, 0.95, 0.5], f: 26, need: 0.68, y: -0.02 } },
  focus: { set: 'lab', p: [0, 9.6, 5.4], t: [0, 0.95, 0.1], f: 18.5, y: -0.125, need: 1.05, blur: 1, lamp: 0.7, sh: 3, ao: 0.16, m: { need: 0.84, y: -0.12 } },
  batch: { set: 'lab', p: [0, 5.2, 27], t: [0, 4.55, 0], f: 29, x: 0.17, y: -0.06, need: 1.4, go: [0, 0.97], blur: 0.6, lamp: 0.75, sh: 9.5, ao: 0.5, spread: 1, m: { need: 0.8, y: 0.0 } },
  job: { set: 'lab', p: [5, 5.2, 27], t: [0, 4.0, 0], f: 25, x: 0.25, need: 1.25, go: [-0.14, 0.97], blur: 0.6, lamp: 0.75, sh: 9.5, ao: 0.5, spread: 1, m: { need: 0.8, y: -0.18 } },
  name: { set: 'pcb', p: [-0.7, 0.3, 3.0], t: [0.08, -0.3, 0.18], f: 24, need: 1.3, go: [0.5, 1.1], blur: 0.7, sh: 1.7, ao: 0.05 },
  end: { set: 'pcb', p: [-0.6, 0.4, 5.4], t: [0, 0, 0], f: 27, x: 0.2, y: -0.06, need: 1.0, go: [0.4, 1.0], blur: 0.5, sh: 1.7, ao: 0.05, m: { y: -0.29, need: 1.12 } },
};

// label offsets in mm that keep the numbers clear of the route
export const LABEL = { 1: [4.5, -3], 5: [-14, 1], 8: [-3, -7], 17: [-11, 3], 18: [-6, -7.5], 16: [4.5, 0], 19: [2, -7], 20: [-3, 5.5], 14: [4.5, 1], 3: [4, 5], 11: [3.5, -6], 9: [-3, -7.5], 6: [-2, -7.5], 2: [-7.5, 5], 10: [-5, 7] };
