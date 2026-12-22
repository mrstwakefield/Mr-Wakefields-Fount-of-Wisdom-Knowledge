/* Automatic checks for the Fount, run on GitHub for every update (see .github/workflows/tests.yml).
   Run locally with:  node tests/smoke.js   (needs Playwright with Chromium installed)
   1. No emoji newer than Emoji 5.0 (older school computers show them as empty boxes). Share text that is
      pasted into phones can use newer ones: put "emoji-ok" in a comment on that line.
   1a. Version fingerprints match the files (node tools/bump.js).
   1b. No duplicate questions, and no topics the 2025 spec removed.
   2. The site loads, and every tab, theme, arcade game and den item can be shown without a JavaScript error.
   3. The teacher page loads without errors.
   4. Every game is played for real: right and wrong answers, revision cards, boss knockout, end screens.
   4b. Every game is opened from the menu and given random taps and key presses, with no errors or "undefined" on screen.
   5. Each study's facts (year, sample size, key figures) agree everywhere on the site.
   6. The standard accessibility checker (axe) finds no problems on any tab, in light or dark theme. */
const fs=require("fs"), path=require("path"), {chromium}=require("playwright");
const ROOT=path.join(__dirname,".."), fails=[];
const fail=(what,msg)=>{ fails.push(`${what}: ${msg}`); console.log(`  ✗ ${what}: ${msg}`); };

/* 1. emoji newer than Emoji 5.0 */
const NEW_EMOJI=[[0x267E,0x267E],[0x1F6D5,0x1F6D7],[0x1F6F9,0x1F6FC],[0x1F7E0,0x1F7EB],[0x1F90C,0x1F90F],[0x1F93F,0x1F93F],[0x1F94D,0x1F94F],[0x1F96C,0x1F97F],[0x1F998,0x1F9BF],[0x1F9C1,0x1F9CF],[0x1F9E7,0x1F9FF],[0x1FA70,0x1FAFF]];
console.log("Emoji check");
for(const f of ["index.html","app.css","app.js","data.js","teacher.html","guide.html"]){ const lines=fs.readFileSync(path.join(ROOT,f),"utf8").split("\n");
  lines.forEach((ln,i)=>{ if(ln.includes("emoji-ok")) return; for(const ch of ln){ const c=ch.codePointAt(0); if(c<0x2600) continue; if(NEW_EMOJI.some(([a,b])=>c>=a&&c<=b)) fail(`${f}:${i+1}`,`emoji ${ch} (U+${c.toString(16).toUpperCase()}) is newer than Emoji 5.0`); } }); }

/* 1a. Version fingerprints: app.css, app.js and data.js must be loaded with ?v= matching their contents
   (run node tools/bump.js after any change), or students could be stuck with an old copy. */
console.log("Version fingerprints");
{ const crypto=require("crypto"), sha=f=>crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT,f),"utf8")).digest("hex").slice(0,10);
  for(const f of ["app.css","app.js","data.js"]){ const want=f+"?v="+sha(f);
    for(const page of ["index.html","sw.js"].concat(f==="data.js"?["teacher.html"]:[])){ const refs=fs.readFileSync(path.join(ROOT,page),"utf8").match(new RegExp(f.replace(".","\\.")+"\\?v=\\w+","g"))||[];
      if(!refs.length||refs.some(r=>r!==want)) fail(page,`${f} is out of date: run node tools/bump.js`); } } }

/* 1b. Content: no duplicate questions within a topic, and no topics the 2025 spec removed (in questions and answers;
   wrong options may mention them on purpose). */
