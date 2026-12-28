"use strict";

/* ==================== SHARED HELPERS & DATA BUILDER ==================== */
const GM_ROLES = ["top", "jungle", "mid", "bot", "support"];
const GM_ROLE_CN = { top: "上单", jungle: "打野", mid: "中单", bot: "下路", support: "辅助" };
const GM_COUNTRIES = {
  "South Korea": "韩国", China: "中国", Taiwan: "中国台湾", "Hong Kong": "中国香港",
  Japan: "日本", Vietnam: "越南", USA: "美国", "United States": "美国", Canada: "加拿大",
  France: "法国", Germany: "德国", Denmark: "丹麦", Sweden: "瑞典", Spain: "西班牙",
  Poland: "波兰", Brazil: "巴西", Turkey: "土耳其", Australia: "澳大利亚",
  Argentina: "阿根廷", Finland: "芬兰", Thailand: "泰国", Russia: "俄罗斯",
  Italy: "意大利", "United Kingdom": "英国", Philippines: "菲律宾", Singapore: "新加坡",
  Netherlands: "荷兰", Belgium: "比利时", Norway: "挪威", Mexico: "墨西哥",
  Greece: "希腊", Ukraine: "乌克兰"
};
const GM_REGION_GROUP = {
  "South Korea": "亚洲", China: "亚洲", Taiwan: "亚洲", "Hong Kong": "亚洲",
  Japan: "亚洲", Vietnam: "亚洲", Thailand: "亚洲", Philippines: "亚洲", Singapore: "亚洲",
  France: "欧洲", Germany: "欧洲", Denmark: "欧洲", Sweden: "欧洲", Spain: "欧洲",
  Poland: "欧洲", Finland: "欧洲", Italy: "欧洲", "United Kingdom": "欧洲",
  Netherlands: "欧洲", Belgium: "欧洲", Norway: "欧洲", Russia: "欧洲", Turkey: "欧洲",
  Greece: "欧洲", Ukraine: "欧洲",
  "United States": "美洲", USA: "美洲", Canada: "美洲", Brazil: "美洲", Argentina: "美洲", Mexico: "美洲",
  Australia: "大洋洲"
};
const GM_TEAM_ALIASES = {
  "sk telecom t1": "t1", "sk telecom t1 k": "t1", "skt t1": "t1", "skt": "t1", "t1": "t1",
  "samsung galaxy": "gen", "ssg": "gen", "ksv": "gen", "gen.g": "gen", "gen.g esports": "gen", "gen": "gen",
  "damwon gaming": "dk", "dwg": "dk", "dwg kia": "dk", "dplus": "dk", "dplus kia": "dk", "dk": "dk",
  "bilibili gaming": "blg", "blg": "blg",
  "hanwha life esports": "hle", "hle": "hle", "rox tigers": "hle", "koo tigers": "hle",
  "invictus gaming": "ig", "ig": "ig",
  "top esports": "tes", "tes": "tes",
  "g2 esports": "g2", "g2": "g2",
  "cloud9": "c9", "c9": "c9",
  "team liquid": "tlaw", "team liquid honda": "tlaw", "tlaw": "tlaw",
  "karmine corp": "kc", "kc": "kc",
  "movistar koi": "mkoi", "mkoi": "mkoi",
  "anyone's legend": "al", "al": "al",
  "ctbc flying oyster": "cfo", "cfo": "cfo",
  "furia": "fur", "fur": "fur",
  "los": "los", "los grandes": "los",
  "lyon": "lyon",
  "mvk": "mvk", "mgn vikings esports": "mvk",
  "tsw": "tsw", "team secret whales": "tsw"
};

let gmPlayerCache = null;

function gmIsWorldTitle(title) {
  const s = String(title || "");
  if (/esports world cup|\bewc\b|regional finals|qualifier|promotion|play.in|gauntlet/i.test(s)) return false;
  return /\bworlds\b|world championship|全球总决赛/i.test(s);
}

function gmParseAge(birthDate) {
  const m = String(birthDate || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const today = dateParts(Date.now()).date.split("-").map(Number);
  return today[0] - y - (today[1] < mo || (today[1] === mo && today[2] < d) ? 1 : 0);
}

function gmNormTeam(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return GM_TEAM_ALIASES[s] || s;
}

function gmFindTeamObj(nameOrId) {
  if (!nameOrId) return null;
  const norm = gmNormTeam(nameOrId);
  if (teams[norm]) return teams[norm];
  const low = String(nameOrId).trim().toLowerCase();
  return Object.values(teams).find(t => t.short.toLowerCase() === low || t.name.toLowerCase() === low) || null;
}

function gmCopyText(text, okMsg) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => toast(okMsg)).catch(() => {
      window.prompt("复制以下内容", text);
    });
  } else {
    window.prompt("复制以下内容", text);
  }
}

function gmBuildPlayers() {
  if (gmPlayerCache) return gmPlayerCache;
  if (!directoryData) return [];

  // Aggregate Worlds 2026 stats from catalog.matches
  const wStats = {};
  const wMatches = sortMatches(catalog.matches.filter(m => m.event_id === "worlds-2026"), true);
  for (const m of wMatches) {
    for (const g of (m.games || [])) {
      for (const [teamId, line] of Object.entries(g.lineups || {})) {
        for (const row of line) {
          const pid = row.profileId || catalog.rosters?.current?.[row.player.toLowerCase()];
          if (!pid) continue;
          const s = wStats[pid] ??= { team: teamId, code: row.gol_id, games: 0, wins: 0, kda: [0, 0, 0], roles: {} };
          s.games += 1;
          if (g.winner === teamId) s.wins += 1;
          if (Array.isArray(row.kda)) row.kda.forEach((v, i) => { s.kda[i] += Number(v) || 0; });
          if (row.role) s.roles[row.role] = (s.roles[row.role] || 0) + 1;
        }
      }
    }
  }

  const leagueByTeam = {};
  for (const r of (catalog.rankings || [])) {
    if (r.team && r.league) leagueByTeam[r.team] = r.league;
  }

  const poolIds = new Set(Object.keys(wStats));
  for (const [pid, p] of Object.entries(directoryData.players || {})) {
    if (poolIds.has(pid)) continue;
    const hasPhoto = Boolean(directoryData.details?.[pid]?.photo);
    const hasWorldCup = (p.cups || []).some(c => String(c[0]).startsWith("World Championship/"));
    if (hasPhoto || hasWorldCup) poolIds.add(pid);
  }

  const list = [];
  for (const pid of poolIds) {
    const p = directoryData.players[pid];
    if (!p) continue;
    const extra = directoryData.details?.[pid] || {};
    const ws = wStats[pid] || null;
    const hist = catalog.rosters?.history?.[pid] || [];
    const pro = ws?.code ? directoryData.career?.[ws.code] : null;

    // Worlds titles (dedup by year, exclude EWC)
    const worldYears = new Set();
    let msiCount = 0;
    let regCount = 0;
    const finals = (pro?.finals || []).filter(r => !/regional finals|qualifier|promotion|play.in|gauntlet/i.test(r[0]));
    for (const [title, , res] of finals) {
      if (res !== "WIN") continue;
      if (gmIsWorldTitle(title)) {
        const yr = /season 3/i.test(title) ? "2013" : (title.match(/20\d\d/)?.[0] || title);
        worldYears.add(yr);
      } else if (/\bmsi\b|mid-season invitational/i.test(title)) {
        msiCount += 1;
      } else {
        regCount += 1;
      }
    }
    for (const cup of (p.cups || [])) {
      if (String(cup[0]).startsWith("World Championship/")) {
        const yr = cup[1] ? String(cup[1]).slice(0, 4) : String(cup[0]).split("/")[1];
        if (yr) worldYears.add(yr);
      }
    }

    // Roles
    const parsedRoles = position(p).filter(r => GM_ROLES.includes(r));
    let primaryRole = parsedRoles[0] || "";
    if (ws && Object.keys(ws.roles).length) {
      primaryRole = Object.entries(ws.roles).sort((a, b) => b[1] - a[1])[0][0];
    }
    const allRoles = [...new Set([primaryRole, ...parsedRoles].filter(Boolean))];

    // Team
    const teamRaw = ws?.team || extra.team || p.team || hist[0]?.[1] || "";
    const teamObj = ws?.team ? teams[ws.team] : gmFindTeamObj(teamRaw);
    const teamId = teamObj?.id || "";
    const teamShort = teamObj?.short || teamRaw || "—";
    const league = leagueByTeam[teamId] || "";

    // History team keys for overlap hint
    const pastTeams = new Set([teamShort, teamId, ...hist.map(h => h[1])].filter(Boolean).map(gmNormTeam));

    // Age & Country
    const age = gmParseAge(p.birth_date);
    const countryEn = p.country || "";
    const countryZh = GM_COUNTRIES[countryEn] || countryEn || "—";
    const region = GM_REGION_GROUP[countryEn] || "";

    // Player ranking
    const games = ws?.games || 0;
    const wins = ws?.wins || 0;
    const wr = games ? wins / games : 0;
    const earnings = Number(extra.earnings_usd) || 0;
    const worldsCount = worldYears.size;
    const score = worldsCount * 40 + msiCount * 18 + regCount * 6 + wr * 28 + Math.min(games, 20) * 1.2 + Math.min(earnings / 100000, 15) * 2.0;

    list.push({
      id: pid,
      ign: p.id,
      realName: [p.name, p.romanized_name].filter(Boolean).join(" · "),
      searchTerms: [p.id, p.title, p.name, p.romanized_name, teamShort, teamObj?.name, teamRaw, countryZh, countryEn].filter(Boolean).join(" ").toLowerCase(),
      photo: extra.photo || "",
      inWorlds: Boolean(ws),
      role: primaryRole,
      roles: allRoles,
      teamId,
      teamShort,
      teamObj,
      league,
      pastTeams,
      countryEn,
      countryZh,
      region,
      age,
      birthDate: p.birth_date || "",
      worldsCount,
      worldYears: [...worldYears].sort(),
      msiCount,
      regCount,
      games,
      wins,
      wr,
      kda: ws?.kda || [0, 0, 0],
      earnings,
      score,

    });
  }

  gmPlayerCache = list.sort((a, b) => Number(b.inWorlds) - Number(a.inWorlds) || b.score - a.score || a.ign.localeCompare(b.ign));
  return gmPlayerCache;
}

