/* Automatic checks for the Fount, run on GitHub for every update (see .github/workflows/tests.yml).
   Run locally with:  node tests/smoke.js   (needs Playwright with Chromium installed)
   1. No emoji newer than Emoji 5.0 (older school computers show them as empty boxes). Share text that is
      pasted into phones can use newer ones: put "emoji-ok" in a comment on that line.
   2. The site loads, and every tab, theme, arcade game and den item can be shown without a JavaScript error.
   3. The teacher page loads without errors.
   4. Every game is played for real: right and wrong answers, revision cards, boss knockout, end screens. */
const fs=require("fs"), path=require("path"), {chromium}=require("playwright");
const ROOT=path.join(__dirname,".."), fails=[];
const fail=(what,msg)=>{ fails.push(`${what}: ${msg}`); console.log(`  ✗ ${what}: ${msg}`); };

/* 1. emoji newer than Emoji 5.0 */
const NEW_EMOJI=[[0x267E,0x267E],[0x1F6D5,0x1F6D7],[0x1F6F9,0x1F6FC],[0x1F7E0,0x1F7EB],[0x1F90C,0x1F90F],[0x1F93F,0x1F93F],[0x1F94D,0x1F94F],[0x1F96C,0x1F97F],[0x1F998,0x1F9BF],[0x1F9C1,0x1F9CF],[0x1F9E7,0x1F9FF],[0x1FA70,0x1FAFF]];
console.log("Emoji check");
for(const f of ["index.html","data.js","teacher.html"]){ const lines=fs.readFileSync(path.join(ROOT,f),"utf8").split("\n");
  lines.forEach((ln,i)=>{ if(ln.includes("emoji-ok")) return; for(const ch of ln){ const c=ch.codePointAt(0); if(c<0x2600) continue; if(NEW_EMOJI.some(([a,b])=>c>=a&&c<=b)) fail(`${f}:${i+1}`,`emoji ${ch} (U+${c.toString(16).toUpperCase()}) is newer than Emoji 5.0`); } }); }

