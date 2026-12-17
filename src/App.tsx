import { useEffect, useMemo, useState } from 'react';
import { LEAGUES, leagueById } from './services/leagues';
import { fetchMarket, fetchUpcoming } from './services/espnService';
import { fetchHistory } from './services/historyService';
import { LeagueModel, predict } from './engine/model';
import type { LeagueId, MarketLine, MatchInfo } from './types';

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const fmt = (n: number, d = 2) => n.toFixed(d);

function MatchCard({ m, onClick }: { m: MatchInfo; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card w-full text-left hover:bg-bg-hover transition-colors">
      <div className="flex justify-between items-center">
        <div>
          <div className="font-semibold">{m.home.name} vs {m.away.name}</div>
          <div className="text-sm text-slate-400">
            {new Date(m.date).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            {m.venue ? ` · ${m.venue}` : ''}
          </div>
        </div>
        <div className="text-accent text-sm">{m.status}</div>
      </div>
    </button>
  );
}

function Analysis({ m, model, onBack }: { m: MatchInfo; model: LeagueModel; onBack: () => void }) {
  const [market, setMarket] = useState<MarketLine | null>(null);
  useEffect(() => {
    let alive = true;
    fetchMarket(m.league, m.id).then(v => { if (alive) setMarket(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [m]);
  const pred = useMemo(() => predict(m.league, m.home.name, m.away.name, model), [m, model]);
  const dec = (ml?: number) => ml === undefined ? '—' : fmt(ml > 0 ? 1 + ml / 100 : 1 + 100 / Math.abs(ml));

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="btn-ghost">← Partidos</button>
      <h2 className="text-xl font-bold">{m.home.name} vs {m.away.name}</h2>
      <p className="text-sm text-slate-400">{leagueById(m.league).name} · {new Date(m.date).toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>

      <div className="card">
        <div className="grid grid-cols-3 text-center">
          <div><div className="text-2xl font-bold">{fmt(pred.lambdaHome)}</div><div>{m.home.abbr || m.home.name}</div><div className="text-slate-400">{pct(pred.pHome)}</div></div>
          <div><div className="text-slate-400 text-sm">Empate</div><div className="text-xl font-mono">{pct(pred.pDraw)}</div>
            <div className="text-slate-400 text-sm mt-2">Goles esperados</div><div className="text-xl font-mono">{fmt(pred.lambdaHome + pred.lambdaAway)}</div></div>
          <div><div className="text-2xl font-bold">{fmt(pred.lambdaAway)}</div><div>{m.away.abbr || m.away.name}</div><div className="text-slate-400">{pct(pred.pAway)}</div></div>
        </div>
        <table className="w-full text-sm mt-4">
          <thead><tr className="text-slate-400"><th className="text-left">1X2</th><th>Prob.</th><th>Momio justo</th><th>Mercado{market?.provider ? ` (${market.provider})` : ''}</th></tr></thead>
          <tbody className="text-center">
            <tr><td className="text-left">{m.home.name}</td><td>{pct(pred.pHome)}</td><td className="font-mono">{fmt(pred.fairHome)}</td><td className="font-mono">{dec(market?.homeML)}</td></tr>
            <tr><td className="text-left">Empate</td><td>{pct(pred.pDraw)}</td><td className="font-mono">{fmt(pred.fairDraw)}</td><td className="font-mono">{dec(market?.drawML)}</td></tr>
            <tr><td className="text-left">{m.away.name}</td><td>{pct(pred.pAway)}</td><td className="font-mono">{fmt(pred.fairAway)}</td><td className="font-mono">{dec(market?.awayML)}</td></tr>
          </tbody>
        </table>
        {!market && <p className="text-xs text-slate-500 mt-2">Sin línea de mercado en ESPN para este partido.</p>}
      </div>

      <div className="card">
        <h3 className="font-semibold mb-2">Goles</h3>
        <ul className="text-sm space-y-1 text-slate-300">
          <li>Más de 2.5 goles: <b>{pct(pred.pOver25)}</b> (justo {fmt(1 / pred.pOver25)}){market?.overUnder === 2.5 ? ` · mercado over ${dec(market.overOdds)} / under ${dec(market.underOdds)}` : ''}</li>
          <li>Ambos anotan: <b>{pct(pred.pBtts)}</b> (justo {fmt(1 / pred.pBtts)})</li>
          <li>Marcadores más probables: {pred.topScores.map(s => `${s.score} (${pct(s.prob)})`).join(' · ')}</li>
        </ul>
      </div>

      <div className="card">
        <h3 className="font-semibold mb-2">Modelo</h3>
        <ul className="text-sm space-y-1 text-slate-300">
          <li>Elo: {m.home.name} {fmt(pred.eloHome, 0)} vs {m.away.name} {fmt(pred.eloAway, 0)}</li>
          <li>Ataque/defensa: {m.home.name} {fmt(pred.attHome)}/{fmt(pred.defHome)} · {m.away.name} {fmt(pred.attAway)}/{fmt(pred.defAway)}</li>
          <li>Mezcla 50/50 Elo + Dixon-Coles, medida en backtest walk-forward por liga.</li>
        </ul>
      </div>

      <div className="card">
        <h3 className="font-semibold mb-2">Notas</h3>
        <ul className="text-sm text-slate-300 space-y-1">{pred.notes.map((n, i) => <li key={i}>· {n}</li>)}</ul>
      </div>
    </div>
  );
}

export default function App() {
  const [league, setLeague] = useState<LeagueId>('laliga');
  const [matches, setMatches] = useState<MatchInfo[]>([]);
  const [model, setModel] = useState<LeagueModel | null>(null);
  const [selected, setSelected] = useState<MatchInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true); setSelected(null); setError(null);
    (async () => {
      try {
        const [upcoming, history] = await Promise.all([fetchUpcoming(league), fetchHistory(league)]);
        if (!alive) return;
        setMatches(upcoming);
        setModel(new LeagueModel(history));
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Error cargando datos');
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [league]);

  return (
    <div className="min-h-full max-w-2xl mx-auto p-4">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">⚽ PitchQuant Fútbol</h1>
        <p className="text-sm text-slate-400">Elo + Dixon-Coles ataque/defensa. Backtest walk-forward: acierto 1X2 49–57% según liga; el mercado de cierre sigue arriba. Sin promesa de ventaja.</p>
      </header>
      <div className="flex gap-2 mb-4 flex-wrap">
        {LEAGUES.map(l => (
          <button key={l.id} onClick={() => setLeague(l.id)}
            className={l.id === league ? 'btn-primary' : 'btn-ghost'}>{l.name}</button>
        ))}
      </div>
      {loading && <div className="card">Cargando partidos e histórico de {leagueById(league).name}…</div>}
      {error && <div className="card text-bad">⚠ {error}</div>}
      {!loading && !selected && (
        <div className="space-y-3">
          {matches.length === 0 && <div className="card">Sin partidos en los próximos 8 días según ESPN (pausa de liga o calendario por definir).</div>}
          {matches.map(m => <MatchCard key={m.id} m={m} onClick={() => setSelected(m)} />)}
        </div>
      )}
      {selected && model && <Analysis m={selected} model={model} onBack={() => setSelected(null)} />}
    </div>
  );
}