console.log("Content check");
{ const DATA=JSON.parse(fs.readFileSync(path.join(ROOT,"data.js"),"utf8").match(/const DATA = (\[.*?\]);?\n/s)[1]);
  const norm=q=>String(q).replace(/\s*\((SI|memory|attachment)\)\??\s*$/i,"").toLowerCase().replace(/[^a-z0-9()]+/g," ").trim(), seen={};
  DATA.forEach(d=>{ const k=d.t+"|"+norm(d.q); if(seen[k]) fail(`data.js card ${d.id}`,`same question as card ${seen[k]}: "${String(d.q).slice(0,60)}"`); else seen[k]=d.id; });
  const OFF=/Zimbardo|Stanford prison|Lombroso|\bWundt|introspection|recidivism|circadian|ultradian|infradian|intersexual|intrasexual|interactional synchrony|Schaffer'?s stages|top-down|bottom-up/i;
  DATA.forEach(d=>[d.q,d.a,d.y,d.m].forEach(x=>{ if(x&&OFF.test(x)) fail(`data.js card ${d.id}`,`off-spec topic "${String(x).match(OFF)[0]}"`); })); }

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

  /* 4b. Monkey test: open every game the way a tap does, then press random buttons and keys for a while.
     Catches games that crash on an unusual order of taps, and text like "undefined" or "NaN" on screen. */
  console.log("Every game, random taps");
  { let seed=7; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const list=await G2.p.evaluate(()=>Object.keys(MODES).filter(k=>!["proj","parent","buddy","squeaks","boss"].includes(k)).concat(["boss"]));
    for(const g of list){ const n=G2.errs.length;
      try{ await G2.p.evaluate(g=>{ goTab("arcade"); arc.phase="menu"; renderArcade(); if(g==="boss"){ arc.bossTopic="Memory"; startArc("boss"); } else if(typeof SQ_INIT!=="undefined"&&SQ_INIT[g]){ arc.sqFrom="sqmenu"; sqStart(g); } else launchMode(g); },g); }catch(e){ fail("random taps: "+g,"launch: "+e.message.split("\n")[0]); continue; }
      for(let k=0;k<22;k++){
        if(rnd()<0.25){ const keys=["1","2","3","4","Enter"," ","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","a","e","s"]; await G2.p.keyboard.press(keys[Math.floor(rnd()*keys.length)]).catch(()=>{}); }
        else await G2.p.evaluate(r=>{ const els=[...document.querySelectorAll("#p-arcade button, #p-arcade [role=button], #p-arcade label")].filter(e=>e.offsetParent&&!e.disabled&&!/quit|back|menu|leave/i.test((e.id||"")+" "+e.textContent.slice(0,30))); if(els.length) els[Math.floor(r*els.length)].click(); },rnd()).catch(e=>fail("random taps: "+g,e.message.split("\n")[0]));
        await G2.p.waitForTimeout(rnd()<0.12?500:40);
      }
      await G2.p.waitForTimeout(250);
      const junk=await G2.p.evaluate(()=>(document.querySelector("#p-arcade").innerText.match(/\bundefined\b|\bNaN\b|\[object Object\]/g)||[]).join(","));
      if(junk) fail("random taps: "+g,"shows "+junk);
      if(G2.errs.length>n) fail("random taps: "+g,[...new Set(G2.errs.slice(n))].join(" | "));
      await G2.p.evaluate(()=>{ try{ if(mg&&mg.sq) mg.sq.done=true; sqBack(); }catch(e){} document.querySelectorAll(".rev-ov").forEach(o=>o.remove()); arc.phase="menu"; renderArcade(); }).catch(()=>{});
    }
  }

  /* 5. Study facts agree everywhere: the same study must have the same year, sample size and key figures
     in every card, study file, timeline, essay plan and game (wrong answer options are skipped). */
  console.log("Study facts agree everywhere");
  { const probs=await G2.p.evaluate(()=>{ const T=[], add=s=>{ if(typeof s==="string"&&s) T.push(s); else if(Array.isArray(s)) s.forEach(add); };
      DATA.forEach(d=>{ add(d.q); add(d.a); add(d.y); add(d.m); }); STUDIES.forEach(s=>add(s.who+": "+s.p+". "+s.d+" "+s.f));
      ESSAY_BANK.forEach(e=>Object.keys(e).forEach(k=>{ if(/^a\d/.test(k)) add(e[k]); })); TIMELINES.forEach(t=>t.items.forEach(([n,y])=>add(n+" ("+y+")")));
      HILO.forEach(h=>add(h[0]+": "+h[1]+"%")); SEQUENCES.forEach(s=>add(s.steps)); PARAGRAPHS.forEach(s=>add(s.steps)); BEST_EVAL.forEach(b=>add(b.best)); FLAWS.forEach(f=>add(f[1]));
      const S=T.flatMap(t=>t.split(/(?<=[.;])\s+/)), out=[];
      /* a) one year per author, unless they really published more than one study used on the site */
      const MULTI={"Godden and Baddeley":[1975,1980],"Bowlby":[1944,1951,1969],"Bandura":[1961,1965],"Tulving":[1983,1994],"Ainsworth":[1967,1970],"Lewis":[1936,1954,1995],"Taylor":[2000,2011,2013],"Kuhn":[1962,2014],"Alison":[2002,2003],"Raine":[1994,1997,2000],"Baddeley":[1966,1997],"Baddeley and Hitch":[1974,1977],"Deffenbacher":[1983,2004],"Walster":[1966,1978],"Rusbult":[1980,1983],"McCutcheon":[2002,2006,2020],"Maltby":[2003,2005,2006],"Morgan":[2004,2017],"Sears":[1957,1986],"Milgram":[1963,2009],"Situation":[1970,1990]};
      const yr={}, re=/\b([A-Z][A-Za-z'’-]+(?:,? (?:and|&) [A-Z][A-Za-z'’-]+)?)(?: et al\.?)?\s*\((\d{4})\)/g;
      T.forEach(t=>{ let x; while((x=re.exec(t))){ const k=x[1].replace(/’/g,"'").replace("&","and"); (yr[k]=yr[k]||new Set()).add(+x[2]); } });
      for(const [k,ys] of Object.entries(yr)) if(ys.size>1 && [...ys].some(y=>!(MULTI[k]||[]).includes(y))) out.push(`${k} is dated ${[...ys].join(" and ")}`);
      /* b) key figures: [study, figure pattern, allowed values, sentences to skip] */
      const F=[[/Milgram/,/(\d+(?:\.\d+)?)%[^.;%]{0,30}\b450/,[65],/Holland|Burger|Sheridan|Hofling|game show|Spanish|variation|phone|office|plate|refused|rebel/i],
        [/Milgram/,/(\d+) (?:male )?(?:participants|men|volunteers)/,[40],/Burger|variation/i],
        [/Asch/,/(\d+) (?:male )?(?:participants|students|men)/,[123,50],0],[/Asch/,/(\d+(?:\.\d+)?)%[^.;%]{0,20}critical trials/,[36.8,37,33,32],0],
        [/Godden/,/(\d+) (?:deep-sea |scuba )?divers/,[18],0],[/Godden and Baddeley \(1975\)/,/(\d+)%/,[40],0],
        [/Peterson/,/(\d+) (?:students|participants)/,[24],0],[/Hofling/,/(\d+) (?:of \d+ )?nurses/,[22,21],0],[/Rank and Jacobson/,/(\d+) (?:of \d+ )?nurses/,[18,16,2],0],
        [/Bowlby \(1944\)|44 thieves|44 juvenile/,/(\d+) (?:juvenile )?(?:thieves|teenagers)/,[44],0],[/Bandura et al\.? \(1961\)/,/(\d+) children/,[72],0],
        [/IJzendoorn/i,/(\d+) (?:countries|studies)/,[8,32],0],[/Burger/,/(\d+)%/,[70],0],[/Holland/,/(\d+)% of (?:internals|externals)/,[37,23],0],
        [/Moscovici/,/(\d+(?:\.\d+)?)%/,[8.42,1.25,8,1],0],[/Jacobs/,/(\d+(?:\.\d+)?) (?:items|digits|letters)/,[9.3,7.3,9,7],0],[/Hodges and Tizard/,/(\d+) children/,[65],0],
        [/Zeanah/,/(\d+)%/,[74,19,44],0],[/Gottesman/,/(\d+)%/,[48,17,46,9,1],0],[/Christiansen/,/(\d+)%/,[35,13,21,8],0],[/Leucht/,/(\d+)%/,[64,27],0],[/Brunner/,/(\d+) (?:men|males)/,[28],0],
        [/Hazan and Shaver/,/(\d+)%/,[56,25,19],0],[/Loftus and Palmer/,/(\d+)%/,[32,14,12],0],[/Bahrick/,/(\d+)%/,[90,70,60,30],0],[/Nestadt/,/(\d+)%/,[68,31],0],[/Arnett/,/(\d+)%/,[96,95,68],0]];
      for(const [st,num,ok,skip] of F) S.filter(s=>st.test(s)&&!(skip&&skip.test(s))).forEach(s=>{ const g=new RegExp(num.source,"g"); let x; while((x=g.exec(s))) if(!ok.includes(+x[1])) out.push(`${st.source}: ${x[0]} in "${s.slice(0,90)}"`); });
      return [...new Set(out)]; });
    probs.forEach(p=>fail("study facts",p)); }

  /* 6. Accessibility: the standard axe checker (WCAG 2.1 AA: colour contrast, labels, keyboard and ARIA)
     on every tab, in light and dark themes. */
  console.log("Accessibility (axe)");
  { let AXE=null; try{ AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8"); }catch(e){ console.log("  (skipped: run npm install axe-core to include this check)"); }
    if(AXE){ await G2.p.addScriptTag({content:AXE});
      const views=[["flashcards",()=>goTab("cards")],["quiz",()=>goTab("quiz")],["arcade",()=>{ goTab("arcade"); arc.phase="menu"; renderArcade(); }],["arcade game",()=>{ goTab("arcade"); startArc("blitz"); renderArcade(); }],
        ["Label the Diagram",()=>{ goTab("arcade"); startLabel(); }],["browse",()=>{ goTab("browse"); brMode="q"; renderBrowse(); }],["glossary",()=>{ goTab("browse"); brMode="g"; renderBrowse(); }],["my cards",()=>{ goTab("browse"); brMode="m"; renderBrowse(); }],
        ["writing",()=>goTab("writing")],["progress",()=>goTab("progress")],["squeaks",()=>goTab("squeaks")],["planner",()=>goTab("planner")],["weak spots",()=>goTab("weak")],["badges",()=>goTab("badges")]];
      for(const theme of ["light","dark"]) for(const [name,fn] of views){
        const v=await G2.p.evaluate(async([theme,fn])=>{ document.documentElement.dataset.theme=theme; (0,eval)("("+fn+")")(); await new Promise(r=>setTimeout(r,400)); document.querySelectorAll(".toast,.floater,.overlay").forEach(e=>e.remove());
          const r=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]},resultTypes:["violations"]});
          return r.violations.map(x=>`${x.id}: ${x.nodes.slice(0,3).map(n=>n.target.join(" ")).join(", ")}`); },[theme,fn.toString()]);
        v.forEach(x=>fail(`accessibility, ${name} (${theme})`,x)); }
      await G2.p.evaluate(()=>{ document.documentElement.dataset.theme=""; arc.phase="menu"; }); } }
  await G2.ctx.close();

  console.log("Teacher page");
  { const ctx=await browser.newContext(), p=await ctx.newPage(), errs=[]; p.on("pageerror",e=>{ if(!ignore(e.message)) errs.push(e.message); }); await p.goto("file://"+path.join(ROOT,"teacher.html")); await p.waitForTimeout(800); if(errs.length) fail("teacher.html",errs.join(" | ")); await ctx.close(); }

  await browser.close();
  if(fails.length){ console.log(`\n${fails.length} problem${fails.length===1?"":"s"} found.`); process.exit(1); }
  console.log("\nAll checks passed ✓");
})().catch(e=>{ console.error(e); process.exit(1); });
