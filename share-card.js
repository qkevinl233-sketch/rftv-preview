"use strict";

/**
 * RFTV Pure-Frontend Canvas PNG Share Card Exporter
 * Generates crisp vertical social-ready PNG cards for:
 * - Match Detail (Series POM / Single-Game POG + 10-player RIX scoreboard)
 * - Player Profile (Portrait + Medals + 5+1 Hexagon + KPIs + Top 3 Champs)
 * - Free 1v1 Compare (Dual portraits + Dual-Overlay Hexagon + 6 KPI bars)
 * - LGC S4 Predictor (Team A vs Team B Win Prob + Elo + Factors)
 */
const RFTVShareCard = (() => {
  const FONT = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';

  function loadImg(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function themePalette() {
    const dark = document.documentElement.dataset.theme === "dark";
    return dark ? {
      dark: true, bg: "#121519", card: "#181c22", surface: "#20252e", line: "#2e3542",
      text: "#f0f2f5", muted: "#96a0b0", gold: "#d4a644", goldBg: "rgba(212,166,68,0.16)",
      blue: "#60a5fa", red: "#f87171", green: "#4ade80"
    } : {
      dark: false, bg: "#eef0f4", card: "#ffffff", surface: "#f5f6f9", line: "#dce0e7",
      text: "#181c22", muted: "#646d7a", gold: "#b38629", goldBg: "rgba(179,134,41,0.12)",
      blue: "#2563eb", red: "#dc2626", green: "#15803d"
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  }

  function fillRectBorder(ctx, x, y, w, h, fill, stroke) {
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  }

  function drawHeaderFooter(ctx, W, H, P, subtitle) {
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);
    fillRectBorder(ctx, 24, 24, W - 48, H - 48, P.card, P.line);
    // Top gold bar
    ctx.fillStyle = P.gold;
    ctx.fillRect(24, 24, W - 48, 5);
    // Brand header
    ctx.fillStyle = P.text;
    ctx.font = `800 22px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("RFTV", 48, 66);
    ctx.fillStyle = P.gold;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText("峡谷赛程", 112, 65);
    ctx.fillStyle = P.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(subtitle, W - 48, 65);
    ctx.fillStyle = P.line;
    ctx.fillRect(48, 82, W - 96, 1);

    // Footer watermark
    ctx.fillStyle = P.line;
    ctx.fillRect(48, H - 72, W - 96, 1);
    ctx.fillStyle = P.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("RFTV 峡谷赛程 · 100% 真实赛后数据 · RIX v1.3 评价体系", 48, H - 46);
    ctx.fillStyle = P.gold;
    ctx.textAlign = "right";
    ctx.fillText("rftv · esports archive", W - 48, H - 46);
    ctx.textAlign = "left";
  }

  function drawHex(ctx, cx, cy, R, axesA, axesB, P) {
    const pt = (i, ratio) => {
      const ang = -Math.PI / 2 + (i * Math.PI) / 3;
      return [cx + R * ratio * Math.cos(ang), cy + R * ratio * Math.sin(ang)];
    };
    for (const r of [0.25, 0.5, 0.75, 1]) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const [x, y] = pt(i, r);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = P.line;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = pt(i, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
    }
    const drawPoly = (axes, fill, stroke) => {
      ctx.beginPath();
      axes.forEach((a, i) => {
        const [x, y] = pt(i, (a.score || 60) / 100);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    };
    if (axesB) {
      drawPoly(axesA, "rgba(37,99,235,0.22)", P.blue);
      drawPoly(axesB, "rgba(220,38,38,0.20)", P.red);
    } else {
      // Baseline dashed ring at 60
      ctx.save();
      ctx.setLineDash([4, 4]);
      drawPoly(axesA.map(a => ({ score: a.avg || 60 })), "rgba(148,163,184,0.10)", "#94a3b8");
      ctx.restore();
      drawPoly(axesA, "rgba(196,150,53,0.25)", P.gold);
    }
    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = P.text;
    axesA.forEach((a, i) => {
      const [x, y] = pt(i, 1.24);
      ctx.textAlign = i === 0 || i === 3 ? "center" : i < 3 ? "left" : "right";
      const dy = i === 0 ? -4 : i === 3 ? 14 : 4;
      ctx.fillText(a.label, x, y + dy);
    });
    ctx.textAlign = "left";
  }

  async function buildPlayerCard(pid, eventId) {
    const P = themePalette();
    const data = RFTVAnalytics.ensure(eventId || "worlds-2026");
    const p = data.players.get(String(pid));
    if (!p) return null;
    const W = 750, H = 880;
    const [canvas, ctx] = makeCanvas(W, H);
    const evName = events?.[eventId]?.short || "2026 世界赛";
    drawHeaderFooter(ctx, W, H, P, `${evName} · 选手 5+1 能力战报`);

    const pSrc = catalog?.player_details?.[pid]?.photo || (typeof directoryData !== "undefined" ? directoryData?.details?.[pid]?.photo : "") || `/rftv-preview/assets/players/${encodeURIComponent(pid)}.jpg`;
    const photo = await loadImg(pSrc);
    const logo = await loadImg(teams?.[p.team]?.logo || "");

    // Top Hero Strip
    fillRectBorder(ctx, 48, 102, W - 96, 136, P.surface, P.line);
    if (photo) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(64, 116, 106, 108);
      ctx.clip();
      ctx.drawImage(photo, 64, 116, 106, 108);
      ctx.restore();
      ctx.strokeStyle = P.line;
      ctx.strokeRect(64.5, 116.5, 105, 107);
    }
    ctx.fillStyle = P.text;
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText(p.name, 190, 155);
    if (logo) ctx.drawImage(logo, 190, 168, 24, 24);
    ctx.fillStyle = P.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`${teams?.[p.team]?.short || p.team.toUpperCase()} · ${rolesCN[p.role] || ""} · ${p.games} 局 (${p.winRate.toFixed(0)}% 胜率)`, logo ? 222 : 190, 186);

    const medals = RFTVAnalytics.getPlayerHonors(pid);
    if (medals.length) {
      const m0 = medals[0];
      const badgeTxt = m0.kind === "mvp" ? `★ ${m0.eventName} MVP` : `★ ${m0.eventName} EVP #${m0.rank}`;
      ctx.fillStyle = P.goldBg;
      ctx.fillRect(190, 198, 196, 24);
      ctx.fillStyle = P.gold;
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText(badgeTxt, 198, 214);
    }

    // Right RIX Big Box
    ctx.textAlign = "right";
    ctx.fillStyle = P.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText("RIX v1.3 表现分", W - 68, 138);
    ctx.fillStyle = p.rix >= 1.15 ? P.green : p.rix <= 0.85 ? P.red : P.gold;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(p.rix.toFixed(2), W - 68, 186);
    ctx.fillStyle = P.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`英雄标准 ${p.heroStd >= 0 ? "+" : ""}${p.heroStd.toFixed(2)}`, W - 68, 214);
    ctx.textAlign = "left";

    // 4 KPI cells
    const kpis = [
      ["场均 KDA", p.kdaVal.toFixed(2)],
      ["分均伤害 DPM", String(Math.round(p.dpm))],
      ["参团率 KP", `${p.kpAvg.toFixed(1)}%`],
      ["资源转化效率", p.resEff.toFixed(2)],
    ];
    const kw = (W - 96 - 30) / 4;
    kpis.forEach(([k, v], i) => {
      const x = 48 + i * (kw + 10);
      fillRectBorder(ctx, x, 252, kw, 70, P.surface, P.line);
      ctx.fillStyle = P.muted; ctx.font = `600 12px ${FONT}`; ctx.fillText(k, x + 14, 276);
      ctx.fillStyle = P.text; ctx.font = `800 22px ${FONT}`; ctx.fillText(v, x + 14, 308);
    });

    // Hexagon + 5 Dimension Bars
    fillRectBorder(ctx, 48, 338, 326, 300, P.card, P.line);
    drawHex(ctx, 211, 492, 92, p.radar, null, P);

    fillRectBorder(ctx, 386, 338, W - 434, 300, P.card, P.line);
    ctx.fillStyle = P.text; ctx.font = `700 15px ${FONT}`;
    ctx.fillText("5+1 维度拆解（同位置百分位）", 404, 368);
    const dims = [
      ["作战 Combat", p.dims.combat],
      ["资源效率", p.dims.efficiency],
      ["对位压制", p.dims.matchup],
      ["功能参与", p.dims.utility],
      ["战局影响", p.dims.impact],
    ];
    dims.forEach(([lbl, val], idx) => {
      const y = 398 + idx * 44;
      ctx.fillStyle = P.muted; ctx.font = `600 13px ${FONT}`; ctx.fillText(lbl, 404, y);
      ctx.fillStyle = P.text; ctx.textAlign = "right"; ctx.font = `700 13px ${FONT}`; ctx.fillText(`${val} 分`, W - 66, y);
      ctx.textAlign = "left";
      ctx.fillStyle = P.line; ctx.fillRect(404, y + 8, W - 470, 9);
      ctx.fillStyle = P.gold; ctx.fillRect(404, y + 8, ((W - 470) * val) / 100, 9);
    });

    // Top 3 Champions
    fillRectBorder(ctx, 48, 654, W - 96, 138, P.surface, P.line);
    ctx.fillStyle = P.text; ctx.font = `700 14px ${FONT}`;
    ctx.fillText("本赛事招牌英雄（Top 3）", 66, 682);
    const top3 = [...p.champs.values()].sort((a, b) => b.games - a.games || b.wins - a.wins).slice(0, 3);
    const cw = (W - 132 - 20) / 3;
    for (let i = 0; i < top3.length; i++) {
      const ch = top3[i];
      const x = 66 + i * (cw + 10);
      fillRectBorder(ctx, x, 696, cw, 80, P.card, P.line);
      const cImg = await loadImg(catalog?.champions?.[ch.id]?.image || "");
      if (cImg) ctx.drawImage(cImg, x + 10, 712, 46, 46);
      const wr = (ch.wins * 100) / ch.games;
      const r = ch.rixSum / ch.games;
      ctx.fillStyle = P.text; ctx.font = `700 14px ${FONT}`;
      ctx.fillText(catalog?.champions?.[ch.id]?.name || ch.id, x + 66, 730);
      ctx.fillStyle = P.muted; ctx.font = `600 12px ${FONT}`;
      ctx.fillText(`${ch.games}局 · 胜率 ${wr.toFixed(0)}%`, x + 66, 750);
      ctx.fillStyle = r >= 1.15 ? P.green : P.gold; ctx.font = `700 12px ${FONT}`;
      ctx.fillText(`RIX ${r.toFixed(2)}`, x + 66, 767);
    }

    return { dataUrl: canvas.toDataURL("image/png"), filename: `RFTV_${p.name}_RIX.png` };
  }

  async function buildMatchCard(matchId, scope) {
    const P = themePalette();
    const m = catalog?.matches?.find(x => x.id === matchId);
    if (!m) return null;
    const isAll = scope === "all" || !m.games.some(g => String(g.number) === String(scope));
    const g = isAll ? null : m.games.find(x => String(x.number) === String(scope));
    const data = RFTVAnalytics.ensure(m.event_id || "worlds-2026");

    const W = 750, H = 920;
    const [canvas, ctx] = makeCanvas(W, H);
    const evName = events?.[m.event_id]?.short || "赛事战报";
    drawHeaderFooter(ctx, W, H, P, `${evName} · ${m.round || ""} · ${isAll ? "全场汇总" : `第 ${g.number} 局`}`);

    const [t0, t1] = m.teams;
    const [logo0, logo1] = await Promise.all([loadImg(teams?.[t0]?.logo), loadImg(teams?.[t1]?.logo)]);

    // Scoreboard Header Banner
    fillRectBorder(ctx, 48, 100, W - 96, 128, P.surface, P.line);
    if (logo0) ctx.drawImage(logo0, 124, 120, 64, 64);
    if (logo1) ctx.drawImage(logo1, W - 188, 120, 64, 64);
    ctx.textAlign = "center";
    ctx.fillStyle = P.text; ctx.font = `800 18px ${FONT}`;
    ctx.fillText(teams?.[t0]?.short || t0, 156, 208);
    ctx.fillText(teams?.[t1]?.short || t1, W - 156, 208);

    const scTxt = isAll ? (m.score ? `${m.score[0]}  :  ${m.score[1]}` : "VS") : `${g.kills?.[t0] ?? 0}  :  ${g.kills?.[t1] ?? 0}`;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(scTxt, W / 2, 168);
    ctx.fillStyle = P.gold; ctx.font = `700 13px ${FONT}`;
    ctx.fillText(isAll ? `BO${m.best_of} 系列赛汇总战报` : `第 ${g.number} 局击杀比 · 时长 ${g.duration || ""}`, W / 2, 200);
    ctx.textAlign = "left";

    // Build 2 teams x 5 players rows
    const roleOrder = ["top", "jungle", "mid", "bot", "support"];
    const pom = isAll ? RFTVAnalytics.getSeriesPom(m) : null;
    const getTeamRows = tid => {
      if (!isAll) {
        return [...(g.lineups?.[tid] || [])]
          .sort((a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role))
          .map(p => {
            const rt = data.gameRatings.get(g.id)?.get(p.player.toLowerCase());
            return {
              player: p.player, role: p.role, kda: p.kda.join("-"),
              rix: rt?.rix ?? null, badge: RFTVAnalytics.isGamePog(g.id, p.player, m.event_id) ? "★ POG" : "",
            };
          });
      }
      const acc = new Map();
      for (const gm of m.games) {
        for (const p of gm.lineups?.[tid] || []) {
          const key = p.player.toLowerCase();
          const rec = acc.get(key) || { player: p.player, role: p.role, k: 0, d: 0, a: 0, rixSum: 0, n: 0 };
          rec.k += p.kda[0]; rec.d += p.kda[1]; rec.a += p.kda[2];
          const rt = data.gameRatings.get(gm.id)?.get(key);
          if (rt) { rec.rixSum += rt.rix; rec.n++; }
          acc.set(key, rec);
        }
      }
      return [...acc.values()]
        .sort((a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role))
        .map(r => ({
          player: r.player, role: r.role, kda: `${r.k}-${r.d}-${r.a}`,
          rix: r.n ? r.rixSum / r.n : null,
          badge: pom && pom.team === tid && pom.nameLower === r.player.toLowerCase() ? "POM" : "",
        }));
    };

    let y = 246;
    for (const tid of [t0, t1]) {
      const wonTeam = isAll ? (m.score && m.score[tid === t0 ? 0 : 1] > m.score[tid === t0 ? 1 : 0]) : g.winner === tid;
      fillRectBorder(ctx, 48, y, W - 96, 36, P.surface, P.line);
      ctx.fillStyle = P.text; ctx.font = `800 15px ${FONT}`;
      ctx.fillText(`${teams?.[tid]?.short || tid}  ${wonTeam ? "· 胜方" : ""}`, 64, y + 23);
      ctx.fillStyle = P.muted; ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = "right";
      ctx.fillText("K-D-A", W - 180, y + 23);
      ctx.fillText("RIX v1.3", W - 66, y + 23);
      ctx.textAlign = "left";
      y += 36;
      const rows = getTeamRows(tid);
      rows.forEach((r, idx) => {
        fillRectBorder(ctx, 48, y, W - 96, 46, r.badge ? P.goldBg : (idx % 2 ? P.surface : P.card), P.line);
        ctx.fillStyle = P.muted; ctx.font = `700 11px ${FONT}`;
        ctx.fillText(rolesCN[r.role] || "", 64, y + 28);
        ctx.fillStyle = P.text; ctx.font = `700 16px ${FONT}`;
        ctx.fillText(r.player, 114, y + 29);
        if (r.badge) {
          const bx = 114 + ctx.measureText(r.player).width + 10;
          ctx.fillStyle = P.gold; ctx.fillRect(bx, y + 13, 52, 20);
          ctx.fillStyle = "#ffffff"; ctx.font = `800 11px ${FONT}`;
          ctx.fillText(r.badge, bx + 6, y + 27);
        }
        ctx.textAlign = "right";
        ctx.fillStyle = P.text; ctx.font = `700 15px ${FONT}`;
        ctx.fillText(r.kda, W - 180, y + 29);
        ctx.fillStyle = r.rix != null ? (r.rix >= 1.15 ? P.green : r.rix <= 0.85 ? P.red : P.text) : P.muted;
        ctx.font = `800 17px ${FONT}`;
        ctx.fillText(r.rix != null ? r.rix.toFixed(2) : "—", W - 66, y + 29);
        ctx.textAlign = "left";
        y += 46;
      });
      y += 18;
    }

    return { dataUrl: canvas.toDataURL("image/png"), filename: `RFTV_${teams?.[t0]?.short || t0}_vs_${teams?.[t1]?.short || t1}.png` };
  }

  async function buildCompareCard(pidA, pidB, eventId) {
    const P = themePalette();
    const data = RFTVAnalytics.ensure(eventId || "worlds-2026");
    const pA = data.players.get(String(pidA));
    const pB = data.players.get(String(pidB));
    if (!pA || !pB) return null;
    const W = 750, H = 900;
    const [canvas, ctx] = makeCanvas(W, H);
    const evName = events?.[eventId]?.short || "2026 世界赛";
    drawHeaderFooter(ctx, W, H, P, `${evName} · 1v1 选手数据对比`);

    const getPh = pid => catalog?.player_details?.[pid]?.photo || (typeof directoryData !== "undefined" ? directoryData?.details?.[pid]?.photo : "") || `/rftv-preview/assets/players/${encodeURIComponent(pid)}.jpg`;
    const [phA, phB] = await Promise.all([
      loadImg(getPh(pidA)),
      loadImg(getPh(pidB)),
    ]);

    fillRectBorder(ctx, 48, 100, W - 96, 120, P.surface, P.line);
    if (phA) ctx.drawImage(phA, 64, 114, 88, 92);
    if (phB) ctx.drawImage(phB, W - 152, 114, 88, 92);
    ctx.fillStyle = P.blue; ctx.font = `800 24px ${FONT}`; ctx.fillText(pA.name, 166, 146);
    ctx.fillStyle = P.muted; ctx.font = `600 13px ${FONT}`; ctx.fillText(`${teams?.[pA.team]?.short || ""} · ${rolesCN[pA.role] || ""}`, 166, 170);
    ctx.fillStyle = P.blue; ctx.font = `800 26px ${FONT}`; ctx.fillText(`RIX ${pA.rix.toFixed(2)}`, 166, 202);

    ctx.textAlign = "right";
    ctx.fillStyle = P.red; ctx.font = `800 24px ${FONT}`; ctx.fillText(pB.name, W - 166, 146);
    ctx.fillStyle = P.muted; ctx.font = `600 13px ${FONT}`; ctx.fillText(`${teams?.[pB.team]?.short || ""} · ${rolesCN[pB.role] || ""}`, W - 166, 170);
    ctx.fillStyle = P.red; ctx.font = `800 26px ${FONT}`; ctx.fillText(`RIX ${pB.rix.toFixed(2)}`, W - 166, 202);

    ctx.textAlign = "center";
    ctx.fillStyle = P.gold; ctx.font = `800 20px ${FONT}`; ctx.fillText("VS", W / 2, 166);
    ctx.textAlign = "left";

    // Dual Hex
    fillRectBorder(ctx, 48, 236, W - 96, 290, P.card, P.line);
    drawHex(ctx, W / 2, 384, 96, pA.radar, pB.radar, P);

    // 6 Comparison rows
    const rows = [
      ["RIX v1.3 表现分", pA.rix.toFixed(2), pB.rix.toFixed(2), pA.rix, pB.rix],
      ["英雄标准分 (独立)", `${pA.heroStd >= 0 ? "+" : ""}${pA.heroStd.toFixed(2)}`, `${pB.heroStd >= 0 ? "+" : ""}${pB.heroStd.toFixed(2)}`, pA.heroStd, pB.heroStd],
      ["赛事胜率", `${pA.winRate.toFixed(1)}%`, `${pB.winRate.toFixed(1)}%`, pA.winRate, pB.winRate],
      ["场均 KDA", pA.kdaVal.toFixed(2), pB.kdaVal.toFixed(2), pA.kdaVal, pB.kdaVal],
      ["分均伤害 DPM", String(Math.round(pA.dpm)), String(Math.round(pB.dpm)), pA.dpm, pB.dpm],
      ["参团率 KP", `${pA.kpAvg.toFixed(1)}%`, `${pB.kpAvg.toFixed(1)}%`, pA.kpAvg, pB.kpAvg],
    ];
    let y = 542;
    rows.forEach(([lbl, va, vb, na, nb], i) => {
      fillRectBorder(ctx, 48, y, W - 96, 42, i % 2 ? P.surface : P.card, P.line);
      ctx.font = `800 16px ${FONT}`;
      ctx.fillStyle = na > nb ? P.blue : P.muted; ctx.fillText(va, 70, y + 27);
      ctx.textAlign = "center";
      ctx.fillStyle = P.muted; ctx.font = `600 13px ${FONT}`; ctx.fillText(lbl, W / 2, y + 26);
      ctx.textAlign = "right";
      ctx.fillStyle = nb > na ? P.red : P.muted; ctx.font = `800 16px ${FONT}`; ctx.fillText(vb, W - 70, y + 27);
      ctx.textAlign = "left";
      y += 42;
    });

    return { dataUrl: canvas.toDataURL("image/png"), filename: `RFTV_${pA.name}_vs_${pB.name}.png` };
  }

  async function buildLgcCard(aId, bId) {
    const P = themePalette();
    const lgc = catalog?.lgc_s4;
    if (!lgc?.analytics) return null;
    const byId = Object.fromEntries((lgc.teams?.teams || lgc.analytics.standings || []).map(t => [t.id, t]));
    const matrix = lgc.analytics.matchup_matrix || {};
    const k1 = `${aId}_vs_${bId}`, k2 = `${bId}_vs_${aId}`;
    const pair = matrix[k1] || matrix[k2];
    const swapped = !matrix[k1] && !!matrix[k2];
    const pA = pair ? (swapped ? pair.win_prob[1] : pair.win_prob[0]) : 50;
    const pB = pair ? (swapped ? pair.win_prob[0] : pair.win_prob[1]) : 50;
    const eA = pair ? (swapped ? pair.effective_elo[1] : pair.effective_elo[0]) : 1500;
    const eB = pair ? (swapped ? pair.effective_elo[0] : pair.effective_elo[1]) : 1500;
    const factors = pair?.factors || [];

    const W = 750, H = 560;
    const [canvas, ctx] = makeCanvas(W, H);
    drawHeaderFooter(ctx, W, H, P, "2026 虎牙传奇杯 S4 · 多因子 Elo 胜率预测");

    fillRectBorder(ctx, 48, 110, W - 96, 220, P.surface, P.line);
    ctx.fillStyle = P.text; ctx.font = `800 32px ${FONT}`;
    ctx.fillText(`${byId[aId]?.short || aId}`, 74, 166);
    ctx.fillStyle = P.muted; ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`${byId[aId]?.captain || ""} · Elo ${eA.toFixed(0)}`, 74, 194);
    ctx.fillStyle = P.blue; ctx.font = `800 44px ${FONT}`;
    ctx.fillText(`${pA.toFixed(1)}%`, 74, 254);

    ctx.textAlign = "right";
    ctx.fillStyle = P.text; ctx.font = `800 32px ${FONT}`;
    ctx.fillText(`${byId[bId]?.short || bId}`, W - 74, 166);
    ctx.fillStyle = P.muted; ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`${byId[bId]?.captain || ""} · Elo ${eB.toFixed(0)}`, W - 74, 194);
    ctx.fillStyle = P.red; ctx.font = `800 44px ${FONT}`;
    ctx.fillText(`${pB.toFixed(1)}%`, W - 74, 254);

    ctx.textAlign = "center";
    ctx.fillStyle = P.gold; ctx.font = `800 22px ${FONT}`;
    ctx.fillText("VS", W / 2, 206);
    ctx.textAlign = "left";

    // Probability Bar
    const bw = W - 148;
    ctx.fillStyle = P.blue; ctx.fillRect(74, 286, (bw * pA) / 100, 18);
    ctx.fillStyle = P.red; ctx.fillRect(74 + (bw * pA) / 100, 286, (bw * pB) / 100, 18);

    // Factors
    fillRectBorder(ctx, 48, 350, W - 96, 116, P.card, P.line);
    ctx.fillStyle = P.text; ctx.font = `700 14px ${FONT}`;
    ctx.fillText("模型核心判据", 68, 380);
    ctx.fillStyle = P.muted; ctx.font = `600 13px ${FONT}`;
    (factors.length ? factors : ["多因子 Elo + 正赛小局 + 阵容稳定度综合评定"]).slice(0, 3).forEach((f, i) => {
      ctx.fillText(`•  ${f}`, 68, 408 + i * 22);
    });

    return { dataUrl: canvas.toDataURL("image/png"), filename: `RFTV_LGCS4_${byId[aId]?.short || aId}_vs_${byId[bId]?.short || bId}.png` };
  }

  function showPreviewModal(res) {
    let modal = document.getElementById("share-card-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "share-card-modal";
      modal.className = "rix-modal-backdrop";
      document.body.appendChild(modal);
    }
    modal.innerHTML = `<div class="rix-modal share-modal" role="dialog" aria-modal="true" aria-label="战报图预览">
      <div class="rix-modal-head">
        <h3><span class="section-mark"></span>战报分享图已生成（高清 PNG）</h3>
        <button type="button" class="rix-modal-close" data-sc-close aria-label="关闭">✕</button>
      </div>
      <div class="share-modal-body">
        <img class="share-preview-img" src="${res.dataUrl}" alt="RFTV 战报分享图">
        <div class="share-modal-actions">
          <a class="primary-button" href="${res.dataUrl}" download="${escapeHtml(res.filename)}">下载 PNG 图片</a>
          <button type="button" class="an-act-btn" data-sc-close>关闭</button>
        </div>
      </div>
    </div>`;
    modal.hidden = false;
  }

  document.addEventListener("click", async e => {
    if (e.target.closest("[data-sc-close]") || e.target.id === "share-card-modal") {
      const m = document.getElementById("share-card-modal");
      if (m) m.hidden = true;
      return;
    }
    const btn = e.target.closest("[data-share-card]");
    if (!btn) return;
    const kind = btn.dataset.shareCard;
    let res = null;
    try {
      if (kind === "player") res = await buildPlayerCard(btn.dataset.scPid, btn.dataset.scEvent);
      else if (kind === "match") res = await buildMatchCard(btn.dataset.scMid, btn.dataset.scScope || "all");
      else if (kind === "compare") res = await buildCompareCard(btn.dataset.scA, btn.dataset.scB, btn.dataset.scEvent);
      else if (kind === "lgc") {
        const a = document.querySelector('[data-lgc-sel="a"]')?.value || "pe";
        const b = document.querySelector('[data-lgc-sel="b"]')?.value || "op";
        res = await buildLgcCard(a, b);
      }
      if (res) showPreviewModal(res);
      else toast("当前页面暂无可导出数据");
    } catch {
      toast("战报图生成失败，请重试");
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      const m = document.getElementById("share-card-modal");
      if (m) m.hidden = true;
    }
  });

  return { buildPlayerCard, buildMatchCard, buildCompareCard, buildLgcCard };
})();
