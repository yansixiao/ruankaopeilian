"use strict";
const $=s=>document.querySelector(s), app=$("#app");
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const addDays=(ds,n)=>{const d=new Date(ds+"T00:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const REVIEW_CAP=20;
let BLOCKS=[],UNITS=[];
let S=JSON.parse(localStorage.getItem("rkpl_state_v1")||"null")||{
  learned:{},blockLog:[],questions:[],prog:{},attempts:[],notes:[],qas:[],reviews:[],
  ai:{base:"https://api.openai.com/v1",key:"",model:""},daily:{date:"",blocks:0,questions:0,reviews:0}};
function save(){localStorage.setItem("rkpl_state_v1",JSON.stringify(S))}
function daily(){if(S.daily.date!==today()){S.daily={date:today(),blocks:0,questions:0,reviews:0};save()}return S.daily}
let tab="home",curBlock=null,curQ=null,curQRole=null,answered=null;

async function init(){
  try{const r=await fetch("data/blocks.json");const d=await r.json();BLOCKS=d.blocks;UNITS=d.units;}
  catch(e){app.innerHTML='<div class="card">陪练块数据加载失败。若是直接双击打开 index.html，浏览器可能拦截本地 JSON 读取；请用任意静态服务器打开（如 <code>python3 -m http.server</code>）或部署到 GitHub Pages。</div>';return}
  if(!S.questions.length){try{const r=await fetch("data/questions.json");if(r.ok){const q=await r.json();if(Array.isArray(q)&&q.length){S.questions=q;save()}}}catch(e){}}
  document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll("#tabs button").forEach(x=>x.classList.toggle("on",x===b));render()});
  render();
}
function chapterStats(){
  const m={};
  for(const a of S.attempts){(m[a.chapter]=m[a.chapter]||[]).push(a.correct?1:0)}
  return Object.entries(m).map(([ch,arr])=>{const r=arr.slice(-30);const rate=Math.round(r.reduce((x,y)=>x+y,0)/r.length*100);
    return{ch,sample:r.length,rate,gap:Math.max(0,90-rate)}}).sort((a,b)=>a.rate-b.rate);
}
function dueQueue(){
  const t=today();
  return S.questions.filter(q=>{const p=S.prog[q.id];return p&&!p.manualStop&&(p.role==="queue"||p.role==="confirm")&&p.due<=t})
    .sort((a,b)=>(S.prog[a.id].role==="queue"?0:1)-(S.prog[b.id].role==="queue"?0:1));
}
function nextBlock(){return BLOCKS.find(b=>!S.learned[b.id])||null}
function quotaHTML(){
  const d=daily();
  const floorOk=d.blocks>=1||d.questions>=10, stdOk=d.blocks>=1&&d.questions>=15;
  const bar=(label,ok,detail,pct)=>`<div><b>${label}</b> <span class="muted">${detail}</span>${ok?' <span class="tag green">已达标 ✓</span>':""}
    <div class="bar ${ok?"done":""}"><i style="width:${Math.min(100,pct)}%"></i></div></div>`;
  return `<div class="card"><h2>今日份额</h2>
    ${bar("保底档",floorOk,`块 ${d.blocks}/1 · 题 ${d.questions}/10（二选一）`,Math.max(d.blocks*100,d.questions*10))}
    ${bar("标准档",stdOk,`块 ${d.blocks}/1 · 题 ${d.questions}/15`,(Math.min(1,d.blocks)+Math.min(1,d.questions/15))/2*100)}
    <p class="muted">今日复习已推 ${d.reviews}/${REVIEW_CAP}（封顶防堆积，溢出顺延不记债）</p></div>`;
}
function render(){({home:vHome,path:vPath,exam:vExam,mistakes:vMistakes,notes:vNotes,qa:vQA,review:vReview,settings:vSettings}[tab]||vHome)()}

