"use strict";
let activeSquads={};
function clubAge(d){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
 const now=clubAge.day??=dateParts(Date.now()).date;
 return Number(now.slice(0,4))-Number(d.slice(0,4))-Number(now.slice(5)<d.slice(5));
}
function portrait(id,club){
 const key=club+'-'+id;
 if(club&&Object.hasOwn(teamPhotos,key))return `<img class="team-photo" src="/rftv-preview/assets/players/official/${escapeHtml(key)}.png" alt="" data-fallback="/rftv-preview/assets/player-placeholder.svg">`;
 const url=directoryData?.details[id]?.portrait||directoryData?.details[id]?.photo;
 return `<img loading="lazy" src="${escapeHtml(url||'/rftv-preview/assets/player-placeholder.svg')}" alt="" data-fallback="/rftv-preview/assets/player-placeholder.svg">`;
}
function worldMVP(id){
 const years=({1971:[2016,2024],24304:[2017],23998:[2018],42708:[2019],33777:[2020],24126:[2021],30129:[2022],54148:[2023],35707:[2025]})[id]||[];
 return catalog.event_details?.['worlds-2026']?.mvp?.id===id?[...years,2026]:years;
}
function mvpLine(id){
 const years=worldMVP(id);
 return `<div class="mvp-count"><span>世界赛决赛 MVP</span><b>${years.length} 次</b><small>${years.join(' · ')||'2016–2026 已收录'}</small></div>`;
}
function mediaLink(url,label){
 const href=safeUrl(url);
 return href==="#"?escapeHtml(label):`<a class="media-link" href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}
function vodHtml(match,game){
 const available=v=>v && safeUrl(v.url)!=="#";
 const item=(v,title)=>`<div class="vod-card"><div class="vod-main"><strong>${mediaLink(v.url,title)}</strong><small>${escapeHtml(v.label)}</small></div></div>`;
 const entries=[];
 if(available(game?.vod))entries.push(item(game.vod,'第 '+game.number+' 局官方回放'));
 if(available(match.vod)&&match.vod.url!==game?.vod?.url)entries.push(item(match.vod,'整场回放'));
 if(match.id==='worlds-115660540726095133')entries.push(item({url:'https://www.youtube.com/watch?v=fFlOTEiQ9x0',label:'LoL Esports · YouTube · 英文解说'},'决赛整场 · 国际转播'));
 const others=match.games.filter(g=>g!==game && available(g.vod) && g.vod.url!==match.vod?.url);
 const links=others.map(g=>mediaLink(g.vod.url,'第 '+g.number+' 局')).join("");
 const hint=game&&!available(game.vod)&&links?'<small class="vod-gap">本局暂无独立回放</small>':'';
 const more=links?`<nav class="vod-others" aria-label="其他小局回放">${links}</nav>`:"";
 return panel('官方回放',entries.length||links?`<div class="media-deck">${entries.join("")}${hint}${more}</div>`:emptyState('暂无回放入口','该场回放尚未收录。'));
}
function swissTable(rounds){
 const rows=Swiss.teams.map(id=>{
  let w=0,l=0;
  const cells=rounds.map(round=>{
   const m=round.find(x=>x.teams.includes(id));
   if(!m||!m.winner)return '<td>—</td>';
   const i=m.teams.indexOf(id),opp=m.teams[1-i],win=m.winner===id;
   if(win)w++;else l++;

   return `<td><a class="${win?'w':'l'}" href="/matches/${m.id}" title="${escapeHtml(teams[opp].name)}">${emblem(opp)}${escapeHtml(teams[opp].short)} <b>${m.score[i]}:${m.score[1-i]}</b></a></td>`;
  });
  return {id,w,l,cells};
 }).sort((a,b)=>b.w-a.w||a.l-b.l||teams[a.id].short.localeCompare(teams[b.id].short));
 return `<div class="stat-scroll"><table class="club-table swiss-table"><thead><tr><th>战队</th><th>战绩</th>${rounds.map((_,i)=>`<th>第 ${i+1} 轮</th>`).join('')}<th>结果</th></tr></thead><tbody>${rows.map(({id,w,l,cells})=>`<tr><td>${teamLink(id)}</td><td><b>${w}–${l}</b></td>${cells.join('')}<td class="${w===3?'w':'l'}">${w===3?'晋级':'淘汰'}</td></tr>`).join('')}</tbody></table></div>`;
}
function photos(){
 return panel('官方图集',`<div class="event-gallery">${galleries.map(([name,id,cover,fallback])=>`<div><button class="lightbox-trigger" style="background: center/cover url(/rftv-preview/assets/news/${fallback}.jpg)" aria-label="放大${name}"><img loading="lazy" referrerpolicy="no-referrer" alt="${name}" src="https://live.staticflickr.com/65535/${cover}_b.jpg" data-fallback="/rftv-preview/assets/news/${fallback}.jpg"></button><div class="album-label">${name}</div></div>`).join('')}</div>`);
}
function highlights(){
 const clips=[['决赛','Bin 快刀剪乱，穿阵无双','BV1Xtsp6UEwt','champions'],['半决赛 · 第二日','ON 炫音共振，和声齐鸣','BV1ZGWx6YER7','cup'],['瑞士轮 · 第八日','Knight 魔偶冲击，聚斩四敌','BV1mYx46REGh','fans'],['瑞士轮 · 第一日','Supa 穿梭 Q 闪，双杀入袋','BV1RpHP6bEaA','cup']];
 return panel('官方高光',clips.map(([stage,title,id,pic])=>`<div class="clip-row"><img loading="lazy" src="/rftv-preview/assets/news/${pic}.jpg" alt=""><div><small>${escapeHtml(stage)} · TOP 5</small>${mediaLink('https://www.bilibili.com/video/'+id+'/',title)}</div></div>`).join(''));
}
function mediaAction(e){
 const thumb=e.target.closest('.lightbox-trigger');
 if(thumb){
  const photos=[...thumb.closest('.event-gallery').querySelectorAll('img')];
  let i=photos.indexOf(thumb.querySelector('img'));
  const d=document.createElement('dialog');
  d.className='gallery-view';document.body.append(d);
  d.innerHTML='<img alt=""><div><button>上一张</button><span></span><button>下一张</button><button>关闭 ×</button></div>';
  const show=n=>{i=(n+photos.length)%photos.length;d.firstChild.src=photos[i].src;d.querySelector('span').textContent=photos[i].alt+' · '+(i+1)+' / '+photos.length};
  const [prev,next,close]=d.querySelectorAll('button');
  prev.onclick=()=>show(i-1);next.onclick=()=>show(i+1);close.onclick=()=>d.close();
  d.onkeydown=x=>{if(x.key==='ArrowLeft')prev.click();if(x.key==='ArrowRight')next.click()};
  d.onclose=()=>d.remove();show(i);d.showModal();
 }
}
document.addEventListener('click',mediaAction);
function rankingChart(historyPoints,id){
 const byDate=new Map();
 for(const point of historyPoints||[]){
  if(!Array.isArray(point))continue;
  const [day,rank]=point;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isInteger(rank)||rank<1)continue;
  const ms=Date.parse(day);
  if(Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===day)byDate.set(day,rank);
 }
 if(!byDate.size)return emptyState("暂无可用的 GPR 排名记录");
 const all=[...byDate].sort(([a],[b])=>a.localeCompare(b));
 const recent=new URLSearchParams(location.search).get("period")==="90";
 const end=Date.parse(all.at(-1)[0]);
 const points=recent?all.filter(([day])=>end-Date.parse(day)<90*86400000):all;
 const [first,startRank]=points[0], [last,rank]=points.at(-1);
 const href="/teams/"+encodeURIComponent(id)+"?tab=rank";
 const header=`<div class="rank-period"><strong>GPR 全球排名 · ${points.length} 次采样</strong>
  <nav aria-label="排名区间"><a href="${href}" ${recent?"":'aria-current="true"'}>全部</a>
  <a href="${href}&amp;period=90" ${recent?'aria-current="true"':""}>截至末次采样的 90 天</a></nav></div>`;
 if(points.length===1)return `<section class="rank-track">${header}<p>${last} · 第 ${rank} 名，仅有一次采样</p></section>`;
 const ranks=points.map(p=>p[1]),best=Math.min(...ranks),worst=Math.max(...ranks);
 const delta=startRank-rank;
 const change=delta===0?"持平":(delta>0?"上升 ":"下降 ")+Math.abs(delta)+" 位";
 const start=Date.parse(first);
 const y=r=>best===worst?50:8+84*(r-best)/(worst-best);
 const coords=points.map(([day,r])=>[3+94*(Date.parse(day)-start)/(end-start),y(r)]);
 const ticks=[...new Set([best,Math.round((best+worst)/2),worst])];
 const label=last+" · 第 "+rank+" 名";
 return `<section class="rank-track">${header}
  <div class="rank-summary"><strong>${first} #${startRank} → ${last} #${rank}</strong>
   <span>净变化 · ${change}　最佳 #${best}　最低 #${worst}</span></div>
  <div class="rank-plot">
   ${ticks.map(r=>`<span style="top:${y(r)}%">#${r}</span>`).join("")}
   <svg role="img" aria-label="GPR 排名，越靠上名次越高。用下方滑块逐次查看">
    ${ticks.map(r=>`<line x1="0" x2="100%" y1="${y(r)}%" y2="${y(r)}%" stroke="var(--line)"/>`).join("")}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
     <polyline fill="none" stroke="var(--link)" vector-effect="non-scaling-stroke" stroke-width="2" points="${coords.join(" ")}"/>
    </svg>
    ${coords.map(([x,v],i)=>`<circle cx="${x}%" cy="${v}%" r="3" class="${i===points.length-1?"current":""}"><title>${points[i][0]} · 第 ${points[i][1]} 名</title></circle>`).join("")}
   </svg>
  </div>
  <div class="rank-dates"><span>${first}</span><span>${last}</span></div>
  <div class="rank-reader"><label for="rank-sample">采样记录</label><output for="rank-sample">${label}</output>
   <input type="range" id="rank-sample" aria-label="逐次查看排名" min="0" max="${points.length-1}" value="${points.length-1}" aria-valuetext="${label}">
  </div>
 </section>`;
}
function showRankPoint(input,index){
 const track=input.closest(".rank-track");
 const dot=track.querySelectorAll("circle")[index];
 if(!dot)return;
 track.querySelector("circle.current")?.classList.remove("current");
 dot.classList.add("current");
 input.value=index;
 input.setAttribute("aria-valuetext",dot.textContent);
 track.querySelector("output").textContent=dot.textContent;
}
document.addEventListener("input",e=>{
 if(e.target.matches(".rank-reader input"))showRankPoint(e.target,e.target.valueAsNumber);
});
document.addEventListener("click",e=>{
 const plot=e.target.closest(".rank-plot");
 if(!plot)return;
 const bounds=plot.querySelector("svg").getBoundingClientRect();
 if(!bounds.width)return;
 const x=(e.clientX-bounds.left)*100/bounds.width;
 const dots=[...plot.querySelectorAll("circle")];
 const distance=dot=>Math.abs(parseFloat(dot.getAttribute("cx"))-x);
 const index=dots.reduce((best,d,i)=>distance(d)<distance(dots[best])?i:best,0);
 showRankPoint(plot.closest(".rank-track").querySelector("input"),index);
});
function teamNumbers(id,rounds){
 const played=rounds.filter(({m})=>m.status==="finished"&&!m.demo);
 if(!played.length)return emptyState("暂无已收录的完赛小局");
 const games=played.map(({g})=>g);
 const counts=new Map();
 for(const {m} of played)counts.set(m.event_id,(counts.get(m.event_id)||0)+1);
 const scope=[...counts].reverse().map(([key,n])=>
  `<a href="/events/${encodeURIComponent(key)}">${escapeHtml(events[key]?.short||key)} · ${n} 局</a>`).join("");
 const valid=n=>Number.isInteger(n)&&n>=0;
 const total=values=>values.reduce((sum,n)=>sum+n,0);
 function seconds(time){
  if(typeof time!=="string"||!/^\d+:[0-5]\d(?::[0-5]\d)?$/.test(time))return null;
  return time.split(":").reduce((n,part)=>n*60+Number(part),0)||null;
 }
 function average(values,clock=false){
  const sample=values.filter(valid);
  if(!sample.length)return {value:"—",n:0};
  const mean=total(sample)/sample.length;
  const sec=Math.round(mean);
  const value=clock?Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0"):mean.toFixed(1);
  return {value,n:sample.length};
 }
 const metrics=[["平均时长",average(games.map(g=>seconds(g.duration)),true)],
   ["场均击杀",average(games.map(g=>g.kills?.[id]))]];
 for(const [key,label] of Object.entries({towers:"场均推塔",grubs:"场均巢虫",dragons:"场均小龙",barons:"场均大龙"})){
  const values=games.map(g=>{
   const side=g.blue===id?"blue":g.red===id?"red":null;
   return side?g.advanced?.objectives?.[side]?.[key]:null;
  });
  metrics.push([label,average(values)]);
 }
 function roleRow(role,label){
  const rows=[];
  for(const g of games){
   const player=g.lineups?.[id]?.find(p=>p.role===role);
   if(!player)continue;
   const adv=player.player?g.advanced?.players?.find(p=>p.player===player.player):null;
   rows.push({kda:player.kda,adv,kills:g.kills?.[id]});
  }
  const paired=rows.filter(r=>valid(r.kills)&&valid(r.kda?.[0])&&valid(r.kda?.[2])&&r.kda[0]+r.kda[2]<=r.kills);
  const teamKills=total(paired.map(r=>r.kills));
  const kp=teamKills?(100*total(paired.map(r=>r.kda[0]+r.kda[2]))/teamKills).toFixed(1)+"%":"—";
  function cell({value,n}){
   const note=n<rows.length?`<small>${n}/${rows.length} 局</small>`:"";
   return `<td data-value="${value}">${value}${note}</td>`;
  }
  const kda=[0,1,2].map(i=>cell(average(rows.map(r=>r.kda?.[i])))).join("");
  const extras=["cs","damage"].map(k=>cell(average(rows.map(r=>r.adv?.[k])))).join("");
  return `<tr><td>${escapeHtml(label)}</td><td>${rows.length}</td>${kda}${cell({value:kp,n:paired.length})}${extras}</tr>`;
 }
 return `<nav class="club-samples" aria-label="统计样本"><strong>完赛样本 · ${games.length} 局</strong>${scope}</nav>
 <div class="team-kpis">${metrics.map(([label,{value,n}])=>`<div>${label}<strong>${value}</strong>${n<games.length?`<small>${n}/${games.length} 局</small>`:""}</div>`).join("")}</div>
 <div class="stat-scroll" tabindex="0" role="region" aria-label="分位置数据"><table class="club-table role-averages">
 <thead><tr>${["位置","局数","场均击杀","场均死亡","场均助攻","参团率","场均补刀","场均伤害"].map(name=>`<th scope="col">${name}</th>`).join("")}</tr></thead>
 <tbody>${Object.entries(rolesCN).map(([role,label])=>roleRow(role,label)).join("")}</tbody></table></div>
 <p class="club-note">参团率按同局击杀与助攻之和除以队伍总击杀计算。缺项时标注有效局数 / 出场局数。</p>`;
}
function rosterChanges(id,games){
 const previous={},changes=[];
 for(const {g,m} of games){
  for(const p of g.lineups[id]){
   if(previous[p.role]&&previous[p.role]!==p.player)changes.push(`<a href="/matches/${m.id}?game=${g.number}">${dateParts(m.start).date} · 第 ${g.number} 局　${rolesCN[p.role]}　${escapeHtml(previous[p.role])} → ${escapeHtml(p.player)}</a>`);
   previous[p.role]=p.player;
  }
 }
 return changes.join('<br>')||'已收录的比赛中未观察到换人';
}
function teamPage(id){
 const t=teams[id];
 if(!t?.id)return notFound();
 if(!directoryData){
  main.innerHTML='<div class="loading">正在载入战队阵容…</div>';
  const path=currentUrl();
  loadPlayers().then(()=>{if(currentUrl()===path){teamPage(id);Scout.mount("/teams/"+id)}}).catch(()=>{if(currentUrl()===path)main.innerHTML=emptyState('战队资料加载失败','请刷新重试')});
  return;
 }
 const from=history.state?.from;
 const matches=sortMatches(catalog.matches.filter(m=>m.teams.includes(id)&&!m.demo),true);
 const rounds=matches.slice().reverse().flatMap(m=>(m.games||[]).filter(g=>g.lineups?.[id]?.length).map(g=>({g,m})));
 const squad=activeSquads[id];
 const roster=squad?Object.entries(squad.roles).flatMap(([role,ids])=>ids.map(profileId=>({role,profileId,player:directoryData.players[profileId].id}))):rounds.at(-1)?.g.lineups[id]||[];
 const pid=p=>p.profileId||catalog.rosters.current[p.player.toLowerCase()];
 const five=Object.keys(rolesCN).map(role=>roster.find(p=>p.role===role)).filter(Boolean);
 const ages=roster.map(p=>clubAge(directoryData.players[pid(p)]?.birth_date)).filter(Number.isFinite);
 const rank=catalog.rankings.find(r=>r.team===id);
 const stats=GPR_DATA[id];
 const country=({blg:'中国',al:'中国',tes:'中国',ig:'中国',krx:'韩国',t1:'韩国',dk:'韩国',gen:'韩国',hle:'韩国',g2:'德国',kc:'法国',mkoi:'西班牙',c9:'美国',los:'巴西',fur:'巴西',tsw:'越南',cfo:'中国台湾',vit:'法国',fnc:'英国',navi:'乌克兰',th:'西班牙',sk:'德国',loud:'巴西',red:'巴西',pain:'巴西'})[id];
 const past=sortMatches(matches.filter(m=>m.status==='finished' && m.start),true)
   .concat(matches.filter(m=>m.status==='finished' && !m.start));
 const decided=past.filter(m=>m.score?.length===2 && m.score.every(Number.isFinite) && winnerOf(m));
 const wins=decided.filter(m=>winnerOf(m)===id).length;
 const captain=({t1:'Faker'})[id];
 const contracts=({blg:{diable:['3 年','—'],bin:['2 年','2028 赛季','https://www.link-video.com/news/web/game/2026-12-24/6b2cd24149edanative.htm'],...Object.fromEntries(['xun','knight','on'].map(p=>[p,['—','2027-11-16','https://m2.zhibo8.com/news/web/game/2026-07-28/6a688b0501a42native.htm']]))},t1:{faker:['4 年','2029 赛季','https://www.koreaherald.com/article/10541247'],...Object.fromEntries(['keria','oner','peyz'].map(p=>[p,['—',p==='keria'?'2029 赛季':'2028 赛季','https://m2.zhibo8.com/news/web/other/2026-11-09/6af123fec9308native.htm']]))}})[id]||{};
 const medals=Object.entries(catalog.event_details).map(([key,d])=>[key,d.placements?.find(p=>p.team===id)]).filter(x=>x[1]);
 const news=catalog.news.filter(n=>n.teams?.includes(id)||[t.short,t.name].some(s=>new RegExp('\\b'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(n.title+' '+n.body)));
 const views={stats:'数据',news:'新闻',matches:'比赛',events:'赛事',awards:'成就',rank:'排名走势',roster:'阵容与合同'};
 const tab=new URLSearchParams(location.search).get('tab')||'stats';
 const active=Object.hasOwn(views,tab)?tab:'stats';
 const next=sortMatches(matches.filter(m=>!['finished','cancelled'].includes(m.status)));
 const cancelled=matches.filter(m=>m.status==='cancelled');
 function matchHistory(){
  const recent=decided.filter(m=>m.start).slice(0,5);
  const form=recent.map(m=>{
   const won=winnerOf(m)===id;
   const rival=teams[m.teams.find(team=>team!==id)]?.short || '待定';
   const label=dateParts(m.start).date+' 对阵 '+rival+' · '+(won?'胜':'负');
   return `<a href="/matches/${encodeURIComponent(m.id)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" class="${won?'won':'lost'}">${won?'胜':'负'}</a>`;
  }).join('');
  const team=encodeURIComponent(id);
  return `<div class="club-history">
   <div><h3>赛程 · ${next.length} 场</h3><a href="${next.length?'/matches?team='+team:'/matches'}">${next.length?'筛选赛程':'全部赛程'} →</a></div>
   ${next.length?groupedMatches(next):'<p>暂无已收录的后续赛程</p>'}
   <div><h3>赛果 · ${past.length} 场</h3>${past.length?`<a href="/results?team=${team}">筛选赛果 →</a>`:''}</div>
   ${form?`<nav aria-label="近期系列赛"><span>近 ${recent.length} 场 · 最新在左</span>${form}</nav>`:''}
   ${past.length?groupedMatches(past):'<p>暂无已收录的赛果</p>'}
   ${cancelled.length?`<div><h3>已取消 · ${cancelled.length} 场</h3></div>${groupedMatches(cancelled)}`:''}
  </div>`;
 }
 const contents={
  rank:()=>rankingChart(stats?.history,id),
  roster:()=>five.length?`<div class="stat-scroll"><table class="club-table"><thead><tr><th>位置</th><th>选手</th><th>合同长度</th><th>合同至</th></tr></thead><tbody>${roster.map(p=>{const c=contracts[p.player.toLowerCase()];return `<tr><td>${rolesCN[p.role]}</td><td>${profileLink(p)}</td><td>${c?.[0]||'—'}</td><td>${c?.[1]||'—'}</td></tr>`}).join('')}</tbody></table></div><p class="club-note">合同据公开报道整理</p>${squad?`<div class="club-change"><b>转会动态</b>${escapeHtml(squad.changes)}</div>`:''}<div class="club-change"><b>历史比赛换人</b>${rosterChanges(id,rounds)}</div>`:emptyState('暂无已确认阵容'),
  matches:matchHistory,
  events:()=>stats?.events.length?stats.events.map(([date,key,w,l])=>`<div class="club-event"><time>${date}</time>${key==='worlds_2026'?'<a href="/events/worlds-2026">2026 全球总决赛</a>':escapeHtml(key.replaceAll('_',' ').toUpperCase())}<b>${w} 胜 ${l} 负</b></div>`).join(''):emptyState('暂无赛事记录'),
  awards:()=>medals.map(([key,p])=>`<div class="club-event"><b>${p.rank==='1'?'冠军':p.rank==='2'?'亚军':'第 '+p.rank+' 名'}</b><a href="/events/${key}">${escapeHtml(events[key].name)}</a><strong>${money(p.usd)}</strong></div>`).join('')||emptyState('暂无已核实名次'),
  news:()=>newsRows(news)||emptyState('暂无相关新闻'),
  stats:()=>teamNumbers(id,rounds)
 };
 document.title=t.name+' · '+views[active]+' · 峡谷赛程';
 main.innerHTML=`<div class="back-row"><a class="back-link" href="${escapeHtml(from?.url||'/teams')}" ${from?'data-return':''}>${from?.url?.startsWith('/matches/')?'返回比赛':from?'返回上一页':'全部队伍'}</a><span>${squad?'现役名单 · '+squad.date:rounds.length?escapeHtml(events[rounds.at(-1).m.event_id].short)+' · 历史出场阵容':''}</span></div>
 <section class="panel club-profile">${five.length?`<div class="five">${five.map(p=>`<div class="role-slot"><a href="/players/${pid(p)}">${captain===p.player?'<span title="队长" aria-label="队长">★</span>':''}${portrait(pid(p),id)}<strong>${escapeHtml(p.player)}</strong><small>${rolesCN[p.role]}</small></a>${roster.filter(x=>x.role===p.role&&x!==p).map(x=>`<a class="also" href="/players/${pid(x)}">${escapeHtml(x.player)}</a>`).join('')}</div>`).join('')}</div>`:''}
 <div class="club-info">${emblem(id)}<div><small>${country||'—'}　/　${escapeHtml(rank?.league||'—')}</small><h1>${escapeHtml(t.name)}</h1><span>全球排名 <b>${rank?'#'+rank.rank:'—'}</b>${rank?.date?` <time datetime="${escapeHtml(rank.date)}">（${escapeHtml(rank.date)}）</time>`:""}　平均年龄 <b>${ages.length?(ages.reduce((a,b)=>a+b,0)/ages.length).toFixed(1)+' 岁':'—'}</b>${ages.length&&(ages.length!==roster.length||roster.length!==5)?'（'+ages.length+' 人）':''}</span></div><div><small>收录系列赛胜率</small><strong>${decided.length?(100*wins/decided.length).toFixed(1)+'%':'—'}</strong>${wins} 胜 ${decided.length-wins} 负${past.length>decided.length?` · ${past.length-decided.length} 场未决`:""}</div></div></section>
 <nav class="club-tabs" aria-label="战队资料">${Object.entries(views).map(([k,name])=>`<a href="/teams/${id}?tab=${k}" ${active===k?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
 ${panel(views[active],contents[active]())}`;
}
const leagueOrder=['LPL','LCK','LEC','LCS','LCP','CBLOL'];
const leagueNames={LPL:'中国大陆',LCK:'韩国',LEC:'欧洲、中东及非洲',LCS:'北美',LCP:'亚太',CBLOL:'巴西'};
const countryCN=new Intl.DisplayNames(['zh-CN'],{type:'region'});
const countryCodes=new Map(Object.entries({"afghanistan":"af","albania":"al","algeria":"dz","andorra":"ad","argentina":"ar","australia":"au","austria":"at","azerbaijan":"az","bd":"bd","be":"be","belarus":"by","belgium":"be","bolivia":"bo","bosnia and herzegovina":"ba","brazil":"br","bulgaria":"bg","cambodia":"kh","canada":"ca","chile":"cl","china":"cn","cl":"cl","colombia":"co","costa rica":"cr","croatia":"hr","cuba":"cu","curaçao":"cw","cyprus":"cy","cz":"cz","czech republic":"cz","czechia":"cz","denmark":"dk","dominican republic":"do","dz":"dz","ecuador":"ec","egypt":"eg","el salvador":"sv","estonia":"ee","faroe islands":"fo","finland":"fi","france":"fr","french polynesia":"pf","georgia":"ge","germany":"de","greece":"gr","guatemala":"gt","hk":"hk","honduras":"hn","hungary":"hu","iceland":"is","ie":"ie","india":"in","indonesia":"id","iran":"ir","iraq":"iq","ireland":"ie","israel":"il","it":"it","italy":"it","japan":"jp","jordan":"jo","jp":"jp","korea":"kr","kuwait":"kw","laos":"la","latvia":"lv","lebanon":"lb","lithuania":"lt","luxembourg":"lu","ma":"ma","macedonia":"mk","malaysia":"my","malta":"mt","mauritius":"mu","mexico":"mx","moldova":"md","mongolia":"mn","montenegro":"me","morocco":"ma","netherlands":"nl","new zealand":"nz","north macedonia":"mk","norway":"no","palestine":"ps","panama":"pa","peru":"pe","ph":"ph","philippines":"ph","poland":"pl","portugal":"pt","puerto rico":"pr","romania":"ro","russia":"ru","saudi arabia":"sa","serbia":"rs","singapore":"sg","slovakia":"sk","slovenia":"si","south korea":"kr","spain":"es","sri lanka":"lk","sweden":"se","switzerland":"ch","syria":"sy","th":"th","thailand":"th","trinidad and tobago":"tt","tunisia":"tn","turkey":"tr","uae":"ae","uk":"gb","ukraine":"ua","united kingdom":"gb","united states":"us","uruguay":"uy","venezuela":"ve","vietnam":"vn"}));
function countryInfo(country){
 const raw=(country||'').trim().toLowerCase();
 if(raw==='taiwan')return {label:'中国台湾',code:'cn'};
 if(raw==='hong kong'||raw==='hk')return {label:'中国香港',code:'hk'};
 if(raw==='macau'||raw==='mo')return {label:'中国澳门',code:'mo'};
 const code=countryCodes.get(raw);
 return {label:code?countryCN.of(code.toUpperCase()):country||'—',code};
}
function nationality(country){
 const {label,code}=countryInfo(country);
 return `<span class="nationality">${code?`<img loading="lazy" src="/rftv-preview/assets/flags/${code}.png" alt="" width="18" height="12">`:''}${escapeHtml(label)}</span>`;
}
function regionTabs(path,query,records,isPlayers=false){
 const link=(k,label,count)=>{
  const params=new URLSearchParams(query);
  params.delete('page');
  if(isPlayers)params.delete('club');
  if(k)params.set('region',k);else params.delete('region');
  return `<a href="${escapeHtml(routeUrl(path,params))}" ${(query.get('region')||'')===k?'aria-current="page"':''}><span>${label}<small>${count}</small></span></a>`;
 };
 return `<nav class="region-bar" aria-label="按赛区筛选">${link('','全部',records.length)}${leagueOrder.map(k=>link(k,k,records.filter(r=>r.regions.includes(k)).length)).join('')}${isPlayers?link('unknown','待确认',records.filter(r=>r.regions.includes('unknown')).length):''}</nav>`;
}
function teamsPage(){
 const query=new URLSearchParams(location.search);
 const region=query.get('region');
 const list=catalog.rankings.map(r=>({...r,regions:[r.league]}));
 const order=directoryOrder(query,list,{rank:["排名",r=>r.rank],team:["战队",r=>teams[r.team].name],score:["积分",r=>r.score]});
 document.title='队伍 · 峡谷赛程';
 main.innerHTML=`<div class="page-heading page-heading-flex"><div><h1>职业队伍</h1><span class="muted small">全球战力榜 · ${escapeHtml(list[0]?.date||'')}</span></div><div class="ph-actions"><a class="an-act-btn" href="/teams?transfers=1">转会与阵容变动 →</a></div></div>
 ${regionTabs('/teams',query,list)}${order}
 <div class="league-grid">${leagueOrder.filter(k=>!region||k===region).map(k=>{
  const rows=list.filter(r=>r.league===k);
  return panel(k+' · '+leagueNames[k],rows.map(r=>`<a class="league-row" href="/teams/${encodeURIComponent(r.team)}"><b>#${r.rank}</b>${emblem(r.team)}<strong>${escapeHtml(teams[r.team].name)}</strong><small>${r.score}</small></a>`).join('')||emptyState('暂无排名'));
 }).join('')}</div>`;
}