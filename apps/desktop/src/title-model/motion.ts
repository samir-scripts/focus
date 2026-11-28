const TAU = Math.PI * 2;
const turnMs = 22_000;
const dwellMs = 4_000;
const bobMs = 3500;

// Invert the approved CSS ease-in-out curve: cubic-bezier(.42, 0, .58, 1).
function ease(x: number) {
  if (x === 0 || x === 1) return x;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) {
    const t = (lo + hi) / 2;
    if (t * (1.26 + t * (-.78 + .52 * t)) < x) lo = t;
    else hi = t;
  }
  const t = (lo + hi) / 2;
  return t * t * (3 - 2 * t);
}

export class TitleMotion {
  #elapsed = 0;
  #start: number | undefined;
  #bobElapsed = 0;
  #bobStart: number | undefined;
  #yaw = 0;
  #pitch = 0;

  suspend(now: number) {
    this.#elapsed = this.#age(now);
    this.#start = undefined;
  }

  resume(now: number) { this.#start ??= now; }

  setBobbing(now: number, running: boolean) {
    if (running) this.#bobStart ??= now;
    else if (this.#bobStart !== undefined) {
      this.#bobElapsed = this.#bobAge(now) % bobMs;
      this.#bobStart = undefined;
    }
  }

  rotate(yaw: number, pitch: number) {
    this.#yaw = (this.#yaw + yaw) % TAU;
    this.#pitch = (this.#pitch + pitch) % TAU;
  }

  reset(now: number) {
    this.#yaw = this.#pitch = this.#elapsed = 0;
    if (this.#start !== undefined) this.#start = now;
  }

  #age(now: number) { return this.#elapsed + (this.#start === undefined ? 0 : Math.max(0, now - this.#start)); }

  #bobAge(now: number) { return this.#bobElapsed + (this.#bobStart === undefined ? 0 : Math.max(0, now - this.#bobStart)); }

  pose(now: number) {
    const age = this.#age(now);
    const turn = Math.max(0, (age % turnMs - dwellMs) / (turnMs - dwellMs));
    const bob = this.#bobAge(now) % bobMs / (bobMs / 2);
    return {
      yaw: -.29 + this.#yaw + TAU * turn - Math.sin(TAU * turn),
      pitch: .12 + this.#pitch,
      bob: 1.4 - 2.8 * ease(bob > 1 ? 2 - bob : bob),
    };
  }
}
