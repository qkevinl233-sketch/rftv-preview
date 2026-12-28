"use strict";

/* Standard 20-step competitive LoL BP sequence mapped to user's symmetrical Phase 1 | Phase 2 sketch */
const BP_STEPS = [
  { seq: 1,  side: "blue", kind: "ban",  phase: 1, idx: 0 },
  { seq: 2,  side: "red",  kind: "ban",  phase: 1, idx: 0 },
  { seq: 3,  side: "blue", kind: "ban",  phase: 1, idx: 1 },
  { seq: 4,  side: "red",  kind: "ban",  phase: 1, idx: 1 },
  { seq: 5,  side: "blue", kind: "ban",  phase: 1, idx: 2 },
  { seq: 6,  side: "red",  kind: "ban",  phase: 1, idx: 2 },
  { seq: 7,  side: "blue", kind: "pick", phase: 1, idx: 0 },
  { seq: 8,  side: "red",  kind: "pick", phase: 1, idx: 0 },
  { seq: 9,  side: "red",  kind: "pick", phase: 1, idx: 1 },
  { seq: 10, side: "blue", kind: "pick", phase: 1, idx: 1 },
  { seq: 11, side: "blue", kind: "pick", phase: 1, idx: 2 },
  { seq: 12, side: "red",  kind: "pick", phase: 1, idx: 2 },
  { seq: 13, side: "red",  kind: "ban",  phase: 2, idx: 0 },
  { seq: 14, side: "blue", kind: "ban",  phase: 2, idx: 0 },
  { seq: 15, side: "red",  kind: "ban",  phase: 2, idx: 1 },
  { seq: 16, side: "blue", kind: "ban",  phase: 2, idx: 1 },
  { seq: 17, side: "red",  kind: "pick", phase: 2, idx: 0 },
  { seq: 18, side: "blue", kind: "pick", phase: 2, idx: 0 },
  { seq: 19, side: "blue", kind: "pick", phase: 2, idx: 1 },
  { seq: 20, side: "red",  kind: "pick", phase: 2, idx: 1 },
];

const bpState = {
  fearless: true,
  gameNo: 1,
  lockedPrev: [], // champions picked in previous games (Fearless Draft)
  actions: [],    // array of championId aligned with BP_STEPS[0..k-1]
  query: "",
};

function bpUnavailableSet() {
  const set = new Set(bpState.actions);
  if (bpState.fearless) {
    for (const cid of bpState.lockedPrev) set.add(cid);
  }
  return set;
}

