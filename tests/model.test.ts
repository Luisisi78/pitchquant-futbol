import { describe, expect, it } from 'vitest';
import { LeagueModel, dcProbs, predict } from '../src/engine/model';
import { parseUcl } from '../src/services/historyService';
import { historyName } from '../src/services/leagues';
import { mapEvent } from '../src/services/espnService';
import type { HistGame } from '../src/types';

const games: HistGame[] = Array.from({ length: 60 }, (_, i) => ({
  date: `2025-08-${String((i % 28) + 1).padStart(2, '0')}`,
  season: '2526',
  home: i % 2 ? 'Debil' : 'Fuerte',
  away: i % 2 ? 'Fuerte' : 'Debil',
  hg: i % 2 ? 1 : 3,
  ag: i % 2 ? 3 : 0,
}));

describe('modelo', () => {
  it('probabilidades Dixon-Coles suman 1 y over/btts en rango', () => {
    const p = dcProbs(1.6, 1.1);
    expect(p.ph + p.pd + p.pa).toBeCloseTo(1, 6);
    expect(p.over).toBeGreaterThan(0.3); expect(p.over).toBeLessThan(0.7);
    expect(p.btts).toBeGreaterThan(0.3); expect(p.btts).toBeLessThan(0.8);
    expect(p.top[0].prob).toBeGreaterThan(p.top[4].prob);
  });
  it('equipo fuerte favorito y lambdas ordenadas', () => {
    const m = new LeagueModel(games);
    const pred = predict('laliga', 'Fuerte', 'Debil', m);
    expect(pred.pHome).toBeGreaterThan(pred.pAway);
    expect(pred.lambdaHome).toBeGreaterThan(pred.lambdaAway);
    expect(pred.pHome + pred.pDraw + pred.pAway).toBeCloseTo(1, 6);
    expect(pred.fairHome).toBeCloseTo(1 / pred.pHome, 6);
  });
  it('equipo sin histórico degrada con nota explícita', () => {
    const m = new LeagueModel(games);
    const pred = predict('premier', 'Nuevo FC', 'Debil', m);
    expect(pred.notes.some(n => n.includes('Sin histórico'))).toBe(true);
    expect(pred.eloHome).toBe(1500);
  });
});

describe('parsers y alias', () => {
  it('parsea openfootball Champions', () => {
    const txt = `= UEFA Champions League 2025/26\n\n▪ League, Matchday 1\n  Tue Sep 16 2025\n    18:45  Athletic Club (ESP)     v Arsenal FC (ENG)         0-2 (0-0)\n  Wed Jan 21 2026\n    21:00  Real Madrid CF (ESP)    v AS Monaco FC (MCO)      6-1 (2-0)\n`;
    const g = parseUcl(txt, '2025-26');
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ date: '2025-09-16', home: 'Athletic Club', away: 'Arsenal FC', hg: 0, ag: 2 });
    expect(g[1].date).toBe('2026-01-21');
  });
  it('alias ESPN -> histórico por liga', () => {
    expect(historyName('Atlético Madrid', 'laliga')).toBe('Ath Madrid');
    expect(historyName('Atlético Madrid', 'champions')).toBe('Club Atlético de Madrid');
    expect(historyName('Manchester City', 'premier')).toBe('Man City');
    expect(historyName('América', 'ligamx')).toBe('Club America');
    expect(historyName('Barcelona', 'laliga')).toBe('Barcelona');
  });
  it('mapea evento ESPN soccer', () => {
    const ev = {
      id: '1', date: '2026-12-19T12:30Z',
      competitions: [{
        venue: { fullName: 'Estadio' },
        status: { type: { shortDetail: 'Scheduled', completed: false } },
        competitors: [
          { homeAway: 'home', score: '0', team: { id: '337', displayName: 'Brentford', abbreviation: 'BRE' } },
          { homeAway: 'away', score: '0', team: { id: '361', displayName: 'Newcastle United', abbreviation: 'NEW' } },
        ],
      }],
    };
    const m = mapEvent('premier', ev)!;
    expect(m.home.name).toBe('Brentford');
    expect(m.away.name).toBe('Newcastle United');
    expect(m.completed).toBe(false);
  });
});
