import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { cached } from './cache';
import type { HistGame, LeagueId } from '../types';

/**
 * Histórico gratuito sin clave:
 * - LaLiga/Premier: football-data.co.uk mmz4281 (SP1/E0 por temporada)
 * - Liga MX: football-data.co.uk new/MEX.csv (todas las temporadas; usamos 2022/2023+)
 * - Champions: openfootball/champions-league (texto plano por temporada)
 */
async function httpGetText(url: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, connectTimeout: 15000, readTimeout: 15000 });
    if (res.status >= 400) throw new Error(`HTTP ${res.status} ${url}`);
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  const head = lines[0].split(',');
  return lines.slice(1).map(l => {
    const cells = l.split(',');
    const row: Record<string, string> = {};
    head.forEach((h, i) => { row[h] = cells[i] ?? ''; });
    return row;
  });
}

const dmy = (s: string) => {
  const [d, m, y] = s.split('/');
  return `${y}-${m}-${d}`;
};

async function fdLeague(div: string): Promise<HistGame[]> {
  const games: HistGame[] = [];
  for (const s of ['2324', '2425', '2526', '2627']) {
    const text = await httpGetText(`https://www.football-data.co.uk/mmz4281/${s}/${div}.csv`);
    for (const r of parseCsv(text)) {
      if (!r.FTHG) continue;
      games.push({ date: dmy(r.Date), season: s, home: r.HomeTeam, away: r.AwayTeam, hg: +r.FTHG, ag: +r.FTAG });
    }
  }
  return games;
}

async function mexLeague(): Promise<HistGame[]> {
  const text = await httpGetText('https://www.football-data.co.uk/new/MEX.csv');
  return parseCsv(text)
    .filter(r => r.Season >= '2022/2023' && r.HG !== '')
    .map(r => ({ date: dmy(r.Date), season: r.Season, home: r.Home, away: r.Away, hg: +r.HG, ag: +r.AG }));
}

export function parseUcl(text: string, season: string): HistGame[] {
  const year = +season.slice(0, 4);
  const months: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
  const games: HistGame[] = [];
  let cur = '';
  for (const line of text.split(/\r?\n/)) {
    const dm = line.match(/^\s{2}\w{3} (\w{3})[/ ](\d{1,2})(?: (\d{4}))?\s*$/);
    if (dm) {
      const y = dm[3] ? +dm[3] : (['Sep', 'Oct', 'Nov', 'Dec'].includes(dm[1]) ? year : year + 1);
      cur = `${y}-${months[dm[1]]}-${dm[2].padStart(2, '0')}`;
      continue;
    }
    const m = line.match(/^\s+(?:\d{2}[.:]\d{2}\s+)?(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(?:\s|\(|$)/);
    if (m && cur) {
      const clean = (t: string) => t.replace(/\s*\([A-Z]{3}\)\s*$/, '').trim();
      games.push({ date: cur, season, home: clean(m[1]), away: clean(m[2]), hg: +m[3], ag: +m[4] });
    }
  }
  return games;
}

async function uclLeague(): Promise<HistGame[]> {
  const games: HistGame[] = [];
  for (const s of ['2023-24', '2024-25', '2025-26']) {
    const text = await httpGetText(`https://raw.githubusercontent.com/openfootball/champions-league/master/${s}/cl.txt`);
    games.push(...parseUcl(text, s));
  }
  return games;
}

export function fetchHistory(league: LeagueId): Promise<HistGame[]> {
  return cached(`history:${league}`, async () => {
    const games = league === 'laliga' ? await fdLeague('SP1')
      : league === 'premier' ? await fdLeague('E0')
      : league === 'ligamx' ? await mexLeague()
      : await uclLeague();
    return games.sort((a, b) => a.date.localeCompare(b.date));
  });
}
