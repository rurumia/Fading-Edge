import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const browserPath=[
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
].find(existsSync);
if(!browserPath)throw new Error("Chrome or Edge is required.");

const port=9241;
const profileDir=await mkdtemp(join(tmpdir(),"inkbound-frenzy-"));
const browser=spawn(browserPath,[
  "--headless=new","--disable-gpu","--no-sandbox","--disable-dev-shm-usage",
  "--hide-scrollbars","--no-first-run",`--remote-debugging-port=${port}`,
  `--user-data-dir=${profileDir}`,pathToFileURL(resolve("Fading Edge.html")).href
],{stdio:"ignore"});
const delay=ms=>new Promise(resolveDelay=>setTimeout(resolveDelay,ms));

async function target(){
  for(let attempt=0;attempt<150;attempt++){
    try{
      const targets=await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page=targets.find(candidate=>candidate.type==="page");
      if(page)return page;
    }catch{}
    await delay(100);
  }
  throw new Error("Browser debugging endpoint did not become ready.");
}

class Client{
  constructor(url){this.socket=new WebSocket(url);this.id=1;this.pending=new Map();this.events=[]}
  async open(){
    await new Promise((resolveOpen,reject)=>{
      this.socket.addEventListener("open",resolveOpen,{once:true});
      this.socket.addEventListener("error",reject,{once:true});
    });
    this.socket.addEventListener("message",event=>{
      const message=JSON.parse(event.data);
      if(!message.id){this.events.push(message);return}
      const pending=this.pending.get(message.id);
      if(!pending)return;
      this.pending.delete(message.id);
      message.error?pending.reject(new Error(message.error.message)):pending.resolve(message.result);
    });
  }
  send(method,params={}){
    const id=this.id++;
    this.socket.send(JSON.stringify({id,method,params}));
    return new Promise((resolveSend,reject)=>this.pending.set(id,{resolve:resolveSend,reject}));
  }
  async evaluate(expression){
    const result=await this.send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  }
}

try{
  const page=await target();
  const client=new Client(page.webSocketDebuggerUrl);
  await client.open();
  await client.send("Runtime.enable");
  await delay(700);
  const result=await client.evaluate(`(async()=>{
    localStorage.clear();
    sleep=async()=>{};
    playUnitAnimation=()=>{};
    animateUnitCurveSegment=async(_unit,_points,_duration,onProgress)=>{onProgress(1)};
    const rows=[];
    for(const enemyRole of ["20735","sina","fine"]){
      for(const seed of [101]){
        chooseRole("alisa");enterRoom();chooseOpponent(enemyRole);
        const originalNow=Date.now;Date.now=()=>seed;
        battleSettings.frenzy=1;battleSettings.settlement=70;
        startBattle();Date.now=originalNow;
        endTurn();
        let lastGlobal=-1,stalledTicks=0;
        for(let tick=0;tick<1000&&!B.ended;tick++){
          await new Promise(resolvePoll=>setTimeout(resolvePoll,5));
          if(B.global===lastGlobal)stalledTicks++;else stalledTicks=0;
          lastGlobal=B.global;
          if(stalledTicks>200)break;
        }
        rows.push({enemyRole,seed,global:B.global,current:B.current,busy:B.busy,ended:B.ended,
          phase:document.getElementById("phaseText").textContent,
          hand:B.player.hand.map(card=>card.name),
          logs:[...document.querySelectorAll("#log div")].slice(-8).map(node=>node.textContent)});
      }
    }
    return rows;
  })()`);
  const exceptions=client.events.filter(event=>event.method==="Runtime.exceptionThrown")
    .map(event=>event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);
  console.log(JSON.stringify({result,exceptions},null,2));
  client.socket.close();
}finally{
  browser.kill();
  await delay(200);
  await rm(profileDir,{recursive:true,force:true}).catch(()=>{});
}