function vHome(){
  const nb=nextBlock(),dq=dueQueue(),learnedN=Object.keys(S.learned).length;
  const last=S.reviews[S.reviews.length-1];
  app.innerHTML=quotaHTML()+`<div class="card"><h2>继续陪练</h2>
    <p>已学陪练块 ${learnedN}/${BLOCKS.length} · 题库 ${S.questions.length} 题 · 今日到期复习 ${dq.length} 道</p>
    ${nb?`<p>下一步：<b>${esc(nb.unit)} · ${esc(nb.title)}</b></p><button class="btn" onclick="openBlock('${nb.id}')">开始这一块</button>`
        :`<p>陪练块全部学完，去刷题和复盘吧。</p>`}
    <button class="btn ghost" onclick="go('exam')">去刷题</button></div>
    ${last?`<div class="card"><h2>最近复盘计划（${esc(last.date)}）</h2><pre>${esc(last.plan||last.summary||"")}</pre></div>`:""}
    <div class="card"><h2>章节准确率（最近30次，目标90%）</h2>${chapterStats().map(c=>
      `<p>${esc(c.ch)}：<b>${c.rate}%</b> <span class="muted">样本${c.sample}，距90%还差${c.gap}个百分点</span></p>`).join("")||'<p class="muted">还没有刷题记录，导入题库后开始。</p>'}</div>`;
}
function go(t){tab=t;document.querySelectorAll("#tabs button").forEach(x=>x.classList.toggle("on",x.dataset.tab===t));render()}
function vPath(){
  app.innerHTML=UNITS.map(u=>`<div class="card"><h2>${esc(u.stage)} · ${esc(u.name)}</h2>`+
    u.blockIds.map(id=>{const b=BLOCKS.find(x=>x.id===id);return `<div class="blockitem" onclick="openBlock('${id}')">
      <span>${esc(b.title)}</span><span class="tag ${S.learned[id]?"green":""}">${S.learned[id]?"已学":"未学"}</span></div>`}).join("")+"</div>").join("");
}
function openBlock(id){curBlock=BLOCKS.find(b=>b.id===id);answered=null;tab="path";renderBlock()}
function renderBlock(){
  const b=curBlock,q=b.quiz;
  app.innerHTML=`<div class="card"><span class="tag">${esc(b.stage)}</span><span class="tag">${esc(b.unit)}</span>
    <h2>${esc(b.title)}</h2><p><b>一句话：</b>${esc(b.oneLiner)}</p>
    <h3>因果链</h3><p>${esc(b.chain)}</p>
    <h3>输入</h3><p>${esc(b.inputs)}</p><h3>工具与技术</h3><p>${esc(b.tools)}</p>
    <h3>输出</h3><p>${esc(b.outputs)}</p><h3>易混对</h3><p>${esc(b.confusable)}</p>
    <p><b>记忆钩子：</b>${esc(b.hook)}</p>
    <h3>判断题</h3><p>${esc(q.question)}</p>
    ${q.options.map((o,i)=>`<button class="opt ${answered!==null?(i===q.answer?"right":i===answered?"wrong":""):""}" onclick="answerBlock(${i})">${"ABCD"[i]}. ${esc(o)}</button>`).join("")}
    ${answered!==null?`<p>${answered===q.answer?'<span class="tag green">答对</span>':'<span class="tag red">答错</span>'} ${esc(q.explanation)}</p>
      <div class="row"><button class="btn" onclick="finishBlock()">学完这一块</button>
      <button class="btn ghost" onclick="askAbout('${esc(b.title)}','${esc(q.question)}')">问 AI 为什么</button></div>`:""}
    </div>`;
}
function answerBlock(i){if(answered!==null)return;answered=i;const ok=i===curBlock.quiz.answer;
  S.blockLog.push({date:today(),blockId:curBlock.id,title:curBlock.title,correct:ok});save();renderBlock()}
function finishBlock(){if(!S.learned[curBlock.id]){S.learned[curBlock.id]=today();daily().blocks++}save();go("home")}