function gmPhotoHtml(player, cls = "", eager = false) {
  const src = player.photo || "/rftv-preview/assets/player-placeholder.svg";
  return `<img class="${cls}" src="${escapeHtml(src)}" alt="${escapeHtml(player.ign)}" ${eager ? 'decoding="sync"' : 'loading="lazy"'} onerror="this.onerror=null;this.src='/rftv-preview/assets/player-placeholder.svg'">`;
}

function gmSubNav(active) {
  const items = [
    ["hub", "/games", "小游戏大厅"],
    ["guess", "/games/guess", "猜选手"],
    ["bp", "/games/bp", "无畏征召 BP"],["sim","/games/sim","BP 模拟器"],
  ];
  return `<nav class="games-subnav" aria-label="小游戏栏目">
    <div class="games-tabs">
      ${items.map(([k, href, label]) => `<a href="${href}" class="${active === k ? "active" : ""}">${label}</a>`).join("")}
    </div>
    <span class="games-subnav-note">纯前端 · 复用本站真实赛事档案</span>
  </nav>`;
}

function ensureGamePlayers(cb) {
  if (directoryData) { cb(); return; }
  const origin = currentUrl();
  main.innerHTML = `<div class="games-root">${gmSubNav(origin.split("/")[2] || "hub")}<div class="loading" role="status">正在载入选手档案与赛事数据…</div></div>`;
  loadPlayers().then(() => {
    if (currentUrl() === origin) cb();
  }).catch(() => {
    directoryRequest = null;
    if (currentUrl() === origin) {
      main.innerHTML = `<div class="games-root">${gmSubNav("hub")}${panel("加载失败", emptyState("选手数据暂时无法载入", "请稍后重试。", "/games", "返回小游戏大厅"))}</div>`;
    }
  });
}

/* ==================== ROUTER ENTRY ==================== */
function gamesPage(subPath = "") {
  const seg = (subPath || "").split("/")[0].toLowerCase();
  if (!seg) {
    renderGamesHub();
  } else if (seg === "guess") {
    ensureGamePlayers(renderGuessGame);
  } else if (seg === "sim") { bpSimPage(); } else if (seg === "bp") {
    renderClassicBpGame();
  } else {
    notFound();
  }
}

/* ==================== HUB (/games) ==================== */
function renderGamesHub() {
  document.title = "小游戏 · RFTV 峡谷赛程";
  const champCount = Object.keys(catalog.champions || {}).length;
  const dailyNo = gmDailyNumber();
  main.innerHTML = `<div class="games-root">
    ${gmSubNav("hub")}
    <section class="hub-banner">
      <div>
        <h1>RFTV 峡谷小游戏</h1>
        <p>从 2026 全球总决赛选手档案中寻找答案，或用 ${champCount} 名英雄模拟禁选。</p>
      </div>
      <div class="hub-stats">
        <div class="hub-stat"><b>96</b><small>世界赛选手</small></div>
        <div class="hub-stat"><b>${champCount}</b><small>英雄图标</small></div>
        <div class="hub-stat"><b>#${dailyNo}</b><small>今日题号</small></div>
      </div>
    </section>

    <div class="hub-grid">
      <a class="hub-card" href="/games/guess">
        <div class="hub-cover">
          <div class="hub-cover-split">
            <img src="/rftv-preview/assets/players/1971.jpg" alt="Faker" loading="lazy">
            <img src="/rftv-preview/assets/players/52625.jpg" alt="Bin" loading="lazy">
            <img src="/rftv-preview/assets/players/26530.jpg" alt="Chovy" loading="lazy">
          </div>
          <span class="hub-badge">LOL WORDLE</span>
        </div>
        <div class="hub-body">
          <h2>猜选手</h2>
          <p>8 次机会推理神秘职业选手。比对位置、国籍、战队、年龄与 S 赛冠军数，支持「每日一题」与「无限模式」及战绩分享。</p>
          <div class="hub-meta"><span>8 次机会 · 6 项线索</span><span>开始挑战 →</span></div>
        </div>
      </a>

      <a class="hub-card" href="/games/bp">
        <div class="hub-cover">
          <div class="hub-cover-split">
            <img src="/rftv-preview/assets/portraits/Ahri.jpg" alt="九尾妖狐" loading="lazy">
            <img src="/rftv-preview/assets/portraits/LeeSin.jpg" alt="盲僧" loading="lazy">
            <img src="/rftv-preview/assets/portraits/Kaisa.jpg" alt="虚空之女" loading="lazy">
          </div>
          <span class="hub-badge">FEARLESS DRAFT</span>
        </div>
        <div class="hub-body">
          <h2>无畏征召模拟 BP</h2>
          <p>经典英雄联盟左右对称原版 BP 界面，完整 20 步状态机，支持蓝/红先手切换、BO1/BO3/BO5 无畏征召锁定与中英文搜英雄。</p>
          <div class="hub-meta"><span>20 步状态机 · 多局锁定</span><span>进入 BP 台 →</span></div>
        </div>
      </a>
    </div>
  </div>`;
}

