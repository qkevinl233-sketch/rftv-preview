"use strict";
const eventStates={live:"进行中",upcoming:"即将开始",finished:"已结束"};
const money=n=>Number.isFinite(n)?"$"+n.toLocaleString("en-US"):"—";
const teamLink=id=>`<a class="team-chip" href="/teams/${encodeURIComponent(id)}" title="${escapeHtml(teams[id].name)}">${emblem(id)}${escapeHtml(teams[id].short)}</a>`;
const eventMatches=id=>sortMatches(catalog.matches.filter(m=>m.event_id===id));
function eventFacts(event,matches) {
  const details=catalog.event_details?.[event.id];
  const count=details?.placements?.length||event.team_count||new Set(matches.flatMap(m=>m.teams)).size;
  const date=event.date_label&&!event.date_label.includes("待公布")?event.date_label.replace(" 北京时间",""):"—";
  return `<div class="event-facts">${[["比赛日期",date],["总奖金",money(details?.prize??event.prize)],["参赛队伍",count?count+" 支":"—"]].map(([k,v])=>`<div><small>${k}</small><strong>${escapeHtml(v)}</strong></div>`).join("")}</div>`;
}
const eventLogos={
  "lgc-s4":"lgc.jpg","worlds-2026":"worlds.png","msi-2026":"msi.png","first-stand-2027":"first-stand.png",
  "msi-2027":"msi.png","riot-117682466379299911":"lec.png","riot-117710290554180417":"cblol.png"
};
function eventCard(event) {
  const logo=eventLogos[event.id];
  const matches=eventMatches(event.id);
  const next=matches.find(m=>["scheduled","live"].includes(m.status));
  return `<article class="event-listing"><a class="event-open" href="/events/${escapeHtml(event.id)}">
    <span class="event-badge">${logo?`<img src="/rftv-preview/assets/events/${logo}" alt="">`:icon("rank")}</span><div><h3>${escapeHtml(event.name)}</h3><small>${escapeHtml(event.location||event.category)} · ${eventStates[event.status]}</small></div>${eventFacts(event,matches)}${icon("arrow")}</a>
    ${next?`<a class="event-next" href="/matches/${next.id}">${next.status==="live"?"进行中":"下一场"}　${dateParts(next.start).monthDay} ${dateParts(next.start).time}　${next.teams.map(t=>escapeHtml(teams[t].short)).join(" vs ")}　→</a>`:event.status!=="finished"?'<span class="event-next">对阵待公布</span>':""}</article>`;
}
function eventsPage() {
  document.title="赛事 · 峡谷赛程";
  main.innerHTML=`<div class="page-heading page-heading-flex"><div><small>EVENTS</small><h1>赛事</h1></div><div class="ph-actions"><a class="an-act-btn" href="/events?archive=1">历届赛事与转会 →</a></div></div>`+`<div class="event-stack">${Object.entries(eventStates).map(([status,label])=>{
    const rows=catalog.events.filter(e=>!e.demo&&e.status===status);
    return panel(label,rows.length?rows.map(eventCard).join(""):`<p class="placeholder">暂无${label}的赛事</p>`);
  }).join("")}</div>`;
}
function awardBoard(detail,matches) {
  const groups=new Map();
  for(const place of detail.placements){
    if(!groups.has(place.rank))groups.set(place.rank,[]);
    groups.get(place.rank).push(place);
  }
  const mvp=detail.mvp;
  const final=matches.find(m=>m.round==="总决赛"||m.round==="决赛")||matches.at(-1);
  const prizePanel=panel("奖金分配",`<div class="prizes"><div class="place-line head"><span>名次</span><span>参赛队伍</span><span>每队奖金 · USD</span></div>
    ${[...groups].map(([rank,list])=>`<div class="place-line"><b>${rank==="1"?"冠军":rank==="2"?"亚军":rank.replace("-","–")}</b><div>${list.map(r=>teamLink(r.team)).join("")}</div><strong>${money(list[0].usd)}</strong></div>`).join("")}</div>`);
  if(!mvp||!final)return prizePanel;
  const team=final.teams.find(t=>final.games.some(g=>g.lineups?.[t]?.some(p=>p.player.toLowerCase()===mvp.name.toLowerCase())));
  const mvpVods=final.vod?mediaLink(final.vod.url,"决赛回放"):final.games.filter(g=>g.vod).map(g=>mediaLink(g.vod.url,`G${g.number}`)).join(" · ");
  return `<div class="honours">${prizePanel}
    <section class="panel mvp-panel"><div class="panel-heading"><h2><span class="section-mark"></span>决赛 MVP</h2>${icon("rank")}</div>
    <a href="/players/${mvp.id}" class="mvp-card">${mvp.photo?`<img alt="${escapeHtml(mvp.name)}" src="${escapeHtml(mvp.photo)}">`:""}<div><small>FINALS MVP</small><strong>${escapeHtml(mvp.name)}</strong>${team?`<span>${emblem(team)} ${escapeHtml(teams[team].name)}</span>`:""}</div></a>
    <a class="mvp-action" href="/matches/${final.id}">决赛数据 ${icon("arrow")}</a><div class="mvp-vods">${mvpVods}</div></section></div>`;
}
function winnerOf(m){
  if(!m.score||m.score[0]===m.score[1])return null;
  return m.teams[Number(m.score[0]<m.score[1])];
}
function duel(match) {
  const winner=winnerOf(match);
  return `<a class="duel" href="/matches/${match.id}" title="${dateParts(match.start).monthDay} · Bo${match.best_of} · 查看比赛">${match.teams.map((t,i)=>`<span data-team="${t}" class="duel-line ${winner===t?"won":""}">${emblem(t)}<strong>${escapeHtml(teams[t].short)}</strong><b>${match.score?.[i]??"–"}</b></span>`).join("")}</a>`;
}
function playoffs(matches,event){
  const ko=matches.filter(m=>m.stage==="knockout");
  if(ko.length===7){
    const final=ko.at(-1),semi=ko.slice(4,6);
    // Match the last eight by their winners, not by broadcast date.
    const quarters=semi.flatMap(m=>ko.slice(0,4).filter(q=>m.teams.includes(winnerOf(q))));
    return panel("淘汰赛",`<div class="playoffs path-board">${[quarters,semi,[final]].map((round,i)=>`<div class="play-column">
      <div class="round-heading">${["八强","半决赛","决赛"][i]}<small>BO5</small></div>
      <div class="pair-stack">${round.map(m=>`<div class="branch"><div><small>${dateParts(m.start).monthDay}　${dateParts(m.start).time}</small>${duel(m)}</div></div>`).join("")}</div></div>`).join("")}
      <div class="champion"><div class="round-heading">冠军</div><div class="champion-slot"><div class="champion-card"><img class="champ-cup" src="/rftv-preview/assets/trophies/worlds-tiffany.png" alt="" width="28" height="34" decoding="sync">${teamLink(winnerOf(final))}</div></div></div></div>`);
  }
  // Double-elimination bracket (e.g. MSI 2026: Upper Bracket + Lower Bracket + Grand Finals)
  const ub1=ko.filter(m=>m.round==="胜者组第 1 轮");
  const ub2=ko.filter(m=>m.round==="胜者组半决赛");
  const ubf=ko.filter(m=>m.round==="胜者组决赛");
  const lb1=ko.filter(m=>m.round==="败者组第 1 轮");
  const lb2=ko.filter(m=>m.round==="败者组第 2 轮");
  const lb3=ko.filter(m=>m.round==="败者组半决赛");
  const lbf=ko.filter(m=>m.round==="败者组决赛");
  const gf=ko.filter(m=>m.round==="总决赛"||m.round==="决赛");
  if(ub1.length&&gf.length){
    const final=gf.at(-1);
    const cup=event?.id?.startsWith("msi")?"/rftv-preview/assets/trophies/msi.png":"/rftv-preview/assets/trophies/worlds-tiffany.png";
    const col=(cls,title,list,tag="")=>`<div class="de-col ${cls}"><div class="round-heading">${title}${tag?`<em>${tag}</em>`:""}<small>BO5</small></div><div class="de-stack">${list.map(m=>`<div class="de-match"><small>${dateParts(m.start).monthDay}　${dateParts(m.start).time}</small>${duel(m)}</div>`).join("")}</div></div>`;
    return panel("胜败分组淘汰赛",`<div class="de-wrap path-board">
      <div class="de-subhead"><span>双败淘汰对阵图（胜者组 / 败者组并列推进 → 总决赛）</span><small>悬停队标追踪整届赛事晋级路径</small></div>
      <div class="de-unified-scroll">
        <div class="de-unified">
          ${col("de-ub1","胜者组首轮",ub1,"胜")}
          ${col("de-ub2","胜者组半决赛",ub2,"胜")}
          <div class="de-col de-ub-bridge" aria-hidden="true"><div class="de-bridge-line"></div></div>
          ${col("de-ubf","胜者组决赛",ubf,"胜")}
          ${col("de-lb1","败者组首轮",lb1,"败")}
          ${col("de-lb2","败者组次轮",lb2,"败")}
          ${col("de-lb3","败者组半决赛",lb3,"败")}
          ${col("de-lbf","败者组决赛",lbf,"败")}
          ${col("de-gf","总决赛",gf,"决战")}
          <div class="de-col de-champ"><div class="round-heading">冠军</div><div class="de-stack"><div class="champion-card"><img class="champ-cup" src="${cup}" alt="" width="28" height="34" decoding="sync">${teamLink(winnerOf(final))}</div></div></div>
        </div>
      </div>
    </div>`);
  }
  return "";
}
function playInBoard(matches){
  const pi=matches.filter(m=>m.stage==="playin");
  if(pi.length<2)return "";
  const r1=pi.filter(m=>m.round==="入围赛 · 首轮");
  const ub=pi.filter(m=>m.round==="入围赛 · 胜者组");
  const lb=pi.filter(m=>m.round==="入围赛 · 败者组");
  const lbf=pi.filter(m=>m.round==="入围赛 · 败者组决赛");
  const seed=pi.filter(m=>m.round==="入围赛 · 种子顺位战");
  if(r1.length&&ub.length&&lb.length){
    const bo=`BO${pi[0].best_of}`;
    const col=(cls,title,list,tag="")=>`<div class="de-col ${cls}"><div class="round-heading">${title}${tag?`<em>${tag}</em>`:""}<small>${bo}</small></div><div class="de-stack">${list.map(m=>`<div class="de-match"><small>${dateParts(m.start).monthDay}　${dateParts(m.start).time}</small>${duel(m)}</div>`).join("")}</div></div>`;
    return panel(`入围赛 · ${pi.length} 场 ${bo}`,`<div class="de-wrap path-board"><div class="de-unified-scroll"><div class="pi-de-grid">
      ${col("pi-r1","首轮",r1)}
      ${col("pi-ub","胜者组",ub,"胜")}
      <div class="de-col pi-ub-bridge" aria-hidden="true"><div class="de-bridge-line"></div></div>
      ${col("pi-lb","败者组",lb,"败")}
      ${lbf.length?col("pi-lbf","败者组决赛",lbf,"败"):""}
      ${seed.length?col("pi-seed","种子顺位战",seed,"决"):""}
    </div></div></div>`);
  }
  const groups=[];
  for(const m of pi){
    const g=groups.find(x=>x.title===m.round);
    if(g)g.list.push(m); else groups.push({title:m.round||"入围赛",list:[m]});
  }
  return panel(`入围赛 · ${pi.length} 场 BO${pi[0].best_of}`,`<div class="pi-grid path-board">${groups.map(g=>`<div class="pi-col"><div class="round-heading">${escapeHtml(g.title.replace("入围赛 · ",""))}<small>BO${g.list[0].best_of}</small></div><div class="pair-stack">${g.list.map(m=>`<div class="branch"><div><small>${dateParts(m.start).monthDay}　${dateParts(m.start).time}</small>${duel(m)}</div></div>`).join("")}</div></div>`).join("")}</div>`);
}
function eventVodHighlights(matches){
  const featured=sortMatches(matches.filter(m=>m.status==="finished"&&(m.games||[]).some(g=>g.vod)),true)
    .sort((a,b)=>(b.round==="总决赛"?2:b.round?.includes("决赛")?1:0)-(a.round==="总决赛"?2:a.round?.includes("决赛")?1:0)||(b.games?.length||0)-(a.games?.length||0))
    .slice(0,4);
  if(!featured.length)return "";
  return panel("焦点录像 · 完整回放",`<div class="msi-vod-grid">${featured.map(m=>{
    const [a,b]=m.teams;
    const gLinks=(m.games||[]).filter(g=>g.vod).map(g=>mediaLink(g.vod.url,`G${g.number}`)).join(" · ");
    return `<div class="msi-vod-card">
      <div class="mvc-top"><span class="sq-tag">${escapeHtml(m.round||stages[m.stage])}</span><small>${dateParts(m.start).monthDay}</small></div>
      <a class="mvc-match" href="/matches/${encodeURIComponent(m.id)}">${emblem(a)}<strong>${escapeHtml(teams[a].short)}</strong><b>${m.score?m.score.join(" : "):"vs"}</b><strong>${escapeHtml(teams[b].short)}</strong>${emblem(b)}</a>
      <div class="mvc-links">${gLinks}</div>
    </div>`;
  }).join("")}</div>`);
}
function actualRounds(matches) {
  const swiss=matches.filter(m=>m.stage==="swiss");
  let offset=0;
  return Swiss.sizes.map(n=>swiss.slice(offset,offset+=n).map(m=>({...m,winner:winnerOf(m)})));
}
let simulation,swapFrom=null;
const simKey="worlds26:simulation:v1";
function initialRound(){
  return [actualRounds(eventMatches("worlds-2026"))[0].map(({teams})=>({teams,winner:null}))];
}
function simulationState(){
  if(!simulation){
    try{simulation=JSON.parse(storageGet(simKey));}catch{}
    if(!Swiss.valid(simulation))simulation=initialRound();
  }
  return simulation;
}
function simulatedDuel(m,i,j) {
  return `<div class="duel sim-duel">${m.teams.map(t=>`<div class="sim-choice"><button class="duel-line ${m.winner===t?"won":""}" aria-pressed="${m.winner===t}" data-team="${t}" data-win="${i},${j},${t}">${emblem(t)}<strong>${escapeHtml(teams[t].short)}</strong><b>${m.winner===t?"✓":"·"}</b></button><button aria-label="交换 ${escapeHtml(teams[t].short)} 的签位" title="交换签位" class="swap" aria-pressed="${swapFrom?.t===t&&swapFrom.i===i}" data-swap="${i},${t}">⇄</button></div>`).join("")}</div>`;
}
function swissColumn(rounds,i,sim){
  const round=rounds[i], heading=`<div class="round-heading">第 ${i+1} 轮<small>R0${i+1}</small></div>`;
  if(!round)return `<div class="swiss-column locked">${heading}<p>等待第 ${i} 轮结束</p></div>`;
  const {score}=Swiss.standings(rounds.slice(0,i));
  const groups={};
  round.forEach((m,j)=>{
    const rec=Swiss.record(score[m.teams[0]]);
    (groups[rec]??=[]).push(sim?simulatedDuel(m,i,j):duel(m));
  });
  return `<div class="swiss-column">${heading}${Object.keys(groups).sort().reverse().map(rec=>{
    const hint=rec==="2-2"?"生死战":rec[0]==="2"?"晋级战":rec[2]==="2"?"淘汰战":i?"同战绩":"首轮抽签";
    return `<div class="record-block"><div class="record-bar ${rec[0]==="2"?"advance":rec[2]==="2"?"exit":""}"><b>${rec.replace("-"," – ")}</b>${hint} · ${rec.includes("2")?"BO3":"BO1"}</div>${groups[rec].join("")}</div>`;
  }).join("")}${sim?`<button class="redraw" data-redraw="${i}">↻　重新抽签</button>`:""}</div>`;
}
function swissGrid(rounds,sim){
  const {score}=Swiss.standings(rounds);
  const qualified=Swiss.teams.filter(t=>score[t][0]===3).sort((a,b)=>score[a][1]-score[b][1]);
  const eliminated=Swiss.teams.filter(t=>score[t][1]===3);
  const field=(label,list)=>`<div class="outcomes"><strong>${label} · ${list.length}</strong>${list.map(t=>`<span>${teamLink(t)}<small>${Swiss.record(score[t])}</small></span>`).join("")}</div>`;
  return `<div class="swiss-grid path-board">${Swiss.sizes.map((_,i)=>swissColumn(rounds,i,sim)).join("")}</div>
    <div class="progress-list" aria-live="polite">${field("晋级",qualified)}${field("淘汰",eliminated)}</div>`;
}
function swissPath(rounds){
  const groups={},ends={};
  rounds.forEach((round,i)=>{
    const {score}=Swiss.standings(rounds.slice(0,i));
    for(const m of round){
      const [a,b]=m.teams,rec=Swiss.record(score[a]);
      const label=teams[a].short+" "+(m.score?.join(" : ")||"vs")+" "+teams[b].short;
      const logo=t=>`<span data-team="${t}" class="${m.winner===t?'won':m.winner?'lost':''}">${emblem(t)}</span>`;
      (groups[rec]??=[]).push(`<a class="duel" href="/matches/${m.id}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${logo(a)}<small>vs</small>${logo(b)}</a>`);
      if(!m.winner)continue;
      for(const t of m.teams){
        const [w,l]=score[t],won=m.winner===t;
        if((won?w:l)!==2)continue;
        const end=won?'3-'+l:w+'-3';
        (ends[end]??=[]).push(`<a data-team="${t}" href="/teams/${t}" title="${escapeHtml(teams[t].short)}" aria-label="${escapeHtml(teams[t].short)}">${emblem(t)}</a>`);
      }
    }
  });
  // Each column is a round. Coordinates are group centres in a 1000 × 600 view.
  const layout={'0-0':[100,300],'1-0':[300,175],'0-1':[300,425],'2-0':[500,83],'1-1':[500,300],'0-2':[500,517],'2-1':[700,190],'1-2':[700,410],'2-2':[900,300],
    '3-0':[700,51],'3-1':[850,90],'3-2':[950,90],'0-3':[700,549],'1-3':[850,510],'2-3':[950,510]};
  let lines='',blocks='';
  for(const [rec,[x,y]] of Object.entries(layout)){
    const [w,l]=rec.split('-').map(Number),end=w===3||l===3;
    if(!end)for(const win of [0,1]){
      const [dx,dy]=layout[(w+win)+'-'+(l+1-win)];
      lines+=`<path d="M${x} ${y} L${dx} ${dy}" stroke="${win?'#35ad74':'#dc5960'}"/>`;
    }
    const label=rec.replace('-',':');
    blocks+=`<div class="sw-block ${end?'sw-end '+(w===3?'pass':'out')+(x===700?' sw-pair':''):''}" style="left:${x/10}%;top:${y/6}%;width:${end&&x!==700?10:17}%"><b>${end?(w===3?"晋级 ":"淘汰 "):""}${label}</b><div>${((end?ends:groups)[rec]||[]).join('')}</div></div>`;
  }
  return `<div class="sw-scroll" tabindex="0" aria-label="瑞士轮五轮对阵，可左右滚动"><div class="swiss-grid path-board sw-map"><svg viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${blocks}</div></div>`;
}
function swissPanel(matches,sim){
  const rounds=sim?simulationState():actualRounds(matches);
  return `<section id="swiss" class="panel"><div class="panel-heading"><h2><span class="section-mark"></span>瑞士轮${sim?"模拟器":""}</h2>
    ${sim?"":'<button type="button" class="sw-mode" aria-controls="rounds" aria-pressed="false">详细战绩</button>'}
    <a class="sim-toggle" href="/events/worlds-2026${sim?"":"?sim=1"}#swiss">${sim?"返回真实赛果":"进入模拟器 →"}</a></div>
    <div class="swiss-intro">${sim?`<span>点队名选胜者，整轮选完自动抽签。依次点两个 ⇄ 可交换签位。修改已完成的轮次会清除后续模拟。</span><button data-sim-reset>重置模拟</button>`:"三胜晋级，三负淘汰。"}</div>
    <div id="rounds">${sim?swissGrid(rounds,true):swissPath(rounds)+'<div class="sw-details" hidden>'+swissTable(rounds)+'</div>'}</div></section>`;
}
function paintSimulation(focus){
  storageSet(simKey,JSON.stringify(simulation));
  const grid=document.getElementById("rounds");
  grid.innerHTML=swissGrid(simulation,true);
  grid.querySelector(focus)?.focus({preventScroll:true});
}
document.addEventListener("click",e=>{
  const toggle=e.target.closest(".sw-mode");
  if(toggle){
    const show=toggle.getAttribute("aria-pressed")!=="true";
    toggle.setAttribute("aria-pressed",String(show));
    toggle.textContent=show?"对阵图":"详细战绩";
    main.querySelector(".sw-scroll").hidden=show;
    main.querySelector(".sw-details").hidden=!show;
    return;
  }
  const btn=e.target.closest("[data-win],[data-swap],[data-redraw],[data-sim-reset]");
  if(!btn)return;
  const d=btn.dataset, rounds=simulationState();
  if(d.swap){
    const [n,t]=d.swap.split(","),i=+n;
    if(!swapFrom||i!==swapFrom.i){
      swapFrom={i,t};
      toast("再点一个同战绩组的 ⇄ 交换签位");
    }else{
      if(swapFrom.t!==t){
        const changed=Swiss.swap(rounds,i,t,swapFrom.t);
        if(changed)simulation=changed;
        else toast(i?"只可交换同战绩的不同对阵，且不可重赛":"首轮须符合分池规则，且不能同赛区对战");
      }
      swapFrom=null;
    }
    return paintSimulation(`[data-swap="${d.swap}"]`);
  }
  swapFrom=null;
  if(d.win){
    const [n,j,t]=d.win.split(","),i=+n,match=rounds[i][j];
    if(match.winner!==t){
      match.winner=t;
      simulation=rounds.slice(0,i+1);
      if(i<4&&simulation[i].every(m=>m.winner)){
        const next=Swiss.draw(simulation);
        if(next)simulation.push(next);
        else toast("无法组成无重复对阵，请重抽本轮或修改胜者");
      }
    }
    return paintSimulation(`[data-win="${d.win}"]`);
  }
  if(d.redraw!==undefined){
    const previous=rounds.slice(0,+d.redraw);
    const draw=Swiss.draw(previous);
    if(draw)simulation=[...previous,draw];
    else toast("无法组成无重复对阵，请调整上一轮");
    return paintSimulation(`[data-redraw="${d.redraw}"]`);
  }
  simulation=initialRound();
  paintSimulation("[data-win]");
});
for(const [type,on] of [["pointerover",true],["pointerout",false],["focusin",true],["focusout",false]]){
  document.addEventListener(type,e=>{
    const line=e.target.closest("[data-team]");
    if(!line)return;
    line.closest(".path-board")?.querySelectorAll("[data-team]").forEach(el=>{
      if(el.dataset.team===line.dataset.team)el.classList.toggle("traced",on);
    });
  });
}


