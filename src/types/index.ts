export type LeagueId = 'laliga' | 'premier' | 'champions' | 'ligamx';

export interface League {
  id: LeagueId;
  name: string;
  espn: string;
}

export interface TeamRef { id: string; name: string; abbr: string; }

export interface MatchInfo {
  id: string;
  league: LeagueId;
  date: string;
  home: TeamRef;
  away: TeamRef;
  venue?: string;
  status: string;
  completed: boolean;
  homeScore?: number;
  awayScore?: number;
}

export interface HistGame {
  date: string;
  season: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
}

export interface MarketLine {
  provider?: string;
  homeML?: number;
  drawML?: number;
  awayML?: number;
  overUnder?: number;
  overOdds?: number;
  underOdds?: number;
}

export interface Prediction {
  lambdaHome: number;
  lambdaAway: number;
  pHome: number; pDraw: number; pAway: number;
  fairHome: number; fairDraw: number; fairAway: number;
  pOver25: number; pBtts: number;
  topScores: { score: string; prob: number }[];
  eloHome: number; eloAway: number;
  attHome: number; defHome: number; attAway: number; defAway: number;
  notes: string[];
}