function pickQuestion(){
  const d=daily(),dq=dueQueue();
  if(dq.length&&d.reviews<REVIEW_CAP){curQ=dq[0];curQRole=S.prog[curQ.id].role;return}
  const fresh=S.questions.filter(q=>!S.prog[q.id]);
  const weak=chapterStats().filter(c=>c.rate<90).map(c=>c.ch);
  fresh.sort((a,b)=>(weak.includes(b.chapter)?1:0)-(weak.includes(a.chapter)?1:0));
  curQ=fresh[0]||null;curQRole=curQ?"new":null;
}
function vExam(){
  if(!S.questions.length){app.innerHTML=`<div class="card"><h2>还没有题库</h2>
    <p>本项目不附带真题库（版权原因）。请在设置页导入你自己的题库 JSON，或把题库放为仓库的 <code>data/questions.json</code> 后刷新。</p>
    <button class="btn" onclick="go('settings')">去导入</button></div>`;return}
  if(!curQ||answered!==null&&curQ._done)pickQuestion();
  if(!curQ){app.innerHTML=`<div class="card"><h2>暂时没有可推的题</h2><p class="muted">到期复习已达今日封顶或题库已刷完，明天再来。</p></div>`;return}
  const q=curQ,p=S.prog[q.id]||{};
  app.innerHTML=`<div class="card"><span class="tag">${esc(q.chapter)}</span><span class="tag">${esc(q.process||"")}</span>
    <span class="tag ${curQRole==="queue"?"red":""}">${curQRole==="queue"?"错题复习":curQRole==="confirm"?`确认推送 · 连对${p.streak||0}/3`:"新题"}</span>
    <h2 style="font-size:16px;line-height:1.6">${esc(q.question)}</h2>
    ${q.options.map((o,i)=>`<button class="opt ${answered!==null?(i===q.answer?"right":i===answered?"wrong":""):""}" onclick="answerExam(${i})">${"ABCDEFGH"[i]}. ${esc(o)}</button>`).join("")}
    ${answered!==null?`<p>${answered===q.answer?'<span class="tag green">答对</span>':'<span class="tag red">答错</span>'} ${esc(q.explanation||"")}</p>
      <div class="row"><button class="btn" onclick="nextQ()">下一题</button>
      <button class="btn ghost" onclick="askAbout('${esc(q.chapter+"·"+(q.process||""))}','${esc(q.question)}')">问 AI 为什么</button>
      <button class="btn ghost" onclick="stopPush('${q.id}')">不再推送这道</button></div>`:""}
    </div>`;
}
function answerExam(i){
  if(answered!==null)return;answered=i;const q=curQ,ok=i===q.answer,t=today(),d=daily();
  const p=S.prog[q.id]||{streak:0,role:"new",due:t,lastDay:""};
  if(curQRole==="queue"||curQRole==="confirm")d.reviews++;
  d.questions++;
  S.attempts.push({date:t,qid:q.id,chapter:q.chapter,process:q.process||"",correct:ok});
  if(p.manualStop){/*只记录不推送*/}
  else if(ok){
    if(p.lastDay!==t)p.streak=(p.streak||0)+1;
    p.lastDay=t;
    if(p.streak>=3){p.role="retired"}
    else{p.role="confirm";p.due=addDays(t,p.streak===1?2:7)}
  }else{
    p.streak=0;p.lastDay=t;p.role="queue";p.due=addDays(t,2);p.everWrong=true;
  }
  S.prog[q.id]=p;q._done=true;save();vExam();
}
function nextQ(){answered=null;curQ=null;pickQuestion();vExam()}
function stopPush(id){const p=S.prog[id]||{streak:0};p.manualStop=true;S.prog[id]=p;save();answered=null;curQ=null;pickQuestion();render()}
function resumePush(id){const p=S.prog[id];if(p){p.manualStop=false;if(p.role==="retired"||!p.role){p.role="confirm";p.streak=0;p.due=today()}}save();render()}