const galleries=[
  ["决赛","72177720337047759","55653753990_d6d510d9e5","champions"],
  ["八强 · 第一日","72177720336660002","55632219059_27622756a3","cup"],
  ["瑞士轮 · 第二日","72177720336302970","55610414325_3b4194c485","fans"],
  ["瑞士轮 · 第一日","72177720336306638","55606928332_d2c22cd388","cup"],
];

function participants(ids){
  return ids.length?panel("参赛队伍",`<div class="entrants">${ids.map(teamLink).join("")}</div>`):"";
}
function eventStats(matches){
  const games=matches.flatMap(m=>m.games);
  if(!games.length)return panel("赛事数据",emptyState("暂无小局数据"));
  const records={},heroes={};
  for(const g of games){
    for(const [team,players] of Object.entries(g.lineups||{})){
      const t=records[team]??={team,wins:0,played:0,kills:0};
      t.wins+=Number(g.winner===team);
      t.played++;
      t.kills+=g.kills[team];
    }
    for(const a of g.actions||[]){
      const h=heroes[a.champion]??={id:a.champion,pick:0,ban:0};
      h[a.kind]++;
    }
  }
  const byTeam=Object.values(records).sort((a,b)=>b.wins/b.played-a.wins/a.played||b.wins-a.wins);
  const byHero=Object.values(heroes).sort((a,b)=>b.pick+b.ban-a.pick-a.ban).slice(0,20);
  return `<div class="aggregate">${panel("战队数据 · "+games.length+" 局",`<div class="stat-list"><div><span>战队</span><span>胜 / 负</span><span>胜率</span><span>场均击杀</span></div>
    ${byTeam.map(t=>`<div>${teamLink(t.team)}<span>${t.wins} / ${t.played-t.wins}</span><b>${(t.wins*100/t.played).toFixed(1)}%</b><span>${(t.kills/t.played).toFixed(1)}</span></div>`).join("")}</div>`)}
    ${panel("英雄 BP · 前 20",`<div class="stat-list"><div><span>英雄</span><span>选用</span><span>禁用</span><span>BP 率</span></div>
    ${byHero.map(h=>`<div><span>${championAvatar(h.id,true)} ${escapeHtml(catalog.champions[h.id]?.name||h.id)}</span><span>${h.pick}</span><span>${h.ban}</span><b>${((h.pick+h.ban)*100/games.length).toFixed(1)}%</b></div>`).join("")}</div>`)}</div>`;
}
function eventResults(event,query,all){
  const stage=query.get("stage")||"";
  const list=sortMatches(all.filter(m=>(!stage||m.stage===stage)&&m.status==="finished"),true);
  return `<section class="panel"><nav class="stage-tabs" aria-label="赛事阶段">${["",...event.stages].map(s=>`<a href="/events/${event.id}${s?"?stage="+s:"?tab=results"}" aria-current="${s===stage}">${stages[s]||"全部"}</a>`).join("")}</nav>
    ${list.length?groupedMatches(list,stage==="knockout"?"round":"date"):emptyState("暂无赛果")}</section>`;
}
function eventPage(id){
  if(id==="lgc-s4")return legendsPage();
  const event=events[id];
  if(!event?.id)return notFound();
  const query=new URLSearchParams(location.search);
  const all=eventMatches(id);
  const detail=catalog.event_details?.[id];
  const sim=query.get("sim")==="1";
  const tab=query.has("stage")?"results":query.get("tab")||"overview";
  const worlds=id==="worlds-2026"&&detail;
  const fullModel=Boolean(detail&&all.some(m=>m.status==="finished"));
  const tabs=worlds?{overview:"总览",results:"赛果",stats:"数据",gallery:"图集"}:{overview:"总览",results:"赛果",stats:"数据"};
  document.title=event.name+" · "+(tabs[tab]||"总览")+" · 峡谷赛程";
  let content;
  if(tab==="results")content=eventResults(event,query,all);
  else if(tab==="stats")content=(typeof RFTVAnalytics!=="undefined"&&RFTVAnalytics.ensure(id).totalGames>0)?RFTVAnalytics.renderWorldsEventStats("all","bpRate","desc","rix",id):eventStats(all);
  else if(tab==="gallery")content=worlds?photos():panel("图集",emptyState("暂无公开图集"));
  else if(fullModel){
    const honorsPanel=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderEventHonorsPanel(id):"";
    const ecoTeaser=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderWorldsOverviewTeaser(id):"";
    const bracketHtml=playoffs(all,event);
    const stageOneHtml=worlds?swissPanel(all,sim):playInBoard(all);
    const mediaHtml=worlds?(highlights()+photos()):eventVodHighlights(all);
    content=awardBoard(detail,all)+honorsPanel+bracketHtml+stageOneHtml+ecoTeaser+mediaHtml+participants(detail.placements.map(r=>r.team));
  }else if(all.some(m=>m.status==="finished")){
    const finished=sortMatches(all.filter(m=>m.status==="finished"),true);
    const honorsPanel=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderEventHonorsPanel(id):"";
    const ecoTeaser=typeof RFTVAnalytics!=="undefined"?RFTVAnalytics.renderWorldsOverviewTeaser(id):"";
    content=honorsPanel+ecoTeaser+panel(`全部赛果 · ${finished.length} 场系列赛`,groupedMatches(finished,"round"))+participants([...new Set(all.flatMap(m=>m.teams))]);
  }else{
    const upcoming=all.filter(m=>m.status!=="finished");
    content=panel("赛事安排",upcoming.length?groupedMatches(upcoming):emptyState("对阵待公布",event.note))+
      participants([...new Set(all.flatMap(m=>m.teams))]);
  }
  const heroTitle=worlds?"2026 全球总决赛 <i>S16</i>":id==="msi-2026"?"2026 季中冠军赛 <i>MSI</i>":escapeHtml(event.name);
  main.innerHTML=`<div class="back-row"><a class="back-link" href="/events">返回赛事列表</a><span class="breadcrumbs">赛事 / ${escapeHtml(event.short)}</span></div>
    <div class="event-stack"><section class="panel"><div class="tournament ${fullModel?"worlds":""}"><div><small>${escapeHtml(event.category)}　/　${eventStates[event.status]}</small>
    <h1>${heroTitle}</h1><span>${escapeHtml(event.location||"北京时间")}</span></div>${eventFacts(event,all)}</div>
    <nav class="event-tabs" aria-label="赛事栏目">${Object.entries(tabs).map(([key,label])=>`<a href="/events/${event.id}${key==="overview"?"":"?tab="+key}" aria-current="${tab===key}">${label}</a>`).join("")}</nav></section>
    ${content}</div>`;
}
function classifyChannel(room){
 const txt=(room.name+" "+(room.tags||[]).join(" ")).toLowerCase();
 if(room.role==="official"||/官方/.test(txt))return "official";
 if(/前职业|退役|职业|选手|冠军|s\d|faker|姿态|水晶|宁王|letme|957|uzi|doinb|mlxg|otto|微笑|腿哥/.test(txt))return "pro";
 if(/二路|解说|解说台/.test(txt))return "costream";
 return "streamer";
}
const liveState={q:"",platform:"all",kind:"all",sort:"default",vodEvent:"德玛西亚杯",vodSource:"all",vodOpen:false};
function renderLiveMain(){
 const allPlatforms=[
  ["哔哩哔哩","bili",catalog.live_channels?.bilibili||[]],
  ["斗鱼","douyu",catalog.live_channels?.douyu||[]],
  ["虎牙","huya",catalog.live_channels?.huya||[]],
 ];
 const flat=allPlatforms.flatMap(([pName,pKey,list])=>list.map((room,idx)=>({
  ...room,pName,pKey,idx,kind:classifyChannel(room)
 })));
 const officials=flat.filter(r=>r.kind==="official");
 const q=liveState.q.trim().toLowerCase();
 let community=flat.filter(r=>r.kind!=="official").filter(r=>{
  if(liveState.platform!=="all"&&r.pKey!==liveState.platform)return false;
  if(liveState.kind!=="all"&&r.kind!==liveState.kind)return false;
  if(q&&!`${r.name} ${r.pName} ${(r.tags||[]).join(" ")}`.toLowerCase().includes(q))return false;
  return true;
 });
 if(liveState.sort==="platform")community.sort((a,b)=>a.pKey.localeCompare(b.pKey)||a.idx-b.idx);
 else if(liveState.sort==="name")community.sort((a,b)=>a.name.localeCompare(b.name,"zh-CN"));

 const kindLabels={all:"全部类型",costream:"二路解说",pro:"职业 / 前职业",streamer:"主播 / OB"};
 const platLabels=[["all","全部平台"],["bili","哔哩哔哩"],["douyu","斗鱼"],["huya","虎牙"]];
 const kindBadge={costream:"二路解说",pro:"职业/前职业",streamer:"主播/OB"};

 const leftHtml=`<section class="panel live-main-panel">
  <div class="panel-heading"><h2><span class="section-mark"></span>二路解说与主播频道</h2><span class="muted small">共 ${community.length} 个频道</span></div>
  <div class="live-filter-bar">
   <input type="search" class="live-search-input" data-live-q placeholder="搜索主播、二路解说、前职业选手或标签…" value="${escapeHtml(liveState.q)}" aria-label="搜索直播间">
   <div class="live-filter-row">
    <div class="an-tabs">${platLabels.map(([k,lbl])=>`<button type="button" class="an-tab ${liveState.platform===k?"active":""}" data-live-plat="${k}">${lbl}</button>`).join("")}</div>
    <div class="an-tabs">${Object.entries(kindLabels).map(([k,lbl])=>`<button type="button" class="an-tab ${liveState.kind===k?"active":""}" data-live-kind="${k}">${lbl}</button>`).join("")}</div>
    <select class="an-ev-sel" data-live-sort aria-label="排序方式">
     <option value="default" ${liveState.sort==="default"?"selected":""}>默认排序</option>
     <option value="platform" ${liveState.sort==="platform"?"selected":""}>按平台分组</option>
     <option value="name" ${liveState.sort==="name"?"selected":""}>按名称排序</option>
    </select>
   </div>
  </div>
  <div class="live-cards-grid">
   ${community.length?community.map(r=>`<a class="live-card brand-${r.pKey}" href="${escapeHtml(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">
    <div class="lc-top"><span class="lc-plat ${r.pKey}">${escapeHtml(r.pName)}</span><span class="lc-kind">${kindBadge[r.kind]||"主播"}</span></div>
    <strong>${escapeHtml(r.name)}</strong>
    <small>${escapeHtml((r.tags||[]).join(" · ")||"英雄联盟分区")}</small>
   </a>`).join(""):emptyState("未匹配到直播频道","可清空关键词或切换平台/类型筛选。")}
  </div>
 </section>`;

 const rightHtml=`<aside class="live-official-rail">
  <section class="panel">
   <div class="panel-heading"><h2><span class="section-mark"></span>官方赛事直播</h2><span class="muted small">${officials.length} 路</span></div>
   <div class="official-list">
    ${officials.map(r=>`<a class="official-item brand-${r.pKey}" href="${escapeHtml(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">
     <span class="lc-plat ${r.pKey}">${escapeHtml(r.pName)}</span>
     <div><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml((r.tags||[]).join(" · "))}</small></div>
    </a>`).join("")}
   </div>
  </section>
 </aside>`;

 // Multi-column Video Archive (collapsed by default, pro events only: 德玛西亚杯 / LCK CL / LPL)
 const allowedVods=[
  ["德玛西亚杯",v=>v.event==="德玛西亚杯"],
  ["LCK CL",v=>v.event==="LCK CL"],
  ["LPL",v=>v.event==="LPL/次级关联"||v.event==="LPL"],
 ];
 const activeCat=allowedVods.find(([k])=>k===liveState.vodEvent)||allowedVods[0];
 const proTotal=mediaLibrary.filter(v=>allowedVods.some(([,fn])=>fn(v))).length;
 const vods=mediaLibrary.filter(v=>{
  if(!activeCat[1](v))return false;
  if(liveState.vodSource==="official"&&!v.official)return false;
  if(liveState.vodSource==="community"&&v.official)return false;
  return true;
 });
 const vodHtml=`<details class="panel an-panel live-vod-collapse" ${liveState.vodOpen?"open":""}>
  <summary class="panel-heading live-vod-summary">
   <h2><span class="section-mark"></span>赛事录像库 · ${proTotal} 部</h2>
   <span class="muted small">${liveState.vodOpen?"点击收起 ▴":"点击展开 ▾"}</span>
  </summary>
  <div class="live-vod-toolbar">
   <div class="an-tabs">${allowedVods.map(([g])=>`<button type="button" class="an-tab ${activeCat[0]===g?"active":""}" data-vod-ev="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join("")}</div>
   <div class="an-tabs">
    <button type="button" class="an-tab ${liveState.vodSource==="all"?"active":""}" data-vod-src="all">全部来源</button>
    <button type="button" class="an-tab ${liveState.vodSource==="official"?"active":""}" data-vod-src="official">官方</button>
    <button type="button" class="an-tab ${liveState.vodSource==="community"?"active":""}" data-vod-src="community">社区</button>
   </div>
  </div>
  <div class="vod-grid-3">
   ${vods.length?vods.map(v=>`<a class="vod-tile" href="https://www.bilibili.com/video/${encodeURIComponent(v.bvid)}/" target="_blank" rel="noopener noreferrer">
    <div class="vt-meta"><span class="sq-tag">${escapeHtml(activeCat[0])}</span><span class="vt-src ${v.official?"off":"com"}">${v.official?"官方":"社区"}</span></div>
    <strong>${escapeHtml(v.api_title)}</strong>
    <small>${escapeHtml(v.published_date)} · ${escapeHtml(v.uploader)}</small>
   </a>`).join(""):emptyState("当前筛选暂无录像")}
  </div>
 </details>`;

 return `<div id="live-page-root"><div class="live-two-col">${leftHtml}${rightHtml}</div>${vodHtml}</div>`;
}
function livePage(){
 document.title="直播与回放 · 峡谷赛程";
 main.innerHTML=pageHeading("直播与回放","官方赛事主路在右侧常驻，左侧支持按平台与主播类型即时检索。","LIVE")+renderLiveMain()+`<div class="live-schedule">${panel("近期赛程",groupedMatches(sortMatches(catalog.matches.filter(m=>!m.demo&&["live","scheduled"].includes(m.status))).slice(0,5))||emptyState("暂无已确认赛程"),"/matches")}</div>`;
}
document.addEventListener("input",e=>{
 if(!e.target.matches("[data-live-q]"))return;
 liveState.q=e.target.value;
 const root=document.getElementById("live-page-root");
 if(root){
  root.outerHTML=renderLiveMain();
  const inp=document.querySelector("[data-live-q]");
  if(inp){inp.focus({preventScroll:true});inp.setSelectionRange(inp.value.length,inp.value.length);}
 }
});
document.addEventListener("change",e=>{
 if(!e.target.matches("[data-live-sort]"))return;
 liveState.sort=e.target.value;
 const root=document.getElementById("live-page-root");
 if(root)root.outerHTML=renderLiveMain();
});
document.addEventListener("click",e=>{
 const pBtn=e.target.closest("[data-live-plat]");
 if(pBtn){liveState.platform=pBtn.dataset.livePlat;const r=document.getElementById("live-page-root");if(r)r.outerHTML=renderLiveMain();return;}
 const kBtn=e.target.closest("[data-live-kind]");
 if(kBtn){liveState.kind=kBtn.dataset.liveKind;const r=document.getElementById("live-page-root");if(r)r.outerHTML=renderLiveMain();return;}
 const veBtn=e.target.closest("[data-vod-ev]");
 if(veBtn){liveState.vodEvent=veBtn.dataset.vodEv;liveState.vodOpen=true;const r=document.getElementById("live-page-root");if(r)r.outerHTML=renderLiveMain();return;}
 const vsBtn=e.target.closest("[data-vod-src]");
 if(vsBtn){liveState.vodSource=vsBtn.dataset.vodSrc;liveState.vodOpen=true;const r=document.getElementById("live-page-root");if(r)r.outerHTML=renderLiveMain();return;}
 const sum=e.target.closest(".live-vod-summary");
 if(sum){const det=sum.closest("details");if(det)setTimeout(()=>{liveState.vodOpen=det.open;},0);}
});
document.addEventListener("click",e=>{
  for(const menu of document.querySelectorAll(".site-actions details[open]")){
    if(!menu.contains(e.target))menu.open=false;
  }
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  for(const menu of document.querySelectorAll(".site-actions details[open]")){
    menu.open=false;
    menu.querySelector("summary").focus();
  }
});