function renderBpSlot(step) {
  const champId = bpState.actions[step.seq - 1];
  const isCurrent = bpState.actions.length === step.seq - 1;
  const champ = champId ? catalog.champions[champId] : null;
  const imgSrc = champ ? (step.kind === "pick" ? (champ.portrait || champ.image) : champ.image) : "";
  return `<div class="bps-slot ${step.kind} ${champ ? "filled" : ""} ${isCurrent ? "active" : ""}" data-bp-seq="${step.seq}">
    <span class="seq-badge">${String(step.seq).padStart(2, "0")}</span>
    ${champ
      ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(champ.name)}" decoding="sync"><span class="champ-name">${escapeHtml(champ.name)}</span>`
      : `<span class="slot-empty">${isCurrent ? (step.kind === "ban" ? "待禁用" : "待选用") : (step.kind === "ban" ? "Ban" : "Pick")}</span>`}
  </div>`;
}

function renderBpSide(sideKey, sideLabel) {
  const by = (phase, kind) => BP_STEPS.filter(s => s.side === sideKey && s.phase === phase && s.kind === kind);
  return `<section class="bps-side ${sideKey}">
    <div class="bps-side-head">
      <strong>${sideLabel}</strong>
      <span class="muted small">左：第一轮（3 Ban / 3 Pick） · 右：第二轮（2 Ban / 2 Pick）</span>
    </div>
    <div class="bps-phase-grid">
      <div class="bps-phase-col">
        <div>
          <div class="bps-row-label"><span>一轮禁用 (一b)</span><span>3 槽</span></div>
          <div class="bps-slots cols-3">${by(1, "ban").map(renderBpSlot).join("")}</div>
        </div>
        <div>
          <div class="bps-row-label"><span>一轮选用 (一p)</span><span>3 槽</span></div>
          <div class="bps-slots cols-3">${by(1, "pick").map(renderBpSlot).join("")}</div>
        </div>
      </div>
      <div class="bps-divider" aria-hidden="true"></div>
      <div class="bps-phase-col">
        <div>
          <div class="bps-row-label"><span>二轮禁用 (二b)</span><span>2 槽</span></div>
          <div class="bps-slots cols-2">${by(2, "ban").map(renderBpSlot).join("")}</div>
        </div>
        <div>
          <div class="bps-row-label"><span>二轮选用 (二p)</span><span>2 槽</span></div>
          <div class="bps-slots cols-2">${by(2, "pick").map(renderBpSlot).join("")}</div>
        </div>
      </div>
    </div>
  </section>`;
}

function renderBpPool() {
  const used = bpUnavailableSet();
  const q = bpState.query.trim().toLowerCase();
  const list = Object.entries(catalog.champions || {})
    .filter(([id, c]) => !q || id.toLowerCase().includes(q) || (c.name || "").toLowerCase().includes(q))
    .sort((a, b) => (a[1].name || a[0]).localeCompare(b[1].name || b[0], "zh-CN"));
  const done = bpState.actions.length >= 20;
  return list.map(([id, c]) => {
    const disabled = done || used.has(id);
    return `<button type="button" class="bps-champ-btn" data-bp-pick="${escapeHtml(id)}" ${disabled ? "disabled" : ""} title="${escapeHtml(c.name || id)}">
      <img src="${escapeHtml(c.image)}" alt="" loading="lazy">
      <span>${escapeHtml(c.name || id)}</span>
    </button>`;
  }).join("");
}

function bpSimPage() {
  document.title = "模拟 BP · RFTV 峡谷赛程";
  const step = BP_STEPS[bpState.actions.length];
  const statusCls = step ? step.side : "done";
  const statusText = step
    ? `第 ${bpState.gameNo} 局 · 当前第 ${String(step.seq).padStart(2, "0")} 步：${step.side === "blue" ? "蓝方" : "红方"}${step.kind === "ban" ? "禁用 (Ban)" : "选用 (Pick)"}`
    : `第 ${bpState.gameNo} 局 · 20 步 BP 已完成`;

  const fearlessBar = bpState.fearless && bpState.lockedPrev.length
    ? `<div class="bps-fearless"><strong>无畏征召前局锁定 (${bpState.lockedPrev.length})：</strong>${bpState.lockedPrev.map(id => {
        const c = catalog.champions[id];
        return c ? `<img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" title="${escapeHtml(c.name)}">` : "";
      }).join("")}</div>`
    : "";

  main.innerHTML = `${gmSubNav("sim")}<div class="bps-wrap">
    <section class="panel">
      <div class="panel-heading">
        <h2><span class="section-mark" aria-hidden="true"></span>模拟 BP · 蓝红分轮棋盘</h2>
        <span class="muted small">按手绘草图布局：上蓝下红 · 左一轮 | 右二轮</span>
      </div>
      <div class="bps-toolbar">
        <div class="bps-toolbar-left">
          <span class="bps-status ${statusCls}">${statusText}</span>
          <button type="button" class="bps-btn ${bpState.fearless ? "active" : ""}" data-bp-cmd="fearless">无畏征召：${bpState.fearless ? "开" : "关"}</button>
        </div>
        <div class="bps-toolbar-right">
          <button type="button" class="bps-btn" data-bp-cmd="random" ${!step ? "disabled" : ""}>随机一步</button>
          <button type="button" class="bps-btn" data-bp-cmd="undo" ${!bpState.actions.length ? "disabled" : ""}>撤销</button>
          <button type="button" class="bps-btn" data-bp-cmd="next-game" ${step ? "disabled" : ""}>下一局（锁定本局10人）</button>
          <button type="button" class="bps-btn" data-bp-cmd="reset">重置全部</button>
        </div>
      </div>
      ${fearlessBar}
      <div class="bps-board">
        ${renderBpSide("blue", "蓝方 · BLUE SIDE（先手）")}
        ${renderBpSide("red", "红方 · RED SIDE（后手）")}
      </div>
    </section>

    <section class="panel">
      <div class="bps-pool-head">
        <strong style="font-size:13px;">英雄池（点击直接落位到当前高亮槽）</strong>
        <input id="bps-search" type="search" placeholder="搜索英雄中文名或英文 ID…" value="${escapeHtml(bpState.query)}">
      </div>
      <div class="bps-pool-grid" id="bps-pool">${renderBpPool()}</div>
    </section>
  </div>`;
}

document.addEventListener("click", e => {
  const pickBtn = e.target.closest("[data-bp-pick]");
  if (pickBtn) {
    const cid = pickBtn.dataset.bpPick;
    if (bpState.actions.length >= 20 || bpUnavailableSet().has(cid)) return;
    bpState.actions.push(cid);
    bpSimPage();
    return;
  }
  const cmdBtn = e.target.closest("[data-bp-cmd]");
  if (!cmdBtn) return;
  const cmd = cmdBtn.dataset.bpCmd;
  if (cmd === "undo") {
    bpState.actions.pop();
  } else if (cmd === "fearless") {
    bpState.fearless = !bpState.fearless;
  } else if (cmd === "random") {
    const used = bpUnavailableSet();
    const avail = Object.keys(catalog.champions || {}).filter(id => !used.has(id));
    if (avail.length && bpState.actions.length < 20) {
      bpState.actions.push(avail[Math.floor(Math.random() * avail.length)]);
    }
  } else if (cmd === "next-game") {
    if (bpState.actions.length === 20) {
      BP_STEPS.forEach((s, idx) => {
        if (s.kind === "pick") bpState.lockedPrev.push(bpState.actions[idx]);
      });
      bpState.actions = [];
      bpState.gameNo += 1;
    }
  } else if (cmd === "reset") {
    bpState.actions = [];
    bpState.lockedPrev = [];
    bpState.gameNo = 1;
    bpState.query = "";
  }
  bpSimPage();
});

document.addEventListener("input", e => {
  if (e.target.id !== "bps-search") return;
  bpState.query = e.target.value;
  const pool = document.getElementById("bps-pool");
  if (pool) pool.innerHTML = renderBpPool();
});