(async()=>{
  const browser=await chromium.launch(), url="file://"+path.join(ROOT,"index.html");
  const ignore=m=>/script\.google\.com|Failed to fetch|NetworkError|net::ERR|Load failed/i.test(m);
  async function page(g, extra){ const ctx=await browser.newContext({viewport:{width:1000,height:900}}); const errs=[];
    await ctx.addInitScript(([g,extra])=>{ try{ if(!sessionStorage.getItem("t")){ sessionStorage.setItem("t",1); localStorage.setItem("rr-psych-v1",JSON.stringify(Object.assign({p:{},sel:["Memory","Social Influence"],all:[],toured:1,seenNew:"2099",year:"13",g},extra||{}))); } }catch(e){} },[g,extra]);
    const p=await ctx.newPage(); p.on("pageerror",e=>{ if(!ignore(e.message)) errs.push(e.message); }); await p.goto(url); await p.waitForTimeout(1200);
    await p.evaluate(()=>document.querySelectorAll(".overlay").forEach(e=>e.remove())); return {p,ctx,errs}; }
  const step=async(P,what,fn,arg)=>{ const n=P.errs.length; try{ await P.p.evaluate(fn,arg); await P.p.waitForTimeout(60); }catch(e){ fail(what,e.message.split("\n")[0]); return; } if(P.errs.length>n) fail(what,P.errs.slice(n).join(" | ")); };

  console.log("Brand-new student");
  { const P=await page({whereSeen:"x"},{toured:0}); if(P.errs.length) fail("first load",P.errs.join(" | ")); await P.ctx.close(); }

  console.log("Tabs, themes, games and den (busy student)");
  const hist={}; for(let i=0;i<60;i++){ const d=new Date(); d.setDate(d.getDate()-i); if(i%2===0) hist[d.toISOString().slice(0,10)]=20; }
  const P=await page({whereSeen:"x",xp:2e6,coins:5000,hist,best:20,st:{cards:3000,right:2500,combo:20},starterDone:1});
  if(P.errs.length) fail("load",P.errs.join(" | "));
  for(const t of ["cards","quiz","arcade","browse","writing","progress","squeaks","planner","weak","badges"]) await step(P,`tab ${t}`,t=>goTab(t),t);
  const skins=await P.p.evaluate(()=>SKINS.map(k=>k.id));
  for(const id of skins) await step(P,`theme ${id}`,id=>{ store.theme=id; applySkin(id); renderTrophies(); },id);
  await step(P,"theme reset",()=>{ store.theme="auto"; applySkin("auto"); });
  const modes=await P.p.evaluate(()=>Object.keys(MODES).filter(k=>k!=="mistakes" && ["round","blitz","surv","daily","weekly"].includes(MODES[k].kind)));
  for(const m of modes) await step(P,`game ${m}`,m=>{ goTab("arcade"); startArc(m); renderArcade(); arcFinish(); arc.phase="menu"; renderArcade(); },m);
  await step(P,"Squeaks' Maze",()=>{ goTab("arcade"); startMaze(); for(let i=0;i<12&&!mg.mz.done;i++){ mg.mz.busy=false; mzPick(i===3?(mg.mz.q.correct+1)%4:mg.mz.q.correct); mg.mz.busy=false; if(mg.mz.at<MZ_J){ mzNext(); mzQ(); } } mzEnd(); arc.phase="menu"; renderArcade(); });
  await step(P,"Squeaks Arcade menu",()=>{ goTab("arcade"); arc.phase="sqmenu"; renderArcade(); if(document.querySelectorAll("[data-sqgo]").length!==12) throw new Error("Squeaks menu missing games"); arc.phase="menu"; renderArcade(); });
  for(const k of ["gauntlet","maslow","catch","dash","whack","snack","launch","heist","hide","postbag","cafe","prof","sleep"]){
    await step(P,"Squeaks game: "+k,k=>{ goTab("arcade"); sqStart(k); const b=document.querySelector("[data-sqa]"); if(b) b.click(); const q=document.getElementById("sqQuit"); if(q) q.click(); if(mg.sq) mg.sq.done=true; sqBack(); arc.phase="menu"; renderArcade(); },k);
  }
  await step(P,"arcade menu",()=>{ goTab("arcade"); arc.phase="menu"; renderArcade(); });
  const items=await P.p.evaluate(()=>DEN_ITEMS.map(it=>[it[1],it[0]]));
  await step(P,"den setup",()=>{ goTab("squeaks"); const d=denData(); DEN_ITEMS.forEach(it=>d.own[it[0]]=1); });
  for(const [sl,id] of items) await step(P,`den item ${id}`,([sl,id])=>{ denData().slots[sl]=id; renderTrophies(); const el=document.querySelector(`.den [data-item="${id}"]`); if(el) el.click(); },[sl,id]);
  for(const r of await P.p.evaluate(()=>DEN_ROOMS.map(r=>r[0]))) await step(P,`den room ${r}`,r=>{ denData().room=r; renderTrophies(); },r);
  await step(P,"den move mode",()=>{ denMoveSet(true); denMoveSet(false); });
  await P.ctx.close();

  /* 4. Play every game for real: a right answer, a wrong answer, the revision card, then the end screen.
     This catches games that open fine but break once you start answering (and the effects that play on an answer). */
  console.log("Games played through");
  const G2=await page({whereSeen:"x",xp:2e6,starterDone:1,st:{bosses:{}}},{sel:["Memory","Social Influence","Approaches","Biopsychology","RM","Attachment","Psychopathology"]});
  const play=async(what,fn,arg)=>{ const n=G2.errs.length; try{ await G2.p.evaluate(fn,arg); }catch(e){ fail(what,e.message.split("\n")[0]); } if(G2.errs.length>n) fail(what,G2.errs.slice(n).join(" | ")); };
  const answerLoop=async()=>{ const sleep=ms=>new Promise(r=>setTimeout(r,ms)), tidy=()=>{ const r=document.querySelector("#revGo"); if(r) r.click(); const nx=document.querySelector("#nextQ"); if(nx) nx.click(); };
    for(let k=0;k<4 && arc.phase==="play";k++){ const q=arc.cur, n=q.opts.length; arcPick(k===1?(q.correct+1)%n:q.correct); await sleep(1700); tidy(); await sleep(150); tidy(); }
    if(arc.phase==="play") arcFinish(); arc.phase="menu"; renderArcade(); };
  const kinds=await G2.p.evaluate(()=>Object.keys(MODES).filter(k=>["round","blitz","surv"].includes(MODES[k].kind) && !MODES[k].hidden && k!=="mistakes"));
  for(const m of kinds) await play("play "+m, async([m,body])=>{ goTab("arcade"); startArc(m); if(arc.phase!=="play") return; await (new Function("return ("+body+")"))()(); }, [m, answerLoop.toString()]);
  await play("play boss to a knockout", async()=>{ goTab("arcade"); arc.bossTopic="Memory"; startArc("boss"); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    for(let k=0;k<40 && arc.phase==="play";k++){ const q=arc.cur; arcPick(k===2?(q.correct+1)%q.opts.length:q.correct); await sleep(k===2?900:700); const r=document.querySelector("#revGo"); if(r){ r.click(); await sleep(150); } }
    if(!arc.won) throw new Error("boss was not beaten"); arc.phase="menu"; renderArcade(); });
  await play("play Sort It", async()=>{ goTab("arcade"); arc.phase="mini"; startSort(); const sleep=ms=>new Promise(r=>setTimeout(r,ms)); for(let k=0;k<3;k++){ sortPick(k===1?(mg.items[mg.ii][1]+1)%mg.sets[mg.si].b.length:mg.items[mg.ii][1]); await sleep(k===1?1600:750); } finishMini(); arc.phase="menu"; renderArcade(); });
  await play("play Study Matcher", ()=>{ goTab("arcade"); startMatch(); const w=document.querySelector("[data-w]"); w.click(); const id=w.dataset.w; document.querySelector(`[data-f="${id}"]`).click(); finishMini(); arc.phase="menu"; renderArcade(); });
  for(const k of ["startOrder","startTimeline","startParagraph"]) await play("play "+k, k=>{ goTab("arcade"); arc.phase="mini"; window[k](); const s=mg.seqs[mg.si]; mg.picked=[...s.steps]; renderArcade(); document.querySelector("#ordCheck").click(); document.querySelector("#ordNext").click(); finishMini(); arc.phase="menu"; renderArcade(); }, k);
  await play("play Label the Diagram", ()=>{ for(const d of DIAGRAMS){ const L=d.slots.map(x=>x[2]); if(new Set(L).size!==L.length||(d.decoys||[]).some(x=>L.includes(x))||d.slots.some(([x,y])=>x<0||x>600||y<0||y>360)) throw new Error("bad diagram "+d.id); }
    goTab("arcade"); startLabel(); for(let k=0;k<3;k++){ const d=mg.lb.ds[mg.lb.i]; d.slots.forEach((s,i)=>{ document.querySelector(`.lb-chip[data-chip="${CSS.escape(k===1&&i<2?d.slots[1-i][2]:s[2])}"]`).click(); document.querySelector(`.lb-row[data-slot="${i}"]`).click(); }); document.querySelector("#lbCheck").click(); document.querySelector("#lbNext").click(); }
    if(!mg.lb.done||mg.lb.perfect!==2) throw new Error("label game ended wrong: "+mg.lb.perfect); arc.phase="menu"; renderArcade(); });
  await play("play Psychle", ()=>{ goTab("arcade"); arc.phase="mini"; startPsychle(); if(!mg.ps||mg.ps.done) return; for(const ch of "a".repeat(mg.ps.w.length)) psyKey(ch); psyKey("enter"); psyKey("b"); psyKey("back"); arc.phase="menu"; renderArcade(); });
  await play("play Connections", ()=>{ goTab("arcade"); arc.phase="mini"; startConnections(); if(mg.phase!=="connections") return; const gi=mg.tiles[0].gi; mg.tiles.forEach((t,i)=>{ if(t.gi===gi && mg.sel.size<4) mg.sel.add(i); }); connSubmit(); renderArcade(); connEnd(false); arc.phase="menu"; renderArcade(); });
  await play("play Maslow's Climb", ()=>{ goTab("arcade"); sqStart("maslow"); for(let k=0;k<8 && !mg.sq.done;k++){ SQ_RENDER.maslow.pick(k%4===3?(mg.sq.q.correct+1)%mg.sq.q.opts.length:mg.sq.q.correct); SQ_RENDER.maslow.next(); } mlEnd(); sqBack(); arc.phase="menu"; renderArcade(); });
  await play("gap-fill letter tiles", ()=>{ gapMode=true; goTab("cards"); newDeck(); const gi=document.querySelector("#gapIn"); if(!gi) return; gi.value="ab"; gi.dispatchEvent(new Event("input")); const h=document.querySelector("#gapHint"); if(h) h.click(); if(!document.querySelector(".gtiles .gt")) throw new Error("no letter tiles"); gapMode=false; });
  await G2.ctx.close();

  console.log("Teacher page");
  { const ctx=await browser.newContext(), p=await ctx.newPage(), errs=[]; p.on("pageerror",e=>{ if(!ignore(e.message)) errs.push(e.message); }); await p.goto("file://"+path.join(ROOT,"teacher.html")); await p.waitForTimeout(800); if(errs.length) fail("teacher.html",errs.join(" | ")); await ctx.close(); }

  await browser.close();
  if(fails.length){ console.log(`\n${fails.length} problem${fails.length===1?"":"s"} found.`); process.exit(1); }
  console.log("\nAll checks passed ✓");
})().catch(e=>{ console.error(e); process.exit(1); });