/* ==================== GAME 1: GUESS PLAYER (/games/guess) ==================== */
const GUESS_MAX_TRIES = 8;
const guessState = {
  mode: "daily", // "daily" | "infinite"
  targetId: null,
  guesses: [],   // array of player ids
  status: "playing", // "playing" | "win" | "lose"
  query: "",
  dropOpen: false,
  focusIdx: 0,
  infiniteSeed: 0,
  loadedDailyKey: "",
};

function gmDailyKey() {
  return dateParts(Date.now()).date; // YYYY-MM-DD (UTC+8)
}

function gmDailyNumber() {
  const epoch = Date.UTC(2026, 0, 1);
  const parts = gmDailyKey().split("-").map(Number);
  return Math.max(1, Math.floor((Date.UTC(parts[0], parts[1] - 1, parts[2]) - epoch) / 86400000) + 1);
}

function gmHashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function guessAnswerCandidates(all) {
  // Prioritize Worlds 2026 players with full metadata + notable Worlds winners with full metadata
  return all.filter(p => p.role && p.countryZh !== "—" && p.teamShort !== "—" && p.age !== null && (p.inWorlds || p.worldsCount >= 1 || p.photo));
}

function guessEnsureTarget(all) {
  const candidates = guessAnswerCandidates(all);
  if (!candidates.length) return null;
  if (guessState.mode === "daily") {
    const key = gmDailyKey();
    if (guessState.loadedDailyKey !== key) {
      guessState.loadedDailyKey = key;
      const worldsComplete = candidates.filter(p => p.inWorlds);
      const dailyPool = worldsComplete.length ? worldsComplete : candidates;
      const idx = gmHashStr("rftv-guess-" + key) % dailyPool.length;
      const target = dailyPool[idx];
      guessState.targetId = target.id;
      // Restore saved daily progress from localStorage
      try {
        const saved = JSON.parse(localStorage.getItem("rftv:guess-daily:" + key) || "null");
        if (saved && saved.targetId === target.id && Array.isArray(saved.guesses)) {
          guessState.guesses = saved.guesses.filter(id => all.some(x => x.id === id));
          guessState.status = saved.status || (guessState.guesses.includes(target.id) ? "win" : guessState.guesses.length >= GUESS_MAX_TRIES ? "lose" : "playing");
        } else {
          guessState.guesses = [];
          guessState.status = "playing";
        }
      } catch {
        guessState.guesses = [];
        guessState.status = "playing";
      }
    }
  } else {
    if (!guessState.targetId || !candidates.some(p => p.id === guessState.targetId)) {
      const idx = Math.floor(Math.random() * candidates.length);
      guessState.targetId = candidates[idx].id;
      guessState.guesses = [];
      guessState.status = "playing";
    }
  }
  return all.find(p => p.id === guessState.targetId) || candidates[0];
}

function guessSaveDaily() {
  if (guessState.mode !== "daily") return;
  try {
    localStorage.setItem("rftv:guess-daily:" + gmDailyKey(), JSON.stringify({
      targetId: guessState.targetId,
      guesses: guessState.guesses,
      status: guessState.status,
    }));
  } catch { /* ignore */ }
}

function guessCompare(g, t) {
  // Position
  let roleState = "miss", roleNote = "";
  if (g.role === t.role) roleState = "match";
  else if (g.roles.some(r => t.roles.includes(r))) { roleState = "close"; roleNote = "副位置重叠"; }

  // Country
  let countryState = "miss", countryNote = "";
  if (g.countryEn && g.countryEn === t.countryEn) countryState = "match";
  else if (g.region && g.region === t.region) { countryState = "close"; countryNote = "同为" + g.region; }

  // Team
  let teamState = "miss", teamNote = "";
  if (g.teamShort !== "—" && g.teamShort === t.teamShort) teamState = "match";
  else {
    const sharedClub = [...g.pastTeams].some(k => k && k !== "—" && t.pastTeams.has(k));
    if (sharedClub) { teamState = "close"; teamNote = "同队渊源"; }
    else if (g.league && g.league === t.league) { teamState = "close"; teamNote = "同属 " + g.league; }
  }

  // Age
  let ageState = "miss", ageArrow = "";
  if (g.age !== null && t.age !== null) {
    const diff = t.age - g.age;
    if (diff === 0) ageState = "match";
    else {
      if (Math.abs(diff) <= 2) ageState = "close";
      ageArrow = diff > 0 ? "↑" : "↓";
    }
  }

  // Worlds titles
  const wDiff = t.worldsCount - g.worldsCount;
  let wState = "miss", wArrow = "";
  if (wDiff === 0) wState = "match";
  else {
    if (Math.abs(wDiff) === 1) wState = "close";
    wArrow = wDiff > 0 ? "↑" : "↓";
  }

  return {
    role: { state: roleState, note: roleNote },
    country: { state: countryState, note: countryNote },
    team: { state: teamState, note: teamNote },
    age: { state: ageState, arrow: ageArrow },
    worlds: { state: wState, arrow: wArrow },
  };
}

function guessFilteredDropdown(all) {
  const q = guessState.query.trim().toLowerCase();
  const used = new Set(guessState.guesses);
  return all
    .filter(p => !used.has(p.id) && (!q || p.searchTerms.includes(q)))
    .slice(0, 14);
}

function guessDropdownHtml(all) {
  if (!guessState.dropOpen || guessState.status !== "playing") return "";
  const items = guessFilteredDropdown(all);
  if (!items.length) {
    return `<div class="guess-dropdown"><div class="guess-option" style="cursor:default;color:var(--g-muted)">未找到匹配选手</div></div>`;
  }
  return `<div class="guess-dropdown" role="listbox">${items.map((p, idx) => `
    <button type="button" class="guess-option ${idx === guessState.focusIdx ? "focused" : ""}" data-g-pick="${escapeHtml(p.id)}">
      ${gmPhotoHtml(p, "", true)}
      <div><strong>${escapeHtml(p.ign)}</strong><small>${escapeHtml(p.realName || p.countryZh)}</small></div>
      <span class="guess-option-meta">
        ${p.teamObj ? emblem(p.teamObj.id) : ""}
        <span>${escapeHtml(p.teamShort)}</span>
        <span>· ${escapeHtml(GM_ROLE_CN[p.role] || "—")}</span>
      </span>
    </button>
  `).join("")}</div>`;
}

function guessShareText(all, target) {
  const emoji = s => s === "match" ? "🟩" : s === "close" ? "🟨" : "⬜";
  const rows = guessState.guesses.map(id => {
    const g = all.find(x => x.id === id);
    if (!g) return "";
    const c = guessCompare(g, target);
    return `${emoji(c.role.state)}${emoji(c.country.state)}${emoji(c.team.state)}${emoji(c.age.state)}${emoji(c.worlds.state)}`;
  }).filter(Boolean);
  const tag = guessState.mode === "daily" ? `每日一题 #${gmDailyNumber()} (${gmDailyKey()})` : "无限模式";
  const score = guessState.status === "win" ? `${guessState.guesses.length}/${GUESS_MAX_TRIES}` : `X/${GUESS_MAX_TRIES}`;
  return `RFTV 猜选手 · ${tag} · ${score}\n${rows.join("\n")}\n${location.origin}/rftv-preview/games/guess`;
}

