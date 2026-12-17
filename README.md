# PitchQuant Fútbol

App de predicción de fútbol (Capacitor + Vite + React + TypeScript), hermana de
GridironQuant NFL y CourtQuant NBA. Ligas: **LaLiga, Premier League,
Champions League y Liga MX**. UI en español.

## Fuentes (gratuitas, sin clave, verificadas en vivo 2026-12-17)

- **ESPN site.api soccer**: `esp.1`, `eng.1`, `uefa.champions`, `mex.1`
  (scoreboard próximos 8 días, summary con pickcenter DraftKings).
  El endpoint de lesiones devuelve lista vacía en las 4 ligas y
  `teams/{id}/statistics` viene sin resultados: no se ajusta por bajas y la
  app lo declara en notas, sin asumir plantel completo.
- **Histórico**: football-data.co.uk (SP1/E0 por temporada 2023-24..2026-27;
  MEX.csv desde 2022/2023, con cuotas de cierre) y openfootball
  champions-league (2023-24..2025-26, sin cuotas).

## Modelo

Elo (localía +65, K=20, multiplicador por margen, regresión entre temporadas)
+ Poisson ataque/defensa online con corrección Dixon-Coles (rho=-0.08).
Probabilidades 1X2 = mezcla 50/50 Elo/Dixon-Coles; goles esperados, over 2.5,
ambos anotan y marcadores probables salen de la matriz Dixon-Coles.

Backtest walk-forward (`research/backtest.py`, solo datos previos a cada
partido; evaluación 2024-25 en adelante):

| Liga | n | Acierto 1X2 | Log-loss | Brier | MAE goles | Mercado log-loss |
|---|---:|---:|---:|---:|---:|---:|
| LaLiga | 922 | 52.3% | 0.985 | 0.586 | 1.73 | 0.951 |
| Premier League | 910 | 49.6% | 1.020 | 0.612 | 1.87 | 0.998 |
| Liga MX | 843 | 51.7% | 1.010 | 0.603 | 1.87 | 0.986 |
| Champions League | 378 | 57.7% | 0.955 | 0.566 | 2.29 | — (sin cuotas) |

La mezcla fue la mejor o casi en log-loss entre Elo solo, Poisson y
Dixon-Coles solo. El mercado de cierre sigue arriba donde hay cuotas:
**sin promesa de ventaja**.

Notas: Champions usa Elo cruzado entre ligas (solo partidos de Champions,
incertidumbre mayor); en Liga MX la altitud no entra como feature.

## Desarrollo

```bash
npm ci
npm test
npm run build
```

APK: workflow `android-build.yml` genera el artefacto `PitchQuant-Futbol-apk`
(debug, sin firmar).