function vMistakes(){
  const rows=S.questions.filter(q=>S.prog[q.id]&&(S.prog[q.id].everWrong||S.prog[q.id].manualStop));
  app.innerHTML=`<div class="card"><h2>错题本（${rows.length}）</h2>
  <p class="muted">答错进复习队列（2天首复）；答对进确认推送，连对满3次退役；手动停推单独标记。</p>`+
  (rows.map(q=>{const p=S.prog[q.id];return `<div style="border-bottom:1px solid #eef;padding:10px 0">
    <span class="tag">${esc(q.chapter)}</span><span class="tag">${esc(q.process||"")}</span>
    ${p.manualStop?'<span class="tag">手动停推</span>':p.role==="retired"?'<span class="tag green">已退役</span>':p.role==="queue"?'<span class="tag red">待复习 '+esc(p.due)+'</span>':'<span class="tag">确认中 连对'+(p.streak||0)+'/3</span>'}
    <p>${esc(q.question)}</p><p class="muted">正确答案：${"ABCDEFGH"[q.answer]}. ${esc(q.options[q.answer])} ${esc(q.explanation||"")}</p>
    <div class="row">${p.manualStop?`<button class="btn small ghost" onclick="resumePush('${q.id}')">恢复推送</button>`
      :`<button class="btn small ghost" onclick="stopPush('${q.id}')">不再推送</button>`}</div></div>`}).join("")
   ||'<p class="muted">暂无错题。</p>')+"</div>";
}
function vNotes(){
  app.innerHTML=`<div class="card"><h2>记一笔</h2>
    <label>标签（章/过程）</label><input type="text" id="noteTag" placeholder="如：成本管理·制定预算">
    <label>内容</label><textarea id="noteBody" placeholder="用自己的话记断裂点、易混对、钩子……"></textarea>
    <button class="btn" onclick="addNote()">保存手记</button></div>
    <div class="card"><h2>笔记（${S.notes.length}）</h2>`+
    (S.notes.slice().reverse().map((n,i)=>`<div style="border-bottom:1px solid #eef;padding:9px 0">
      <span class="tag">${esc(n.tag||"自由记")}</span><span class="muted">${esc(n.date)}</span>
      <p>${esc(n.body)}</p><button class="btn small ghost" onclick="delNote(${S.notes.length-1-i})">删除</button></div>`).join("")
     ||'<p class="muted">暂无手记。</p>')+"</div>";
}
function addNote(){const body=$("#noteBody").value.trim();if(!body)return;
  S.notes.push({date:today(),tag:$("#noteTag").value.trim(),body});save();vNotes()}
function delNote(i){if(confirm("删除这条手记？")){S.notes.splice(i,1);save();vNotes()}}

