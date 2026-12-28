"use strict";

/**
 * RFTV LGC S4 (2026 虎牙传奇杯 S4 / 老头杯) Dedicated Event Template
 * Styled identically to the Worlds 2026 HLTV light/dark portal template.
 * 100% backed by verified lgc_s4_verified JSON bundle served in catalog.lgc_s4.
 */
const RFTVLgcS4 = (() => {
  const roleLabel = { captain: "队长", top: "上单", jungle: "打野", mid: "中单", bot: "下路", support: "辅助" };
  let selA = "pe";
  let selB = "op";
  let activeTab = "overview";

  function lookupPair(matrix, a, b) {
    if (!matrix || a === b) return null;
    const k1 = `${a}_vs_${b}`;
    if (matrix[k1]) return { pair: matrix[k1], swapped: false };
    const k2 = `${b}_vs_${a}`;
    if (matrix[k2]) return { pair: matrix[k2], swapped: true };
    return null;
  }

  function renderPredictor(teamsList, matrix) {
    const byId = Object.fromEntries(teamsList.map(t => [t.id, t]));
    if (!byId[selA]) selA = teamsList[0]?.id || "";
    if (!byId[selB] || selB === selA) selB = teamsList.find(t => t.id !== selA)?.id || "";
    const hit = lookupPair(matrix, selA, selB);
    let pA = 50, pB = 50, eA = 1500, eB = 1500, factors = [];
    if (hit) {
      const { pair, swapped } = hit;
      pA = swapped ? pair.win_prob[1] : pair.win_prob[0];
      pB = swapped ? pair.win_prob[0] : pair.win_prob[1];
      eA = swapped ? pair.effective_elo[1] : pair.effective_elo[0];
      eB = swapped ? pair.effective_elo[0] : pair.effective_elo[1];
      factors = pair.factors || [];
    }
    const opts = selected => teamsList.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === selected ? "selected" : ""}>${escapeHtml(t.short)} · ${escapeHtml(t.captain)}</option>`).join("");
    return `<section id="lgc-predictor" class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>老头杯 S4 对位胜率预测器（28 组全覆盖）</h2><span class="muted small">多因子 Elo 模型 · 正赛 + 阵容稳定度</span></div>
      <div class="lgc-pred-body">
        <div class="lgc-pred-controls">
          <select class="lgc-sel" data-lgc-sel="a" aria-label="选择蓝方战队">${opts(selA)}</select>
          <span class="lgc-vs">VS</span>
          <select class="lgc-sel" data-lgc-sel="b" aria-label="选择红方战队">${opts(selB)}</select>
        </div>
        <div class="lgc-prob-card">
          <div class="lgc-prob-nums">
            <div class="lpn left"><strong>${escapeHtml(byId[selA]?.short || selA)}</strong><b class="blue-txt">${pA.toFixed(1)}%</b><small>Elo ${eA.toFixed(0)}</small></div>
            <div class="lpn right"><small>Elo ${eB.toFixed(0)}</small><b class="red-txt">${pB.toFixed(1)}%</b><strong>${escapeHtml(byId[selB]?.short || selB)}</strong></div>
          </div>
          <div class="lgc-prob-bar"><i class="lpb-a" style="width:${pA.toFixed(1)}%"></i><i class="lpb-b" style="width:${pB.toFixed(1)}%"></i></div>
          ${factors.length ? `<div class="lgc-factors">${factors.map(f => `<span class="sq-tag">${escapeHtml(f)}</span>`).join("")}</div>` : ""}
        </div>
        <div class="an-subhead" style="margin-top:10px;"><strong>8×8 全对位胜率矩阵（点击任意格一键载入对比）</strong><span class="muted">行队对列队胜率 %</span></div>
        <div class="an-table-wrap">
          <table class="lgc-matrix-table">
            <thead><tr><th>对阵</th>${teamsList.map(t => `<th>${escapeHtml(t.short)}</th>`).join("")}</tr></thead>
            <tbody>
              ${teamsList.map(ra => `<tr>
                <td class="lm-head"><b>${escapeHtml(ra.short)}</b></td>
                ${teamsList.map(rb => {
                  if (ra.id === rb.id) return `<td class="lm-self">—</td>`;
                  const h = lookupPair(matrix, ra.id, rb.id);
                  const wp = h ? (h.swapped ? h.pair.win_prob[1] : h.pair.win_prob[0]) : 50;
                  const active = (ra.id === selA && rb.id === selB) || (ra.id === selB && rb.id === selA);
                  const cls = wp >= 56 ? "pos" : wp <= 44 ? "neg" : "";
                  return `<td class="lm-cell ${active ? "active" : ""}" data-lgc-pick="${escapeHtml(ra.id)},${escapeHtml(rb.id)}"><b class="${cls}">${wp.toFixed(0)}%</b></td>`;
                }).join("")}
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
  }

  function renderPage() {
    const lgc = catalog?.lgc_s4;
    if (!lgc || !lgc.analytics) return notFound();
    const { teams: tData, matches: mData, previews: pData, analytics } = lgc;
    const standings = analytics.standings || [];
    const teamsList = tData?.teams || standings;
    const byId = Object.fromEntries(teamsList.map(t => [t.id, t]));
    const records = mData?.records || [];
    const official = records.filter(r => r.type === "official");
    const scheduled = records.filter(r => r.type === "scheduled");

    document.title = "2026 虎牙传奇杯 S4（老头杯） · 峡谷赛程";

    const tabsHtml = `<nav class="event-tabs" aria-label="老头杯栏目">
      ${[["overview", "总览与胜率模型"], ["rosters", "8 队大名单"], ["matches", "赛果与赛前瞻"]].map(([k, lbl]) =>
        `<a href="/events/lgc-s4?analysis=1&tab=${k}" data-lgc-tab="${k}" aria-current="${activeTab === k}">${lbl}</a>`
      ).join("")}
    </nav>`;

    const standingsPanel = `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>战队积分与 Elo 实力榜</h2><span class="muted small">更新至 ${escapeHtml(analytics.updated_at || "2026-12-27")}</span></div>
      <div class="an-table-wrap">
        <table class="an-matrix-table">
          <thead>
            <tr>
              <th style="width:42px">#</th>
              <th class="col-hero">战队 / 队长</th>
              <th>正赛战绩</th>
              <th>小局</th>
              <th>综合 Elo</th>
              <th>首发状态</th>
              <th>虎牙直播间</th>
            </tr>
          </thead>
          <tbody>
            ${standings.map((s, idx) => {
              const info = byId[s.id] || s;
              const [w, l] = s.official || [0, 0];
              const [gw, gl] = s.game_record || [0, 0];
              const room = info.huya_room || s.huya_room;
              return `<tr>
                <td class="num"><b class="${idx < 3 ? "top-rank" : "muted"}">${idx + 1}</b></td>
                <td class="col-hero"><strong>${escapeHtml(s.short)}</strong> <span class="muted small">${escapeHtml(info.captain || "")}</span></td>
                <td class="num"><b class="${w > l ? "pos" : l > w ? "neg" : ""}">${w}胜 ${l}负</b></td>
                <td class="num muted">${gw}-${gl}</td>
                <td class="num"><b>${Number(s.effective_elo || s.raw_elo || 1500).toFixed(0)}</b></td>
                <td class="num"><span class="sq-tag">${s.stability_penalty ? "替补调整" : "全主力"}</span></td>
                <td class="num">${room ? `<a class="mini-go" href="${safeUrl(room)}" target="_blank" rel="noopener noreferrer">进入直播间 ↗</a>` : "—"}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>`;

    const upcomingPanel = scheduled.length ? `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>即将开赛与模型预测</h2><a href="https://www.huya.com/660000" target="_blank" rel="noopener noreferrer">虎牙官方 660000 ↗</a></div>
      <div class="lgc-match-list">
        ${scheduled.map(r => {
          const [a, b] = r.teams;
          const hit = lookupPair(analytics.matchup_matrix, a, b);
          const pA = hit ? (hit.swapped ? hit.pair.win_prob[1] : hit.pair.win_prob[0]) : 50;
          const pB = 100 - pA;
          return `<div class="lgc-match-card">
            <div class="lmc-top"><span class="sq-tag">${escapeHtml(r.stage)} · BO${r.best_of}</span><span class="muted small">${escapeHtml(r.date)} ${escapeHtml(r.time || "")}</span></div>
            <div class="lmc-vs"><b>${escapeHtml(byId[a]?.short || a)}</b><span class="muted">预测 ${pA.toFixed(1)}% vs ${pB.toFixed(1)}%</span><b>${escapeHtml(byId[b]?.short || b)}</b></div>
            ${r.note ? `<p class="lmc-note">${escapeHtml(r.note)}</p>` : ""}
          </div>`;
        }).join("")}
      </div>
    </section>` : "";

    const rostersPanel = `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>8 支参赛战队完整大名单</h2><span class="muted small">含队长兼教练与突发变动标注</span></div>
      <div class="lgc-roster-grid">
        ${teamsList.map(t => `<article class="lgc-team-card">
          <div class="ltc-head">
            <div><strong>${escapeHtml(t.short)}</strong><small>${escapeHtml(t.name)}</small></div>
            ${t.huya_room ? `<a class="mini-go" href="${safeUrl(t.huya_room)}" target="_blank" rel="noopener noreferrer">直播间 ↗</a>` : ""}
          </div>
          <div class="ltc-list">
            ${(t.roster || []).map(p => `<div class="ltc-row">
              <span class="share-role">${roleLabel[p.role] || escapeHtml(p.role)}</span>
              <b>${escapeHtml(p.player)}</b>
              ${p.note ? `<small class="muted">${escapeHtml(p.note)}</small>` : ""}
            </div>`).join("")}
          </div>
        </article>`).join("")}
      </div>
    </section>`;

    const matchesPanel = `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>已结束正赛赛果（${official.length} 场）</h2><span class="muted small">瑞士轮 BO3 · 全部附公开复核来源</span></div>
      <div class="lgc-match-list">
        ${official.map(r => {
          const [a, b] = r.teams;
          const [sa, sb] = r.score || [0, 0];
          const vid = r.clip_url || r.source;
          return `<div class="lgc-match-card">
            <div class="lmc-top"><span class="sq-tag">${escapeHtml(r.stage)} · BO${r.best_of}</span><span class="muted small">${escapeHtml(r.date)}</span></div>
            <div class="lmc-vs">
              <b class="${sa > sb ? "pos" : "muted"}">${escapeHtml(byId[a]?.short || a)}</b>
              <span class="lmc-score"><em class="${sa > sb ? "pos" : "neg"}">${sa}</em> : <em class="${sb > sa ? "pos" : "neg"}">${sb}</em></span>
              <b class="${sb > sa ? "pos" : "muted"}">${escapeHtml(byId[b]?.short || b)}</b>
              ${vid ? `<a class="mini-go" href="${safeUrl(vid)}" target="_blank" rel="noopener noreferrer">录像/来源 ↗</a>` : ""}
            </div>
            ${r.note ? `<p class="lmc-note">${escapeHtml(r.note)}</p>` : ""}
          </div>`;
        }).join("")}
      </div>
    </section>
    ${pData?.key_matchups?.length ? `<section class="panel an-panel">
      <div class="panel-heading"><h2><span class="section-mark"></span>焦点对位与赛前瞻</h2><span class="muted small">${pData.key_matchups.length} 组看点</span></div>
      <div class="lgc-notes-list">
        ${pData.key_matchups.map(km => `<div class="lgc-note-item"><strong>${escapeHtml(km.title)}</strong><p>${escapeHtml(km.analysis)}</p></div>`).join("")}
      </div>
    </section>` : ""}`;

    const caveats = pData?.data_caveats?.length ? `<div class="source-note event-source"><strong>数据口径与诚实声明：</strong>${pData.data_caveats.map(c => `<br>· ${escapeHtml(c)}`).join("")}</div>` : "";

    let body = "";
    if (activeTab === "rosters") body = rostersPanel;
    else if (activeTab === "matches") body = upcomingPanel + matchesPanel;
    else body = standingsPanel + upcomingPanel + renderPredictor(teamsList, analytics.matchup_matrix);

    main.innerHTML = `<div class="back-row"><a class="back-link" href="/events/lgc-s4">返回传奇杯赛程</a><span class="breadcrumbs">赛事 / 老头杯 S4</span></div>
      <div class="event-stack">
        <section class="panel">
          <div class="tournament">
            <div><small>LEGEND CUP S4　/　进行中</small><h1>2026 虎牙传奇杯 S4 <i>老头杯</i></h1><span>中国 · 虎牙直播 660000 · 瑞士轮</span></div>
            <div class="event-facts">
              <div><small>参赛队伍</small><strong>8 支</strong></div>
              <div><small>已核实正赛</small><strong>${official.length} 场</strong></div>
              <div><small>胜率模型</small><strong style="white-space:nowrap">28 组对位</strong></div>
            </div>
          </div>
          ${tabsHtml}
        </section>
        <div id="lgc-body-root" class="an-event-stack">${body}</div>
        ${caveats}
      </div>`;
  }

  document.addEventListener("click", e => {
    const tab = e.target.closest("[data-lgc-tab]");
    if (tab) {
      e.preventDefault();
      activeTab = tab.dataset.lgcTab;
      renderPage();
      return;
    }
    const pick = e.target.closest("[data-lgc-pick]");
    if (pick) {
      const [a, b] = pick.dataset.lgcPick.split(",");
      selA = a; selB = b;
      const el = document.getElementById("lgc-predictor");
      const lgc = catalog?.lgc_s4;
      if (el && lgc) el.outerHTML = renderPredictor(lgc.teams?.teams || lgc.analytics.standings, lgc.analytics.matchup_matrix);
    }
  });
  document.addEventListener("change", e => {
    const sel = e.target.closest("[data-lgc-sel]");
    if (!sel) return;
    if (sel.dataset.lgcSel === "a") selA = sel.value;
    else selB = sel.value;
    if (selA === selB) {
      const list = catalog?.lgc_s4?.teams?.teams || [];
      const other = list.find(t => t.id !== selA);
      if (other) selB = other.id;
    }
    const el = document.getElementById("lgc-predictor");
    const lgc = catalog?.lgc_s4;
    if (el && lgc) el.outerHTML = renderPredictor(lgc.teams?.teams || lgc.analytics.standings, lgc.analytics.matchup_matrix);
  });

  return { renderPage };
})();
