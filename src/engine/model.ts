import type { HistGame, LeagueId, Prediction } from '../types';
import { historyName } from '../services/leagues';

/**
 * Elo + Poisson ataque/defensa con corrección Dixon-Coles (rho=-0.08),
 * probabilidades 1X2 = mezcla 50/50 Elo y Dixon-Coles.
 * Mismo modelo medido en research/backtest.py (walk-forward, sin fuga):
 * mezcla mejor o casi en log-loss en las 4 ligas; el mercado de cierre
 * sigue arriba en LaLiga/Premier/Liga MX. Sin promesa de ventaja.
 */
const HOME_ADV_ELO = 65;
const K_ELO = 20;
const LR = 0.06;
const RHO = -0.08;

const pois = (k: number, lam: number) => {
  let f = 1; for (let i = 2; i <= k; i++) f *= i;
  return Math.exp(-lam) * Math.pow(lam, k) / f;
};

export function dcProbs(lh: number, la: number) {
  let ph = 0, pd = 0, pa = 0, over = 0, btts = 0;
  const scores: { score: string; prob: number }[] = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    let p = pois(i, lh) * pois(j, la);
    if (i === 0 && j === 0) p *= 1 - lh * la * RHO;
    else if (i === 0 && j === 1) p *= 1 + lh * RHO;
    else if (i === 1 && j === 0) p *= 1 + la * RHO;
    else if (i === 1 && j === 1) p *= 1 - RHO;
    if (i > j) ph += p; else if (i === j) pd += p; else pa += p;
    if (i + j >= 3) over += p;
    if (i >= 1 && j >= 1) btts += p;
    scores.push({ score: `${i}-${j}`, prob: p });
  }
  const s = ph + pd + pa;
  scores.forEach(x => { x.prob /= s; });
  scores.sort((a, b) => b.prob - a.prob);
  return { ph: ph / s, pd: pd / s, pa: pa / s, over: over / s, btts: btts / s, top: scores.slice(0, 5) };
}

export class LeagueModel {
  elo = new Map<string, number>();
  att = new Map<string, number>();
  dfn = new Map<string, number>();
  avgH = 1.45; avgA = 1.15; n = 0;
  private season: string | null = null;

  constructor(games: HistGame[]) {
    for (const g of [...games].sort((a, b) => a.date.localeCompare(b.date))) this.update(g);
  }
  private get(m: Map<string, number>, t: string, dflt: number) {
    if (!m.has(t)) m.set(t, dflt);
    return m.get(t)!;
  }
  lambdas(h: string, a: string): [number, number] {
    const lh = this.avgH * this.get(this.att, h, 1) * this.get(this.dfn, a, 1);
    const la = this.avgA * this.get(this.att, a, 1) * this.get(this.dfn, h, 1);
    return [Math.max(0.15, Math.min(4.5, lh)), Math.max(0.12, Math.min(4.0, la))];
  }
  eloProbs(h: string, a: string): [number, number, number] {
    const d = (this.get(this.elo, h, 1500) + HOME_ADV_ELO - this.get(this.elo, a, 1500)) / 400;
    const pd = 0.30 * Math.exp(-1.2 * Math.abs(d));
    const ph = (1 - pd) / (1 + Math.pow(10, -d));
    return [ph, pd, 1 - pd - ph];
  }
  hasTeam(t: string) { return this.elo.has(t); }
  private update(g: HistGame) {
    if (this.season !== null && g.season !== this.season) {
      for (const [t, v] of this.elo) this.elo.set(t, 1500 + 0.75 * (v - 1500));
      for (const [t, v] of this.att) this.att.set(t, 1 + 0.7 * (v - 1));
      for (const [t, v] of this.dfn) this.dfn.set(t, 1 + 0.7 * (v - 1));
    }
    this.season = g.season;
    const [lh, la] = this.lambdas(g.home, g.away);
    const clamp = (v: number) => Math.max(0.35, Math.min(2.6, v));
    this.att.set(g.home, clamp(this.get(this.att, g.home, 1) * Math.exp(LR * (g.hg - lh) / Math.max(lh, 0.5))));
    this.dfn.set(g.away, clamp(this.get(this.dfn, g.away, 1) * Math.exp(LR * (g.hg - lh) / Math.max(lh, 0.5))));
    this.att.set(g.away, clamp(this.get(this.att, g.away, 1) * Math.exp(LR * (g.ag - la) / Math.max(la, 0.5))));
    this.dfn.set(g.home, clamp(this.get(this.dfn, g.home, 1) * Math.exp(LR * (g.ag - la) / Math.max(la, 0.5))));
    this.n++;
    const w = Math.min(this.n, 400);
    this.avgH += (g.hg - this.avgH) / w;
    this.avgA += (g.ag - this.avgA) / w;
    const eh = this.get(this.elo, g.home, 1500), ea = this.get(this.elo, g.away, 1500);
    const expH = 1 / (1 + Math.pow(10, -(eh + HOME_ADV_ELO - ea) / 400));
    const score = g.hg > g.ag ? 1 : g.hg === g.ag ? 0.5 : 0;
    const mov = Math.log(Math.abs(g.hg - g.ag) + 1) + 1;
    const delta = K_ELO * mov * (score - expH);
    this.elo.set(g.home, eh + delta);
    this.elo.set(g.away, ea - delta);
  }
}

export function predict(
  league: LeagueId, homeEspn: string, awayEspn: string, model: LeagueModel,
): Prediction {
  const h = historyName(homeEspn, league);
  const a = historyName(awayEspn, league);
  const notes: string[] = [];
  if (!model.hasTeam(h)) notes.push(`Sin histórico de ${homeEspn} en la fuente: rating neutro (1500, ataque/defensa 1.0).`);
  if (!model.hasTeam(a)) notes.push(`Sin histórico de ${awayEspn} en la fuente: rating neutro (1500, ataque/defensa 1.0).`);
  if (league === 'champions') notes.push('Champions: Elo cruzado entre ligas distintas, solo con partidos de Champions; incertidumbre mayor que en liga doméstica.');
  if (league === 'ligamx') notes.push('Liga MX: la altitud (p. ej. CDMX/Toluca) no entra como feature; el histórico ya refleja en parte el efecto local.');
  notes.push('Lesiones: ESPN no publica bajas en estas ligas (endpoint vacío verificado), así que no se ajusta por plantel; no se asume plantel completo.');
  const [lh, la] = model.lambdas(h, a);
  const dc = dcProbs(lh, la);
  const [eh, ed, ea] = model.eloProbs(h, a);
  const pHome = 0.5 * eh + 0.5 * dc.ph;
  const pDraw = 0.5 * ed + 0.5 * dc.pd;
  const pAway = 0.5 * ea + 0.5 * dc.pa;
  return {
    lambdaHome: lh, lambdaAway: la, pHome, pDraw, pAway,
    fairHome: 1 / pHome, fairDraw: 1 / pDraw, fairAway: 1 / pAway,
    pOver25: dc.over, pBtts: dc.btts, topScores: dc.top,
    eloHome: model.elo.get(h) ?? 1500, eloAway: model.elo.get(a) ?? 1500,
    attHome: model.att.get(h) ?? 1, defHome: model.dfn.get(h) ?? 1,
    attAway: model.att.get(a) ?? 1, defAway: model.dfn.get(a) ?? 1,
    notes,
  };
}
