"use strict";

/**
 * RFTV Multi-Event Analytics & RIX v1.3 (Rift Impact Index) Engine
 * 100% real data from seed.json + harness.json + riot.json (GPR).
 *
 * RIX v1.3 upgrades:
 * - Multi-event dynamic engine (cached per eventId; ready for all 2026 events)
 * - Adaptive role-empirical KP prior + smoothed death_share + log1p eff_kda
 * - Decoupled Support efficiency/matchup + pooled cz SD + natural Carry elasticity
 * - Four-tier Honors: Per-game POG (★) / Series POM / Event Gold MVP + Silver EVPs
 * - Free 1v1 Player Comparison page (/compare) + Share Card integration
 */
const RFTVAnalytics = (() => {
  const cacheMap = new Map();
  let cacheSig = "";

  const ROLE_WEIGHTS = {
    top:     { combat: 0.25, efficiency: 0.20, matchup: 0.22, utility: 0.13, impact: 0.20 },
    jungle:  { combat: 0.20, efficiency: 0.16, matchup: 0.16, utility: 0.23, impact: 0.25 },
    mid:     { combat: 0.27, efficiency: 0.23, matchup: 0.20, utility: 0.12, impact: 0.18 },
    bot:     { combat: 0.30, efficiency: 0.25, matchup: 0.18, utility: 0.10, impact: 0.17 },
    support: { combat: 0.14, efficiency: 0.14, matchup: 0.12, utility: 0.35, impact: 0.25 },
  };
  const ROLE_POS_ELAST = { top: 1.00, jungle: 1.03, mid: 1.08, bot: 1.05, support: 0.90 };
  const DIM_NAMES = ["combat", "efficiency", "matchup", "utility", "impact"];
  const DIM_LABELS = { combat: "作战", efficiency: "资源效率", matchup: "对位压制", utility: "功能参与", impact: "战局影响" };

  function parseMinutes(dur) {
    if (!dur) return 32;
    const parts = String(dur).split(":").map(Number);
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return Math.max(10, parts[0] + parts[1] / 60);
    }
    return 32;
  }

  function clamp(v, lo = -2.5, hi = 2.8) {
    return Math.max(lo, Math.min(hi, v));
  }

  function zStats(arr) {
    if (!arr.length) return [0, 1];
    const mu = arr.reduce((s, x) => s + x, 0) / arr.length;
    const vr = arr.reduce((s, x) => s + (x - mu) * (x - mu), 0) / Math.max(1, arr.length);
    return [mu, Math.max(1e-6, Math.sqrt(vr))];
  }

  function percentile(val, sortedArr) {
    if (!sortedArr.length) return 50;
    let below = 0, equal = 0;
    for (const v of sortedArr) {
      if (v < val) below++;
      else if (v === val) equal++;
    }
    return Math.max(12, Math.min(98, Math.round(((below + 0.5 * equal) / sortedArr.length) * 100)));
  }

  function getAvailableEvents() {
    const counts = new Map();
    for (const m of catalog?.matches || []) {
      if (m.status !== "finished" || m.demo) continue;
      const gCnt = (m.games || []).filter(g => g.lineups && g.kills).length;
      if (gCnt > 0) counts.set(m.event_id, (counts.get(m.event_id) || 0) + gCnt);
    }
    return [...counts.entries()]
      .sort((a, b) => (a[0] === "worlds-2026" ? -1 : b[0] === "worlds-2026" ? 1 : b[1] - a[1]))
      .map(([id, games]) => ({ id, name: events?.[id]?.short || events?.[id]?.name || id, games }));
  }

  function playerPhoto(pid) {
    return playerImages[pid] || catalog?.player_details?.[pid]?.photo
      || (typeof directoryData !== "undefined" ? directoryData?.details?.[pid]?.photo : "")
      || "/rftv-preview/assets/player-placeholder.svg";
  }

  function ensure(eventId = "worlds-2026") {
    const sig = `${catalog?.matches?.length || 0}:${Object.keys(catalog?.harness_games || {}).length}:${catalog?.rankings?.length || 0}`;
    if (sig !== cacheSig) {
      cacheMap.clear();
      cacheSig = sig;
    }
    if (cacheMap.has(eventId)) return cacheMap.get(eventId);

    const hGames = catalog?.harness_games || {};
    const rosterMap = catalog?.rosters?.current || {};
    const gprMap = new Map((catalog?.rankings || []).map(r => [r.team, Number(r.score || 1220)]));

    const matches = (catalog?.matches || [])
      .filter(m => m.event_id === eventId && m.status === "finished" && !m.demo)
      .slice()
      .sort((a, b) => Date.parse(a.start || 0) - Date.parse(b.start || 0));

    // Pass 0: Empirical per-role KP prior (data-driven Bayesian prior, zero hardcoded 2.6)
    const rawKpByRole = { top: [], jungle: [], mid: [], bot: [], support: [] };
    for (const m of matches) {
      for (const g of m.games || []) {
        if (!g.lineups || !g.kills) continue;
        for (const side of ["blue", "red"]) {
          const tid = g[side];
          const tk = g.kills[tid] || 0;
          if (!tid || tk <= 0 || !g.lineups[tid]) continue;
          for (const pl of g.lineups[tid]) {
            const [k, , a] = pl.kda || [0, 0, 0];
            if (rawKpByRole[pl.role]) rawKpByRole[pl.role].push((k + a) / tk);
          }
        }
      }
    }
    const roleKpPrior = {};
    for (const [rl, arr] of Object.entries(rawKpByRole)) {
      roleKpPrior[rl] = arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0.65;
    }

    const gameRows = [];
    const teamsMap = new Map();
    const champs = new Map();
    const roleChamps = new Map();
    let totalGames = 0, blueWins = 0, totalMin = 0, totalKills = 0;
    let longestGame = null, shortestGame = null;

    for (const m of matches) {
      const stageW = m.stage === "knockout" ? 1.06 : m.stage === "swiss" ? 1.00 : 0.90;
      for (const g of m.games || []) {
        if (!g.lineups || !g.kills) continue;
        totalGames++;
        const mins = parseMinutes(g.duration);
        totalMin += mins;
        totalKills += (g.kills[g.blue] || 0) + (g.kills[g.red] || 0);
        if (g.winner === g.blue) blueWins++;
        if (!longestGame || mins > longestGame.mins) longestGame = { mins, duration: g.duration, match: m, game: g };
        if (!shortestGame || mins < shortestGame.mins) shortestGame = { mins, duration: g.duration, match: m, game: g };

        const ext = g.advanced || hGames[g.id] || {};
        const extByName = new Map((ext.players || []).map(x => [String(x.player || "").toLowerCase(), x]));
        const obj = ext.objectives || {};

        for (const a of g.actions || []) {
          if (a.kind !== "ban" || !a.champion) continue;
          const ch = champs.get(a.champion) || { id: a.champion, pick: 0, ban: 0, wins: 0, bluePicks: 0, blueWins: 0, redPicks: 0, redWins: 0, k: 0, d: 0, a: 0, roles: {} };
          ch.ban++;
          champs.set(a.champion, ch);
        }

        const sideTotals = {};
        const roleLookup = {};
        for (const side of ["blue", "red"]) {
          const tid = g[side];
          const plist = g.lineups[tid] || [];
          roleLookup[tid] = Object.fromEntries(plist.map(p => [p.role, p]));
          let tdmg = 0, tgold = 0, tvis = 0, tdeaths = 0;
          for (const pl of plist) {
            const ep = extByName.get(String(pl.player || "").toLowerCase()) || {};
            tdmg += ep.damage || 0;
            tgold += ep.gold || 0;
            tvis += ep.vision || 0;
            tdeaths += pl.kda?.[1] || 0;
          }
          sideTotals[tid] = {
            dmg: Math.max(1, tdmg),
            gold: Math.max(1, tgold),
            vis: Math.max(1, tvis),
            deaths: tdeaths,
            kills: g.kills[tid] || 0,
            goldTotal: obj[side]?.gold_total || tgold,
          };
        }

        for (const side of ["blue", "red"]) {
          const tid = g[side];
          const opp = g[side === "blue" ? "red" : "blue"];
          if (!tid || !g.lineups[tid]) continue;
          const won = g.winner === tid;
          const tt = sideTotals[tid];
          const oppTt = sideTotals[opp];
          const goldDeficit = (oppTt.goldTotal - tt.goldTotal) / Math.max(1, oppTt.goldTotal + tt.goldTotal);
          const oppGpr = gprMap.get(opp) ?? 1220;
          const oppFactor = Math.max(0.84, Math.min(1.18, 1.0 + (oppGpr - 1410) / 1400));

          const tRec = teamsMap.get(tid) || {
            id: tid, games: 0, wins: 0, blueGames: 0, blueWins: 0, redGames: 0, redWins: 0,
            kills: 0, deaths: 0, mins: 0, winMins: 0,
            towers: 0, dragons: 0, grubs: 0, barons: 0, goldTotal: 0, objGames: 0,
            playerTotals: new Map(), champTotals: new Map(), recentMatches: []
          };
          tRec.games++;
          if (won) { tRec.wins++; tRec.winMins += mins; }
          if (side === "blue") { tRec.blueGames++; if (won) tRec.blueWins++; }
          else { tRec.redGames++; if (won) tRec.redWins++; }
          tRec.kills += g.kills[tid] || 0;
          tRec.deaths += g.kills[opp] || 0;
          tRec.mins += mins;
          if (obj[side]) {
            tRec.objGames++;
            tRec.towers += obj[side].towers || 0;
            tRec.dragons += obj[side].dragons || 0;
            tRec.grubs += obj[side].grubs || 0;
            tRec.barons += obj[side].barons || 0;
            tRec.goldTotal += obj[side].gold_total || 0;
          }

          for (const pl of g.lineups[tid]) {
            const nameLower = String(pl.player || "").toLowerCase();
            const pid = rosterMap[nameLower] || `name:${nameLower}`;
            const ep = extByName.get(nameLower) || {};
            const oppPl = roleLookup[opp]?.[pl.role] || pl;
            const oppEp = extByName.get(String(oppPl.player || "").toLowerCase()) || {};
            const [k, d, a] = pl.kda || [0, 0, 0];
            const [ok, od, oa] = oppPl.kda || [0, 0, 0];

            const ch = champs.get(pl.champion) || { id: pl.champion, pick: 0, ban: 0, wins: 0, bluePicks: 0, blueWins: 0, redPicks: 0, redWins: 0, k: 0, d: 0, a: 0, roles: {} };
            ch.pick++; if (won) ch.wins++;
            if (side === "blue") { ch.bluePicks++; if (won) ch.blueWins++; }
            else { ch.redPicks++; if (won) ch.redWins++; }
            ch.k += k; ch.d += d; ch.a += a;
            ch.roles[pl.role] = (ch.roles[pl.role] || 0) + 1;
            champs.set(pl.champion, ch);

            if (!roleChamps.has(pl.role)) roleChamps.set(pl.role, new Map());
            const rMap = roleChamps.get(pl.role);
            const rch = rMap.get(pl.champion) || { id: pl.champion, pick: 0, wins: 0, k: 0, d: 0, a: 0 };
            rch.pick++; if (won) rch.wins++; rch.k += k; rch.d += d; rch.a += a;
            rMap.set(pl.champion, rch);

            const tc = tRec.champTotals.get(pl.champion) || { id: pl.champion, games: 0, wins: 0 };
            tc.games++; if (won) tc.wins++;
            tRec.champTotals.set(pl.champion, tc);

            const tp = tRec.playerTotals.get(pid) || { pid, name: pl.player, role: pl.role, games: 0, dmg: 0, gold: 0, teamDmg: 0, teamGold: 0, champs: {} };
            tp.games++; tp.role = pl.role;
            tp.dmg += ep.damage || 0; tp.gold += ep.gold || 0;
            tp.teamDmg += tt.dmg; tp.teamGold += tt.gold;
            tp.champs[pl.champion] = (tp.champs[pl.champion] || 0) + 1;
            tRec.playerTotals.set(pid, tp);

            const effKda = Math.log1p((k + 0.85 * a) / Math.max(1, d));
            const dpm = (ep.damage || 0) / mins;
            const gpm = (ep.gold || 0) / mins;
            const csm = (ep.cs || 0) / mins;
            const vpm = (ep.vision || 0) / mins;
            const kpPrior = roleKpPrior[pl.role] ?? 0.65;
            const kpSmooth = (k + a + 4.0 * kpPrior) / (tt.kills + 4.0);
            const kpRaw = ep.kp_pct != null ? Math.min(100, ep.kp_pct) : ((k + a) * 100) / Math.max(1, tt.kills);
            const dmgShare = (ep.damage || 0) / tt.dmg;
            const goldShare = (ep.gold || 0) / tt.gold;
            const visShare = (ep.vision || 0) / tt.vis;
            const deathShare = (d + 1.5) / (tt.deaths + 7.5);
            const resEff = pl.role === "support"
              ? Math.min(7.0, kpSmooth / Math.max(0.11, goldShare))
              : Math.min(2.2, dmgShare / Math.max(0.13, goldShare));

            gameRows.push({
              matchId: m.id, stage: m.stage, stageW, oppFactor, gameId: g.id, gameNum: g.number, date: m.start,
              team: tid, opp, won, pid, name: pl.player, nameLower, role: pl.role, champion: pl.champion,
              k, d, a, mins,
              cs: ep.cs ?? null, gold: ep.gold ?? null, dmg: ep.damage ?? null, vision: ep.vision ?? null, kpRaw,
              hasExt: ep.cs != null,
              effKda, dpm, gpm, csm, vpm, kpSmooth, dmgShare, goldShare, visShare, deathShare, resEff,
              diffGpm: gpm - (oppEp.gold || 0) / mins,
              diffCsm: csm - (oppEp.cs || 0) / mins,
              diffDpm: dpm - (oppEp.damage || 0) / mins,
              diffVpm: vpm - (oppEp.vision || 0) / mins,
              diffKa: (k + 0.8 * a - d) - (ok + 0.8 * oa - od),
              goldDeficit,
            });
          }
          teamsMap.set(tid, tRec);
        }
      }
      for (const tid of m.teams) {
        const tRec = teamsMap.get(tid);
        if (tRec && !tRec.recentMatches.includes(m)) tRec.recentMatches.push(m);
      }
    }

    // ---- RIX v1.3 Adaptive Role-Normalized + GPR + Pooled-Scale Carry Elasticity ----
    const byRole = { top: [], jungle: [], mid: [], bot: [], support: [] };
    for (const r of gameRows) if (byRole[r.role]) byRole[r.role].push(r);

    const fKeys = ["effKda", "dpm", "dmgShare", "gpm", "resEff", "diffGpm", "diffCsm", "diffDpm", "diffVpm", "diffKa", "kpSmooth", "vpm", "visShare", "deathShare"];
    const rStats = {};
    for (const [role, grp] of Object.entries(byRole)) {
      rStats[role] = {};
      for (const fk of fKeys) rStats[role][fk] = zStats(grp.map(x => x[fk]));
    }
    const zVal = (r, fk) => {
      const [mu, sd] = rStats[r.role][fk];
      return clamp((r[fk] - mu) / sd);
    };

    for (const r of gameRows) {
      const rl = r.role;
      const cRaw = rl === "support"
        ? 0.40 * zVal(r, "effKda") + 0.30 * zVal(r, "dpm") + 0.30 * zVal(r, "dmgShare")
        : 0.35 * zVal(r, "effKda") + 0.35 * zVal(r, "dpm") + 0.30 * zVal(r, "dmgShare");
      const eRaw = 0.65 * zVal(r, "resEff") + 0.35 * zVal(r, "gpm");
      const mRaw = rl === "support"
        ? 0.35 * zVal(r, "diffKa") + 0.35 * zVal(r, "diffGpm") + 0.30 * zVal(r, "diffVpm")
        : rl === "jungle"
          ? 0.40 * zVal(r, "diffGpm") + 0.30 * zVal(r, "diffCsm") + 0.30 * zVal(r, "diffVpm")
          : 0.38 * zVal(r, "diffGpm") + 0.32 * zVal(r, "diffCsm") + 0.30 * zVal(r, "diffDpm");
      const uRaw = rl === "support"
        ? 0.42 * zVal(r, "kpSmooth") + 0.33 * zVal(r, "vpm") + 0.25 * zVal(r, "visShare")
        : 0.65 * zVal(r, "kpSmooth") + 0.20 * zVal(r, "vpm") + 0.15 * zVal(r, "visShare");
      let defBonus = 0;
      if (!r.won && r.goldDeficit > 0.02 && cRaw > 0.25 && r.d <= 3) {
        defBonus = Math.min(0.35, r.goldDeficit * (cRaw + Math.max(0, uRaw)) * 1.4);
      }
      const winAdj = r.won ? 0.36 : -0.32;
      const iRaw = 0.45 * zVal(r, "diffKa") - 0.35 * zVal(r, "deathShare") + winAdj + defBonus;
      r.dimRaw = { combat: cRaw, efficiency: eRaw, matchup: mRaw, utility: uRaw, impact: iRaw };
    }

    const dimNorm = {};
    for (const [role, grp] of Object.entries(byRole)) {
      dimNorm[role] = {};
      for (const dn of DIM_NAMES) dimNorm[role][dn] = zStats(grp.map(x => x.dimRaw[dn]));
    }
    for (const r of gameRows) {
      const w = ROLE_WEIGHTS[r.role];
      r.dim100 = {};
      let compZ = 0;
      for (const dn of DIM_NAMES) {
        const [mu, sd] = dimNorm[r.role][dn];
        const zv = clamp((r.dimRaw[dn] - mu) / sd);
        r.dim100[dn] = Math.max(15, Math.min(99, Math.round(60 + zv * 14)));
        compZ += w[dn] * zv;
      }
      r.compZRaw = compZ;
    }

    const [, allCzSd] = zStats(gameRows.map(x => x.compZRaw));
    for (const [role, grp] of Object.entries(byRole)) {
      const [mu] = zStats(grp.map(x => x.compZRaw));
      const posEl = ROLE_POS_ELAST[role] ?? 1.0;
      for (const r of grp) {
        const rz = (r.compZRaw - mu) / allCzSd;
        const mult = rz > 0 ? (r.stageW * r.oppFactor * posEl) : (1.0 / r.oppFactor);
        r.rix = Math.round(Math.max(0.40, Math.min(1.85, 1.00 + rz * 0.20 * mult)) * 100) / 100;
      }
    }

    const byChampRix = new Map();
    for (const r of gameRows) {
      if (!byChampRix.has(r.champion)) byChampRix.set(r.champion, []);
      byChampRix.get(r.champion).push(r.rix);
    }
    const champBaseline = new Map();
    for (const [ch, arr] of byChampRix.entries()) {
      champBaseline.set(ch, (arr.reduce((s, x) => s + x, 0) + 4.0) / (arr.length + 4));
    }
    for (const r of gameRows) {
      r.heroStd = Math.round((r.rix - (champBaseline.get(r.champion) || 1.0)) * 100) / 100;
    }

    // Build lookups + Winner-side per-game POG
    const gameRatings = new Map();
    const gamePog = new Map(); // gameId -> winning-side highest RIX row
    const players = new Map();
    for (const r of gameRows) {
      if (!gameRatings.has(r.gameId)) gameRatings.set(r.gameId, new Map());
      gameRatings.get(r.gameId).set(r.nameLower, r);
      if (r.won) {
        const curPog = gamePog.get(r.gameId);
        if (!curPog || r.rix > curPog.rix) gamePog.set(r.gameId, r);
      }

      const p = players.get(r.pid) || {
        pid: r.pid, name: r.name, team: r.team, role: r.role,
        games: 0, wins: 0, koGames: 0, koRixSum: 0, k: 0, d: 0, a: 0, mins: 0,
        cs: 0, gold: 0, dmg: 0, vision: 0, kpSum: 0, extGames: 0,
        rixSum: 0, heroStdSum: 0, resEffSum: 0,
        dimSums: { combat: 0, efficiency: 0, matchup: 0, utility: 0, impact: 0 },
        gameLog: [], champs: new Map()
      };
      p.team = r.team; p.role = r.role;
      p.games++; if (r.won) p.wins++;
      if (r.stage === "knockout") { p.koGames++; p.koRixSum += r.rix; }
      p.k += r.k; p.d += r.d; p.a += r.a; p.mins += r.mins;
      p.rixSum += r.rix; p.heroStdSum += r.heroStd; p.resEffSum += r.resEff;
      for (const dn of DIM_NAMES) p.dimSums[dn] += r.dim100[dn];
      if (r.hasExt) {
        p.extGames++; p.cs += r.cs || 0; p.gold += r.gold || 0; p.dmg += r.dmg || 0;
        p.vision += r.vision || 0; p.kpSum += r.kpRaw || 0;
      }
      p.gameLog.push({
        matchId: r.matchId, gameNum: r.gameNum, date: r.date, opp: r.opp, won: r.won,
        champion: r.champion, k: r.k, d: r.d, a: r.a, kda: (r.k + r.a) / Math.max(1, r.d),
        mins: r.mins, cs: r.cs, gold: r.gold, dmg: r.dmg, rix: r.rix, heroStd: r.heroStd,
      });

      const pc = p.champs.get(r.champion) || { id: r.champion, games: 0, wins: 0, k: 0, d: 0, a: 0, mins: 0, cs: 0, dmg: 0, gold: 0, rixSum: 0, extGames: 0, lastMatchId: r.matchId, lastGameNum: r.gameNum };
      pc.games++; if (r.won) pc.wins++;
      pc.k += r.k; pc.d += r.d; pc.a += r.a; pc.mins += r.mins; pc.rixSum += r.rix;
      pc.lastMatchId = r.matchId; pc.lastGameNum = r.gameNum;
      if (r.hasExt) { pc.extGames++; pc.cs += r.cs || 0; pc.dmg += r.dmg || 0; pc.gold += r.gold || 0; }
      p.champs.set(r.champion, pc);
      players.set(r.pid, p);
    }

    for (const p of players.values()) {
      p.kdaVal = (p.k + p.a) / Math.max(1, p.d);
      p.dpm = p.extGames ? p.dmg / p.mins : 0;
      p.csm = p.extGames ? p.cs / p.mins : 0;
      p.gpm = p.extGames ? p.gold / p.mins : 0;
      p.vpm = p.extGames ? p.vision / p.mins : 0;
      p.kpAvg = p.extGames ? p.kpSum / p.extGames : 0;
      p.winRate = p.games ? (p.wins * 100) / p.games : 0;
      p.rixRaw = p.rixSum / Math.max(1, p.games);
      p.rix = (p.rixSum + 1.8) / (p.games + 1.8);
      p.heroStd = p.heroStdSum / Math.max(1, p.games);
      p.resEff = p.resEffSum / Math.max(1, p.games);
      p.dims = {};
      for (const dn of DIM_NAMES) p.dims[dn] = Math.round(p.dimSums[dn] / Math.max(1, p.games));
      const heroScore100 = Math.max(20, Math.min(98, Math.round(60 + p.heroStd * 110)));
      p.radar = [
        { label: "作战", sub: `${p.dims.combat}分`, score: p.dims.combat, avg: 60 },
        { label: "资源效率", sub: `${p.dims.efficiency}分`, score: p.dims.efficiency, avg: 60 },
        { label: "对位压制", sub: `${p.dims.matchup}分`, score: p.dims.matchup, avg: 60 },
        { label: "功能参与", sub: `${p.dims.utility}分`, score: p.dims.utility, avg: 60 },
        { label: "战局影响", sub: `${p.dims.impact}分`, score: p.dims.impact, avg: 60 },
        { label: "英雄标准", sub: `${p.heroStd >= 0 ? "+" : ""}${p.heroStd.toFixed(2)}`, score: heroScore100, avg: 60 },
      ];
    }

    const tMetrics = { tempo: [], dragons: [], barons: [], towers: [], gpm: [], kills: [] };
    for (const t of teamsMap.values()) {
      const og = Math.max(1, t.objGames);
      t.avgMins = t.mins / Math.max(1, t.games);
      t.avgWinMins = t.wins ? t.winMins / t.wins : t.avgMins + 3;
      t.grubsPg = t.grubs / og;
      t.dragonsPg = t.dragons / og;
      t.baronsPg = t.barons / og;
      t.towersPg = t.towers / og;
      t.teamGpm = t.objGames ? t.goldTotal / t.mins : 0;
      t.killsPg = t.kills / Math.max(1, t.games);
      t.tempoRaw = t.grubsPg * 10 - (t.avgWinMins - 30) * 1.2;
      tMetrics.tempo.push(t.tempoRaw);
      tMetrics.dragons.push(t.dragonsPg);
      tMetrics.barons.push(t.baronsPg);
      tMetrics.towers.push(t.towersPg);
      tMetrics.gpm.push(t.teamGpm);
      tMetrics.kills.push(t.killsPg);
    }
    for (const k of Object.keys(tMetrics)) tMetrics[k].sort((a, b) => a - b);
    const avgArr = arr => arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0;
    for (const t of teamsMap.values()) {
      t.radar = [
        { label: "前期节奏", sub: `${t.grubsPg.toFixed(1)}巢`, score: percentile(t.tempoRaw, tMetrics.tempo), avg: percentile(avgArr(tMetrics.tempo), tMetrics.tempo) },
        { label: "控龙能力", sub: `${t.dragonsPg.toFixed(1)}龙`, score: percentile(t.dragonsPg, tMetrics.dragons), avg: percentile(avgArr(tMetrics.dragons), tMetrics.dragons) },
        { label: "大龙掌控", sub: `${t.baronsPg.toFixed(2)}男`, score: percentile(t.baronsPg, tMetrics.barons), avg: percentile(avgArr(tMetrics.barons), tMetrics.barons) },
        { label: "推塔运营", sub: `${t.towersPg.toFixed(1)}塔`, score: percentile(t.towersPg, tMetrics.towers), avg: percentile(avgArr(tMetrics.towers), tMetrics.towers) },
        { label: "经济压制", sub: `${Math.round(t.teamGpm)}/m`, score: percentile(t.teamGpm, tMetrics.gpm), avg: percentile(avgArr(tMetrics.gpm), tMetrics.gpm) },
        { label: "团战火力", sub: `${t.killsPg.toFixed(1)}杀`, score: percentile(t.killsPg, tMetrics.kills), avg: percentile(avgArr(tMetrics.kills), tMetrics.kills) },
      ];
    }

    // Compute HLTV-style Tournament MVP (Gold, from Finalists / Champion priority) + up to 5 EVPs (Silver)
    const eligible = [...players.values()].filter(p => p.games >= 4 && p.extGames > 0);
    const hasKnockout = eligible.some(p => p.koGames >= 3);
    const placements = catalog?.event_details?.[eventId]?.placements || [];
    const champTeam = placements.find(pl => String(pl.rank) === "1")?.team || "";
    const runnerTeam = placements.find(pl => String(pl.rank) === "2")?.team || "";
    const honorPool = eligible
      .filter(p => !hasKnockout || p.koGames >= 3)
      .map(p => {
        const koRix = p.koGames ? p.koRixSum / p.koGames : p.rix;
        const honorScore = hasKnockout ? (0.55 * p.rix + 0.45 * koRix) : p.rix;
        return { ...p, koRix, honorScore };
      })
      .sort((a, b) => b.honorScore - a.honorScore);
    let mvp = honorPool[0] || null;
    if (champTeam && honorPool.length) {
      const champCand = honorPool.find(p => p.team === champTeam);
      const runnerCand = runnerTeam ? honorPool.find(p => p.team === runnerTeam) : null;
      if (champCand && (!runnerCand || champCand.honorScore >= runnerCand.honorScore - 0.08)) mvp = champCand;
      else if (runnerCand) mvp = runnerCand;
    }
    const honors = {
      mvp,
      evps: honorPool.filter(p => !mvp || p.pid !== mvp.pid).slice(0, 5),
    };

    const result = {
      eventId, totalGames,
      blueWinRate: totalGames ? (blueWins * 100) / totalGames : 50,
      avgDuration: totalGames ? `${Math.floor(totalMin / totalGames)}:${String(Math.round(((totalMin / totalGames) % 1) * 60)).padStart(2, "0")}` : "—",
      avgKills: totalGames ? (totalKills / totalGames).toFixed(1) : "—",
      distinctChamps: [...champs.values()].filter(c => c.pick > 0).length,
      longestGame, shortestGame,
      players, teams: teamsMap, champs, roleChamps, gameRatings, gamePog, gameMvp: gamePog, honors, roleKpPrior,
    };
    cacheMap.set(eventId, result);
    return result;
  }

  function heroIcon(championId) {
    const hero = catalog.champions[championId];
    const name = hero?.name || championId || "待确认";
    return `<span class="champion-mini" title="${escapeHtml(name)}"><span aria-hidden="true">${escapeHtml(name.slice(0, 2))}</span>${hero?.image ? `<img src="${escapeHtml(hero.image)}" alt="${escapeHtml(name)}" decoding="sync" data-remove-broken>` : ""}</span>`;
  }

  function rixClass(v) {
    return v >= 1.15 ? "pos" : v <= 0.85 ? "neg" : "";
  }

  function rixHelpBtn() {
    return `<button type="button" class="rix-help-btn" data-rix-help aria-label="查看 RIX 评价体系说明" title="RIX v1.3 评价体系说明">?</button>`;
  }

  function getGamePlayerRating(gameId, playerName, eventId = "worlds-2026") {
    const data = ensure(eventId);
    const hit = data.gameRatings.get(gameId)?.get(String(playerName || "").toLowerCase());
    if (hit) return hit;
    for (const ev of getAvailableEvents()) {
      if (ev.id === eventId) continue;
      const alt = ensure(ev.id).gameRatings.get(gameId)?.get(String(playerName || "").toLowerCase());
      if (alt) return alt;
    }
    return null;
  }

  function isGamePog(gameId, playerName, eventId = "worlds-2026") {
    const data = ensure(eventId);
    const pog = data.gamePog.get(gameId);
    return !!(pog && pog.nameLower === String(playerName || "").toLowerCase());
  }

  function getSeriesPom(match) {
    if (!match || !match.games?.length || !match.score) return null;
    const winIdx = match.score[0] === match.score[1] ? -1 : (match.score[0] > match.score[1] ? 0 : 1);
    const winTeam = winIdx >= 0 ? match.teams[winIdx] : null;
    const data = ensure(match.event_id || "worlds-2026");
    const sums = new Map();
    for (const g of match.games) {
      if (!g.lineups) continue;
      const tList = winTeam ? [winTeam] : match.teams;
      for (const tid of tList) {
        for (const pl of g.lineups[tid] || []) {
          const key = String(pl.player || "").toLowerCase();
          const rt = data.gameRatings.get(g.id)?.get(key);
          if (!rt) continue;
          const rec = sums.get(key) || { name: pl.player, nameLower: key, team: tid, role: pl.role, sum: 0, n: 0 };
          rec.sum += rt.rix; rec.n++;
          sums.set(key, rec);
        }
      }
    }
    const ranked = [...sums.values()].map(x => ({ ...x, avg: x.sum / Math.max(1, x.n) })).sort((a, b) => b.avg - a.avg);
    return ranked[0] || null;
  }

  function getPlayerEvents(playerId) {
    const pid = String(playerId);
    const out = [];
    for (const ev of getAvailableEvents()) {
      const d = ensure(ev.id);
      if (d.players.has(pid)) out.push(ev);
    }
    return out;
  }

  function getPlayerHonors(playerId) {
    const pid = String(playerId);
    const medals = [];
    for (const ev of getAvailableEvents()) {
      const d = ensure(ev.id);
      if (d.honors.mvp && String(d.honors.mvp.pid) === pid) {
        medals.push({ kind: "mvp", eventId: ev.id, eventName: ev.name, rix: d.honors.mvp.rix, koRix: d.honors.mvp.koRix });
      } else {
        const idx = d.honors.evps.findIndex(x => String(x.pid) === pid);
        if (idx >= 0) {
          const e = d.honors.evps[idx];
          medals.push({ kind: "evp", rank: idx + 1, eventId: ev.id, eventName: ev.name, rix: e.rix, koRix: e.koRix });
        }
      }
    }
    return medals;
  }

  function openRixModal() {
    let modal = document.getElementById("rix-info-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "rix-info-modal";
      modal.className = "rix-modal-backdrop";
      modal.innerHTML = `<div class="rix-modal" role="dialog" aria-modal="true" aria-labelledby="rix-modal-title">
        <div class="rix-modal-head">
          <h3 id="rix-modal-title"><span class="section-mark"></span>RIX (Rift Impact Index) 5+1 评价体系 · v1.3</h3>
          <button type="button" class="rix-modal-close" data-rix-close aria-label="关闭">✕</button>
        </div>
        <div class="rix-modal-body">
          <p class="rix-lead"><strong>核心目标</strong>：在给定英雄、分路、经济资源与对手强度的条件下，量化选手通过操作与决策为团队创造的实际比赛价值。全位置均值为 <b>1.00</b>（优秀 1.15+，统治级 1.30+）。</p>
          <div class="rix-pillars">
            <div><strong>① 作战 Combat</strong><small>对数平滑有效 KDA（防止低死极值飙升）+ 分均伤害 + 伤害占比。</small></div>
            <div><strong>② 资源效率 Efficiency</strong><small>核心看「伤害占比 ÷ 经济占比」（辅助看低经济参团转化，与视野解耦）。</small></div>
            <div><strong>③ 对位压制 Matchup</strong><small>精确对比同局对位敌方选手的经济、补刀与伤害/击杀差。</small></div>
            <div><strong>④ 功能参与 Utility</strong><small>采用分位置自适应先验的平滑参团率 + 视野得分，杜绝低人头败局失真。</small></div>
            <div><strong>⑤ 战局影响 Impact v1.3</strong><small>对位净胜、平滑死亡占比代价、逆风扛局加成，并叠加官方 GPR 对手强度与赛段系数。</small></div>
            <div class="rix-pillar-std"><strong>独立项 · 英雄标准分</strong><small>单列展示当前发挥相对同英雄期望基线的偏离（如 +0.17），区分“赛场价值”与“英雄熟练度”。</small></div>
          </div>
          <div class="rix-principles">
            <span>✓ 四层荣誉：单局胜方 POG (★) → 系列赛 POM → 国际赛金章 MVP + 银章 EVP</span>
            <span>✓ 统一尺度分母 + 核心位正向爆发弹性，兼顾跨位置公平与真实 Carry 上限</span>
            <span>✓ 多赛事通用引擎：自动适配世界赛及后续接入的全年各大赛事</span>
          </div>
        </div>
      </div>`;
      document.body.appendChild(modal);
    }
    modal.hidden = false;
  }

  /**
   * Match Detail: Blue vs Red Team Objectives & Gold Comparison Strip
   */
  function renderObjectivesStrip(match, game) {
    if (!game) return "";
    const obj = game.advanced?.objectives || catalog?.harness_games?.[game.id]?.objectives;
    if (!obj || (!obj.blue && !obj.red)) return "";
    const b = obj.blue || {}, r = obj.red || {};
    const fmtG = n => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n || 0);
    const items = [
      ["总经济", b.gold_total || 0, r.gold_total || 0, fmtG(b.gold_total), fmtG(r.gold_total)],
      ["防御塔", b.towers || 0, r.towers || 0, String(b.towers || 0), String(r.towers || 0)],
      ["小龙", b.dragons || 0, r.dragons || 0, String(b.dragons || 0), String(r.dragons || 0)],
      ["巢虫", b.grubs || 0, r.grubs || 0, String(b.grubs || 0), String(r.grubs || 0)],
      ["大龙", b.barons || 0, r.barons || 0, String(b.barons || 0), String(r.barons || 0)],
    ];
    return `<div class="obj-strip">
      <div class="obj-strip-head">
        <span class="obj-side blue">${emblem(game.blue)}<b>${escapeHtml(teams[game.blue]?.short || "")}</b> 蓝方</span>
        <span class="obj-mid-title">第 ${game.number} 局团队资源对比</span>
        <span class="obj-side red">红方 <b>${escapeHtml(teams[game.red]?.short || "")}</b>${emblem(game.red)}</span>
      </div>
      <div class="obj-grid">
        ${items.map(([lbl, bv, rv, bt, rt]) => {
          const sum = Math.max(1, bv + rv);
          const bp = Math.round((bv * 100) / sum);
          return `<div class="obj-cell">
            <div class="obj-nums"><b class="blue-txt">${bt}</b><span>${lbl}</span><b class="red-txt">${rt}</b></div>
            <div class="obj-bar"><i class="ob-b" style="width:${bp}%"></i><i class="ob-r" style="width:${100 - bp}%"></i></div>
          </div>`;
        }).join("")}
      </div>
    </div>`;
  }

  /**
   * Dual-Overlay 1v1 Hexagon Radar (Blue Player vs Red Player on Same 6 Axes!)
   */
  function renderDualHexRadar(axesA, axesB, labelA, labelB) {
    const cx = 152, cy = 128, R = 80;
    const pt = (i, ratio) => {
      const ang = -Math.PI / 2 + (i * Math.PI) / 3;
      return [cx + R * ratio * Math.cos(ang), cy + R * ratio * Math.sin(ang)];
    };
    const poly = ratios => ratios.map((r, i) => pt(i, r).map(n => n.toFixed(1)).join(",")).join(" ");
    const rings = [0.25, 0.5, 0.75, 1].map(r => `<polygon class="hex-ring" points="${poly(Array(6).fill(r))}"/>`).join("");
    const spokes = Array.from({ length: 6 }, (_, i) => {
      const [x, y] = pt(i, 1);
      return `<line class="hex-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }).join("");
    const polyA = `<polygon class="hex-dual-a" points="${poly(axesA.map(a => a.score / 100))}"/>`;
    const polyB = `<polygon class="hex-dual-b" points="${poly(axesB.map(a => a.score / 100))}"/>`;
    const labels = axesA.map((a, i) => {
      const [x, y] = pt(i, 1.24);
      const anchor = i === 0 || i === 3 ? "middle" : i < 3 ? "start" : "end";
      const dy = i === 0 ? -4 : i === 3 ? 11 : 2;
      return `<text class="hex-axis-name" x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}">${escapeHtml(a.label)}</text>`;
    }).join("");
    return `<div class="hex-box">
      <svg class="hex-svg" viewBox="0 0 304 264" role="img" aria-label="1v1 对位六角对比图">
        ${rings}${spokes}${polyA}${polyB}${labels}
      </svg>
      <div class="hex-legend">
        <span><i class="lg-blue"></i>${escapeHtml(labelA)}</span>
        <span><i class="lg-red"></i>${escapeHtml(labelB)}</span>
      </div>
    </div>`;
  }

  /**
   * Match Detail: 1v1 Role-vs-Role Overlay Comparison Panel
   */
  function renderMatchDuelPanel(match, game, activeRole = "mid") {
    if (!game?.lineups || !game.blue || !game.red) return "";
    const data = ensure(match.event_id || "worlds-2026");
    const gMap = data.gameRatings.get(game.id);
    if (!gMap) return "";

    const roleOrder = ["top", "jungle", "mid", "bot", "support"];
    const pA = game.lineups[game.blue]?.find(x => x.role === activeRole);
    const pB = game.lineups[game.red]?.find(x => x.role === activeRole);
    if (!pA || !pB) return "";
    const rA = gMap.get(pA.player.toLowerCase());
    const rB = gMap.get(pB.player.toLowerCase());
    if (!rA || !rB) return "";

    const makeAxes = r => [
      { label: "作战", score: r.dim100.combat },
      { label: "资源效率", score: r.dim100.efficiency },
      { label: "对位压制", score: r.dim100.matchup },
      { label: "功能参与", score: r.dim100.utility },
      { label: "战局影响", score: r.dim100.impact },
      { label: "英雄标准", score: Math.max(20, Math.min(98, Math.round(60 + r.heroStd * 110))) },
    ];

    const compareRows = [
      ["RIX 表现分", rA.rix.toFixed(2), rB.rix.toFixed(2), rA.rix, rB.rix],
      ["作战 Combat", `${rA.dim100.combat}`, `${rB.dim100.combat}`, rA.dim100.combat, rB.dim100.combat],
      ["资源效率", `${rA.dim100.efficiency}`, `${rB.dim100.efficiency}`, rA.dim100.efficiency, rB.dim100.efficiency],
      ["对位压制", `${rA.dim100.matchup}`, `${rB.dim100.matchup}`, rA.dim100.matchup, rB.dim100.matchup],
      ["功能参与", `${rA.dim100.utility}`, `${rB.dim100.utility}`, rA.dim100.utility, rB.dim100.utility],
      ["战局影响", `${rA.dim100.impact}`, `${rB.dim100.impact}`, rA.dim100.impact, rB.dim100.impact],
      ["英雄标准分", `${rA.heroStd >= 0 ? "+" : ""}${rA.heroStd.toFixed(2)}`, `${rB.heroStd >= 0 ? "+" : ""}${rB.heroStd.toFixed(2)}`, rA.heroStd, rB.heroStd],
    ];

    return `<section id="match-duel-panel" class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>第 ${game.number} 局同位置 1v1 六角对比 ${rixHelpBtn()}</h2>
        <div class="an-tabs">
          ${roleOrder.map(rl => `<button type="button" class="an-tab ${activeRole === rl ? "active" : ""}" data-duel-match="${escapeHtml(match.id)}" data-duel-game="${game.number}" data-duel-role="${rl}">${rolesCN[rl]}</button>`).join("")}
        </div>
      </div>
      <div class="duel-head-bar">
        <div class="dh-side blue">${heroIcon(pA.champion)}<div><strong>${escapeHtml(pA.player)}</strong><small>${escapeHtml(teams[game.blue].short)} · ${pA.kda.join("-")}</small></div><b class="dh-rix ${rixClass(rA.rix)}">${rA.rix.toFixed(2)}</b></div>
        <span class="dh-vs">${rolesCN[activeRole]} VS</span>
        <div class="dh-side red"><b class="dh-rix ${rixClass(rB.rix)}">${rB.rix.toFixed(2)}</b><div><strong>${escapeHtml(pB.player)}</strong><small>${escapeHtml(teams[game.red].short)} · ${pB.kda.join("-")}</small></div>${heroIcon(pB.champion)}</div>
      </div>
      <div class="an-split-2">
        <div class="an-col-hex">
          ${renderDualHexRadar(makeAxes(rA), makeAxes(rB), `${pA.player} (${teams[game.blue].short})`, `${pB.player} (${teams[game.red].short})`)}
        </div>
        <div class="an-col-form duel-bars-col">
          ${compareRows.map(([lbl, va, vb, na, nb]) => `<div class="duel-row">
            <b class="${na > nb ? "blue-txt" : "muted"}">${va}</b>
            <span class="duel-lbl">${lbl}</span>
            <b class="${nb > na ? "red-txt" : "muted"}">${vb}</b>
          </div>`).join("")}
        </div>
      </div>
    </section>`;
  }

  function renderHexRadar(axes, baselineLabel = "同位置基准") {
    const cx = 148, cy = 128, R = 82;
    const pt = (i, ratio) => {
      const ang = -Math.PI / 2 + (i * Math.PI) / 3;
      return [cx + R * ratio * Math.cos(ang), cy + R * ratio * Math.sin(ang)];
    };
    const poly = ratios => ratios.map((r, i) => pt(i, r).map(n => n.toFixed(1)).join(",")).join(" ");
    const rings = [0.25, 0.5, 0.75, 1].map(r => `<polygon class="hex-ring" points="${poly(Array(6).fill(r))}"/>`).join("");
    const spokes = Array.from({ length: 6 }, (_, i) => {
      const [x, y] = pt(i, 1);
      return `<line class="hex-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }).join("");
    const avgPoly = `<polygon class="hex-avg" points="${poly(axes.map(a => a.avg / 100))}"/>`;
    const valPoly = `<polygon class="hex-val" points="${poly(axes.map(a => a.score / 100))}"/>`;
    const dots = axes.map((a, i) => {
      const [x, y] = pt(i, a.score / 100);
      return `<circle class="hex-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2"><title>${escapeHtml(a.label)}: ${escapeHtml(a.sub)}</title></circle>`;
    }).join("");
    const labels = axes.map((a, i) => {
      const [x, y] = pt(i, 1.24);
      const anchor = i === 0 || i === 3 ? "middle" : i < 3 ? "start" : "end";
      const dy = i === 0 ? -4 : i === 3 ? 11 : 2;
      const dx = i === 1 || i === 2 ? -2 : i === 4 || i === 5 ? 2 : 0;
      return `<g class="hex-lbl" transform="translate(${(x + dx).toFixed(1)},${(y + dy).toFixed(1)})" text-anchor="${anchor}">
        <text class="hex-axis-name" y="0">${escapeHtml(a.label)}</text>
        <text class="hex-axis-val" y="13">${escapeHtml(a.sub)}</text>
      </g>`;
    }).join("");
    return `<div class="hex-box">
      <svg class="hex-svg" viewBox="0 0 296 268" role="img" aria-label="六维能力图">
        ${rings}${spokes}${avgPoly}${valPoly}${dots}${labels}
      </svg>
      <div class="hex-legend">
        <span><i class="lg-val"></i>当前表现</span>
        <span><i class="lg-avg"></i>${escapeHtml(baselineLabel)}</span>
      </div>
    </div>`;
  }

  function renderFormSparkline(log) {
    if (!log.length) return "";
    const recent = log.slice(-10);
    const w = 310, h = 58, padX = 14, padY = 10;
    const minR = 0.55, maxR = 1.60;
    const stepX = recent.length > 1 ? (w - padX * 2) / (recent.length - 1) : 0;
    const yOf = val => h - padY - ((Math.max(minR, Math.min(maxR, val)) - minR) / (maxR - minR)) * (h - padY * 2);
    const pts = recent.map((g, i) => ({ x: recent.length > 1 ? padX + i * stepX : w / 2, y: yOf(g.rix), g }));
    const line = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const baseY = yOf(1.0);
    const area = `${pts[0].x.toFixed(1)},${h - padY} ${line} ${pts.at(-1).x.toFixed(1)},${h - padY}`;
    return `<svg class="form-spark" viewBox="0 0 ${w} ${h}" aria-label="近期单局 RIX 走势">
      <line class="spark-mid" x1="${padX}" y1="${baseY.toFixed(1)}" x2="${w - padX}" y2="${baseY.toFixed(1)}"/>
      <polygon class="spark-area" points="${area}"/>
      <polyline class="spark-line" points="${line}"/>
      ${pts.map(p => `<circle class="spark-dot ${p.g.won ? "win" : "loss"}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4"><title>vs ${escapeHtml(teams[p.g.opp]?.short || p.g.opp)} · ${escapeHtml(catalog.champions[p.g.champion]?.name || p.g.champion)} · ${p.g.k}-${p.g.d}-${p.g.a} · RIX ${p.g.rix.toFixed(2)}</title></circle>`).join("")}
    </svg>`;
  }

  function renderPlayerSection(playerId, champScope = "all", eventId = "") {
    const pEvents = getPlayerEvents(playerId);
    const activeEventId = (eventId && pEvents.some(e => e.id === eventId)) ? eventId : (pEvents[0]?.id || "worlds-2026");
    const activeEventName = events?.[activeEventId]?.short || events?.[activeEventId]?.name || "2026 世界赛";
    const data = ensure(activeEventId);
    const p = data.players.get(String(playerId));
    if (!p || !p.games) return "";

    const recent10 = p.gameLog.slice(-10);
    const rWins = recent10.filter(g => g.won).length;
    const rRix = recent10.reduce((s, g) => s + g.rix, 0) / Math.max(1, recent10.length);
    const rixDiff = rRix - p.rixRaw;

    const recentChampMap = new Map();
    for (const g of recent10) {
      const c = recentChampMap.get(g.champion) || { id: g.champion, games: 0, wins: 0, k: 0, d: 0, a: 0, rixSum: 0 };
      c.games++; if (g.won) c.wins++; c.k += g.k; c.d += g.d; c.a += g.a; c.rixSum += g.rix;
      recentChampMap.set(g.champion, c);
    }
    const topRecentChamps = [...recentChampMap.values()].sort((a, b) => b.games - a.games || b.rixSum / b.games - a.rixSum / a.games).slice(0, 3);

    const formTiles = recent10.map(g => {
      const cname = catalog.champions[g.champion]?.name || g.champion;
      const oppShort = teams[g.opp]?.short || g.opp;
      return `<a class="form-tile ${g.won ? "win" : "loss"}" href="/matches/${encodeURIComponent(g.matchId)}?game=${g.gameNum}" title="vs ${escapeHtml(oppShort)} · ${escapeHtml(cname)} · ${g.k}-${g.d}-${g.a} · RIX ${g.rix.toFixed(2)}">${g.won ? "胜" : "负"}</a>`;
    }).join("");

    const kpiHtml = `<div class="an-kpi-strip">
      <div><small>RIX 表现分 ${rixHelpBtn()}</small><strong class="${rixClass(p.rix)}">${p.rix.toFixed(2)}</strong></div>
      <div><small>英雄标准分 (独立)</small><strong class="${p.heroStd >= 0.04 ? "pos" : p.heroStd <= -0.04 ? "neg" : ""}">${p.heroStd >= 0 ? "+" : ""}${p.heroStd.toFixed(2)}</strong></div>
      <div><small>${escapeHtml(activeEventName)} 出场 / 胜率</small><strong>${p.games} 局 · <em class="${p.winRate >= 50 ? "pos" : "neg"}">${p.winRate.toFixed(0)}%</em></strong></div>
      <div><small>场均 KDA</small><strong>${p.kdaVal.toFixed(2)}</strong></div>
      <div><small>分均伤害 / 经济效率</small><strong>${Math.round(p.dpm)} · ${p.resEff.toFixed(2)}</strong></div>
      <div><small>参团率</small><strong>${p.kpAvg.toFixed(1)}%</strong></div>
    </div>`;

    const eventPicker = pEvents.length > 1
      ? `<select class="an-ev-sel" data-player-event-sel="${escapeHtml(playerId)}" aria-label="切换赛事数据">${pEvents.map(ev => `<option value="${escapeHtml(ev.id)}" ${ev.id === activeEventId ? "selected" : ""}>${escapeHtml(ev.name)} (${ev.games}局)</option>`).join("")}</select>`
      : `<span class="muted small">RIX v1.3 · GPR 修正</span>`;

    // Cross-event RIX trend strip when player competed in >= 2 major tournaments (e.g. MSI 2026 + Worlds 2026)
    const crossEventHtml = pEvents.length >= 2 ? (() => {
      const chrono = [...pEvents].reverse(); // oldest -> newest (e.g. MSI 2026 -> Worlds 2026)
      const items = chrono.map((ev, idx) => {
        const dEv = ensure(ev.id);
        const pe = dEv.players.get(String(playerId));
        if (!pe) return "";
        const prev = idx > 0 ? ensure(chrono[idx - 1].id).players.get(String(playerId)) : null;
        const delta = prev ? pe.rix - prev.rix : null;
        const deltaHtml = delta != null ? `<em class="ce-delta ${delta >= 0 ? "pos" : "neg"}">${delta >= 0 ? "↑+" : "↓"}${delta.toFixed(2)}</em>` : "";
        return `<button type="button" class="ce-pill ${ev.id === activeEventId ? "active" : ""}" data-player-event-jump="${escapeHtml(playerId)}" data-ev-target="${escapeHtml(ev.id)}">
          <span class="ce-ev">${escapeHtml(ev.name)}</span>
          <strong class="${rixClass(pe.rix)}">RIX ${pe.rix.toFixed(2)}</strong>
          <small>${pe.games}局 · 胜率 ${pe.winRate.toFixed(0)}% ${deltaHtml}</small>
        </button>`;
      }).filter(Boolean).join('<span class="ce-arrow" aria-hidden="true">→</span>');
      return items ? `<div class="cross-ev-strip"><span class="ce-title">跨赛事走势</span><div class="ce-track">${items}</div></div>` : "";
    })() : "";

    const radarAndForm = `<div id="player-analytics-root" class="an-event-stack"><section class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>${escapeHtml(activeEventName)} 5+1 能力画像与近期发挥</h2>
        <div class="an-head-actions">
          ${eventPicker}
          <a class="an-act-btn" href="/compare?a=${encodeURIComponent(playerId)}&event=${encodeURIComponent(activeEventId)}">1v1 对比</a>
          <button type="button" class="an-act-btn primary" data-share-card="player" data-sc-pid="${escapeHtml(playerId)}" data-sc-event="${escapeHtml(activeEventId)}">生成战报图</button>
        </div>
      </div>
      ${crossEventHtml}
      ${kpiHtml}
      <div class="an-split-2">
        <div class="an-col-hex">
          ${renderHexRadar(p.radar, `${activeEventName}${rolesCN[p.role] || ""}基准 (60)`)}
        </div>
        <div class="an-col-form">
          <div class="an-subhead"><strong>近期发挥（近 ${recent10.length} 局）</strong><span class="muted">${rWins}胜 ${recent10.length - rWins}负</span></div>
          <div class="form-tiles">${formTiles}</div>
          <div class="form-spark-wrap">
            <div class="spark-caption"><span>单局 RIX 走势（虚线 = 1.00）</span><span>近 ${recent10.length} 局均分 <b>${rRix.toFixed(2)}</b> <em class="${rixDiff >= 0 ? "pos" : "neg"}">${rixDiff >= 0 ? "↑" : "↓"}</em></span></div>
            ${renderFormSparkline(recent10)}
          </div>
          <div class="an-subhead" style="margin-top:8px;"><strong>近期常用英雄</strong><span class="muted">近 ${recent10.length} 局</span></div>
          <div class="recent-champ-list">
            ${topRecentChamps.map(c => {
              const wr = (c.wins * 100) / c.games;
              const avgRix = c.rixSum / c.games;
              return `<div class="rc-row">
                <a class="rc-hero hero-link" href="/champions/${encodeURIComponent(c.id)}">${heroIcon(c.id)}<span>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</span></a>
                <span class="rc-g">${c.games} 局</span>
                <b class="rc-wr ${wr >= 50 ? "pos" : "neg"}">${wr.toFixed(0)}%</b>
                <span class="rc-kda">RIX <b class="${rixClass(avgRix)}">${avgRix.toFixed(2)}</b></span>
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>
    </section>${renderPlayerChampMatrix(playerId, champScope, "games", "desc", activeEventId)}</div>`;

    return radarAndForm;
  }

  function renderPlayerChampMatrix(playerId, scope = "all", sortCol = "games", sortDir = "desc", eventId = "worlds-2026") {
    const data = ensure(eventId);
    const p = data.players.get(String(playerId));
    if (!p) return "";

    let list;
    if (scope === "recent") {
      const m = new Map();
      for (const g of p.gameLog.slice(-8)) {
        const pc = m.get(g.champion) || { id: g.champion, games: 0, wins: 0, k: 0, d: 0, a: 0, mins: 0, cs: 0, dmg: 0, gold: 0, rixSum: 0, extGames: 0, lastMatchId: g.matchId, lastGameNum: g.gameNum };
        pc.games++; if (g.won) pc.wins++;
        pc.k += g.k; pc.d += g.d; pc.a += g.a; pc.mins += g.mins; pc.rixSum += g.rix;
        pc.lastMatchId = g.matchId; pc.lastGameNum = g.gameNum;
        if (g.cs != null) { pc.extGames++; pc.cs += g.cs; pc.dmg += g.dmg || 0; pc.gold += g.gold || 0; }
        m.set(g.champion, pc);
      }
      list = [...m.values()];
    } else {
      list = [...p.champs.values()];
    }
    const enriched = list.map(c => ({
      ...c,
      wr: (c.wins * 100) / c.games,
      kda: (c.k + c.a) / Math.max(1, c.d),
      csm: c.extGames ? c.cs / c.mins : 0,
      dpm: c.extGames ? c.dmg / c.mins : 0,
      rix: c.rixSum / c.games,
    }));
    const dir = sortDir === "asc" ? 1 : -1;
    enriched.sort((a, b) => (a[sortCol] - b[sortCol]) * dir || b.games - a.games);
    const maxG = Math.max(1, Math.max(...enriched.map(x => x.games)));

    const thSort = (col, label, cls = "") => {
      const active = sortCol === col;
      const nextDir = active && sortDir === "desc" ? "asc" : "desc";
      const arrow = active ? (sortDir === "desc" ? " ▾" : " ▴") : " ⇅";
      return `<th class="sortable ${active ? "sorted" : ""} ${cls}" data-pcm-pid="${escapeHtml(playerId)}" data-pcm-event="${escapeHtml(eventId)}" data-pcm-scope="${scope}" data-pcm-sort="${col}" data-pcm-dir="${nextDir}">${label}<span class="sort-arrow">${arrow}</span></th>`;
    };

    return `<section id="player-champ-matrix" class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>英雄池矩阵 · ${enriched.length} 英雄</h2>
        <div class="an-tabs">
          <button type="button" class="an-tab ${scope === "all" ? "active" : ""}" data-pcm-pid="${escapeHtml(playerId)}" data-pcm-event="${escapeHtml(eventId)}" data-pcm-scope="all" data-pcm-sort="${sortCol}" data-pcm-dir="${sortDir}">本赛事全部（${p.games}局）</button>
          <button type="button" class="an-tab ${scope === "recent" ? "active" : ""}" data-pcm-pid="${escapeHtml(playerId)}" data-pcm-event="${escapeHtml(eventId)}" data-pcm-scope="recent" data-pcm-sort="${sortCol}" data-pcm-dir="${sortDir}">近期英雄（近8局）</button>
        </div>
      </div>
      <div class="an-table-wrap">
        <table class="an-matrix-table">
          <thead>
            <tr>
              <th class="col-hero">英雄</th>
              ${thSort("games", "出场分布", "col-bar")}
              <th>胜 / 负</th>
              ${thSort("wr", "胜率")}
              ${thSort("rix", "RIX")}
              ${thSort("kda", "场均 K-D-A")}
              ${thSort("dpm", "分均伤害")}
              <th>最近对局</th>
            </tr>
          </thead>
          <tbody>
            ${enriched.map(c => {
              const pct = Math.round((c.games * 100) / maxG);
              return `<tr>
                <td class="col-hero"><a class="hero-cell hero-link" href="/champions/${encodeURIComponent(c.id)}">${heroIcon(c.id)}<strong>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</strong></a></td>
                <td class="col-bar"><div class="bar-track"><i class="bar-fill" style="width:${pct}%"></i><span>${c.games} 局</span></div></td>
                <td class="num">${c.wins} - ${c.games - c.wins}</td>
                <td class="num"><b class="${c.wr >= 50 ? "pos" : "neg"}">${c.wr.toFixed(0)}%</b></td>
                <td class="num"><b class="${rixClass(c.rix)}">${c.rix.toFixed(2)}</b></td>
                <td class="num">${(c.k / c.games).toFixed(1)}-${(c.d / c.games).toFixed(1)}-${(c.a / c.games).toFixed(1)}</td>
                <td class="num">${c.extGames ? Math.round(c.dpm) : "—"}</td>
                <td class="num"><a class="mini-go" href="/matches/${encodeURIComponent(c.lastMatchId)}?game=${c.lastGameNum}">查看 →</a></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  function renderTeamSection(teamId, eventId = "") {
    const avail = getAvailableEvents().filter(ev => {
      const d = ensure(ev.id);
      const td = d.teams.get(teamId);
      return td && td.games > 0;
    });
    if (!avail.length) return "";
    const activeEventId = (eventId && avail.some(e => e.id === eventId)) ? eventId : avail[0].id;
    const evName = events?.[activeEventId]?.short || events?.[activeEventId]?.name || activeEventId;
    const data = ensure(activeEventId);
    const t = data.teams.get(teamId);
    if (!t || !t.games) return "";

    const roleOrder = ["top", "jungle", "mid", "bot", "support"];
    const pDetails = catalog?.player_details || {};
    const rosterList = [...t.playerTotals.values()]
      .sort((a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role) || b.games - a.games);
    const starters = roleOrder.map(r => rosterList.find(x => x.role === r)).filter(Boolean);

    const starterCards = starters.map(pl => {
      const photo = playerPhoto(pl.pid);
      const topChamp = Object.entries(pl.champs).sort((a, b) => b[1] - a[1])[0]?.[0];
      const pStats = data.players.get(pl.pid);
      const href = String(pl.pid).startsWith("name:") ? "" : ` href="/players/${encodeURIComponent(pl.pid)}"`;
      const tag = href ? "a" : "div";
      return `<${tag}${href} class="team-starter-card" title="${escapeHtml(`${rolesCN[pl.role]} · ${pl.name}`)}">
        <span class="ts-role">${rolesCN[pl.role]}${pStats ? ` · RIX ${pStats.rix.toFixed(2)}` : ""}</span>
        <img class="ts-photo" src="${escapeHtml(photo)}" alt="${escapeHtml(pl.name)}" loading="lazy" data-fallback="/rftv-preview/assets/player-placeholder.svg">
        <div class="ts-bot">
          <strong>${escapeHtml(pl.name)}</strong>
          ${topChamp ? `<span class="ts-champ">${heroIcon(topChamp)}<em>${escapeHtml(catalog.champions[topChamp]?.name || topChamp)}</em></span>` : ""}
        </div>
      </${tag}>`;
    }).join("");

    const shareRows = starters.map(pl => {
      const dmgPct = pl.teamDmg ? (pl.dmg * 100) / pl.teamDmg : 0;
      const goldPct = pl.teamGold ? (pl.gold * 100) / pl.teamGold : 0;
      return `<div class="share-row">
        <div class="share-who"><span class="share-role">${rolesCN[pl.role]}</span><strong>${escapeHtml(pl.name)}</strong></div>
        <div class="share-bars">
          <div class="sb-line"><span class="sb-lbl">伤害</span><div class="sb-track"><i class="sb-dmg" style="width:${Math.min(100, dmgPct * 2.5).toFixed(1)}%"></i></div><b>${dmgPct.toFixed(1)}%</b></div>
          <div class="sb-line"><span class="sb-lbl">经济</span><div class="sb-track"><i class="sb-gold" style="width:${Math.min(100, goldPct * 2.5).toFixed(1)}%"></i></div><b>${goldPct.toFixed(1)}%</b></div>
        </div>
      </div>`;
    }).join("");

    const topTeamChamps = [...t.champTotals.values()].sort((a, b) => b.games - a.games || b.wins - a.wins).slice(0, 8);
    const blueWr = t.blueGames ? (t.blueWins * 100) / t.blueGames : 0;
    const redWr = t.redGames ? (t.redWins * 100) / t.redGames : 0;
    const wr = (t.wins * 100) / t.games;

    const teamEvPicker = avail.length > 1
      ? `<select class="an-ev-sel" data-team-event-sel="${escapeHtml(teamId)}" aria-label="切换赛事数据">${avail.map(ev => `<option value="${escapeHtml(ev.id)}" ${ev.id === activeEventId ? "selected" : ""}>${escapeHtml(ev.name)}</option>`).join("")}</select>`
      : `<span class="muted small">顶部标注 RIX 表现分 · 点击看个人画像</span>`;

    return `<div id="team-analytics-root" class="an-event-stack"><section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>${escapeHtml(evName)} 首发阵容</h2><div class="an-head-actions">${teamEvPicker}</div></div>
      <div class="team-starters-grid">${starterCards}</div>
    </section>
    <section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>战队六维风格与资源分配</h2><span class="muted small">${escapeHtml(evName)} ${t.games} 局真实统计</span></div>
      <div class="an-kpi-strip">
        <div><small>${escapeHtml(evName)} 战绩</small><strong class="${wr >= 50 ? "pos" : "neg"}">${t.wins}胜 ${t.games - t.wins}负 (${wr.toFixed(1)}%)</strong></div>
        <div><small>蓝方胜率</small><strong>${t.blueGames ? `${blueWr.toFixed(0)}% (${t.blueWins}/${t.blueGames})` : "—"}</strong></div>
        <div><small>红方胜率</small><strong>${t.redGames ? `${redWr.toFixed(0)}% (${t.redWins}/${t.redGames})` : "—"}</strong></div>
        <div><small>场均时长</small><strong>${Math.floor(t.avgMins)}:${String(Math.round((t.avgMins % 1) * 60)).padStart(2, "0")}</strong></div>
        <div><small>场均击杀</small><strong>${t.killsPg.toFixed(1)}</strong></div>
        <div><small>场均推塔</small><strong>${t.towersPg.toFixed(1)}</strong></div>
      </div>
      <div class="an-split-2">
        <div class="an-col-hex">
          ${renderHexRadar(t.radar, `${evName} ${data.teams.size} 队均值`)}
        </div>
        <div class="an-col-form">
          <div class="an-subhead"><strong>队内资源分配（伤害占比 vs 经济占比）</strong><span class="muted">识别核心输出位</span></div>
          <div class="share-list">${shareRows}</div>
          <div class="an-subhead" style="margin-top:10px;"><strong>战队招牌英雄（前 8）</strong></div>
          <div class="team-champ-pills">
            ${topTeamChamps.map(c => {
              const cwr = (c.wins * 100) / c.games;
              return `<a class="tc-pill" href="/champions/${encodeURIComponent(c.id)}">${heroIcon(c.id)}<b>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</b><small>${c.games}局 · <em class="${cwr >= 50 ? "pos" : "neg"}">${cwr.toFixed(0)}%</em></small></a>`;
            }).join("")}
          </div>
        </div>
      </div>
    </section></div>`;
  }

  function renderWorldsEventStats(roleFilter = "all", sortCol = "bpRate", sortDir = "desc", leaderMetric = "rix", eventId = "worlds-2026") {
    const data = ensure(eventId);
    if (!data.totalGames) return panel("赛事数据", emptyState("暂无小局数据"));
    const evName = events?.[eventId]?.short || events?.[eventId]?.name || "2026 世界赛";

    const macro = `<section class="panel an-panel" data-ev-root-id="${escapeHtml(eventId)}">
      <div class="panel-heading"><h2><span class="section-mark"></span>${escapeHtml(evName)} 版本生态大盘</h2><div class="an-head-actions"><span class="muted small">覆盖全部 ${data.totalGames} 局真实计分板与 BP</span><a class="an-act-btn" href="/compare?event=${encodeURIComponent(eventId)}">1v1 选手对比 →</a></div></div>
      <div class="an-kpi-strip">
        <div><small>总对局数</small><strong>${data.totalGames} 局</strong></div>
        <div><small>蓝方 / 红方胜率</small><strong><em class="blue-txt">${data.blueWinRate.toFixed(1)}%</em> / <em class="red-txt">${(100 - data.blueWinRate).toFixed(1)}%</em></strong></div>
        <div><small>平均时长</small><strong>${data.avgDuration}</strong></div>
        <div><small>场均总击杀</small><strong>${data.avgKills}</strong></div>
        <div><small>登场英雄数</small><strong>${data.distinctChamps} 位</strong></div>
        <div><small>最长 / 最短对局</small><strong>${data.longestGame?.duration || "—"} / ${data.shortestGame?.duration || "—"}</strong></div>
      </div>
    </section>`;

    let champList;
    if (roleFilter === "all") {
      champList = [...data.champs.values()].map(c => ({
        ...c,
        bpRate: ((c.pick + c.ban) * 100) / data.totalGames,
        winRate: c.pick ? (c.wins * 100) / c.pick : -1,
        blueWr: c.bluePicks ? (c.blueWins * 100) / c.bluePicks : -1,
        redWr: c.redPicks ? (c.redWins * 100) / c.redPicks : -1,
        kda: c.pick ? (c.k + c.a) / Math.max(1, c.d) : -1,
      }));
    } else {
      const rMap = data.roleChamps.get(roleFilter) || new Map();
      champList = [...rMap.values()].map(c => {
        const g = data.champs.get(c.id) || { ban: 0, bluePicks: 0, blueWins: 0, redPicks: 0, redWins: 0 };
        return {
          ...c, ban: g.ban,
          bluePicks: g.bluePicks, blueWins: g.blueWins, redPicks: g.redPicks, redWins: g.redWins,
          bpRate: (c.pick * 100) / data.totalGames,
          winRate: c.pick ? (c.wins * 100) / c.pick : -1,
          blueWr: g.bluePicks ? (g.blueWins * 100) / g.bluePicks : -1,
          redWr: g.redPicks ? (g.redWins * 100) / g.redPicks : -1,
          kda: c.pick ? (c.k + c.a) / Math.max(1, c.d) : -1,
        };
      });
    }

    const dir = sortDir === "asc" ? 1 : -1;
    champList.sort((a, b) => {
      if (["winRate", "blueWr", "redWr", "kda"].includes(sortCol)) {
        const aOk = a[sortCol] >= 0 ? 1 : 0, bOk = b[sortCol] >= 0 ? 1 : 0;
        if (aOk !== bOk) return bOk - aOk;
      }
      return (a[sortCol] - b[sortCol]) * dir || b.pick - a.pick;
    });
    const topChamps = champList.slice(0, 24);

    const roleTabs = [["all", "全部"], ["top", "上单"], ["jungle", "打野"], ["mid", "中单"], ["bot", "下路"], ["support", "辅助"]];
    const thSort = (col, label, cls = "") => {
      const active = sortCol === col;
      const nextDir = active && sortDir === "desc" ? "asc" : "desc";
      const arrow = active ? (sortDir === "desc" ? " ▾" : " ▴") : " ⇅";
      return `<th class="sortable ${active ? "sorted" : ""} ${cls}" data-ev-role="${roleFilter}" data-ev-sort="${col}" data-ev-dir="${nextDir}" data-ev-leader="${leaderMetric}" title="点击按${label}排序">${label}<span class="sort-arrow">${arrow}</span></th>`;
    };

    const champPanel = `<section id="worlds-champ-eco" class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>英雄生态分析（前 24 · 点击列头排序）</h2>
        <div class="an-tabs">${roleTabs.map(([k, lbl]) => `<button type="button" class="an-tab ${roleFilter === k ? "active" : ""}" data-ev-role="${k}" data-ev-sort="${sortCol}" data-ev-dir="${sortDir}" data-ev-leader="${leaderMetric}">${lbl}</button>`).join("")}</div>
      </div>
      <div class="an-table-wrap">
        <table class="an-matrix-table">
          <thead>
            <tr>
              <th class="col-hero">英雄</th>
              ${thSort("bpRate", roleFilter === "all" ? "BP 率" : "分路出场率", "col-bar")}
              ${thSort("pick", "选用")}
              ${thSort("ban", "禁用")}
              ${thSort("winRate", "总胜率")}
              ${thSort("blueWr", "蓝方胜率")}
              ${thSort("redWr", "红方胜率")}
              ${thSort("kda", "平均 KDA")}
            </tr>
          </thead>
          <tbody>
            ${topChamps.map(c => {
              const wrTxt = c.pick ? `<b class="${c.winRate >= 50 ? "pos" : "neg"}">${c.winRate.toFixed(1)}%</b>` : `<span class="muted">—</span>`;
              const bWr = c.bluePicks ? `${c.blueWr.toFixed(0)}% <small class="muted">(${c.bluePicks})</small>` : "—";
              const rWr = c.redPicks ? `${c.redWr.toFixed(0)}% <small class="muted">(${c.redPicks})</small>` : "—";
              return `<tr>
                <td class="col-hero"><a class="hero-cell hero-link" href="/champions/${encodeURIComponent(c.id)}?event=${encodeURIComponent(eventId)}">${heroIcon(c.id)}<strong>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</strong></a></td>
                <td class="col-bar"><div class="bar-track"><i class="bar-fill" style="width:${Math.min(100, c.bpRate).toFixed(1)}%"></i><span>${c.bpRate.toFixed(1)}%</span></div></td>
                <td class="num">${c.pick}</td>
                <td class="num muted">${c.ban}</td>
                <td class="num">${wrTxt}</td>
                <td class="num">${bWr}</td>
                <td class="num">${rWr}</td>
                <td class="num">${c.pick ? c.kda.toFixed(2) : "—"}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>`;

    const leaderDefs = [
      ["rix", "RIX 表现分", p => p.rix.toFixed(2), p => p.rix],
      ["combat", "作战", p => `${p.dims.combat} 分`, p => p.dims.combat],
      ["efficiency", "资源效率", p => `${p.dims.efficiency} 分`, p => p.dims.efficiency],
      ["matchup", "对位压制", p => `${p.dims.matchup} 分`, p => p.dims.matchup],
      ["utility", "功能参与", p => `${p.dims.utility} 分`, p => p.dims.utility],
      ["impact", "战局影响", p => `${p.dims.impact} 分`, p => p.dims.impact],
      ["dpm", "分均伤害", p => `${Math.round(p.dpm)} /m`, p => p.dpm],
    ];
    const activeDef = leaderDefs.find(d => d[0] === leaderMetric) || leaderDefs[0];
    const eligible = [...data.players.values()].filter(p => p.games >= 4 && p.extGames > 0);
    eligible.sort((a, b) => activeDef[3](b) - activeDef[3](a));
    const top15 = eligible.slice(0, 15);
    const maxVal = Math.max(0.01, activeDef[3](top15[0] || { rix: 1, dims: { combat: 1, efficiency: 1, matchup: 1, utility: 1, impact: 1 }, dpm: 1 }));

    const leaderPanel = `<section id="worlds-player-leaders" class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>世界赛选手 RIX 5+1 榜单（≥4 局） ${rixHelpBtn()}</h2>
        <div class="an-tabs">${leaderDefs.map(([k, lbl]) => `<button type="button" class="an-tab ${leaderMetric === k ? "active" : ""}" data-ev-role="${roleFilter}" data-ev-sort="${sortCol}" data-ev-dir="${sortDir}" data-ev-leader="${k}">${lbl}</button>`).join("")}</div>
      </div>
      <div class="an-table-wrap">
        <table class="an-matrix-table">
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th class="col-hero">选手</th>
              <th>战队</th>
              <th>位置</th>
              <th>出场 / 胜率</th>
              <th>英雄标准分</th>
              <th class="col-bar">${activeDef[1]}</th>
            </tr>
          </thead>
          <tbody>
            ${top15.map((p, idx) => {
              const pct = Math.round((activeDef[3](p) * 100) / maxVal);
              const href = String(p.pid).startsWith("name:") ? "" : `/players/${encodeURIComponent(p.pid)}`;
              const hCls = p.heroStd >= 0.04 ? "pos" : p.heroStd <= -0.04 ? "neg" : "muted";
              return `<tr>
                <td class="num"><b class="${idx < 3 ? "top-rank" : "muted"}">${idx + 1}</b></td>
                <td class="col-hero">${href ? `<a class="lb-player" href="${href}">${escapeHtml(p.name)}</a>` : `<strong>${escapeHtml(p.name)}</strong>`}</td>
                <td class="num">${teamLink(p.team)}</td>
                <td class="num muted">${rolesCN[p.role] || ""}</td>
                <td class="num">${p.games}局 · <b class="${p.winRate >= 50 ? "pos" : "neg"}">${p.winRate.toFixed(0)}%</b></td>
                <td class="num"><b class="${hCls}">${p.heroStd >= 0 ? "+" : ""}${p.heroStd.toFixed(2)}</b></td>
                <td class="col-bar"><div class="bar-track"><i class="bar-fill" style="width:${pct}%"></i><span><b>${activeDef[2](p)}</b></span></div></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>`;

    const byTeam = [...data.teams.values()].sort((a, b) => b.wins / b.games - a.wins / a.games || b.wins - a.wins);
    const teamPanel = `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>战队数据总览（点队名看六角图）</h2><span class="muted small">${byTeam.length} 支参赛队</span></div>
      <div class="an-table-wrap">
        <table class="an-matrix-table">
          <thead>
            <tr>
              <th class="col-hero">战队</th>
              <th>胜 / 负</th>
              <th>胜率</th>
              <th>场均击杀</th>
              <th>场均推塔</th>
              <th>场均小龙</th>
              <th>场均大龙</th>
              <th>场均时长</th>
            </tr>
          </thead>
          <tbody>
            ${byTeam.map(t => {
              const wr = (t.wins * 100) / t.games;
              return `<tr>
                <td class="col-hero">${teamLink(t.id)}</td>
                <td class="num">${t.wins} - ${t.games - t.wins}</td>
                <td class="num"><b class="${wr >= 50 ? "pos" : "neg"}">${wr.toFixed(1)}%</b></td>
                <td class="num">${t.killsPg.toFixed(1)}</td>
                <td class="num">${t.towersPg.toFixed(1)}</td>
                <td class="num">${t.dragonsPg.toFixed(1)}</td>
                <td class="num">${t.baronsPg.toFixed(2)}</td>
                <td class="num muted">${Math.floor(t.avgMins)}:${String(Math.round((t.avgMins % 1) * 60)).padStart(2, "0")}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>`;

    return `<div id="worlds-stats-root" class="an-event-stack">${macro}${champPanel}${leaderPanel}${teamPanel}</div>`;
  }

  function renderWorldsOverviewTeaser(eventId = "worlds-2026") {
    const data = ensure(eventId);
    if (!data.totalGames) return "";
    const top6 = [...data.champs.values()]
      .map(c => ({ ...c, bp: ((c.pick + c.ban) * 100) / data.totalGames, wr: c.pick ? (c.wins * 100) / c.pick : 0 }))
      .sort((a, b) => b.bp - a.bp)
      .slice(0, 6);
    return `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>版本英雄生态快览 · ${data.totalGames} 局</h2><a href="/events/${encodeURIComponent(eventId)}?tab=stats">查看完整生态与 RIX 榜单 →</a></div>
      <div class="eco-teaser-grid">
        ${top6.map(c => `<a class="eco-t-card" href="/champions/${encodeURIComponent(c.id)}?event=${encodeURIComponent(eventId)}">
          ${heroIcon(c.id)}
          <div class="eco-t-info">
            <strong>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</strong>
            <small>BP <b>${c.bp.toFixed(0)}%</b> · ${c.pick}选 ${c.ban}禁 · 胜率 <em class="${c.wr >= 50 ? "pos" : "neg"}">${c.pick ? c.wr.toFixed(0) + "%" : "—"}</em></small>
          </div>
        </a>`).join("")}
      </div>
    </section>`;
  }

  /**
   * Homepage Left Rail: Real Worlds 2026 RIX Top 5 Mini Leaderboard
   */
  function renderHomeRixWidget() {
    const data = ensure("worlds-2026");
    const top5 = [...data.players.values()]
      .filter(p => p.games >= 4 && p.extGames > 0)
      .sort((a, b) => b.rix - a.rix)
      .slice(0, 5);
    if (!top5.length) return "";
    return `<div class="rank-list rix-home-list">${top5.map((p, idx) => {
      const href = String(p.pid).startsWith("name:") ? "/events/worlds-2026?tab=stats" : `/players/${encodeURIComponent(p.pid)}`;
      return `<a href="${href}" class="rank-line">
        <b>${idx + 1}</b>${emblem(p.team)}<strong>${escapeHtml(p.name)}</strong><span>${rolesCN[p.role] || ""}</span><em class="${rixClass(p.rix)}">${p.rix.toFixed(2)}</em>
      </a>`;
    }).join("")}</div>
    <div class="module-end rix-home-foot"><a href="/events/worlds-2026?tab=stats">查看 95 名选手完整 RIX 榜 →</a>${rixHelpBtn()}</div>`;
  }

  /**
   * Global Instant Search Dropdown (Teams + Worlds Players w/ RIX + Champions)
   */
  function initGlobalSearch() {
    const form = document.querySelector(".quick-search");
    const input = form?.querySelector('input[name="q"]');
    if (!form || !input || form.dataset.instantBound) return;
    form.dataset.instantBound = "1";

    const drop = document.createElement("div");
    drop.className = "search-drop";
    drop.hidden = true;
    form.appendChild(drop);

    let activeIdx = -1;
    const hide = () => { drop.hidden = true; activeIdx = -1; };

    const update = () => {
      if (!catalog) return hide();
      const rawQ = input.value.trim();
      const q = rawQ.toLowerCase();
      if (!q) return hide();
      const tokens = q.split(/\s+/).filter(Boolean);
      const availEvs = getAvailableEvents();
      const allDatas = availEvs.map(ev => ({ ev, data: ensure(ev.id) }));
      const primaryData = allDatas[0]?.data || ensure("worlds-2026");

      // 1. Match series search (supports multi-word e.g. "BLG GEN", "HLE BLG", "决赛", "MSI")
      const matchedSeries = (catalog.matches || [])
        .filter(m => !m.demo && m.teams?.length === 2)
        .filter(m => {
          const t0 = teams[m.teams[0]], t1 = teams[m.teams[1]];
          const ev = events[m.event_id];
          const hay = [
            t0?.short, t0?.name, m.teams[0],
            t1?.short, t1?.name, m.teams[1],
            m.round, ev?.short, ev?.name, m.event_id,
          ].filter(Boolean).join(" ").toLowerCase();
          return tokens.every(tok => hay.includes(tok));
        })
        .sort((a, b) => Date.parse(b.start || 0) - Date.parse(a.start || 0))
        .slice(0, 4);

      // 2. Teams
      const matchedTeams = Object.values(teams || {})
        .filter(t => !t.demo && (t.short.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.id.includes(q)))
        .slice(0, 3);

      // 3. Players merged across Worlds 2026 + MSI 2026 (dedup by pid, prefer primary event)
      const pMap = new Map();
      for (const { ev, data } of allDatas) {
        for (const p of data.players.values()) {
          if (!pMap.has(p.pid)) pMap.set(p.pid, { ...p, evShort: ev.name });
        }
      }
      const matchedPlayers = [...pMap.values()]
        .filter(p => p.name.toLowerCase().includes(q) || (teams[p.team]?.short || "").toLowerCase().includes(q))
        .sort((a, b) => (a.name.toLowerCase().startsWith(q) ? -1 : 1) - (b.name.toLowerCase().startsWith(q) ? -1 : 1) || b.rix - a.rix)
        .slice(0, 5);

      // 4. Champions -> direct link to /champions/:id with combined BP%
      const totalAllGames = allDatas.reduce((s, x) => s + x.data.totalGames, 0);
      const matchedChamps = Object.entries(catalog.champions || {})
        .filter(([id, c]) => id.toLowerCase().includes(q) || (c.name || "").toLowerCase().includes(q))
        .slice(0, 4);

      let html = "";
      if (matchedSeries.length && (tokens.length >= 2 || /决赛|半决赛|八强|入围|瑞士|msi|世界赛|老头杯/i.test(q) || (!matchedPlayers.length && !matchedChamps.length))) {
        html += `<div class="sd-group">比赛对阵</div>` + matchedSeries.map(m => {
          const [a, b] = m.teams;
          const sc = m.score ? `${m.score[0]} : ${m.score[1]}` : "未开赛";
          const evShort = events[m.event_id]?.short || m.event_id;
          return `<a class="sd-item" href="/matches/${encodeURIComponent(m.id)}">${emblem(a)}<span class="sd-main"><b>${escapeHtml(teams[a]?.short || a)} vs ${escapeHtml(teams[b]?.short || b)} · ${sc}</b><small>${escapeHtml(evShort)} · ${escapeHtml(m.round || "")}</small></span><span class="sd-meta">战报 →</span></a>`;
        }).join("");
      }
      if (matchedTeams.length) {
        html += `<div class="sd-group">战队</div>` + matchedTeams.map(t =>
          `<a class="sd-item" href="/teams/${encodeURIComponent(t.id)}">${emblem(t.id)}<span class="sd-main"><b>${escapeHtml(t.short)}</b><small>${escapeHtml(t.name)}</small></span><span class="sd-meta">战队</span></a>`
        ).join("");
      }
      if (matchedPlayers.length) {
        html += `<div class="sd-group">选手（大赛 RIX 档案）</div>` + matchedPlayers.map(p => {
          const href = String(p.pid).startsWith("name:") ? `/players?q=${encodeURIComponent(p.name)}` : `/players/${encodeURIComponent(p.pid)}`;
          const ph = playerPhoto(p.pid);
          const thumb = `<img class="sd-thumb" src="${escapeHtml(ph)}" alt="" data-fallback="/rftv-preview/assets/player-placeholder.svg">`;
          return `<a class="sd-item" href="${href}">${thumb}<span class="sd-main"><b>${escapeHtml(p.name)}</b><small>${escapeHtml(teams[p.team]?.short || "")} · ${rolesCN[p.role] || ""} · ${escapeHtml(p.evShort)}</small></span><span class="sd-rix ${rixClass(p.rix)}">RIX ${p.rix.toFixed(2)}</span></a>`;
        }).join("");
      }
      if (matchedChamps.length) {
        html += `<div class="sd-group">英雄档案</div>` + matchedChamps.map(([cid, c]) => {
          let picks = 0, bans = 0;
          for (const { data } of allDatas) {
            const st = data.champs.get(cid);
            if (st) { picks += st.pick; bans += st.ban; }
          }
          const bp = totalAllGames && (picks + bans) ? `BP ${(((picks + bans) * 100) / totalAllGames).toFixed(0)}%` : "英雄档案";
          return `<a class="sd-item" href="/champions/${encodeURIComponent(cid)}">${heroIcon(cid)}<span class="sd-main"><b>${escapeHtml(c.name)}</b><small>${escapeHtml(cid)}</small></span><span class="sd-meta">${bp}</span></a>`;
        }).join("");
      }
      if (matchedSeries.length && !html.includes("比赛对阵")) {
        html += `<div class="sd-group">相关对阵</div>` + matchedSeries.slice(0, 2).map(m => {
          const [a, b] = m.teams;
          const sc = m.score ? `${m.score[0]} : ${m.score[1]}` : "未开赛";
          return `<a class="sd-item" href="/matches/${encodeURIComponent(m.id)}">${emblem(a)}<span class="sd-main"><b>${escapeHtml(teams[a]?.short || a)} vs ${escapeHtml(teams[b]?.short || b)} · ${sc}</b><small>${escapeHtml(events[m.event_id]?.short || "")} · ${escapeHtml(m.round || "")}</small></span><span class="sd-meta">战报</span></a>`;
        }).join("");
      }
      if (!html) {
        html = `<a class="sd-item" href="/players?q=${encodeURIComponent(rawQ)}"><span class="sd-main"><b>搜索全部选手库 “${escapeHtml(rawQ)}”</b></span><span class="sd-meta">回车 →</span></a>`;
      }
      drop.innerHTML = html;
      drop.hidden = false;
      activeIdx = -1;
    };

    input.addEventListener("input", update);
    input.addEventListener("focus", update);
    input.addEventListener("keydown", e => {
      if (drop.hidden) return;
      const items = [...drop.querySelectorAll(".sd-item")];
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      } else if (e.key === "Enter" && activeIdx >= 0) {
        e.preventDefault();
        items[activeIdx].click();
        hide();
      } else if (e.key === "Escape") {
        hide();
      }
    });
    drop.addEventListener("click", () => hide());
    document.addEventListener("click", e => {
      if (!form.contains(e.target)) hide();
    });
  }

  /**
   * HLTV-style Tournament Honors Panel: 1 Gold MVP + 5 Silver EVPs
   */
  function renderEventHonorsPanel(eventId = "worlds-2026") {
    const data = ensure(eventId);
    const { mvp, evps } = data.honors || {};
    if (!mvp) return "";
    const pDetails = catalog?.player_details || {};
    const card = (p, kind, rankIdx = 0) => {
      const ph = playerPhoto(p.pid);
      const href = String(p.pid).startsWith("name:") ? `/events/${encodeURIComponent(eventId)}?tab=stats` : `/players/${encodeURIComponent(p.pid)}`;
      const isMvp = kind === "mvp";
      return `<a href="${href}" class="honor-card ${isMvp ? "is-mvp" : "is-evp"}">
        <span class="honor-medal ${isMvp ? "gold" : "silver"}">${isMvp ? "★ MVP" : `EVP #${rankIdx + 1}`}</span>
        <img class="honor-photo" src="${escapeHtml(ph)}" alt="${escapeHtml(p.name)}" loading="lazy" data-fallback="/rftv-preview/assets/player-placeholder.svg">
        <div class="honor-info">
          <strong>${escapeHtml(p.name)}</strong>
          <small>${escapeHtml(teams[p.team]?.short || p.team.toUpperCase())} · ${rolesCN[p.role] || ""}</small>
          <span class="honor-rix">RIX <b>${p.rix.toFixed(2)}</b>${p.koGames ? ` · 淘汰赛 ${p.koRix.toFixed(2)}` : ""}</span>
        </div>
      </a>`;
    };
    return `<section class="panel an-panel">
      <div class="panel-heading">
        <h2><span class="section-mark"></span>赛事荣誉榜 · RIX v1.3 MVP &amp; EVP ${rixHelpBtn()}</h2>
        <div class="an-head-actions">
          <span class="muted small">综合全赛与淘汰赛权重评定</span>
          <a class="an-act-btn" href="/compare?a=${encodeURIComponent(mvp.pid)}&b=${encodeURIComponent(evps[0]?.pid || "")}&event=${encodeURIComponent(eventId)}">1v1 对比</a>
        </div>
      </div>
      <div class="honors-grid">
        ${card(mvp, "mvp", 0)}
        ${evps.map((e, i) => card(e, "evp", i)).join("")}
      </div>
    </section>`;
  }

  /**
   * Free 1v1 Player Comparison Page (/compare?a=...&b=...&event=...)
   */
  function renderComparePage(pidA = "", pidB = "", eventId = "worlds-2026") {
    const avail = getAvailableEvents();
    const activeEventId = avail.some(e => e.id === eventId) ? eventId : (avail[0]?.id || "worlds-2026");
    const data = ensure(activeEventId);
    const list = [...data.players.values()]
      .filter(p => p.games >= 3 && p.extGames > 0)
      .sort((a, b) => b.rix - a.rix);
    if (list.length < 2) {
      document.title = "选手 1v1 对比 · 峡谷赛程";
      main.innerHTML = pageHeading("选手 1v1 对比", "暂无足够的赛事选手数据进行对比。", "COMPARE");
      return;
    }

    const findByIdOrName = (q, fallback) => {
      if (!q) return fallback;
      const ql = String(q).toLowerCase();
      return list.find(p => String(p.pid).toLowerCase() === ql || p.name.toLowerCase() === ql) || fallback;
    };
    const defaultA = list.find(p => p.name.toLowerCase() === "knight") || list[0];
    const defaultB = list.find(p => p.name.toLowerCase() === "chovy") || list.find(p => p.pid !== defaultA.pid) || list[1];
    const pA = findByIdOrName(pidA, defaultA);
    const pB = findByIdOrName(pidB, pA.pid === defaultB.pid ? list.find(p => p.pid !== pA.pid) || defaultB : defaultB);

    const phA = playerPhoto(pA.pid);
    const phB = playerPhoto(pB.pid);
    const evName = events?.[activeEventId]?.short || events?.[activeEventId]?.name || activeEventId;

    const opts = selPid => list.map(p => `<option value="${escapeHtml(p.pid)}" ${String(p.pid) === String(selPid) ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(teams[p.team]?.short || "")} · ${rolesCN[p.role] || ""} · RIX ${p.rix.toFixed(2)})</option>`).join("");

    const rows = [
      ["RIX v1.3 表现分", pA.rix.toFixed(2), pB.rix.toFixed(2), pA.rix, pB.rix],
      ["英雄标准分 (独立)", `${pA.heroStd >= 0 ? "+" : ""}${pA.heroStd.toFixed(2)}`, `${pB.heroStd >= 0 ? "+" : ""}${pB.heroStd.toFixed(2)}`, pA.heroStd, pB.heroStd],
      ["赛事胜率", `${pA.winRate.toFixed(1)}% (${pA.wins}/${pA.games})`, `${pB.winRate.toFixed(1)}% (${pB.wins}/${pB.games})`, pA.winRate, pB.winRate],
      ["场均 KDA", pA.kdaVal.toFixed(2), pB.kdaVal.toFixed(2), pA.kdaVal, pB.kdaVal],
      ["分均伤害 DPM", String(Math.round(pA.dpm)), String(Math.round(pB.dpm)), pA.dpm, pB.dpm],
      ["参团率 KP", `${pA.kpAvg.toFixed(1)}%`, `${pB.kpAvg.toFixed(1)}%`, pA.kpAvg, pB.kpAvg],
      ["资源效率", pA.resEff.toFixed(2), pB.resEff.toFixed(2), pA.resEff, pB.resEff],
      ["分均补刀 / 视野", `${pA.csm.toFixed(1)} · ${pA.vpm.toFixed(2)}`, `${pB.csm.toFixed(1)} · ${pB.vpm.toFixed(2)}`, pA.csm, pB.csm],
    ];

    const topChamps = p => [...p.champs.values()]
      .sort((a, b) => b.games - a.games || b.wins - a.wins)
      .slice(0, 4)
      .map(c => {
        const wr = (c.wins * 100) / c.games;
        const r = c.rixSum / c.games;
        return `<div class="rc-row">
          <div class="rc-hero">${heroIcon(c.id)}<span>${escapeHtml(catalog.champions[c.id]?.name || c.id)}</span></div>
          <span class="rc-g">${c.games} 局</span>
          <b class="rc-wr ${wr >= 50 ? "pos" : "neg"}">${wr.toFixed(0)}%</b>
          <span class="rc-kda">RIX <b class="${rixClass(r)}">${r.toFixed(2)}</b></span>
        </div>`;
      }).join("");

    document.title = `${pA.name} vs ${pB.name} · 1v1 对比 · 峡谷赛程`;
    main.innerHTML = `<div class="back-row"><a class="back-link" href="/events/${encodeURIComponent(activeEventId)}?tab=stats">返回赛事数据</a><span class="breadcrumbs">自由 1v1 选手对比 · ${escapeHtml(evName)}</span></div>
    <div id="compare-root" class="an-event-stack" data-cmp-event="${escapeHtml(activeEventId)}">
      <section class="panel an-panel">
        <div class="panel-heading">
          <h2><span class="section-mark"></span>自由 1v1 选手对比 ${rixHelpBtn()}</h2>
          <div class="an-head-actions">
            ${avail.length > 1 ? `<select class="an-ev-sel" data-cmp-ev>${avail.map(ev => `<option value="${escapeHtml(ev.id)}" ${ev.id === activeEventId ? "selected" : ""}>${escapeHtml(ev.name)} (${ev.games}局)</option>`).join("")}</select>` : ""}
            <button type="button" class="an-act-btn primary" data-share-card="compare" data-sc-a="${escapeHtml(pA.pid)}" data-sc-b="${escapeHtml(pB.pid)}" data-sc-event="${escapeHtml(activeEventId)}">生成对比战报图</button>
          </div>
        </div>
        <div class="cmp-picker-bar">
          <select class="lgc-sel" data-cmp-sel="a" aria-label="选择蓝方选手">${opts(pA.pid)}</select>
          <button type="button" class="an-act-btn" data-cmp-swap title="互换左右选手">⇄ 互换</button>
          <select class="lgc-sel" data-cmp-sel="b" aria-label="选择红方选手">${opts(pB.pid)}</select>
        </div>
        <div class="cmp-hero-strip">
          <a class="cmp-player blue" href="/players/${encodeURIComponent(pA.pid)}">
            <img class="cmp-photo" src="${escapeHtml(phA)}" alt="${escapeHtml(pA.name)}" data-fallback="/rftv-preview/assets/player-placeholder.svg">
            <div class="cmp-meta"><strong>${escapeHtml(pA.name)}</strong><small>${emblem(pA.team)} ${escapeHtml(teams[pA.team]?.short || "")} · ${rolesCN[pA.role] || ""} · ${pA.games}局</small></div>
            <div class="cmp-rix blue-txt"><span>RIX</span><b>${pA.rix.toFixed(2)}</b></div>
          </a>
          <div class="cmp-vs-badge">VS</div>
          <a class="cmp-player red" href="/players/${encodeURIComponent(pB.pid)}">
            <div class="cmp-rix red-txt"><span>RIX</span><b>${pB.rix.toFixed(2)}</b></div>
            <div class="cmp-meta"><strong>${escapeHtml(pB.name)}</strong><small>${escapeHtml(teams[pB.team]?.short || "")} · ${rolesCN[pB.role] || ""} · ${pB.games}局 ${emblem(pB.team)}</small></div>
            <img class="cmp-photo" src="${escapeHtml(phB)}" alt="${escapeHtml(pB.name)}" data-fallback="/rftv-preview/assets/player-placeholder.svg">
          </a>
        </div>
        <div class="an-split-2">
          <div class="an-col-hex">
            ${renderDualHexRadar(pA.radar, pB.radar, `${pA.name} (${teams[pA.team]?.short || ""})`, `${pB.name} (${teams[pB.team]?.short || ""})`)}
          </div>
          <div class="an-col-form duel-bars-col">
            ${rows.map(([lbl, va, vb, na, nb]) => `<div class="duel-row">
              <b class="${na > nb ? "blue-txt" : "muted"}">${va}</b>
              <span class="duel-lbl">${lbl}</span>
              <b class="${nb > na ? "red-txt" : "muted"}">${vb}</b>
            </div>`).join("")}
          </div>
        </div>
      </section>
      <section class="panel an-panel">
        <div class="panel-heading"><h2><span class="section-mark"></span>常用英雄池对比（前 4）</h2><span class="muted small">${escapeHtml(evName)} 真实统计</span></div>
        <div class="cmp-pools-grid">
          <div class="cmp-pool-col"><div class="an-subhead"><strong class="blue-txt">${escapeHtml(pA.name)} · 招牌英雄</strong><span class="muted">${pA.champs.size} 位</span></div><div class="recent-champ-list">${topChamps(pA)}</div></div>
          <div class="cmp-pool-col"><div class="an-subhead"><strong class="red-txt">${escapeHtml(pB.name)} · 招牌英雄</strong><span class="muted">${pB.champs.size} 位</span></div><div class="recent-champ-list">${topChamps(pB)}</div></div>
        </div>
      </section>
    </div>`;
  }

  /**
   * Compact 5-Role Lane Diff Strip inside Match Stats (Gold / Damage / RIX Diff per lane)
   */
  function renderLaneDiffPanel(match, activeGame = null) {
    if (!match || !match.teams || match.teams.length !== 2) return "";
    const games = activeGame ? [activeGame] : (match.games || []).filter(g => g.lineups && g.kills);
    if (!games.length) return "";
    const [tA, tB] = match.teams;
    const roleOrder = ["top", "jungle", "mid", "bot", "support"];
    const hGames = catalog?.harness_games || {};
    const fmtDiffK = v => {
      if (v == null || !Number.isFinite(v)) return "—";
      const abs = Math.abs(v);
      const txt = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : String(Math.round(abs));
      return v > 0 ? `+${txt}` : v < 0 ? `-${txt}` : "0";
    };

    const rows = roleOrder.map(role => {
      let nameA = "", nameB = "", champA = "", champB = "";
      let goldA = 0, goldB = 0, dmgA = 0, dmgB = 0, hasAdv = true;
      let rixSumA = 0, rixNA = 0, rixSumB = 0, rixNB = 0;

      for (const g of games) {
        const pA = (g.lineups?.[tA] || []).find(p => p.role === role);
        const pB = (g.lineups?.[tB] || []).find(p => p.role === role);
        if (!pA || !pB) continue;
        nameA = pA.player; nameB = pB.player;
        champA = pA.champion; champB = pB.champion;
        const adv = g.advanced || hGames[g.id];
        const extA = adv?.players?.find(x => x.player === pA.player);
        const extB = adv?.players?.find(x => x.player === pB.player);
        if (extA && extB && Number.isFinite(extA.gold) && Number.isFinite(extB.gold)) {
          goldA += extA.gold; goldB += extB.gold;
          dmgA += extA.damage || 0; dmgB += extB.damage || 0;
        } else {
          hasAdv = false;
        }
        const rtA = getGamePlayerRating(g.id, pA.player, match.event_id);
        const rtB = getGamePlayerRating(g.id, pB.player, match.event_id);
        if (rtA) { rixSumA += rtA.rix; rixNA++; }
        if (rtB) { rixSumB += rtB.rix; rixNB++; }
      }
      if (!nameA || !nameB) return "";
      const gDiff = hasAdv ? goldA - goldB : null;
      const dDiff = hasAdv ? dmgA - dmgB : null;
      const rDiff = (rixNA && rixNB) ? (rixSumA / rixNA) - (rixSumB / rixNB) : null;
      const winSide = v => v == null || Math.abs(v) < 0.005 ? "even" : v > 0 ? "left" : "right";
      const pill = (lbl, txt, side) => `<span class="ld-pill ${side}"><i>${lbl}</i><b>${txt}</b></span>`;
      const cLinkA = activeGame && champA ? `<a class="ld-cicon" href="/champions/${encodeURIComponent(champA)}" title="${escapeHtml(catalog.champions[champA]?.name || champA)}">${heroIcon(champA)}</a>` : "";
      const cLinkB = activeGame && champB ? `<a class="ld-cicon" href="/champions/${encodeURIComponent(champB)}" title="${escapeHtml(catalog.champions[champB]?.name || champB)}">${heroIcon(champB)}</a>` : "";

      return `<div class="ld-row">
        <div class="ld-side left">${cLinkA}<strong>${escapeHtml(nameA)}</strong></div>
        <div class="ld-center">
          <span class="ld-role">${rolesCN[role]}</span>
          <div class="ld-pills">
            ${pill("经济", fmtDiffK(gDiff), winSide(gDiff))}
            ${pill("伤害", fmtDiffK(dDiff), winSide(dDiff))}
            ${pill("RIX", rDiff != null ? `${rDiff > 0 ? "+" : ""}${rDiff.toFixed(2)}` : "—", winSide(rDiff))}
          </div>
        </div>
        <div class="ld-side right"><strong>${escapeHtml(nameB)}</strong>${cLinkB}</div>
      </div>`;
    }).filter(Boolean).join("");

    if (!rows) return "";
    return `<div class="lane-diff-wrap">
      <div class="ld-head">
        <strong>同位置对位差（Lane Diff）</strong>
        <span class="muted small">正值 = <em class="blue-txt">${escapeHtml(teams[tA]?.short || tA)}</em> 占优 · 负值 = <em class="red-txt">${escapeHtml(teams[tB]?.short || tB)}</em> 占优</span>
      </div>
      <div class="ld-list">${rows}</div>
    </div>`;
  }

  /**
   * Dedicated Champion Profile Page: /champions/:id
   * Aggregates BP%, Blue/Red WR, Top Specialist Players by RIX, Lane Counter Matchups, and Signature Games.
   */
  function renderChampionPage(champId, eventScope = "all") {
    const cInfo = catalog?.champions?.[champId];
    if (!cInfo) return notFound();
    const availEvs = getAvailableEvents();
    const activeScope = (eventScope === "all" || availEvs.some(e => e.id === eventScope)) ? eventScope : "all";
    const targetEvs = activeScope === "all" ? availEvs : availEvs.filter(e => e.id === activeScope);
    const scopeName = activeScope === "all" ? "全部大赛" : (events?.[activeScope]?.short || activeScope);
    document.title = `${cInfo.name} (${champId}) 英雄档案 · 峡谷赛程`;

    let totalScopeGames = 0;
    let picks = 0, bans = 0, wins = 0;
    let bluePicks = 0, blueWins = 0, redPicks = 0, redWins = 0;
    let kSum = 0, dSum = 0, aSum = 0, minsSum = 0, dmgSum = 0, advCount = 0;
    const roleCounts = new Map();
    const specialistMap = new Map();
    const matchupMap = new Map();
    const gameRecords = [];
    const hGames = catalog?.harness_games || {};
    const rosterMap = catalog?.rosters?.current || {};

    for (const ev of targetEvs) {
      const data = ensure(ev.id);
      totalScopeGames += data.totalGames;
      const evStat = data.champs.get(champId);
      if (evStat) bans += evStat.ban;

      const evMatches = (catalog.matches || []).filter(m => m.event_id === ev.id && m.status === "finished" && !m.demo);
      for (const m of evMatches) {
        for (const g of m.games || []) {
          if (!g.lineups || !g.kills) continue;
          const mins = parseMinutes(g.duration);
          const adv = g.advanced || hGames[g.id];
          for (const side of ["blue", "red"]) {
            const tid = g[side];
            const oppTid = side === "blue" ? g.red : g.blue;
            const line = g.lineups[tid] || [];
            const oppLine = g.lineups[oppTid] || [];
            const pl = line.find(x => x.champion === champId);
            if (!pl) continue;
            const won = g.winner === tid;
            picks++;
            if (won) wins++;
            if (side === "blue") { bluePicks++; if (won) blueWins++; }
            else { redPicks++; if (won) redWins++; }

            const [k, d, a] = pl.kda || [0, 0, 0];
            kSum += k; dSum += d; aSum += a; minsSum += mins;
            const ext = adv?.players?.find(x => x.player === pl.player);
            if (ext && Number.isFinite(ext.damage)) { dmgSum += ext.damage; advCount++; }

            roleCounts.set(pl.role, (roleCounts.get(pl.role) || 0) + 1);
            const rt = getGamePlayerRating(g.id, pl.player, ev.id);
            const rix = rt ? rt.rix : 1.0;

            const pid = pl.profileId || rosterMap[String(pl.player || "").toLowerCase()] || `name:${pl.player}`;
            const sp = specialistMap.get(pid) || { pid, name: pl.player, team: tid, role: pl.role, games: 0, wins: 0, k: 0, d: 0, a: 0, rixSum: 0 };
            sp.games++; if (won) sp.wins++;
            sp.k += k; sp.d += d; sp.a += a; sp.rixSum += rix; sp.team = tid;
            specialistMap.set(pid, sp);

            // Same-role lane matchup
            const opp = oppLine.find(x => x.role === pl.role);
            if (opp) {
              const oppRt = getGamePlayerRating(g.id, opp.player, ev.id);
              const mm = matchupMap.get(opp.champion) || { id: opp.champion, games: 0, wins: 0, rixDiffSum: 0 };
              mm.games++; if (won) mm.wins++;
              mm.rixDiffSum += rix - (oppRt ? oppRt.rix : 1.0);
              matchupMap.set(opp.champion, mm);
            }

            gameRecords.push({
              eventId: ev.id, eventShort: ev.name, matchId: m.id, gameNum: g.number,
              date: m.start, team: tid, oppTeam: oppTid, player: pl.player, pid,
              role: pl.role, k, d, a, won, rix, duration: g.duration, hasVod: !!g.vod,
            });
          }
        }
      }
    }

    const bpRate = totalScopeGames ? ((picks + bans) * 100) / totalScopeGames : 0;
    const wr = picks ? (wins * 100) / picks : 0;
    const bWr = bluePicks ? (blueWins * 100) / bluePicks : null;
    const rWr = redPicks ? (redWins * 100) / redPicks : null;
    const kda = picks ? (kSum + aSum) / Math.max(1, dSum) : 0;
    const dpm = advCount && minsSum ? dmgSum / minsSum : 0;

    const rolesSorted = [...roleCounts.entries()].sort((a, b) => b[1] - a[1]);
    const specialists = [...specialistMap.values()]
      .map(s => ({ ...s, wr: (s.wins * 100) / s.games, rix: s.rixSum / s.games, kda: (s.k + s.a) / Math.max(1, s.d) }))
      .sort((a, b) => (b.games >= 2 ? 1 : 0) - (a.games >= 2 ? 1 : 0) || b.rix - a.rix || b.games - a.games)
      .slice(0, 8);

    const matchups = [...matchupMap.values()]
      .map(m => ({ ...m, wr: (m.wins * 100) / m.games, rixDiff: m.rixDiffSum / m.games }))
      .sort((a, b) => b.games - a.games || Math.abs(b.wr - 50) - Math.abs(a.wr - 50))
      .slice(0, 10);

    const topGames = [...gameRecords]
      .sort((a, b) => b.rix - a.rix)
      .slice(0, 8);

    const scopeTabs = [
      { id: "all", label: `全部大赛 (${availEvs.reduce((s, e) => s + e.games, 0)}局)` },
      ...availEvs.map(e => ({ id: e.id, label: `${e.name} (${e.games}局)` })),
    ];

    main.innerHTML = `<div class="back-row"><a class="back-link" href="/events/worlds-2026?tab=stats">返回英雄生态</a><span class="breadcrumbs">英雄档案 / ${escapeHtml(cInfo.name)}</span></div>
      <div class="an-event-stack" id="champ-profile-root">
        <section class="panel an-panel">
          <div class="champ-hero-banner">
            <img class="chb-avatar" src="${escapeHtml(cInfo.image)}" alt="${escapeHtml(cInfo.name)}">
            <div class="chb-title">
              <h1>${escapeHtml(cInfo.name)} <small>${escapeHtml(champId)}</small></h1>
              <div class="champ-role-pills">
                ${rolesSorted.length ? rolesSorted.map(([r, cnt]) => `<span class="sq-tag">${rolesCN[r] || r} · ${cnt} 局</span>`).join("") : '<span class="sq-tag">本范围暂未登场</span>'}
              </div>
            </div>
            <div class="an-tabs">
              ${scopeTabs.map(t => `<a class="an-tab ${t.id === activeScope ? "active" : ""}" href="/champions/${encodeURIComponent(champId)}${t.id === "all" ? "" : `?event=${encodeURIComponent(t.id)}`}">${escapeHtml(t.label)}</a>`).join("")}
            </div>
          </div>
          <div class="an-kpi-strip">
            <div><small>${escapeHtml(scopeName)} BP 率</small><strong>${bpRate.toFixed(1)}%</strong></div>
            <div><small>选用 / 禁用</small><strong>${picks} 选 · ${bans} 禁</strong></div>
            <div><small>总胜率</small><strong class="${picks ? (wr >= 50 ? "pos" : "neg") : "muted"}">${picks ? `${wr.toFixed(1)}% (${wins}/${picks})` : "—"}</strong></div>
            <div><small>蓝方 / 红方胜率</small><strong><em class="blue-txt">${bWr != null ? bWr.toFixed(0) + "%" : "—"}</em> / <em class="red-txt">${rWr != null ? rWr.toFixed(0) + "%" : "—"}</em></strong></div>
            <div><small>平均 KDA</small><strong>${picks ? kda.toFixed(2) : "—"}</strong></div>
            <div><small>场均分均伤害</small><strong>${dpm ? Math.round(dpm) + " /m" : "—"}</strong></div>
          </div>
        </section>

        ${picks ? `<div class="champ-split-2">
          <section class="panel an-panel">
            <div class="panel-heading"><h2><span class="section-mark"></span>绝活哥榜单（按 RIX 排序）</h2><span class="muted small">优先展示出场 ≥ 2 局选手</span></div>
            <div class="an-table-wrap">
              <table class="an-matrix-table">
                <thead><tr><th class="col-hero">选手</th><th>位置</th><th>场次</th><th>胜率</th><th>KDA</th><th>RIX</th></tr></thead>
                <tbody>
                  ${specialists.map(s => {
                    const href = String(s.pid).startsWith("name:") ? `/players?q=${encodeURIComponent(s.name)}` : `/players/${encodeURIComponent(s.pid)}`;
                    return `<tr>
                      <td class="col-hero"><a class="hero-cell hero-link" href="${href}">${emblem(s.team)}<strong>${escapeHtml(s.name)}</strong></a></td>
                      <td class="num muted">${rolesCN[s.role] || s.role}</td>
                      <td class="num">${s.games}</td>
                      <td class="num"><b class="${s.wr >= 50 ? "pos" : "neg"}">${s.wr.toFixed(0)}%</b></td>
                      <td class="num">${s.kda.toFixed(2)}</td>
                      <td class="num"><b class="${rixClass(s.rix)}">${s.rix.toFixed(2)}</b></td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </section>

          <section class="panel an-panel">
            <div class="panel-heading"><h2><span class="section-mark"></span>同位置对位克制矩阵</h2><span class="muted small">点击对手英雄跳转档案</span></div>
            <div class="an-table-wrap">
              <table class="an-matrix-table">
                <thead><tr><th class="col-hero">对位英雄</th><th>交手</th><th>胜率</th><th>RIX 对位差</th></tr></thead>
                <tbody>
                  ${matchups.map(mm => `<tr>
                    <td class="col-hero"><a class="hero-cell hero-link" href="/champions/${encodeURIComponent(mm.id)}${activeScope === "all" ? "" : `?event=${encodeURIComponent(activeScope)}`}">${heroIcon(mm.id)}<strong>${escapeHtml(catalog.champions[mm.id]?.name || mm.id)}</strong></a></td>
                    <td class="num">${mm.games} 局</td>
                    <td class="num"><b class="${mm.wr >= 50 ? "pos" : "neg"}">${mm.wr.toFixed(0)}%</b></td>
                    <td class="num"><b class="${mm.rixDiff >= 0.03 ? "pos" : mm.rixDiff <= -0.03 ? "neg" : "muted"}">${mm.rixDiff >= 0 ? "+" : ""}${mm.rixDiff.toFixed(2)}</b></td>
                  </tr>`).join("")}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section class="panel an-panel">
          <div class="panel-heading"><h2><span class="section-mark"></span>代表名局（单局 RIX Top ${topGames.length}）</h2><span class="muted small">点击直达单局战报与回放</span></div>
          <div class="an-table-wrap">
            <table class="an-matrix-table">
              <thead><tr><th>赛事</th><th class="col-hero">使用者</th><th>对阵</th><th>K-D-A</th><th>赛果</th><th>RIX</th><th>战报</th></tr></thead>
              <tbody>
                ${topGames.map(g => {
                  const pHref = String(g.pid).startsWith("name:") ? `/players?q=${encodeURIComponent(g.player)}` : `/players/${encodeURIComponent(g.pid)}`;
                  return `<tr>
                    <td class="num"><span class="sq-tag">${escapeHtml(g.eventShort)}</span></td>
                    <td class="col-hero"><a class="hero-cell hero-link" href="${pHref}">${emblem(g.team)}<strong>${escapeHtml(g.player)}</strong></a></td>
                    <td>${escapeHtml(teams[g.team]?.short || g.team)} vs ${escapeHtml(teams[g.oppTeam]?.short || g.oppTeam)} · G${g.gameNum}</td>
                    <td class="num">${g.k}-${g.d}-${g.a}</td>
                    <td class="num"><b class="${g.won ? "pos" : "neg"}">${g.won ? "胜" : "负"}</b></td>
                    <td class="num"><b class="${rixClass(g.rix)}">${g.rix.toFixed(2)}</b></td>
                    <td class="num"><a class="mini-go" href="/matches/${encodeURIComponent(g.matchId)}?game=${g.gameNum}">${g.hasVod ? "战报/回放 →" : "战报 →"}</a></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>` : panel("出场记录", emptyState("本赛事范围暂无登场记录", "可切换「全部大赛」查看该英雄在其他赛事的表现。"))}
      </div>`;
  }

  // Global interactive listeners
  document.addEventListener("change", e => {
    const pSel = e.target.closest("[data-player-event-sel]");
    if (pSel) {
      const root = document.getElementById("player-analytics-root");
      if (root) root.outerHTML = renderPlayerSection(pSel.dataset.playerEventSel, "all", pSel.value);
      return;
    }
    const tSel = e.target.closest("[data-team-event-sel]");
    if (tSel) {
      const root = document.getElementById("team-analytics-root");
      if (root) root.outerHTML = renderTeamSection(tSel.dataset.teamEventSel, tSel.value);
      return;
    }
    if (e.target.closest("[data-cmp-sel]") || e.target.closest("[data-cmp-ev]")) {
      const a = document.querySelector('[data-cmp-sel="a"]')?.value || "";
      const b = document.querySelector('[data-cmp-sel="b"]')?.value || "";
      const ev = document.querySelector("[data-cmp-ev]")?.value || document.getElementById("compare-root")?.dataset.cmpEvent || "worlds-2026";
      navigate(routeUrl("/compare", { a, b, event: ev }), { replace: true, keepScroll: true });
    }
  });

  document.addEventListener("click", e => {
    const pJump = e.target.closest("[data-player-event-jump]");
    if (pJump) {
      const root = document.getElementById("player-analytics-root");
      if (root) root.outerHTML = renderPlayerSection(pJump.dataset.playerEventJump, "all", pJump.dataset.evTarget);
      return;
    }
    if (e.target.closest("[data-cmp-swap]")) {
      const a = document.querySelector('[data-cmp-sel="a"]')?.value || "";
      const b = document.querySelector('[data-cmp-sel="b"]')?.value || "";
      const ev = document.querySelector("[data-cmp-ev]")?.value || document.getElementById("compare-root")?.dataset.cmpEvent || "worlds-2026";
      navigate(routeUrl("/compare", { a: b, b: a, event: ev }), { replace: true, keepScroll: true });
      return;
    }
    if (e.target.closest("[data-rix-help]")) {
      e.preventDefault();
      e.stopPropagation();
      openRixModal();
      return;
    }
    if (e.target.closest("[data-rix-close]") || e.target.id === "rix-info-modal") {
      const m = document.getElementById("rix-info-modal");
      if (m) m.hidden = true;
      return;
    }
    const pcm = e.target.closest("[data-pcm-pid]");
    if (pcm) {
      const el = document.getElementById("player-champ-matrix");
      if (el) el.outerHTML = renderPlayerChampMatrix(pcm.dataset.pcmPid, pcm.dataset.pcmScope, pcm.dataset.pcmSort || "games", pcm.dataset.pcmDir || "desc", pcm.dataset.pcmEvent || "worlds-2026");
      return;
    }
    const evBtn = e.target.closest("[data-ev-role]");
    if (evBtn) {
      const root = document.getElementById("worlds-stats-root");
      const evId = root?.querySelector("[data-ev-root-id]")?.dataset.evRootId || "worlds-2026";
      if (root) {
        root.outerHTML = renderWorldsEventStats(evBtn.dataset.evRole, evBtn.dataset.evSort || "bpRate", evBtn.dataset.evDir || "desc", evBtn.dataset.evLeader || "rix", evId);
      }
      return;
    }
    const duelBtn = e.target.closest("[data-duel-role]");
    if (duelBtn) {
      const match = catalog?.matches?.find(m => m.id === duelBtn.dataset.duelMatch);
      const game = match?.games?.find(g => String(g.number) === String(duelBtn.dataset.duelGame));
      const el = document.getElementById("match-duel-panel");
      if (match && game && el) el.outerHTML = renderMatchDuelPanel(match, game, duelBtn.dataset.duelRole);
      return;
    }
    const rixRowBtn = e.target.closest("[data-rix-expand]");
    if (rixRowBtn) {
      const targetId = rixRowBtn.dataset.rixExpand;
      const subRow = document.getElementById(targetId);
      if (subRow) subRow.hidden = !subRow.hidden;
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      const m = document.getElementById("rix-info-modal");
      if (m) m.hidden = true;
    }
  });
  document.addEventListener("DOMContentLoaded", initGlobalSearch);

  return {
    ensure,
    getAvailableEvents,
    getPlayerEvents,
    getPlayerHonors,
    getGamePlayerRating,
    isGamePog,
    isGameMvp: isGamePog,
    getSeriesPom,
    rixClass,
    rixHelpBtn,
    DIM_NAMES,
    DIM_LABELS,
    renderObjectivesStrip,
    renderMatchDuelPanel,
    renderLaneDiffPanel,
    renderChampionPage,
    renderPlayerSection,
    renderTeamSection,
    renderEventHonorsPanel,
    renderWorldsEventStats,
    renderWorldsOverviewTeaser,
    renderHomeRixWidget,
    renderComparePage,
    initGlobalSearch,
  };
})();
