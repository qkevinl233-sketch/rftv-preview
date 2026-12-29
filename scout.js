"use strict";
const Scout=(()=>{
 const h=value=>escapeHtml(value), enc=encodeURIComponent;
 const link=(url,label)=>`<a href="${h(url)}">${h(label)}</a>`;
 const row=(...parts)=>`<div class="sc-row">${parts.filter(Boolean).join("")}</div>`;
 const bar=()=>{};
 const add=(title,body)=>main.insertAdjacentHTML("beforeend",`<div class="sc-section">${panel(title,body)}</div>`);
 const club=id=>link("/teams/"+enc(id),teams[id].short);
 const person=id=>link("/players/"+enc(id),directoryData.players[id].id);
 const pid=p=>p.profileId||catalog.rosters.current[p.player.toLowerCase()];
 const fixtures=()=>catalog.matches.filter(m=>!m.demo);
 const qualified=m=>m.status==="finished"&&m.score&&m.start;
 const uniq=a=>[...new Set(a)];
 const eventLinks=id=>row(link("/events/"+enc(id),events[id].short),link("/matches?event="+enc(id),"赛程"),link("/results?event="+enc(id),"赛果"));
 function appearances(id){
  return sortMatches(fixtures().filter(qualified),true).flatMap(m=>
   [...(m.games||[])].sort((a,b)=>b.number-a.number).flatMap(g=>Object.entries(g.lineups||{}).flatMap(([team,line])=>
    line.filter(p=>pid(p)===id).map(p=>({m,g,team,p})))));
 }
 function mount(path){
  if(main.querySelector(".loading,.error-panel,.sc-section"))return;
  const [,type,id]=path.split("/"),q=new URLSearchParams(location.search);
  if(path==="/teams"){
   if(q.has("transfers"))return transfersPage();
  }
  if(path==="/events"){
   if(q.has("archive"))return archive(q);
  }
  if(type==="events"&&id&&events[id]){
   const ids=uniq(eventMatches(id).flatMap(m=>m.teams));
   if(ids.length)add("参赛队伍 · 已排期",row(...ids.map(club)));
  }
  if(type==="matches"&&id){
   const m=fixtures().find(m=>m.id===id);
   if(!m)return;
   if(["scheduled","tbd","postponed"].includes(m.status))preview(m);
   const rosters=m.teams.map(t=>{
    const players=new Map((m.games||[]).flatMap(g=>g.lineups?.[t]||[]).map(p=>[p.player,p]));
    if(players.size)return row(club(t),"<span>实际出场</span>",...[...players.values()].map(p=>pid(p)?profileLink(p):link("/players?q="+enc(p.player),p.player)));
    
    return "";
   }).join("");
   if(rosters)add("参赛选手",rosters);
  }
  if(path==="/players"){
   if(q.has("compare"))return compare(q);
  }
  if(type==="players"&&id&&Object.hasOwn(directoryData.players,id)){
   if(main.querySelector("#player-teams-timeline"))timeline(id);
  }
 }
 const pair=(a,label,b)=>`<div class="sc-pair"><b>${a}</b><span>${h(label)}</span><b>${b}</b></div>`;
 function counts(names){
  const map=new Map();
  for(const n of names)map.set(n,(map.get(n)||0)+1);
  return [...map].sort((a,b)=>b[1]-a[1]);
 }
 const champion=id=>h(catalog.champions[id]?.name||id);
 const pool=names=>counts(names).slice(0,5).map(([id,n])=>`<span class="sc-hero">${champion(id)} × ${n}</span>`).join("")||"暂无记录";
 const matchLink=m=>link("/matches/"+enc(m.id),dateParts(m.start).date+" · "+m.teams.map(t=>teams[t].short).join(" vs ")+" "+(m.score||[]).join(" : "));
 function compare(q){
  const roles={};
  for(const m of fixtures().filter(qualified))for(const g of m.games||[])for(const p of Object.values(g.lineups||{}).flat()){
   const id=pid(p);
   if(directoryData.players[id]&&p.kda)(roles[p.role]??=new Set()).add(id);
  }
  const positions=Object.keys(rolesCN).filter(k=>roles[k]?.size>=2);
  main.innerHTML=pageHeading("选手对比","按已收录的同位置小局统计，近期状态按时间倒序。","COMPARE");
  if(!positions.length)return add("同位置对比",row("暂无足够的计分板记录",link("/players","返回选手库")));
  const role=positions.includes(q.get("role"))?q.get("role"):positions.find(k=>roles[k].has(q.get("a")))||positions[0];
  const ids=[...roles[role]].sort((a,b)=>directoryData.players[a].id.localeCompare(directoryData.players[b].id));
  const a=ids.includes(q.get("a"))?q.get("a"):ids[0];
  const samples=id=>appearances(id).filter(x=>x.p.role===role&&x.p.kda);
  const rivals=samples(a).flatMap(({g,team})=>Object.entries(g.lineups).filter(([t])=>t!==team).flatMap(([,line])=>line.filter(p=>p.role===role).map(pid)));
  const b=ids.includes(q.get("b"))&&q.get("b")!==a?q.get("b"):counts(rivals).find(([id])=>ids.includes(id)&&id!==a)?.[0]||ids.find(x=>x!==a);
  const select=(key,label,values,value)=>`<select data-duel="${key}" aria-label="${label}">${values.map(v=>option(v,rolesCN[v]||directoryData.players[v].id,value)).join("")}</select>`;
  const lines=[a,b].map(samples);
  const heroes=lines.map(list=>uniq(list.map(x=>x.p.champion)));
  const shared=heroes[0].filter(x=>heroes[1].includes(x));
  const both=lines[0].filter(x=>lines[1].some(y=>x.g.id===y.g.id&&x.team!==y.team));
  const wins=list=>list.filter(x=>x.g.winner===x.team).length;
  const stat=(label,fn)=>pair(fn(lines[0]),label,fn(lines[1]));
  const kda=list=>[0,1,2].map(i=>(list.reduce((s,x)=>s+x.p.kda[i],0)/list.length).toFixed(1)).join(" / ");
  add("同位置样本",row(select("role","位置",positions,role),link("/players","返回选手库"))+row(select("a","左侧选手",ids,a),select("b","右侧选手",ids.filter(x=>x!==a),b))+
   pair(person(a),rolesCN[role],person(b))+stat("小局",l=>l.length)+stat("胜率",l=>Math.round(100*wins(l)/l.length)+"%")+
   stat("场均 K/D/A",kda)+stat("最近五局",l=>l.slice(0,5).map(x=>link("/matches/"+enc(x.m.id)+"?game="+x.g.number+"#draft",x.g.winner===x.team?"胜":"负")).join(" "))+stat("常用英雄",l=>pool(l.map(x=>x.p.champion)))+
   row("<strong>英雄池交集</strong>","<b>"+shared.length+" / "+uniq(heroes.flat()).length+" · "+Math.round(100*shared.length/uniq(heroes.flat()).length)+"%</b>","<span>"+(shared.map(champion).join("、")||"无共同英雄")+"</span>"));
  add("同场对位 · 小局",both.length?pair(wins(both),"胜场",both.length-wins(both))+row(...uniq(both.map(x=>matchLink(x.m)))):row("已收录比赛中暂无直接交锋"));
  for(const el of main.querySelectorAll("[data-duel]"))el.onchange=()=>navigate(routeUrl("/players",{compare:1,role,a,b,[el.dataset.duel]:el.value}));
 }
 function preview(m){
  const prior=sortMatches(fixtures().filter(x=>qualified(x)&&Date.parse(x.start)<Date.parse(m.start)),true);
  const [a,b]=m.teams,meet=prior.filter(x=>x.teams.includes(a)&&x.teams.includes(b));
  const recent=id=>prior.filter(x=>x.teams.includes(id)).slice(0,5);
  const duel=(label,fn)=>pair(fn(a),label,fn(b));
  function form(id){
   const list=recent(id);
   return list.length?list.map(x=>link("/matches/"+enc(x.id),winnerOf(x)===id?"胜":"负")).join(" · "):"暂无记录";
  }
  function bp(id,kind){
   const list=recent(id).flatMap(x=>x.games||[]).filter(g=>g.draft_status==="complete");
   return list.length?list.length+" 局 · "+pool(list.flatMap(g=>g.actions.filter(x=>x.team===id&&x.kind===kind).map(x=>x.champion))):"暂无完整 BP";
  }
  const lineup=(id,r,i)=>{
   if(teams[id].localId){
    const name=legendRosters[teams[id].localId][i];
    return link("/players?q="+enc(name.split("（")[0]),name);
   }
   const ids=activeSquads[id]?.roles[r];
   if(ids?.length&&directoryData)return ids.filter(n=>directoryData.players[n]).map(person).join(" / ");
   const p=recent(id).flatMap(x=>[...(x.games||[])].reverse()).flatMap(g=>g.lineups?.[id]||[]).find(p=>p.role===r);
   return p?profileLink(p)+"（上次出场）":"待确认";
  };
  const body=duel("队伍",club)+duel("近五系列赛",form)+duel("常选",id=>bp(id,"pick"))+duel("常禁",id=>bp(id,"ban"))+
   (meet.length?duel("交锋胜场",id=>meet.filter(x=>winnerOf(x)===id).length)+row(...meet.slice(0,5).map(matchLink)):row("暂无收录的直接交锋"))+
   row("对位参考 · 赛事名单或现役阵容，非确认首发。战绩仅取开赛前已收录的比赛。")+
   Object.entries(rolesCN).map(([r,label],i)=>duel(label,id=>lineup(id,r,i))).join("");
  const anchor=main.querySelector(".back-row");
  if(anchor)anchor.insertAdjacentHTML("afterend",`<div class="sc-section" id="sc-preview">${panel("赛前前瞻",body)}</div>`);
  else main.insertAdjacentHTML("afterbegin",`<div class="sc-section" id="sc-preview">${panel("赛前前瞻",body)}</div>`);
  if(!directoryData&&m.teams.some(t=>activeSquads[t])){
   const el=main.querySelector("#sc-preview");
   loadPlayers().then(()=>{if(el.isConnected){el.remove();preview(m)}}).catch(()=>{directoryRequest=null});
  }
 }
 const archiveLink=()=>link("/events?archive=1","历届赛事档案");
 const yearOf=event=>event.match(/(?:^|\/)(20\d\d)(?:\/|$)/)?.[1]||"未标年";
 const editionLink=event=>link(routeUrl("/events",{archive:1,edition:event}),event.split("/").join(" · "));
 function resolveTeamId(name){
  if(!name)return null;
  const n=normalizeSearch(name);
  const hit=Object.values(teams).find(t=>normalizeSearch(t.name)===n||normalizeSearch(t.short)===n||normalizeSearch(t.id)===n);
  return hit?hit.id:null;
 }
 function timeline(id){
  const hist=catalog.rosters.history[id]||[];
  const yearTeams=new Map();
  for(const [event,team] of hist){
   const y=Number(yearOf(event));
   if(!Number.isFinite(y))continue;
   if(!yearTeams.has(y))yearTeams.set(y,[]);
   const list=yearTeams.get(y);
   if(!list.includes(team))list.push(team);
  }
  // Merge current active team if present in 2026
  const curClub=directoryData?.clubs?.[id]?.current;
  if(curClub&&teams[curClub]){
   if(!yearTeams.has(2026))yearTeams.set(2026,[]);
   const list=yearTeams.get(2026);
   const curName=teams[curClub].name;
   if(!list.some(t=>resolveTeamId(t)===curClub))list.push(curName);
  }
  if(!yearTeams.size)return;
  const years=[...yearTeams.keys()].sort((a,b)=>a-b);
  const minY=years[0], maxY=Math.max(years.at(-1),curClub?2026:years.at(-1));
  const span=Math.max(1,maxY-minY+1);
  // Build chronological team stints (merging consecutive years for same team)
  const stints=[];
  for(const y of years){
   const tList=yearTeams.get(y);
   const n=tList.length;
   tList.forEach((teamName,idx)=>{
    const tid=resolveTeamId(teamName);
    const segStart=y+idx/n;
    const segEnd=y+(idx+1)/n;
    const prev=stints.findLast(s=>(tid&&s.tid===tid)||s.teamName===teamName);
    if(prev&&Math.abs(segStart-prev.end)<=0.55){
     prev.end=Math.max(prev.end,segEnd);
     prev.endYear=y;
    }else{
     stints.push({teamName,tid,start:segStart,end:segEnd,startYear:y,endYear:y});
    }
   });
  }
  if(!stints.length)return;
  const yearCols=Array.from({length:span},(_,i)=>minY+i);
  const pct=v=>Math.max(0,Math.min(100,((v-minY)/span)*100));
  const gridHtml=`<div class="ct-scroll"><div class="ct-board" style="--ct-years:${span}">
   <div class="ct-axis">${yearCols.map((yr,i)=>`<span class="ct-yr" style="left:${((i+0.5)/span)*100}%">${yr}</span>`).join("")}</div>
   <div class="ct-canvas">
    <div class="ct-lines">${yearCols.map((_,i)=>`<i style="left:${((i+0.5)/span)*100}%"></i>`).join("")}</div>
    ${stints.map(s=>{
     const left=pct(s.start);
     const right=pct(s.end);
     const width=Math.max(3,right-left);
     const tObj=s.tid?teams[s.tid]:null;
     const shortLbl=tObj?.short||s.teamName.slice(0,4);
     const logoHtml=tObj?.logo?`<img src="${h(tObj.logo)}" alt="${h(shortLbl)}" data-remove-broken>`:`<em>${h(shortLbl)}</em>`;
     const yrs=s.startYear===s.endYear?`${s.startYear}`:`${s.startYear}–${s.endYear}`;
     const tip=`${s.teamName} (${yrs})`;
     const nodeInner=`<span class="ct-node" title="${h(tip)}">${logoHtml}</span>`;
     const node=s.tid?`<a class="ct-node-link" href="/teams/${enc(s.tid)}" title="${h(tip)}">${nodeInner}</a>`:nodeInner;
     return `<div class="ct-lane"><div class="ct-bar" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${h(tip)}"></div><div class="ct-end" style="left:${right.toFixed(2)}%">${node}</div><span class="ct-tag" style="left:calc(${right.toFixed(2)}% + 24px)">${h(tObj?.short||s.teamName)}</span></div>`;
    }).join("")}
   </div>
  </div></div>`;
  const slot=main.querySelector("#player-teams-timeline");
  const card=`<div class="sc-section">${panel("生涯轨迹 · 效力队伍时间轴",gridHtml)}</div>`;
  if(slot){
   slot.outerHTML=card;
  }else{
   const stack=main.querySelector(".content-stack");
   if(stack)stack.insertAdjacentHTML("beforeend",card);
   else main.insertAdjacentHTML("beforeend",card);
  }
 }
 function archive(q){
  main.innerHTML=`<div class="back-row"><a class="back-link" href="/events">返回赛事列表</a><span class="breadcrumbs">赛事 / 历届赛事</span></div>`+pageHeading("历届赛事档案","按历史参赛名单整理，档案可能只包含部分选手。","ARCHIVE");
  if(!directoryData){
   const el=main.querySelector(".page-heading");
   loadPlayers().then(()=>{if(el.isConnected)archive(q)}).catch(()=>{directoryRequest=null;if(el.isConnected)add("选手库加载失败",row(archiveLink()))});
   return;
  }
  const editions=new Map();
  for(const [id,history] of Object.entries(catalog.rosters.history)){
   if(!directoryData.players[id])continue;
   for(const [ev,t] of history){
    if(!editions.has(ev))editions.set(ev,new Map());
    const roster=editions.get(ev);
    if(!roster.has(t))roster.set(t,new Set());
    roster.get(t).add(id);
   }
  }
  const selected=q.get("edition"),years=uniq([...editions.keys()].map(yearOf)).sort().reverse();
  const y=editions.has(selected)?yearOf(selected):years.includes(q.get("year"))?q.get("year"):years[0];
  add("按年份查找 · "+editions.size+" 项",row(...years.map(year=>year===y?`<strong>${year}</strong>`:link(routeUrl("/events",{archive:1,year}),year)))+
   row(...[...editions.keys()].filter(ev=>yearOf(ev)===y).sort().map(editionLink)));
  if(editions.has(selected)){
   const live=selected==="World Championship/2026"?eventLinks("worlds-2026"):"";
   add(h(selected)+" · 参赛阵容",live+[...editions.get(selected)].map(([t,set])=>{
    const found=Object.values(teams).find(x=>x.name===t);
    return row(found?club(found.id):`<strong>${h(t)}</strong>`,...[...set].map(person));
   }).join(""));
  }
 }
 function transfersPage(){
  main.innerHTML=`<div class="back-row"><a class="back-link" href="/teams">返回全部队伍</a><span class="breadcrumbs">队伍 / 转会与阵容变动</span></div>`+pageHeading("战队转会与阵容变动","按最新资料更新日整理各战队现役阵容变动。","TRANSFERS");
  if(!directoryData){
   const el=main.querySelector(".page-heading");
   loadPlayers().then(()=>{if(el.isConnected)transfersPage()}).catch(()=>{directoryRequest=null});
   return;
  }
  add("转会与阵容变动 · 按资料更新日",`<div id="sc-changes">${(catalog.squad_history?.length?catalog.squad_history:Object.entries(activeSquads)).slice().sort((a,b)=>b[1].date.localeCompare(a[1].date)).map(([id,s])=>row(teams[id]?club(id):h(id),`<time>${h(s.date)}</time>`,`<span>${h(s.changes)}</span>`,...Object.values(s.roles).flat().filter(n=>directoryData.players[n]).map(person),...(s.sources||[]).map((url,i)=>link(safeUrl(url)==="#"?"#":url,"来源 "+(i+1))))).join("")}</div>`);
 }
 return {mount};
})();