function renderGuessGame() {
  document.title = "猜选手 · RFTV 小游戏";
  const all = gmBuildPlayers();
  const target = guessEnsureTarget(all);
  if (!target) {
    main.innerHTML = `<div class="games-root">${gmSubNav("guess")}${panel("猜选手", emptyState("暂无可用选手数据"))}</div>`;
    return;
  }

  const pips = Array.from({ length: GUESS_MAX_TRIES }, (_, i) => {
    const cls = i < guessState.guesses.length ? (guessState.status === "win" && i === guessState.guesses.length - 1 ? "win" : "used") : "";
    return `<span class="guess-pip ${cls}"></span>`;
  }).join("");

  const rowsHtml = [...guessState.guesses].reverse().map(id => {
    const g = all.find(x => x.id === id);
    if (!g) return "";
    const c = guessCompare(g, target);
    return `<div class="guess-row">
      <div class="guess-cell player">${gmPhotoHtml(g)}<div class="gp-meta"><strong>${escapeHtml(g.ign)}</strong><small>${escapeHtml(g.realName || (g.inWorlds ? "2026 世界赛" : "知名职业选手"))}</small></div></div>
      <div class="guess-cell ${c.role.state}" data-label="位置"><span>${escapeHtml(GM_ROLE_CN[g.role] || "—")}</span>${c.role.note ? `<small>${escapeHtml(c.role.note)}</small>` : ""}</div>
      <div class="guess-cell ${c.country.state}" data-label="国籍 / 地区"><span>${escapeHtml(g.countryZh)}</span>${c.country.note ? `<small>${escapeHtml(c.country.note)}</small>` : ""}</div>
      <div class="guess-cell ${c.team.state}" data-label="战队"><span class="team-inline">${g.teamObj ? emblem(g.teamObj.id) : ""}${escapeHtml(g.teamShort)}</span>${c.team.note ? `<small>${escapeHtml(c.team.note)}</small>` : ""}</div>
      <div class="guess-cell ${c.age.state}" data-label="年龄"><span>${g.age !== null ? g.age + " 岁" : "—"}${c.age.arrow ? `<span class="guess-arrow">${c.age.arrow}</span>` : ""}</span>${g.birthDate ? `<small>${escapeHtml(g.birthDate.slice(0, 4))} 年生</small>` : ""}</div>
      <div class="guess-cell ${c.worlds.state}" data-label="S 赛冠军"><span>${g.worldsCount} 冠${c.worlds.arrow ? `<span class="guess-arrow">${c.worlds.arrow}</span>` : ""}</span>${g.worldYears.length ? `<small>${escapeHtml(g.worldYears.slice(-3).map(y=>String(y).slice(-2)).join("/"))}</small>` : ""}</div>
    </div>`;
  }).join("");

  const resultHtml = guessState.status !== "playing" ? `
    <div class="guess-result ${guessState.status === "win" ? "win" : ""}">
      ${gmPhotoHtml(target, "guess-result-photo", true)}
      <div class="guess-result-info">
        <h3>${guessState.status === "win" ? `猜对了！第 ${guessState.guesses.length} 次命中 · ${escapeHtml(target.ign)}` : `挑战结束 · 正确答案：${escapeHtml(target.ign)}`}</h3>
        <div class="gr-sub">${escapeHtml(target.realName || "")}${target.realName ? " · " : ""}${escapeHtml(target.countryZh)} · ${escapeHtml(GM_ROLE_CN[target.role] || "—")} · ${escapeHtml(target.teamShort)} · ${target.age !== null ? target.age + " 岁" : "年龄未知"}</div>
        <div class="guess-result-tags">
          <span class="gm-pill gold">S 赛 ${target.worldsCount} 冠${target.worldYears.length ? "（" + target.worldYears.join(" / ") + "）" : ""}</span>
          ${target.inWorlds ? `<span class="gm-pill">2026 世界赛 ${target.games} 局 · ${(target.wr * 100).toFixed(0)}% 胜率</span>` : ""}
          ${target.msiCount ? `<span class="gm-pill">MSI ${target.msiCount} 冠</span>` : ""}
        </div>
      </div>
      <div class="guess-result-actions">
        <button type="button" class="gm-btn primary" data-g-cmd="share">复制文字战绩</button>
        <a class="gm-btn" href="/players/${escapeHtml(target.id)}">查看选手档案</a>
        ${guessState.mode === "infinite"
          ? `<button type="button" class="gm-btn" data-g-cmd="new-infinite">再来一题</button>`
          : `<button type="button" class="gm-btn" data-g-cmd="mode-infinite">去玩无限模式</button>`}
      </div>
    </div>
  ` : "";

  const candidatesCount = guessAnswerCandidates(all).filter(p => guessState.mode === "infinite" || p.inWorlds).length;

  main.innerHTML = `<div class="games-root">
    ${gmSubNav("guess")}
    <section class="panel">
      <div class="panel-heading">
        <h2><span class="section-mark" aria-hidden="true"></span>猜选手</h2>
        <span class="muted small">${guessState.mode === "daily" ? `每日一题 #${gmDailyNumber()} · ${gmDailyKey()}` : "无限随机模式"} · 出题池 ${candidatesCount} 人</span>
      </div>
      <div class="gm-toolbar">
        <div class="gm-group">
          <div class="gm-seg" role="group" aria-label="游戏模式">
            <button type="button" class="${guessState.mode === "daily" ? "active" : ""}" data-g-cmd="mode-daily">每日一题</button>
            <button type="button" class="${guessState.mode === "infinite" ? "active" : ""}" data-g-cmd="mode-infinite">无限模式</button>
          </div>
          <span class="gm-pill">剩余机会：${Math.max(0, GUESS_MAX_TRIES - guessState.guesses.length)} / ${GUESS_MAX_TRIES}</span>
          <div class="guess-tries" aria-hidden="true">${pips}</div>
        </div>
        <div class="gm-group">
          ${guessState.mode === "infinite" ? `<button type="button" class="gm-btn" data-g-cmd="new-infinite">换一题</button>` : ""}
          ${guessState.guesses.length && guessState.status === "playing" ? `<button type="button" class="gm-btn danger" data-g-cmd="give-up">揭晓答案</button>` : ""}
          <button type="button" class="gm-btn" data-g-cmd="share" ${!guessState.guesses.length ? "disabled" : ""}>复制战绩</button>
        </div>
      </div>
      <div class="guess-body">
        ${resultHtml}
        ${guessState.status === "playing" ? `
          <div class="guess-input-bar">
            <div class="guess-combo">
              <input id="guess-search" class="guess-search" type="search" autocomplete="off" placeholder="选手 ID、姓名、战队或国籍" value="${escapeHtml(guessState.query)}">
              <div id="guess-dd-slot">${guessDropdownHtml(all)}</div>
            </div>
            <button type="button" class="gm-btn primary" data-g-cmd="submit-top">猜测</button>
          </div>
        ` : ""}
        <div class="guess-legend">
          <span><i class="ok"></i>完全匹配</span>
          <span><i class="close"></i>接近</span>
          <span><i class="miss"></i>不匹配</span>
          <span><b>↑</b> 更高　<b>↓</b> 更低</span>
        </div>
        <details class="guess-help"><summary>怎样算接近？</summary>副位置重叠、同大区、曾效力同队或同赛区、年龄相差不超过 2 岁、世界赛冠军数相差 1 次。</details>
        <div class="guess-board-wrap">
          <div class="guess-board">
            <div class="guess-head">
              <span>选手</span><span>位置</span><span>国籍 / 地区</span><span>战队</span><span>年龄</span><span>S 赛冠军</span>
            </div>
            ${rowsHtml || `<div class="guess-empty">输入并选择一名职业选手开始推理，你有 ${GUESS_MAX_TRIES} 次机会！</div>`}
          </div>
        </div>
      </div>
    </section>
  </div>`;
}

function guessSubmit(playerId) {
  const all = gmBuildPlayers();
  const target = guessEnsureTarget(all);
  if (!target || guessState.status !== "playing") return;
  if (!all.some(p => p.id === playerId) || guessState.guesses.includes(playerId)) return;
  guessState.guesses.push(playerId);
  guessState.query = "";
  guessState.dropOpen = false;
  guessState.focusIdx = 0;
  if (playerId === target.id) {
    guessState.status = "win";
    toast(`恭喜猜中 ${target.ign}！`);
  } else if (guessState.guesses.length >= GUESS_MAX_TRIES) {
    guessState.status = "lose";
    toast(`机会用完，正确答案是 ${target.ign}`);
  }
  guessSaveDaily();
  renderGuessGame();
}

/* ==================== GAME 3: CLASSIC ORIGINAL LOL BP (/games/bp) ==================== */
function bpBuildSteps(firstSide) {
  const f = firstSide === "red" ? "red" : "blue";
  const s = f === "blue" ? "red" : "blue";
  return [
    { seq: 1,  side: f, kind: "ban",  idx: 0 },
    { seq: 2,  side: s, kind: "ban",  idx: 0 },
    { seq: 3,  side: f, kind: "ban",  idx: 1 },
    { seq: 4,  side: s, kind: "ban",  idx: 1 },
    { seq: 5,  side: f, kind: "ban",  idx: 2 },
    { seq: 6,  side: s, kind: "ban",  idx: 2 },
    { seq: 7,  side: f, kind: "pick", idx: 0 },
    { seq: 8,  side: s, kind: "pick", idx: 0 },
    { seq: 9,  side: s, kind: "pick", idx: 1 },
    { seq: 10, side: f, kind: "pick", idx: 1 },
    { seq: 11, side: f, kind: "pick", idx: 2 },
    { seq: 12, side: s, kind: "pick", idx: 2 },
    { seq: 13, side: s, kind: "ban",  idx: 3 },
    { seq: 14, side: f, kind: "ban",  idx: 3 },
    { seq: 15, side: s, kind: "ban",  idx: 4 },
    { seq: 16, side: f, kind: "ban",  idx: 4 },
    { seq: 17, side: s, kind: "pick", idx: 3 },
    { seq: 18, side: f, kind: "pick", idx: 3 },
    { seq: 19, side: f, kind: "pick", idx: 4 },
    { seq: 20, side: s, kind: "pick", idx: 4 },
  ];
}

// 常用分路允许重叠。英雄称号以本站数据为准，名字来自腾讯英雄资料。
const bpLanes={
  top:new Set("Aatrox Akali Ambessa Aurora Camille Cassiopeia Chogath Darius DrMundo Fiora Gangplank Garen Gnar Gragas Gwen Heimerdinger Illaoi Irelia Jax Jayce Kayle Kennen Kled KSante Malphite Maokai Mordekaiser Nasus Olaf Ornn Pantheon Poppy Quinn RekSai Renekton Rengar Riven Rumble Ryze Sett Shen Shyvana Singed Sion Skarner Smolder Swain TahmKench Teemo Trundle Tryndamere Udyr Urgot Vayne Vladimir Volibear Warwick Yasuo Yone Yorick Zaahen Zac".split(" ")),
  jungle:new Set("Ambessa Amumu Belveth Brand Briar Diana DrMundo Ekko Elise Evelynn Fiddlesticks Gragas Graves Gwen Hecarim Ivern JarvanIV Jax Karthus Kayn Khazix Kindred LeeSin Lillia Maokai MasterYi MonkeyKing Morgana Naafiri Nidalee Nocturne Nunu Olaf Pantheon Poppy Qiyana Rammus RekSai Rengar Sejuani Shaco Shyvana Skarner Sylas Taliyah Talon Teemo Trundle Udyr Vi Viego Volibear Warwick XinZhao Zaahen Zac Zed Zyra".split(" ")),
  mid:new Set("Ahri Akali Akshan Anivia Annie AurelionSol Aurora Azir Brand Cassiopeia Chogath Corki Diana Ekko Fizz Galio Gragas Heimerdinger Hwei Irelia Jayce Karma Kassadin Katarina Kayle Kennen Leblanc Lissandra Locke Lucian Lux Malphite Malzahar Mel Naafiri Neeko Orianna Pantheon Qiyana Rumble Ryze Seraphine Smolder Swain Sylas Syndra Taliyah Talon Tristana TwistedFate Varus Veigar Velkoz Vex Viktor Vladimir Xerath Yasuo Yone Zed Ziggs Zilean Zoe".split(" ")),
  bot:new Set("Aphelios Ashe Caitlyn Corki Draven Ezreal Hwei Jhin Jinx Kaisa Kalista Karthus KogMaw Lucian Mel MissFortune Nilah Samira Senna Seraphine Sivir Smolder Swain Tristana Twitch Varus Vayne Veigar Xayah Yasuo Yunara Zeri Ziggs".split(" ")),
  support:new Set("Alistar Amumu Annie Ashe Bard Blitzcrank Brand Braum Elise Fiddlesticks Galio Gragas Heimerdinger Janna Karma Leona Lulu Lux Maokai Milio Morgana Nami Nautilus Neeko Pantheon Poppy Pyke Rakan Rell Renata Senna Seraphine Shaco Shen Sona Soraka Swain TahmKench Taric Thresh Velkoz Xerath Yuumi Zilean Zoe Zyra".split(" ")),
};
const bpNames={
  "Aatrox": "亚托克斯",
  "Ahri": "阿狸",
  "Akali": "阿卡丽",
  "Akshan": "阿克尚",
  "Alistar": "阿利斯塔",
  "Ambessa": "安蓓萨",
  "Amumu": "阿木木",
  "Anivia": "艾尼维亚",
  "Annie": "安妮",
  "Aphelios": "厄斐琉斯",
  "Ashe": "艾希",
  "AurelionSol": "奥瑞利安·索尔",
  "Aurora": "阿萝拉",
  "Azir": "阿兹尔",
  "Bard": "巴德",
  "Belveth": "卑尔维斯",
  "Blitzcrank": "布里茨",
  "Brand": "布兰德",
  "Braum": "布隆",
  "Briar": "贝蕾亚",
  "Caitlyn": "凯特琳",
  "Camille": "卡蜜尔",
  "Cassiopeia": "卡西奥佩娅",
  "Chogath": "科加斯",
  "Corki": "库奇",
  "Darius": "德莱厄斯",
  "Diana": "黛安娜",
  "Draven": "德莱文",
  "DrMundo": "蒙多医生",
  "Ekko": "艾克",
  "Elise": "伊莉丝",
  "Evelynn": "伊芙琳",
  "Ezreal": "伊泽瑞尔",
  "Fiddlesticks": "费德提克",
  "Fiora": "菲奥娜",
  "Fizz": "菲兹",
  "Galio": "加里奥",
  "Gangplank": "普朗克",
  "Garen": "盖伦",
  "Gnar": "纳尔",
  "Gragas": "古拉加斯",
  "Graves": "格雷福斯",
  "Gwen": "格温",
  "Hecarim": "赫卡里姆",
  "Heimerdinger": "黑默丁格",
  "Hwei": "彗",
  "Illaoi": "俄洛伊",
  "Irelia": "艾瑞莉娅",
  "Ivern": "艾翁",
  "Janna": "迦娜",
  "JarvanIV": "嘉文四世",
  "Jax": "贾克斯",
  "Jayce": "杰斯",
  "Jhin": "烬",
  "Jinx": "金克丝",
  "Kaisa": "卡莎",
  "Kalista": "卡莉丝塔",
  "Karma": "卡尔玛",
  "Karthus": "卡尔萨斯",
  "Kassadin": "卡萨丁",
  "Katarina": "卡特琳娜",
  "Kayle": "凯尔",
  "Kayn": "凯隐",
  "Kennen": "凯南",
  "Khazix": "卡兹克",
  "Kindred": "千珏",
  "Kled": "克烈",
  "KogMaw": "克格莫",
  "KSante": "奎桑提",
  "Leblanc": "乐芙兰",
  "LeeSin": "李青",
  "Leona": "蕾欧娜",
  "Lillia": "莉莉娅",
  "Lissandra": "丽桑卓",
  "Locke": "洛克",
  "Lucian": "卢锡安",
  "Lulu": "璐璐",
  "Lux": "拉克丝",
  "Malphite": "墨菲特",
  "Malzahar": "玛尔扎哈",
  "Maokai": "茂凯",
  "MasterYi": "易",
  "Mel": "梅尔",
  "Milio": "米利欧",
  "MissFortune": "厄运小姐",
  "MonkeyKing": "孙悟空",
  "Mordekaiser": "莫德凯撒",
  "Morgana": "莫甘娜",
  "Naafiri": "纳亚菲利",
  "Nami": "娜美",
  "Nasus": "内瑟斯",
  "Nautilus": "诺提勒斯",
  "Neeko": "妮蔻",
  "Nidalee": "奈德丽",
  "Nilah": "尼菈",
  "Nocturne": "魔腾",
  "Nunu": "努努和威朗普",
  "Olaf": "奥拉夫",
  "Orianna": "奥莉安娜",
  "Ornn": "奥恩",
  "Pantheon": "潘森",
  "Poppy": "波比",
  "Pyke": "派克",
  "Qiyana": "奇亚娜",
  "Quinn": "奎因",
  "Rakan": "洛",
  "Rammus": "拉莫斯",
  "RekSai": "雷克塞",
  "Rell": "芮尔",
  "Renata": "烈娜塔 · 戈拉斯克",
  "Renekton": "雷克顿",
  "Rengar": "雷恩加尔",
  "Riven": "锐雯",
  "Rumble": "兰博",
  "Ryze": "瑞兹",
  "Samira": "莎弥拉",
  "Sejuani": "瑟庄妮",
  "Senna": "赛娜",
  "Seraphine": "萨勒芬妮",
  "Sett": "瑟提",
  "Shaco": "萨科",
  "Shen": "慎",
  "Shyvana": "希瓦娜",
  "Singed": "辛吉德",
  "Sion": "赛恩",
  "Sivir": "希维尔",
  "Skarner": "斯卡纳",
  "Smolder": "斯莫德",
  "Sona": "娑娜",
  "Soraka": "索拉卡",
  "Swain": "斯维因",
  "Sylas": "塞拉斯",
  "Syndra": "辛德拉",
  "TahmKench": "塔姆",
  "Taliyah": "塔莉垭",
  "Talon": "泰隆",
  "Taric": "塔里克",
  "Teemo": "提莫",
  "Thresh": "锤石",
  "Tristana": "崔丝塔娜",
  "Trundle": "特朗德尔",
  "Tryndamere": "泰达米尔",
  "TwistedFate": "崔斯特",
  "Twitch": "图奇",
  "Udyr": "乌迪尔",
  "Urgot": "厄加特",
  "Varus": "韦鲁斯",
  "Vayne": "薇恩",
  "Veigar": "维迦",
  "Velkoz": "维克兹",
  "Vex": "薇古丝",
  "Vi": "蔚",
  "Viego": "佛耶戈",
  "Viktor": "维克托",
  "Vladimir": "弗拉基米尔",
  "Volibear": "沃利贝尔",
  "Warwick": "沃里克",
  "Xayah": "霞",
  "Xerath": "泽拉斯",
  "XinZhao": "赵信",
  "Yasuo": "亚索",
  "Yone": "永恩",
  "Yorick": "约里克",
  "Yunara": "芸阿娜",
  "Yuumi": "悠米",
  "Zaahen": "亚恒",
  "Zac": "扎克",
  "Zed": "劫",
  "Zeri": "泽丽",
  "Ziggs": "吉格斯",
  "Zilean": "基兰",
  "Zoe": "佐伊",
  "Zyra": "婕拉"
};
const bp2State = {
  lane: "all",
  firstSide: "blue", // "blue" | "red"
  bestOf: 3,         // 1 | 3 | 5
  fearless: true,
  gameNo: 1,
  lockedByGame: [],  // [{ game: 1, champs: [10 ids] }, ...]
  actions: [],       // length 0..20
  query: "",
};

function bp2LockedMap() {
  const map = new Map();
  if (!bp2State.fearless) return map;
  for (const g of bp2State.lockedByGame) {
    for (const cid of g.champs) map.set(cid, g.game);
  }
  return map;
}

function bp2Filtered() {
  const q = bp2State.query.trim().toLowerCase();
  return Object.entries(catalog.champions || {})
    .filter(([id]) => bp2State.lane==="all" || bpLanes[bp2State.lane].has(id))
    .filter(([id,c]) => [id,c.name,bpNames[id]].some(name=>name?.toLowerCase().includes(q)))
    .sort((a, b) => (a[1].name || a[0]).localeCompare(b[1].name || b[0], "zh-CN"));

}

function bp2Count(list){
  const unavailable = new Set([...bp2State.actions,...bp2LockedMap().keys()]);
  const available = bp2State.actions.length>=20 ? 0 : list.filter(([id])=>!unavailable.has(id)).length;
  return `可用 ${available} / ${list.length} 名`;
}
function refreshPool(){
  const pool=document.getElementById("bp2-pool");
  if(!pool)return;
  const list=bp2Filtered();
  pool.innerHTML=bp2PoolHtml(list);
  document.getElementById("bp2-count").textContent=bp2Count(list);
  pool.scrollTop=0;
}
function bp2PoolHtml(list) {
  const used = new Set(bp2State.actions);
  const locked = bp2LockedMap();

  const done = bp2State.actions.length >= 20;
  if (!list.length) {
    return `<div class="guess-empty" style="grid-column:1/-1;">未找到匹配英雄</div>`;
  }
  return list.map(([id, c]) => {
    const lockGame = locked.get(id);
    const isUsed = used.has(id);
    const disabled = done || isUsed || Boolean(lockGame);
    const title = lockGame ? `${c.name} (${id}) · 第 ${lockGame} 局已选（无畏锁定）` : isUsed ? `${c.name} (${id}) · 本局已用` : `${c.name} (${id})`;
    return `<button type="button" class="bp-champ" data-bp2-pick="${escapeHtml(id)}" ${disabled ? "disabled" : ""} title="${escapeHtml(title)}">
      ${lockGame ? `<span class="lock-mark">G${lockGame}锁</span>` : ""}
      <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name || id)}" loading="lazy">
      <span>${escapeHtml(c.name || id)}</span>
    </button>`;
  }).join("");
}

function bp2SummaryText(steps) {
  const nameOf = cid => catalog.champions?.[cid]?.name || cid;
  const sideText = (side, kind) => steps
    .filter(s => s.side === side && s.kind === kind)
    .map(s => nameOf(bp2State.actions[s.seq - 1] || "—"))
    .join(" / ");
  return `RFTV 模拟 BP · BO${bp2State.bestOf}${bp2State.fearless ? "（无畏征召）" : ""} · 第 ${bp2State.gameNo} 局（${bp2State.firstSide === "blue" ? "蓝方" : "红方"}先手）
