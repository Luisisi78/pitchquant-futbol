import { httpGetJson } from './http';
import { cached } from './cache';
import { leagueById } from './leagues';
import type { LeagueId, MarketLine, MatchInfo } from '../types';

const base = (league: LeagueId) =>
  `https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueById(league).espn}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapEvent(league: LeagueId, ev: any): MatchInfo | null {
  const comp = ev?.competitions?.[0];
  if (!comp) return null;
  const home = comp.competitors?.find((c: any) => c.homeAway === 'home');
  const away = comp.competitors?.find((c: any) => c.homeAway === 'away');
  if (!home || !away) return null;
  const ref = (c: any) => ({ id: String(c.team.id), name: c.team.displayName, abbr: c.team.abbreviation ?? '' });
  return {
    id: String(ev.id), league, date: ev.date,
    home: ref(home), away: ref(away),
    venue: comp.venue?.fullName,
    status: comp.status?.type?.shortDetail ?? 'Programado',
    completed: !!comp.status?.type?.completed,
    homeScore: comp.status?.type?.completed ? Number(home.score) : undefined,
    awayScore: comp.status?.type?.completed ? Number(away.score) : undefined,
  };
}

export async function fetchScoreboard(league: LeagueId, ymd?: string): Promise<MatchInfo[]> {
  const url = `${base(league)}/scoreboard${ymd ? `?dates=${ymd}` : ''}`;
  const data: any = await cached(`sb:${league}:${ymd ?? 'today'}`, () => httpGetJson(url), 1000 * 60 * 30);
  return (data.events ?? []).map((e: any) => mapEvent(league, e)).filter(Boolean) as MatchInfo[];
}

/** Próximos 8 días de la liga (Champions y Liga MX tienen pausas largas). */
export async function fetchUpcoming(league: LeagueId): Promise<MatchInfo[]> {
  const days: string[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(Date.now() + i * 86400000);
    days.push(d.toISOString().slice(0, 10).replace(/-/g, ''));
  }
  const all = await Promise.all(days.map(d => fetchScoreboard(league, d).catch(() => [] as MatchInfo[])));
  const byId = new Map(all.flat().map(m => [m.id, m]));
  return [...byId.values()].filter(m => !m.completed).sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchMarket(league: LeagueId, eventId: string): Promise<MarketLine | null> {
  const data: any = await httpGetJson(`${base(league)}/summary?event=${eventId}`);
  const pc = data.pickcenter?.[0];
  if (!pc) return null;
  return {
    provider: pc.provider?.name,
    homeML: pc.homeTeamOdds?.moneyLine,
    drawML: pc.drawOdds?.moneyLine,
    awayML: pc.awayTeamOdds?.moneyLine,
    overUnder: pc.overUnder,
    overOdds: pc.overOdds,
    underOdds: pc.underOdds,
  };
}
