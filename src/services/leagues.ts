import type { League, LeagueId } from '../types';

export const LEAGUES: League[] = [
  { id: 'laliga', name: 'LaLiga', espn: 'esp.1' },
  { id: 'premier', name: 'Premier League', espn: 'eng.1' },
  { id: 'champions', name: 'Champions League', espn: 'uefa.champions' },
  { id: 'ligamx', name: 'Liga MX', espn: 'mex.1' },
];

export const leagueById = (id: LeagueId): League => LEAGUES.find(l => l.id === id)!;

/** Nombre ESPN -> nombre en la fuente histórica (football-data.co.uk / openfootball). */
const ALIASES: Record<string, string> = {
  // LaLiga (football-data SP1)
  'Alavés': 'Alaves', 'Athletic Club': 'Ath Bilbao', 'Atlético Madrid': 'Ath Madrid',
  'Celta Vigo': 'Celta', 'Deportivo': 'La Coruna', 'Málaga': 'Malaga',
  'Racing Santander': 'Santander', 'Real Betis': 'Betis', 'Espanyol': 'Espanol',
  'Real Sociedad': 'Sociedad', 'Rayo Vallecano': 'Vallecano',
  // Premier (football-data E0)
  'AFC Bournemouth': 'Bournemouth', 'Brighton & Hove Albion': 'Brighton',
  'Manchester City': 'Man City', 'Manchester United': 'Man United',
  'Newcastle United': 'Newcastle', 'Nottingham Forest': "Nott'm Forest",
  'Tottenham Hotspur': 'Tottenham', 'Leeds United': 'Leeds',
  'Wolverhampton Wanderers': 'Wolves', 'West Ham United': 'West Ham',
  'Coventry City': 'Coventry', 'Hull City': 'Hull', 'Ipswich Town': 'Ipswich',
  // Liga MX (football-data MEX)
  'América': 'Club America', 'Atlético de San Luis': 'Atl. San Luis',
  'FC Juárez': 'Juarez', 'Guadalajara': 'Guadalajara Chivas', 'León': 'Club Leon',
  'Pumas UNAM': 'UNAM Pumas', 'Querétaro': 'Queretaro', 'Santos': 'Santos Laguna',
  'Tijuana': 'Club Tijuana', 'Mazatlán': 'Mazatlan FC',
  // Champions (openfootball)
  'Arsenal': 'Arsenal FC', 'Bayern Munich': 'FC Bayern München',
  'Atlético Madrid UCL': 'Club Atlético de Madrid',
  'Paris Saint-Germain': 'Paris Saint-Germain FC', 'PSV Eindhoven': 'PSV',
  'Sporting CP': 'Sporting Clube de Portugal', 'Napoli': 'SSC Napoli',
  'Fenerbahce': 'Fenerbahçe SK', 'Shakhtar Donetsk': 'FC Shakhtar Donetsk',
  'RB Leipzig': 'RB Leipzig', 'Como': 'Como 1907', 'Lens': 'RC Lens',
  'Viking FK': 'Viking FK', 'Sabah FK': 'Sabah FK',
};

export function historyName(espnName: string, league: LeagueId): string {
  if (league === 'champions') {
    const ucl: Record<string, string> = {
      'Atlético Madrid': 'Club Atlético de Madrid', 'Real Madrid': 'Real Madrid CF',
      'Manchester City': 'Manchester City FC', 'Manchester United': 'Manchester United FC',
      'Newcastle United': 'Newcastle United FC', 'Tottenham Hotspur': 'Tottenham Hotspur FC',
      'Liverpool': 'Liverpool FC', 'Chelsea': 'Chelsea FC', 'Aston Villa': 'Aston Villa FC',
      'Real Betis': 'Real Betis Balompié', 'Villarreal': 'Villarreal CF',
      'Athletic Club': 'Athletic Club', 'Sevilla': 'Sevilla FC', 'Barcelona': 'FC Barcelona', 'Arsenal': 'Arsenal FC', 'Bayern Munich': 'FC Bayern München', 'Paris Saint-Germain': 'Paris Saint-Germain FC', 'PSV Eindhoven': 'PSV', 'Sporting CP': 'Sporting Clube de Portugal', 'Napoli': 'SSC Napoli',
    };
    if (ucl[espnName]) return ucl[espnName];
  }
  return ALIASES[espnName] ?? espnName;
}