蓝方禁用：${sideText("blue", "ban")}
蓝方选用：${sideText("blue", "pick")}
红方禁用：${sideText("red", "ban")}
红方选用：${sideText("red", "pick")}`;
}

function renderClassicBpGame() {
  document.title = "无畏征召模拟 BP · RFTV 小游戏";
  const steps = bpBuildSteps(bp2State.firstSide);
  const activeStep = steps[bp2State.actions.length] || null;
  const lockedMap = bp2LockedMap();
  const canNext = !activeStep && bp2State.gameNo < bp2State.bestOf;

  const renderBanRow = side => {
    const bans = steps.filter(s => s.side === side && s.kind === "ban");
    const slots = bans.map(step => {
      const cid = bp2State.actions[step.seq - 1];
      const c = cid ? catalog.champions?.[cid] : null;
      const isAct = activeStep?.seq === step.seq;
      const tip = c ? `第 ${String(step.seq).padStart(2, "0")} 步 · 禁用 ${c.name}` : `第 ${String(step.seq).padStart(2, "0")} 步 · 待禁用`;
      return `<div class="bp-c-ban ${c ? "filled" : ""} ${isAct ? "active" : ""}" title="${escapeHtml(tip)}">
        <span class="seq-tag">${String(step.seq).padStart(2, "0")}</span>
        ${c ? `<img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" decoding="sync">` : `<span class="slot-hint">B${step.idx + 1}</span>`}
      </div>`;
    }).join("");
    const firstTag = bp2State.firstSide === side ? " · 先手" : " · 后手";
    return `<div class="bp-classic-side-bans ${side}">
      <div class="bp-classic-side-title">${side === "blue" ? "蓝方 · BLUE SIDE" : "红方 · RED SIDE"}${firstTag}</div>
      <div class="bp-classic-ban-row">${slots}</div>
    </div>`;
  };

  const renderPickCol = side => {
    const picks = steps.filter(s => s.side === side && s.kind === "pick");
    return `<div class="bp-classic-col">${picks.map(step => {
      const cid = bp2State.actions[step.seq - 1];
      const c = cid ? catalog.champions?.[cid] : null;
      const isAct = activeStep?.seq === step.seq;
      const art = c ? (c.portrait || c.image) : "";
      return `<div class="bp-c-pick ${side} ${isAct ? "active" : ""}">
        <div class="bp-c-art">${art ? `<img src="${escapeHtml(art)}" alt="${escapeHtml(c.name)}" decoding="sync">` : `P${step.idx + 1}`}</div>
        <div class="bp-c-info">
          <strong>${c ? escapeHtml(c.name) : (isAct ? "等待选用…" : "待定")}</strong>
          <small>${c ? escapeHtml(cid) : (side === "blue" ? `蓝方 Pick ${step.idx + 1}` : `红方 Pick ${step.idx + 1}`)}</small>
        </div>
        <span class="bp-c-seq">#${String(step.seq).padStart(2, "0")}</span>
      </div>`;
    }).join("")}</div>`;
  };

  const axisHtml = `<div class="bp-classic-axis" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => {
    const isAct = activeStep?.kind === "pick" && activeStep.idx === i;
    return `<span class="${isAct ? "active" : ""}">P${i + 1}</span>`;
  }).join("")}</div>`;

  const statusPill = activeStep
    ? `<span class="gm-pill ${activeStep.side}">第 ${String(activeStep.seq).padStart(2, "0")} 步 · ${activeStep.side === "blue" ? "蓝方" : "红方"}${activeStep.kind === "ban" ? "禁用" : "选用"}</span>`
    : `<span class="gm-pill ok">第 ${bp2State.gameNo} 局 · 20 步完成</span>`;

  const lockedStrip = bp2State.fearless && bp2State.lockedByGame.length ? `
    <div class="bp-locked-strip">
      <strong>前局已选 · 无畏锁定（${lockedMap.size}）：</strong>
      ${bp2State.lockedByGame.map(g => g.champs.map(cid => {
        const c = catalog.champions?.[cid];
        return c ? `<span class="bp-locked-chip" title="第 ${g.game} 局已选 · ${escapeHtml(c.name)}"><img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}">G${g.game} ${escapeHtml(c.name)}</span>` : "";
      }).join("")).join("")}
    </div>
  ` : "";

  const completeBar = !activeStep ? `
    <div class="bp-complete-bar">
      <span>第 ${bp2State.gameNo} / ${bp2State.bestOf} 局 BP 已完成！${canNext ? (bp2State.fearless ? "点击「下一局」将自动锁定本局 10 名已选英雄。" : "可继续进入下一局。") : "本系列赛已全部完成。"}</span>
      <div class="gm-group">
        <button type="button" class="gm-btn" data-bp2-cmd="copy">复制本局摘要</button>
        ${canNext ? `<button type="button" class="gm-btn primary" data-bp2-cmd="next-game">下一局（G${bp2State.gameNo + 1}）</button>` : `<button type="button" class="gm-btn primary" data-bp2-cmd="reset">重新开始</button>`}
      </div>
    </div>
  ` : "";

  const poolList=bp2Filtered();

  main.innerHTML = `<div class="games-root">
    ${gmSubNav("bp")}
    <section class="panel">
      <div class="panel-heading">
        <h2><span class="section-mark" aria-hidden="true"></span>无畏征召模拟 BP</h2>
        <span class="muted small">经典英雄联盟左右对称原版 BP · 20 步顺序自动落位</span>
      </div>
      <div class="gm-toolbar">
        <div class="gm-group">
          ${statusPill}
          <span class="gm-pill gold">G${bp2State.gameNo} / BO${bp2State.bestOf}</span>
          <div class="gm-seg" role="group" aria-label="先手方">
            <button type="button" class="${bp2State.firstSide === "blue" ? "active" : ""}" data-bp2-first="blue">蓝方先手</button>
            <button type="button" class="${bp2State.firstSide === "red" ? "active" : ""}" data-bp2-first="red">红方先手</button>
          </div>
          <div class="gm-seg" role="group" aria-label="赛制">
            ${[1, 3, 5].map(n => `<button type="button" class="${bp2State.bestOf === n ? "active" : ""}" data-bp2-bo="${n}">BO${n}</button>`).join("")}
          </div>
          <button type="button" class="gm-btn ${bp2State.fearless ? "active" : ""}" data-bp2-cmd="fearless">无畏征召：${bp2State.fearless ? "开" : "关"}</button>
        </div>
        <div class="gm-group">
          <button type="button" class="gm-btn" data-bp2-cmd="random" ${!activeStep ? "disabled" : ""}>随机一步</button>
          <button type="button" class="gm-btn" data-bp2-cmd="undo" ${!bp2State.actions.length ? "disabled" : ""}>撤销</button>
          <button type="button" class="gm-btn primary" data-bp2-cmd="next-game" ${!canNext ? "disabled" : ""}>下一局</button>
          <button type="button" class="gm-btn danger" data-bp2-cmd="reset">重置</button>
        </div>
      </div>
      ${lockedStrip}
      <div class="bp-classic-board">
        <div class="bp-classic-bans">
          ${renderBanRow("blue")}
          <div class="bp-classic-center">
            <strong>模拟 BP · G${bp2State.gameNo}</strong>
            <span>${activeStep ? `当前 #${String(activeStep.seq).padStart(2, "0")} / 20` : "20 / 20 完成"}</span>
          </div>
          ${renderBanRow("red")}
        </div>
        <div class="bp-classic-picks">
          ${renderPickCol("blue")}
          ${axisHtml}
          ${renderPickCol("red")}
        </div>
      </div>
      ${completeBar}
    </section>

    <section class="panel">
      <div class="bp-pool-bar">
        <div class="gm-group">
          <strong style="font-size:13px;">英雄池</strong>
          <span id="bp2-count" class="muted small" aria-live="polite">${bp2Count(poolList)}</span>
        </div>
        <input id="bp2-search" class="gm-input" style="width:220px;" type="search" placeholder="搜索名字、称号或英文 ID" value="${escapeHtml(bp2State.query)}">
      </div>
      <div class="bp-lanes" role="group" aria-label="按分路筛选英雄">
        ${Object.entries({all:"全部",...GM_ROLE_CN}).map(([id,name])=>`<button type="button" data-lane="${id}" aria-pressed="${id===bp2State.lane}">${name}</button>`).join("")}
      </div>
      <div class="bp-pool-grid" id="bp2-pool">${bp2PoolHtml(poolList)}</div>
    </section>
  </div>`;
}

/* ==================== DELEGATED EVENTS ==================== */
document.addEventListener("click", e => {
  // --- Game 1: Guess Player ---
  const gPick = e.target.closest("[data-g-pick]");
  if (gPick) { guessSubmit(gPick.dataset.gPick); return; }

  const gCmd = e.target.closest("[data-g-cmd]");
  if (gCmd) {
    const cmd = gCmd.dataset.gCmd;
    const all = gmBuildPlayers();
    if (cmd === "mode-daily") {
      guessState.mode = "daily";
      guessState.loadedDailyKey = "";
      guessState.query = "";
      guessState.dropOpen = false;
    } else if (cmd === "mode-infinite") {
      guessState.mode = "infinite";
      guessState.targetId = null;
      guessState.guesses = [];
      guessState.status = "playing";
      guessState.query = "";
      guessState.dropOpen = false;
    } else if (cmd === "new-infinite") {
      const prev = guessState.targetId;
      const cands = guessAnswerCandidates(all).filter(p => p.id !== prev);
      guessState.targetId = (cands[Math.floor(Math.random() * cands.length)] || all[0]).id;
      guessState.guesses = [];
      guessState.status = "playing";
      guessState.query = "";
      guessState.dropOpen = false;
    } else if (cmd === "give-up") {
      guessState.status = "lose";
      guessSaveDaily();
    } else if (cmd === "share") {
      const t = guessEnsureTarget(all);
      if (t) gmCopyText(guessShareText(all, t), "文字战绩已复制");
      return;
    } else if (cmd === "submit-top") {
      const top = guessFilteredDropdown(all)[guessState.focusIdx] || guessFilteredDropdown(all)[0];
      if (top) { guessSubmit(top.id); return; }
      toast("请先输入并选择一名选手");
      return;
    }
    renderGuessGame();
    return;
  }

  // Close guess dropdown when clicking outside
  if (guessState.dropOpen && !e.target.closest(".guess-combo")) {
    guessState.dropOpen = false;
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = "";
  }

  // --- Game 3: Classic Original BP ---
  const lane=e.target.closest("[data-lane]");
  if(lane){
    bp2State.lane=lane.dataset.lane;
    for(const button of lane.parentElement.children)button.setAttribute("aria-pressed",String(button===lane));
    refreshPool();
    return;
  }
  const bp2Pick = e.target.closest("[data-bp2-pick]");
  if (bp2Pick) {
    const cid = bp2Pick.dataset.bp2Pick;
    if (bp2State.actions.length >= 20 || bp2State.actions.includes(cid) || bp2LockedMap().has(cid)) return;
    bp2State.actions.push(cid);
    renderClassicBpGame();
    return;
  }
  const bp2First = e.target.closest("[data-bp2-first]");
  if (bp2First) {
    const next = bp2First.dataset.bp2First;
    if (bp2State.firstSide !== next) {
      const had = bp2State.actions.length > 0;
      bp2State.firstSide = next;
      bp2State.actions = [];
      if (had) toast(`已切换为${next === "blue" ? "蓝方" : "红方"}先手，本局已重置`);
    }
    renderClassicBpGame();
    return;
  }
  const bp2Bo = e.target.closest("[data-bp2-bo]");
  if (bp2Bo) {
    const bo = Number(bp2Bo.dataset.bp2Bo);
    bp2State.bestOf = bo;
    if (bo === 1) {
      bp2State.gameNo = 1;
      bp2State.lockedByGame = [];
    } else if (bp2State.gameNo > bo) {
      bp2State.gameNo = bo;
      bp2State.lockedByGame = bp2State.lockedByGame.filter(g => g.game < bo);
    }
    renderClassicBpGame();
    return;
  }
  const bp2Cmd = e.target.closest("[data-bp2-cmd]");
  if (bp2Cmd) {
    const cmd = bp2Cmd.dataset.bp2Cmd;
    const steps = bpBuildSteps(bp2State.firstSide);
    if (cmd === "fearless") {
      bp2State.fearless = !bp2State.fearless;
    } else if (cmd === "undo") {
      bp2State.actions.pop();
    } else if (cmd === "random") {
      if (bp2State.actions.length < 20) {
        const used = new Set(bp2State.actions);
        const locked = bp2LockedMap();
        const avail = Object.keys(catalog.champions || {}).filter(id => !used.has(id) && !locked.has(id));
        if (avail.length) bp2State.actions.push(avail[Math.floor(Math.random() * avail.length)]);
      }
    } else if (cmd === "next-game") {
      if (bp2State.actions.length === 20 && bp2State.gameNo < bp2State.bestOf) {
        const picks = steps.filter(s => s.kind === "pick").map(s => bp2State.actions[s.seq - 1]).filter(Boolean);
        bp2State.lockedByGame.push({ game: bp2State.gameNo, champs: picks });
        bp2State.gameNo += 1;
        bp2State.actions = [];
        toast(`进入第 ${bp2State.gameNo} 局${bp2State.fearless ? "，已锁定前局 10 名已选英雄" : ""}`);
      }
    } else if (cmd === "reset") {
      bp2State.gameNo = 1;
      bp2State.lockedByGame = [];
      bp2State.actions = [];
      bp2State.query = "";
      bp2State.lane = "all";
    } else if (cmd === "copy") {
      gmCopyText(bp2SummaryText(steps), "本局 BP 摘要已复制");
      return;
    }
    renderClassicBpGame();
  }
});

document.addEventListener("input", e => {
  if (e.target.id === "guess-search") {
    guessState.query = e.target.value;
    guessState.dropOpen = true;
    guessState.focusIdx = 0;
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = guessDropdownHtml(gmBuildPlayers());
  } else if (e.target.id === "bp2-search") {
    bp2State.query = e.target.value;
    refreshPool();
  }
});

document.addEventListener("focusin", e => {
  if (e.target.id === "guess-search") {
    guessState.dropOpen = true;
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = guessDropdownHtml(gmBuildPlayers());
  }
});

document.addEventListener("keydown", e => {
  if (e.target.id !== "guess-search") return;
  const all = gmBuildPlayers();
  const items = guessFilteredDropdown(all);
  if (e.key === "ArrowDown") {
    e.preventDefault();
    guessState.dropOpen = true;
    guessState.focusIdx = Math.min(items.length - 1, guessState.focusIdx + 1);
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = guessDropdownHtml(all);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    guessState.focusIdx = Math.max(0, guessState.focusIdx - 1);
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = guessDropdownHtml(all);
  } else if (e.key === "Enter") {
    e.preventDefault();
    const pick = items[guessState.focusIdx] || items[0];
    if (pick) guessSubmit(pick.id);
  } else if (e.key === "Escape") {
    guessState.dropOpen = false;
    const dd = document.getElementById("guess-dd-slot");
    if (dd) dd.innerHTML = "";
  }
});