async function aiChat(system,user){
  const {base,key,model}=S.ai;
  if(!key||!model)throw new Error("尚未配置 AI 接口：去设置页填 API Key 和模型名（只存本地浏览器）。");
  const r=await fetch(base.replace(/\/$/,"")+"/chat/completions",{method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},
    body:JSON.stringify({model,messages:[{role:"system",content:system},{role:"user",content:user}]})});
  if(!r.ok)throw new Error("AI 接口返回 "+r.status+"："+(await r.text()).slice(0,200));
  const d=await r.json();return d.choices[0].message.content;
}
const COACH="你是软考高项陪练教练。讲解先讲因果链（为什么存在、为什么这样分类、输入输出为什么这样分），再对易混概念对，最后给记忆钩子和一道变体自检。用学员熟悉的项目场景类比。不要编造学员的项目背景，不要只教选择题技巧。";
function askAbout(topic,question){
  go("qa");$("#qaTopic").value=topic;$("#qaQ").value="关于这道题我不理解："+question+"。请讲清因果链和易混边界。";
}
function vQA(){
  app.innerHTML=`<div class="card"><h2>提问（走你配置的 AI）</h2>
    <label>主题（章/过程）</label><input type="text" id="qaTopic">
    <label>问题</label><textarea id="qaQ" placeholder="哪里断了就问哪里……"></textarea>
    <button class="btn" id="qaBtn" onclick="doAsk()">问 AI</button>
    <p class="muted">${S.ai.key?"已配置 AI 接口。":"尚未配置 AI 接口，去设置页填自己的 API Key。"}</p></div>
    <div class="card"><h2>提问表（${S.qas.length}）</h2>`+
    (S.qas.slice().reverse().map(x=>`<div style="border-bottom:1px solid #eef;padding:9px 0">
      <span class="tag">${esc(x.topic||"自由问")}</span><span class="muted">${esc(x.date)}</span>
      <p><b>问：</b>${esc(x.q)}</p><pre>${esc(x.a)}</pre></div>`).join("")||'<p class="muted">暂无提问。</p>')+"</div>";
}
async function doAsk(){
  const q=$("#qaQ").value.trim(),topic=$("#qaTopic").value.trim();if(!q)return;
  const btn=$("#qaBtn");btn.disabled=true;btn.textContent="AI 思考中…";
  try{const a=await aiChat(COACH,q);S.qas.push({date:today(),topic,q,a});save();vQA()}
  catch(e){alert(e.message);btn.disabled=false;btn.textContent="问 AI"}
}
function todaySummary(){
  const t=today();
  const bl=S.blockLog.filter(x=>x.date===t),at=S.attempts.filter(x=>x.date===t);
  const wrong=at.filter(x=>!x.correct),qa=S.qas.filter(x=>x.date===t),nt=S.notes.filter(x=>x.date===t);
  const byCh={};wrong.forEach(x=>byCh[x.chapter+"·"+x.process]=(byCh[x.chapter+"·"+x.process]||0)+1);
  return {t,bl,at,wrong,qa,nt,byCh,
    text:`日期 ${t}\n陪练块作答 ${bl.length}（对 ${bl.filter(x=>x.correct).length}）：${bl.map(x=>x.title+(x.correct?"✓":"✗")).join("、")||"无"}\n`+
    `真题作答 ${at.length}（对 ${at.length-wrong.length}），错题分布：${Object.entries(byCh).map(([k,v])=>k+"×"+v).join("、")||"无"}\n`+
    `今日提问 ${qa.length}：${qa.map(x=>x.topic).join("、")||"无"}\n今日手记 ${nt.length}：${nt.map(x=>x.tag).join("、")||"无"}\n`+
    `章节准确率(最近30次/目标90%)：${chapterStats().map(c=>c.ch+" "+c.rate+"%").join("、")||"暂无"}\n今日到期复习 ${dueQueue().length} 道`};
}
function vReview(){
  const s=todaySummary();
  app.innerHTML=`<div class="card"><h2>今日复盘</h2><pre>${esc(s.text)}</pre>
    <div class="row"><button class="btn" id="rvBtn" onclick="doReview()">用 AI 生成结论 + 明日计划</button>
    <button class="btn ghost" onclick="navigator.clipboard&&navigator.clipboard.writeText(todaySummary().text);alert('已复制，可粘贴给任意 AI 复盘')">复制今日数据</button></div>
    <p class="muted">计划只决定现有配额内部构成（薄弱优先），不加量；保底/标准档与复习封顶20不变。</p></div>
    <div class="card"><h2>复盘存档（${S.reviews.length}）</h2>`+
    (S.reviews.slice().reverse().map(r=>`<div style="border-bottom:1px solid #eef;padding:9px 0">
      <b>${esc(r.date)}</b><pre>${esc(r.summary||"")}</pre><pre>${esc(r.plan||"")}</pre></div>`).join("")
     ||'<p class="muted">暂无存档。</p>')+"</div>";
}
async function doReview(){
  const btn=$("#rvBtn");btn.disabled=true;btn.textContent="AI 复盘中…";
  try{
    const out=await aiChat(COACH+" 你负责每日复盘：先给三五行当日结论（学了什么、错在哪、提问/笔记暴露什么），再给明日薄弱点计划（主攻哪几个过程、配额内部怎么分、优先复测什么）。计划不加量，只调构成。不要拿正确率给学员定性。",
      "这是我今天的学习数据：\n"+todaySummary().text+"\n请输出：【当日结论】…【明日计划】…");
    const parts=out.split("【明日计划】");
    S.reviews.push({date:today(),summary:(parts[0]||out).trim(),plan:parts[1]?("【明日计划】"+parts[1]).trim():""});
    save();vReview();
  }catch(e){alert(e.message);btn.disabled=false;btn.textContent="用 AI 生成结论 + 明日计划"}
}
function vSettings(){
  app.innerHTML=`<div class="card"><h2>AI 接口（OpenAI 兼容）</h2>
    <label>接口地址 Base URL</label><input type="text" id="aiBase" value="${esc(S.ai.base)}" placeholder="https://api.openai.com/v1">
    <label>API Key（只存本地浏览器，不上传）</label><input type="password" id="aiKey" value="${esc(S.ai.key)}">
    <label>模型名</label><input type="text" id="aiModel" value="${esc(S.ai.model)}" placeholder="如 gpt-4o-mini / deepseek-chat / qwen-plus">
    <button class="btn" onclick="saveAI()">保存 AI 设置</button>
    <p class="muted">兼容 OpenAI Chat Completions 格式的服务均可（OpenAI、DeepSeek、通义、硅基流动、本地 Ollama 网关等），填对应 Base URL 与模型名即可。</p></div>
  <div class="card"><h2>导入题库</h2>
    <p class="muted">JSON 数组，每题：id / chapter / process / question / options[] / answer（正确选项下标，从0数）/ explanation。当前题库 ${S.questions.length} 题。导入会合并去重（按 id）。</p>
    <input type="file" id="qFile" accept=".json,application/json">
    <div class="row"><button class="btn" onclick="importQ()">导入</button>
    <a class="btn ghost" href="data/questions.example.json" download style="text-decoration:none">下载示例题库</a></div></div>
  <div class="card"><h2>数据</h2>
    <div class="row"><button class="btn ghost" onclick="exportState()">导出学习数据 JSON</button>
    <button class="btn ghost" onclick="if(confirm('清空全部本地学习数据？')){localStorage.removeItem('rkpl_state_v1');location.reload()}">清空数据</button></div></div>`;
}
function saveAI(){S.ai={base:$("#aiBase").value.trim(),key:$("#aiKey").value.trim(),model:$("#aiModel").value.trim()};save();alert("已保存（只存本地浏览器）")}
async function importQ(){
  const f=$("#qFile").files[0];if(!f){alert("先选 JSON 文件");return}
  try{
    const arr=JSON.parse(await f.text());
    if(!Array.isArray(arr))throw new Error("顶层必须是数组");
    const ids=new Set(S.questions.map(q=>q.id));let added=0,skipped=0;
    for(const q of arr){
      if(!q.id||!q.question||!Array.isArray(q.options)||typeof q.answer!=="number"){skipped++;continue}
      if(ids.has(q.id)){skipped++;continue}
      S.questions.push({id:String(q.id),chapter:q.chapter||"未分类",process:q.process||"",question:q.question,options:q.options,answer:q.answer,explanation:q.explanation||""});
      ids.add(String(q.id));added++;
    }
    save();alert(`导入完成：新增 ${added} 题，跳过 ${skipped} 题（重复或格式不全）。题库共 ${S.questions.length} 题。`);vSettings();
  }catch(e){alert("导入失败："+e.message)}
}
function exportState(){
  const blob=new Blob([JSON.stringify(S,null,1)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="ruankaopeilian-data.json";a.click();
}
init();
