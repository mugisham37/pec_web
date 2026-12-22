/** Seeded PRNG (mulberry32) so the demo dataset is identical on every load. */
export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    chance: (p: number) => next() < p,
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    /** Weighted pick: [[value, weight], …]. */
    weighted: <T>(xs: readonly (readonly [T, number])[]): T => {
      let r = next() * xs.reduce((s, [, w]) => s + w, 0);
      for (const [v, w] of xs) if ((r -= w) < 0) return v;
      return xs[xs.length - 1][0];
    },
    /** Round to a "nice" multiple (prices end in 000). */
    money: (min: number, max: number, step = 1000) => Math.round(int(min, max) / step) * step,
  };
}
export type Rng = ReturnType<typeof createRng>;

export const pad = (n: number, w = 4) => String(n).padStart(w, "0");
export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const phone = (rng: Rng) => `+250 7${rng.pick(["8", "9", "2", "3"])}${rng.int(0, 9)} ${rng.int(100, 999)} ${rng.int(100, 999)}`;
export const tin = (rng: Rng) => `1${rng.int(0, 2)}${rng.int(1000000, 9999999)}`;

export const FIRST = ["Jean", "Claudine", "Eric", "Grace", "Patrick", "Alice", "Ange", "Diane", "Olivier", "Aline", "Emmanuel", "Josiane", "Kevin", "Yvonne", "Didier", "Fabrice", "Sandrine", "Theogene", "Divine", "Samuel", "Clarisse", "Innocent", "Esperance", "Gilbert", "Solange", "Jean Paul", "Vestine", "Aimable", "Chantal", "Bosco", "Yves", "Nadine", "Fiston", "Liliane", "Pacifique", "Honorine", "Jules", "Marie Claire", "Benjamin", "Annette"];
export const LAST = ["Uwase", "Mugisha", "Ingabire", "Ndayisaba", "Mukamana", "Habimana", "Uwimana", "Niyonzima", "Mutesi", "Nkusi", "Gasana", "Uwamahoro", "Hakizimana", "Mukeshimana", "Bizimana", "Nsengimana", "Iradukunda", "Umutoni", "Kayitesi", "Ntwari", "Habyarimana", "Twagira", "Rukundo", "Mugabo", "Karangwa", "Uwera", "Munyaneza", "Nshimiyimana", "Kamikazi", "Tuyishime"];
export const personName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
