/** Moves between values without a jerk at either end: a critically damped spring, exact for any time step. */
export class Glide {
  private speed = 0;

  constructor(
    public value: number,
    /** Higher is quicker. It is nearly there after about 5 / rate seconds. */
    private readonly rate: number,
  ) {}

  to(goal: number, dt: number) {
    const gap = this.value - goal;
    const push = (this.speed + this.rate * gap) * dt;
    const fade = Math.exp(-this.rate * dt);
    this.speed = (this.speed - this.rate * push) * fade;
    this.value = goal + (gap + push) * fade;
    return this.value;
  }
}

/** Speeds up and slows down the way a reaching hand does. t runs from 0 to 1. */
export const reach = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** A slow wander between about -1 and 1 that never visibly repeats. Different seeds move independently. */
export const wander = (time: number, seed: number) =>
  0.55 * Math.sin(time + seed * 1.7) + 0.3 * Math.sin(time * 1.93 + seed * 4.1) + 0.15 * Math.sin(time * 3.37 + seed * 2.3);
