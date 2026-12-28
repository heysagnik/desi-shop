// Arm poses that no capture covers, in metres on the resting skeleton. She faces +Z; her left is +X.
// curl bends the four fingers, spread keeps that share of their natural fan, thumb folds it towards the palm.
export const ARM_POSES = {
  crossed: {
    Left: { wrist: [-0.008, 1.152, 0.208], pole: [0.525, 0.904, 0.037], fingers: [-1.091, 0.5, 0.0], palm: [0.193, -0.294, -1.231], curl: [0.54, 0.58, 0.62, 0.66], thumb: 0.6, spread: 0.3 },
    Right: { wrist: [0.037, 1.187, 0.181], pole: [-0.411, 0.846, 0.14], fingers: [0.803, 0.597, -0.212], palm: [-0.01, -0.351, -1.196], curl: [0.29, 0.29, 0.31, 0.34], thumb: 0.6, spread: 0.3 },
  },
  // Palms and fingers are then pressed flat together by palms.mjs.
  namaste: {
    Right: { wrist: [-0.02, 1.235, 0.19], pole: [-0.5, 0.9, -0.05], fingers: [0, 1, 0.16], palm: [1, 0, 0], thumb: 0.9, pressed: true },
    Left: { wrist: [0.02, 1.235, 0.19], pole: [0.5, 0.9, -0.05], fingers: [0, 1, 0.16], palm: [-1, 0, 0], thumb: 0.9, pressed: true },
  },
  // Passed through on the way into and out of crossed arms and the namaste, so the hands never meet.
  open: {
    Right: { wrist: [-0.2, 1.14, 0.25], pole: [-0.45, 0.9, -0.05], fingers: [0.1, 0.75, 0.6], palm: [0.9, 0.1, -0.35], curl: 0.2, thumb: 0.5, spread: 0.3 },
    Left: { wrist: [0.2, 1.14, 0.25], pole: [0.45, 0.9, -0.05], fingers: [-0.1, 0.75, 0.6], palm: [-0.9, 0.1, -0.35], curl: 0.2, thumb: 0.5, spread: 0.3 },
  },
  present: {
    Left: { wrist: [0.27, 1.2, 0.27], pole: [0.36, 0.85, -0.05], fingers: [0.62, 0.4, 0.6], palm: [-0.15, 0.95, 0.3], curl: [0.1, 0.16, 0.22, 0.28], thumb: 0.2, spread: 0.6 },
    Right: { wrist: [-0.055, 1.083, 0.157], pole: [-0.4, 0.93, 0.01], fingers: [0.77, 0.08, 0.16], palm: [0.05, 0.11, -0.92], curl: [0.26, 0.33, 0.41, 0.47], thumb: 0.6, spread: 0.2 },
  },
  // Where a hand waits, in front of the waist, while the other one talks.
  rest: {
    Right: { wrist: [-0.149, 1.18, 0.207], pole: [-0.28, 0.85, -0.12], fingers: [0.545, 0.205, 0.576], palm: [0.35, -0.55, -0.7], curl: [0.3, 0.36, 0.42, 0.48], thumb: 0.5, spread: 0.3 },
    Left: { wrist: [0.15, 1.13, 0.21], pole: [0.28, 0.85, -0.12], fingers: [-0.6, 0.22, 0.6], palm: [-0.35, -0.55, -0.7], curl: [0.28, 0.34, 0.42, 0.5], thumb: 0.5, spread: 0.3 },
  },
};
