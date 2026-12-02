# Test #106: Trend sepetinde oynaklık tahmincisi

Canlı kod (src/trend.js, tv 1,4, cap 7), BTC·ETH·SOL·BNB, 2020-06-01 → 2026-11-21. Yalnız oynaklık tahmincisi değişir; yarı ömürler önceden. Hücre: yıllık % / düşüş % / Sharpe.

## 00 UTC kesimi

| Tahminci | devir (yılda ×özkaynak) | oynaklığın oynaklığı | en kötü %5 ay | tümü | 1. yarı | 2. yarı | son 12 ay |
|---|---|---|---|---|---|---|---|
| bugün (30 g basit) | 75,7 | 0,77 | -21,6 % | +171 / -64 / 1,64 | +206 / -64 / 1,81 | +140 / -61 / 1,47 | +14 / -49 / 0,52 |
| EWMA yarı ömür 10 g | 73,5 | 0,75 | -22,3 % | +148 / -63 / 1,57 | +174 / -63 / 1,73 | +125 / -58 / 1,42 | +15 / -46 / 0,52 |
| EWMA yarı ömür 20 g | 66,9 | 0,76 | -19,1 % | +143 / -60 / 1,58 | +170 / -60 / 1,76 | +119 / -56 / 1,42 | +18 / -43 / 0,56 |
| EWMA yarı ömür 60 g | 59,2 | 0,79 | -18,8 % | +135 / -56 / 1,59 | +169 / -56 / 1,86 | +106 / -53 / 1,36 | +17 / -38 / 0,55 |

## Altı kesim saatinde Sharpe (en kötü – ortanca – en iyi) ve en kötü %5 ay

| Tahminci | tümü | 1. yarı | 2. yarı | son 12 ay | en kötü %5 ay (ortanca) | kesimlerde bugünü geçme (Sharpe) |
|---|---|---|---|---|---|---|
| bugün (30 g basit) | 1,52 – 1,57 – 1,77 | 1,57 – 1,72 – 2,08 | 1,37 – 1,45 – 1,52 | 0,34 – 0,54 – 0,73 | -23,2 % | — |
| EWMA yarı ömür 10 g | 1,50 – 1,54 – 1,74 | 1,59 – 1,68 – 2,08 | 1,33 – 1,41 – 1,47 | 0,37 – 0,57 – 0,76 | -21,7 % | 0/6 |
| EWMA yarı ömür 20 g | 1,53 – 1,57 – 1,74 | 1,63 – 1,75 – 2,06 | 1,34 – 1,42 – 1,47 | 0,36 – 0,60 – 0,73 | -20,0 % | 2/6 |
| EWMA yarı ömür 60 g | 1,51 – 1,57 – 1,69 | 1,64 – 1,84 – 2,06 | 1,26 – 1,33 – 1,39 | 0,22 – 0,55 – 0,70 | -18,7 % | 1/6 |
