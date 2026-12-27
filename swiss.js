"use strict";
// Worlds 2026. The real bracket comes from completed matches, never from this draw.
const Swiss = (() => {
  const pools=[["gen","al","tlaw","g2"],["tsw","los","hle","blg"],["lyon","mkoi","t1","tes"],["cfo","dk","ig","kc"]];
  const regions=[["gen","dk","t1","hle"],["ig","blg","al","tes"],["tlaw","lyon"],["g2","kc","mkoi"],["tsw","cfo"],["los"]];
  const group=(sets,t)=>sets.findIndex(row=>row.includes(t));
  const teams=pools.flat();
  const sizes=[8,8,8,6,3];
  const record=s=>s[0]+"-"+s[1];
  function standings(rounds) {
    const score=Object.fromEntries(teams.map(t=>[t,[0,0]]));
    const played=new Set();
    for(const round of rounds) for(const match of round){
      if(!match.winner)continue;
      const [a,b]=match.teams;
      played.add(a+"/"+b);
      played.add(b+"/"+a);
      for(const t of match.teams)score[t][t===match.winner?0:1]++;
    }
    return {score,played};
  }
  function legal({score,played},a,b) {
    if(a===b || !score[a] || !score[b] || played.has(a+"/"+b))return false;
    if(score[a].includes(3) || record(score[a])!==record(score[b]))return false;
    if(record(score[a])!=="0-0")return true;
    return group(pools,a)+group(pools,b)===3 && group(regions,a)!==group(regions,b);
  }
  function shuffle(list) {
    const items=list.slice();
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }
  function draw(rounds) {
    if(rounds.length>=5 || rounds.some(r=>r.some(m=>!m.winner)))return null;
    const state=standings(rounds);
    const remaining=teams.filter(t=>!state.score[t].includes(3));
    // Backtrack within each record to avoid stranding a pair that already played.
    function pair(list) {
      if(!list.length)return [];
      const [a,...rest]=list;
      for(const b of rest){
        if(!legal(state,a,b))continue;
        const tail=pair(rest.filter(x=>x!==b));
        if(tail)return [{teams:[a,b],winner:null},...tail];
      }
      return null;
    }
    const result=[];
    for(let wins=Math.min(rounds.length,2);wins>=0;wins--){
      const pairs=pair(shuffle(remaining.filter(t=>state.score[t][0]===wins)));
      if(!pairs)return null;
      result.push(...pairs);
    }
    return result;
  }
  function swap(rounds,index,a,b){
    const current=rounds[index].map(m=>({teams:m.teams.slice(),winner:m.winner}));
    const first=current.find(m=>m.teams.includes(a));
    const second=current.find(m=>m.teams.includes(b));
    if(!first||!second||first===second)return null;
    first.teams[first.teams.indexOf(a)]=b;
    second.teams[second.teams.indexOf(b)]=a;
    const before=rounds.slice(0,index), state=standings(before);
    if(!legal(state,...first.teams)||!legal(state,...second.teams))return null;
    first.winner=second.winner=null;
    return [...before,current];
  }
  function valid(rounds){
    if(!Array.isArray(rounds)||!rounds.length||rounds.length>5)return false;
    return rounds.every((round,i)=>{
      const state=standings(rounds.slice(0,i));
      return Array.isArray(round)&&round.length===sizes[i]&&
        round.every(m=>Array.isArray(m?.teams)&&m.teams.length===2&&legal(state,...m.teams)&&
          (m.teams.includes(m.winner)||(i===rounds.length-1&&m.winner===null)))&&
        new Set(round.flatMap(m=>m.teams)).size===round.length*2;
    });
  }
  return {sizes,teams,record,standings,draw,swap,valid,legal};
})();
if(typeof module!=="undefined")module.exports=Swiss;
