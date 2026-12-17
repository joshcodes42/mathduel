export type Range = [number, number];

export type Settings = {
  duration: number; // seconds
  add: { on: boolean; a: Range; b: Range };
  sub: { on: boolean }; // reverse of addition
  mul: { on: boolean; a: Range; b: Range };
  div: { on: boolean }; // reverse of multiplication
};

export const DEFAULT_SETTINGS: Settings = {
  duration: 120,
  add: { on: true, a: [2, 100], b: [2, 100] },
  sub: { on: true },
  mul: { on: true, a: [2, 12], b: [2, 100] },
  div: { on: true },
};

export type Problem = { text: string; answer: number };

// mulberry32: tiny seeded PRNG so every player gets the identical problem sequence
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r: () => number, [lo, hi]: Range) =>
  lo + Math.floor(r() * (hi - lo + 1));

export function problemStream(seed: number, s: Settings) {
  const r = rng(seed);
  const ops = (["add", "sub", "mul", "div"] as const).filter((o) => s[o].on);
  return (): Problem => {
    const op = ops[Math.floor(r() * ops.length)];
    if (op === "add" || op === "sub") {
      const a = pick(r, s.add.a),
        b = pick(r, s.add.b);
      return op === "add"
        ? { text: `${a} + ${b}`, answer: a + b }
        : { text: `${a + b} – ${a}`, answer: b };
    }
    const a = pick(r, s.mul.a),
      b = pick(r, s.mul.b);
    return op === "mul"
      ? { text: `${a} × ${b}`, answer: a * b }
      : { text: `${a * b} ÷ ${a}`, answer: b };
  };
}

export function validSettings(s: Settings): string | null {
  if (!s.add.on && !s.sub.on && !s.mul.on && !s.div.on)
    return "Enable at least one operation";
  for (const [lo, hi] of [s.add.a, s.add.b, s.mul.a, s.mul.b]) {
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi)
      return "Each range needs min ≤ max";
    if (lo < 0 || hi > 100000) return "Ranges must be 0–100000";
  }
  if (s.div.on && s.mul.a[0] === 0)
    return "Division needs left multiplication range ≥ 1";
  return null;
}
