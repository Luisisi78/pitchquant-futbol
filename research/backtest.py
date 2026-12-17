#!/usr/bin/env python3
"""Backtest walk-forward PitchQuant: Elo vs Poisson ataque/defensa vs Dixon-Coles vs mercado.
Datos: football-data.co.uk (SP1, E0, MEX) y openfootball (UCL). Solo datos previos a cada partido."""
import csv, math, os, re
from collections import defaultdict
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))

def load_fd(div):
    games = []
    for s in ['2324', '2425', '2526', '2627']:
        p = os.path.join(HERE, f'{div}_{s}.csv')
        with open(p, encoding='utf-8-sig') as f:
            for r in csv.DictReader(f):
                if not r.get('FTHG') or r['FTHG'] == '':
                    continue
                d = datetime.strptime(r['Date'], '%d/%m/%Y')
                odds = None
                try:
                    odds = tuple(float(r[k]) for k in ('AvgCH', 'AvgCD', 'AvgCA'))
                except Exception:
                    pass
                games.append(dict(date=d, home=r['HomeTeam'], away=r['AwayTeam'],
                                  hg=int(r['FTHG']), ag=int(r['FTAG']), odds=odds, season=s))
    return sorted(games, key=lambda g: g['date'])

def load_mex():
    games = []
    with open(os.path.join(HERE, 'MEX.csv'), encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            if r['Season'] < '2022/2023' or r['HG'] == '':
                continue
            d = datetime.strptime(r['Date'], '%d/%m/%Y')
            odds = None
            try:
                odds = tuple(float(r[k]) for k in ('AvgCH', 'AvgCD', 'AvgCA'))
            except Exception:
                pass
            games.append(dict(date=d, home=r['Home'], away=r['Away'],
                              hg=int(r['HG']), ag=int(r['AG']), odds=odds, season=r['Season']))
    return sorted(games, key=lambda g: g['date'])

def load_ucl():
    games = []
    for s in ['2023-24', '2024-25', '2025-26']:
        year = int(s[:4]); cur = None
        for line in open(os.path.join(HERE, f'ucl_{s}.txt'), encoding='utf-8'):
            m = re.match(r'\s{2}(\w{3}) (\w{3})[/ ](\d{1,2})(?: (\d{4}))?\s*$', line)
            if m:
                y = int(m.group(4)) if m.group(4) else (year if m.group(2) in
                    ('Sep','Oct','Nov','Dec') else year + 1)
                cur = datetime.strptime(f"{m.group(2)} {m.group(3)} {y}", '%b %d %Y')
                continue
            m = re.match(r'\s+(?:\d{2}[.:]\d{2}\s+)?(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(?:\s|\(|$)', line)
            if m and cur:
                clean = lambda t: re.sub(r'\s*\([A-Z]{3}\)\s*$', '', t).strip()
                games.append(dict(date=cur, home=clean(m.group(1)), away=clean(m.group(2)),
                                  hg=int(m.group(3)), ag=int(m.group(4)), odds=None, season=s))
    return sorted(games, key=lambda g: g['date'])

def pois(k, lam):
    return math.exp(-lam) * lam ** k / math.factorial(k)

def probs_from_lambdas(lh, la, rho=0.0):
    ph = pd = pa = over = btts = 0.0
    for i in range(11):
        for j in range(11):
            p = pois(i, lh) * pois(j, la)
            if rho:
                if i == 0 and j == 0: p *= 1 - lh * la * rho
                elif i == 0 and j == 1: p *= 1 + lh * rho
                elif i == 1 and j == 0: p *= 1 + la * rho
                elif i == 1 and j == 1: p *= 1 - rho
            if i > j: ph += p
            elif i == j: pd += p
            else: pa += p
            if i + j >= 3: over += p
            if i >= 1 and j >= 1: btts += p
    s = ph + pd + pa
    return ph / s, pd / s, pa / s, over / s, btts / s

class Model:
    """Elo + Poisson ataque/defensa online con regresion entre temporadas."""
    def __init__(self, home_adv_elo=65, k_elo=20, lr=0.06):
        self.elo = defaultdict(lambda: 1500.0)
        self.att = defaultdict(lambda: 1.0)
        self.dfn = defaultdict(lambda: 1.0)
        self.avg_h, self.avg_a, self.n = 1.45, 1.15, 0
        self.ha, self.k, self.lr = home_adv_elo, k_elo, lr
        self.season = None
    def maybe_new_season(self, season):
        if self.season is not None and season != self.season:
            for t in list(self.elo): self.elo[t] = 1500 + 0.75 * (self.elo[t] - 1500)
            for t in list(self.att): self.att[t] = 1 + 0.7 * (self.att[t] - 1)
            for t in list(self.dfn): self.dfn[t] = 1 + 0.7 * (self.dfn[t] - 1)
        self.season = season
    def lambdas(self, h, a):
        lh = self.avg_h * self.att[h] * self.dfn[a]
        la = self.avg_a * self.att[a] * self.dfn[h]
        return max(0.15, min(4.5, lh)), max(0.12, min(4.0, la))
    def elo_probs(self, h, a):
        d = (self.elo[h] + self.ha - self.elo[a]) / 400.0
        # empate: maximo ~0.30 con equipos parejos, decae con |d|
        pd = 0.30 * math.exp(-1.2 * abs(d))
        ph = (1 - pd) / (1 + 10 ** (-d))
        return ph, pd, 1 - pd - ph
    def update(self, g):
        h, a, hg, ag = g['home'], g['away'], g['hg'], g['ag']
        lh, la = self.lambdas(h, a)
        # gradiente Poisson log-lineal aprox: att/dfn multiplicativos
        self.att[h] *= math.exp(self.lr * (hg - lh) / max(lh, 0.5))
        self.dfn[a] *= math.exp(self.lr * (hg - lh) / max(lh, 0.5))
        self.att[a] *= math.exp(self.lr * (ag - la) / max(la, 0.5))
        self.dfn[h] *= math.exp(self.lr * (ag - la) / max(la, 0.5))
        for d in (self.att, self.dfn):
            for t in (h, a): d[t] = max(0.35, min(2.6, d[t]))
        self.n += 1
        self.avg_h += (hg - self.avg_h) / min(self.n, 400)
        self.avg_a += (ag - self.avg_a) / min(self.n, 400)
        exp_h = 1 / (1 + 10 ** (-(self.elo[h] + self.ha - self.elo[a]) / 400))
        score = 1.0 if hg > ag else 0.5 if hg == ag else 0.0
        mov = math.log(abs(hg - ag) + 1) + 1
        delta = self.k * mov * (score - exp_h)
        self.elo[h] += delta; self.elo[a] -= delta

def evaluate(name, games, eval_from):
    model = Model()
    rows = {k: [] for k in ('elo', 'poisson', 'dc', 'blend', 'mercado')}
    mae = {k: [] for k in ('poisson', 'dc')}
    for g in games:
        model.maybe_new_season(g['season'])
        if g['date'] >= eval_from and model.n > 100:
            lh, la = model.lambdas(g['home'], g['away'])
            res = 0 if g['hg'] > g['ag'] else 1 if g['hg'] == g['ag'] else 2
            rows['elo'].append((model.elo_probs(g['home'], g['away']), res))
            rows['poisson'].append((probs_from_lambdas(lh, la)[:3], res))
            dc = probs_from_lambdas(lh, la, rho=-0.08)[:3]
            rows['dc'].append((dc, res))
            ep = model.elo_probs(g['home'], g['away'])
            rows['blend'].append((tuple(0.5*ep[i]+0.5*dc[i] for i in range(3)), res))
            mae['poisson'].append(abs(lh - g['hg']) + abs(la - g['ag']))
            if g['odds']:
                inv = [1 / o for o in g['odds']]; s = sum(inv)
                rows['mercado'].append((tuple(x / s for x in inv), res))
        model.update(g)
    print(f"\n== {name} (eval desde {eval_from.date()}, n={len(rows['poisson'])})")
    for k, rs in rows.items():
        if not rs: continue
        acc = sum(1 for p, r in rs if max(range(3), key=lambda i: p[i]) == r) / len(rs)
        ll = -sum(math.log(max(p[r], 1e-9)) for p, r in rs) / len(rs)
        brier = sum(sum((p[i] - (1 if i == r else 0)) ** 2 for i in range(3)) for p, r in rs) / len(rs)
        extra = f" MAE_goles={sum(mae[k])/len(mae[k]):.3f}" if k in mae and mae[k] else ''
        print(f"  {k:8s} n={len(rs):4d} acierto={acc:.3f} logloss={ll:.4f} brier={brier:.4f}{extra}")

if __name__ == '__main__':
    evaluate('LaLiga', load_fd('SP1'), datetime(2024, 8, 1))
    evaluate('Premier League', load_fd('E0'), datetime(2024, 8, 1))
    evaluate('Liga MX', load_mex(), datetime(2024, 7, 1))
    evaluate('Champions League', load_ucl(), datetime(2024, 9, 1))
