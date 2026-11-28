  // mac_port/mac_sources.js
  var HOST_PLAY = `'use strict';
// Starts the built-in host through the party function 0x1621ab0 on a natural frame and traces the server spawn.
const b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);
globalThis.wzmWatchFiles=(ev,ms,max,t0)=>{try{
  const seen=new Set(),hs=[];let n=0;
  const want=p=>{const q=p.toLowerCase();return q.endsWith('.ff')||q.endsWith('.fp')||q.endsWith('.pak')||q.endsWith('.bik')||q.endsWith('.xpak')||q.indexOf('zone/')>=0||q.indexOf('video/')>=0;};
  for(const [name,ai] of [['open',0],['open64',0],['__open_2',0],['openat',1],['openat64',1],['__openat_2',1]]){
    const f=Module.findGlobalExportByName(name);if(!f)continue;
    hs.push(Interceptor.attach(f,{onEnter(a){
      if(n>=max)return;
      let p='';try{p=a[ai].readCString(220)||'';}catch(_){return;}
      if(!want(p)||seen.has(p))return;
      seen.add(p);n++;send({s:ev,n,ms:Date.now()-t0,fn:name,path:p.slice(-120)});
    }}));
  }
  setTimeout(()=>{for(const h of hs)try{h.detach();}catch(_){}send({s:ev+'sDone',n,hooks:hs.length});},ms);
}catch(e){send({s:ev+'sFailed',e:''+e});}};
globalThis.wzmCensus=tag=>{try{
  const cap=at(0x54cafa8).readPointer().readS32(),arr=at(0x54cafb0).readPointer(),rows=[];let used=0,bots=0;
  for(let i=0;i<Math.min(cap,200);i++){
    const c=arr.add(i*8).readPointer();if(c.isNull())continue;
    const st=c.add(8).readU8();if(!st)continue;
    used++;const fl=c.add(0xb668).readU32();if(fl===2)bots++;
    let tm=-1;try{tm=at(0x54bfb78).readPointer().readPointer().add(i*0x31270).add(0x7f20).readU8();}catch(_){}
    rows.push(i+':'+st+':'+fl+':'+tm);
  }
  const rs=rows.join(',');
  send({s:'slotCensus',tag,cap,used,bots,part:0,rows:rs.slice(0,700)});
  for(let i=700;i<rs.length&&i<4200;i+=700)send({s:'slotCensus',tag,part:i/700,rows:rs.slice(i,i+700)});
  const z=[];
  try{let p=at(0xc0e4d78).readPointer();for(let i=0;i<80&&!p.isNull();i++){z.push(p.add(0x20).readU8()+':'+p.add(0x2a).readCString());p=p.add(0x10).readPointer();}}catch(_){}
  const zs=z.join(',');
  for(let i=0;i<zs.length&&i<7000;i+=700)send({s:'zoneList',tag,n:z.length,part:i/700,text:zs.slice(i,i+700)});
}catch(e){send({s:'slotCensusFailed',tag,e:''+e});}};
globalThis.wzmFdPoll=(ms,tag)=>{try{
  const rl=new NativeFunction(Module.getGlobalExportByName('readlink'),'long',['pointer','pointer','long']);
  const buf=Memory.alloc(512),fdPath=[];
  for(let i=0;i<2048;i++)fdPath.push(Memory.allocUtf8String('/proc/self/fd/'+i));
  const EXT=['.ff','.fp','.pak','.xpak','.bik'];
  const seen=new Set(),t0=Date.now();
  const iv=setInterval(()=>{try{
    for(let i=0;i<2048;i++){
      const n=Number(rl(fdPath[i],buf,511));if(n<=0)continue;
      const t=buf.readUtf8String(n),q=t.toLowerCase();
      if(!EXT.some(x=>q.endsWith(x)))continue;
      const f=t.split('/').pop();if(seen.has(f))continue;
      seen.add(f);send({s:'zoneFd',tag,n:seen.size,ms:Date.now()-t0,path:t.slice(-110)});
    }
  }catch(_){}
  if(Date.now()-t0>ms){clearInterval(iv);send({s:'zoneFdDone',tag,n:seen.size});}
  },2500);
}catch(e){send({s:'zoneFdFailed',tag,e:''+e});}};
globalThis.wzmGrpInstall=()=>{try{
  if(globalThis.__wzmGrpHooked)return;globalThis.__wzmGrpHooked=1;
  Interceptor.attach(at(0x337c1c0),{onEnter(){
    const t=globalThis.__wzmGrpDue;if(t===undefined||t===null)return;
    globalThis.__wzmGrpDue=null;
    try{globalThis.wzmGrpStep(t);}catch(e){send({s:'grpWatch',tag:t,err:String(e)});}
  }});
}catch(e){send({s:'grpWatchFailed',tag:'install',e:''+e});}};
globalThis.wzmGrpStep=tag=>{try{
  const findAsset=new NativeFunction(at(0x19a9930),'pointer',['int','uint64','int']);
  const M=uint64('0x7fffffffffffffff'),hx=u=>u.and(M).toString(16);
  const fields=o=>{if(o.isNull())return null;const n=o.add(0x18).readU32();return n>4096?null:{keys:o.readPointer(),vals:o.add(0x10).readPointer(),n};};
  const get=(o,k)=>{const f=fields(o);if(!f)return null;for(let i=0;i<f.n;i++)if(hx(f.keys.add(i*8).readU64())===k)return f.vals.add(i*16);return null;};
  const items=v=>{if(!v||v.readU8()!==8)return null;const a=v.add(8).readPointer();if(a.isNull())return[];const n=Math.min(a.add(0x10).readU32(),64),e=a.readPointer(),out=[];for(let i=0;i<n;i++)out.push(e.add(i*16));return out;};
  const text=v=>{const t=v.readU8(),p=v.add(8);if(t===4||t===15)return 'h'+hx(p.readU64());if(t===5){try{return p.readPointer().readPointer().readUtf8String(48);}catch(_){return 's?';}}if(t===8){const l=items(v);return 'a'+(l?l.length:'?');}return 't'+t;};
  const K_LIST='4f9f847d7fadf13b',K_GROUP='4f705c931a87ad66',K_TYPE='2014c7708bfb001';
  const gt=at(0x6ba3db0).readPointer();
  if(gt.isNull()){send({s:'grpWatch',tag,note:'no gametype'});return;}
  const bundle=gt.add(0x20).readPointer();
  if(bundle.isNull()){send({s:'grpWatch',tag,note:'no bundle'});return;}
  const l=items(get(bundle.add(0x10),K_LIST));
  const out={s:'grpWatch',tag,n:l?l.length:-1,groups:[]};
  let cont=null;
  if(l)for(const e of l){
    const et=e.readU8();if(et!==6&&et!==7)continue;
    const gv=get(e.add(8).readPointer(),K_GROUP);
    if(!gv||(gv.readU8()!==4&&gv.readU8()!==15))continue;
    const raw=gv.add(8).readU64(),a=findAsset(0x72,raw,0);
    let ty='-',cnt=-1,obj=null,cells=null;
    if(!a.isNull()){
      obj=a.add(0x10);
      const tv=get(obj,K_TYPE);ty=tv?text(tv):'-';
      const lv=get(obj,K_LIST),li=items(lv);cnt=li?li.length:-1;
      if(lv&&lv.readU8()===8)cells=lv.add(8).readPointer().toString();
    }
    out.groups.push(ty+'('+hx(raw).slice(-6)+')='+cnt);
    if(ty==='CONTAINER')cont={hash:hx(raw),obj:obj?obj.toString():null,cells,cnt};
  }
  out.g=cont;
  const sig=cont?cont.cells+'|'+cont.cnt:'none';
  if(globalThis.__wzmGrpPrev===sig){send({s:'grpWatch',tag,note:'unchanged',sig});return;}
  globalThis.__wzmGrpPrev=sig;send(out);
  if(!cont||!cont.obj||globalThis.__wzmGrpMapped)return;
  globalThis.__wzmGrpMapped=1;
  const NL=String.fromCharCode(10),addr=parseInt(cont.obj,16),ca=cont.cells?parseInt(cont.cells,16):0;
  for(const ln of File.readAllText('/proc/self/maps').split(NL)){
    const p=ln.split(' ').filter(x=>x.length);if(p.length<5)continue;
    const r=p[0].split('-');if(r.length!==2)continue;
    const s=parseInt(r[0],16),e2=parseInt(r[1],16),inObj=addr>=s&&addr<e2,inCells=ca>=s&&ca<e2;
    if(inObj||inCells)send({s:'grpMap',range:p[0],perm:p[1],file:(p[5]||'anon').slice(-90),inObj,inCells});
  }
}catch(e){send({s:'grpWatch',tag,err:''+e});}};
// Perf: native (CModule) versions of the hottest functional hooks. Same logic as the JS hooks
// they replace, without a JS round trip per call (the Lua asset lookup alone runs ~4k times/s).
const LC_CAP=16384;const FASTMEM=Memory.alloc(256+8*LC_CAP*2);
const FAST=new CModule(\`
#include <gum/guminterceptor.h>
#include <stdint.h>
extern volatile int32_t fast_flow;
extern uint64_t fast_cfg[8];
extern int32_t lc_n;
extern uint64_t lc_keys[];
extern uint64_t lc_vals[];
extern volatile uint64_t fast_hits[4];
typedef struct { uint64_t v; } D;
void lc_enter(GumInvocationContext *ic){ D *d=GUM_IC_GET_INVOCATION_DATA(ic,D);
  d->v=((uint32_t)(uintptr_t)gum_invocation_context_get_nth_argument(ic,0)==0x4b)?((uint64_t)gum_invocation_context_get_nth_argument(ic,1)&0x7fffffffffffffffULL):0; }
void lc_leave(GumInvocationContext *ic){ D *d=GUM_IC_GET_INVOCATION_DATA(ic,D);
  if(!d->v||gum_invocation_context_get_return_value(ic)!=NULL)return;
  int lo=0,hi=lc_n-1; while(lo<=hi){int m=(lo+hi)>>1; if(lc_keys[m]==d->v){gum_invocation_context_replace_return_value(ic,(gpointer)lc_vals[m]);fast_hits[0]++;return;} if(lc_keys[m]<d->v)lo=m+1; else hi=m-1;} }
void ne_enter(GumInvocationContext *ic){ D *d=GUM_IC_GET_INVOCATION_DATA(ic,D); d->v=0; if(!fast_flow)return;
  uint64_t ra=(uint64_t)gum_invocation_context_get_return_address(ic);
  if(ra==fast_cfg[0])d->v=fast_cfg[1]; else if(ra==fast_cfg[2])d->v=fast_cfg[3]; }
void ne_leave(GumInvocationContext *ic){ D *d=GUM_IC_GET_INVOCATION_DATA(ic,D);
  if(!fast_flow||!d->v||gum_invocation_context_get_return_value(ic)!=NULL)return;
  fast_hits[1]++; ic->cpu_context->pc=d->v; }
void g1_leave(GumInvocationContext *ic){ if(fast_flow&&(uint64_t)gum_invocation_context_get_return_address(ic)==fast_cfg[4]){gum_invocation_context_replace_return_value(ic,(gpointer)1);fast_hits[2]++;} }
void g2_leave(GumInvocationContext *ic){ if(fast_flow&&(uint64_t)gum_invocation_context_get_return_address(ic)==fast_cfg[5]){gum_invocation_context_replace_return_value(ic,(gpointer)0);fast_hits[3]++;} }
\`,{fast_flow:FASTMEM,fast_cfg:FASTMEM.add(8),fast_hits:FASTMEM.add(72),lc_n:FASTMEM.add(104),lc_keys:FASTMEM.add(112),lc_vals:FASTMEM.add(112+8*LC_CAP)});
const fastSetFlow=()=>FASTMEM.writeS32(1);
const mapDvar=at(0x54be5e8).readPointer().readPointer();
const gameMalloc=new NativeFunction(Module.getGlobalExportByName('malloc'),'pointer',['size_t']);
const setGametype=new NativeFunction(at(0x1e51c3c),'void',['uint64']);
// Diagnostic only; enabled via WZM_SKIP_STUB53=1 when launching the runner.
// This does NOT reimplement the original object's protected initialization.
const BYPASS_STUB53 = false;
const BYPASS_STUB60 = false;
const OBSERVE_PROTECTED_WRAPPERS = true;
// Opt-in VM53 bytecode cursor trace: samples the interpreter stream pointer
// (ctx+0x160, base 0x5d6ce6) on hot branch-handler hits plus a 5 ms timer.
// Read-only; distinguishes spin-loop vs forward progress.
const OBSERVE_VM53_CURSOR = true;
// Opt-in targeted steer (memory-only, requires the cursor trace): the VM
// spin loop's back-edge is branchE4 at bytecode 0x54dc testing u16 ctx+0.
// When that hot site is hit, write 0 to the predicate once so the branch
// falls through to the forward path (0x54e4). Single write, single site.
const STEER_VM53_ZERO_PRED = false;
// Same steer but pinned: write 0 on every hit of the hot gate, so every
// pass through wait-loop A falls through. Logging is rate-limited.
const STEER_VM53_PIN_PRED = true;
// Java-side finish/ANR witnesses live in finish_path_probe.js (frida-java
// bridge bundle, loaded by host_spawn.py under WZM_FINISH_TRACE=1) because
// Frida 17 does not expose Java as an implicit global here.
// Read-only network witness: DNS/connect/socket activity during the host
// path, any thread. Names the remote endpoints the session talks to.
const OBSERVE_NET_IO = false;
// Optionally fail telemetry DNS in memory (nothing sent to that host).
const BLOCK_TELEMETRY_DNS = false;
// Offline loopback channel (opt-in, memory-only): the Demonware channel-open
// routine 0x1b2fee8 only marks a channel CONNECTED ([chan,#0x28]=5) for
// loopback transports (flags bit 1, or the transport byte +0x3c0). Both call
// sites pass flags=0 and the online relay can never complete offline, so the
// client channel state stays low and CL_CheckForResend (0x15e1100) turns the
// stalled resend into a fatal Com_Error once the interval elapses
// (0x3ba2388 requires state in {3,4,5}; 0x3ba2790 requires ==5). Setting
// flags bit 1 takes the same fast path an online loopback session takes.
// No code or data of the game is patched; only the live argument register.
const FORCE_LOOPBACK_CHAN = true;
const ROUTE_LOCAL_HOST_PACKET = true;
// The connectionless command compare at 0x3cefcfc uses a protocol string.
// When that slot is empty it points x8 at the constant 0x452899, whose first
// byte is 0, so "getchallenge" can never match and the server answers
// EXE/ERR_UNREGISTERED_CONNECTION from 0x3ccf4a4. If the packet token read
// by 0x3b8d19c (return 0x3cefc4c) is a real command, use that token as x8.
// Register only. No game bytes are written.
const FORCE_OOB_CMD = true;
const SEND_GAMESTATE = true;
// The enter-world team gate reads the party member for this client. The member
// list is the pointer at party+0x20f8 (party object 0x613a4f0), stride 0x240.
// It counts only when byte +0x1f2 is 4, word +0x1e0 is nonzero, and the object
// pointer at +0x1f8 is set. Measured client+0x280 was 0, so that byte is not
// the spectator cause.
const JOIN_ALLIES = true;
const BOTS = true; // WZM_BOTS=1: connect steering below stops once the human client enters the world
// WZM_ENEMY_AI=N: the first N genuine marker-2 bots (in enter-world order) stay team 1,
// every later marker-2 bot is given team 2 like the local player. -1 keeps the old
// all-bots-enemies rule. The value is substituted by host_spawn.py.
const ENEMY_AI = -1;
let ENEMY_AI_RT = ENEMY_AI; // can be changed when a match is started from the menu (rpc go)
let mark2EnterSeq = 0;
let humanInWorld=false;const steerHooks=[];
const steerOn=()=>flowOverride&&!(BOTS&&humanInWorld);
const MATCH_PROBE = true;
const MATCH_LUA_OVERRIDE = null;
const MATCH_LUA_DELAY = 10000;
const MATCH_LUA_STEPS = [[17000, "-- Read-only check of the exact model named in the close traceback.\\nlocal d=DataSources and DataSources.alwaysLoaded and DataSources.alwaysLoaded.HUD and DataSources.alwaysLoaded.HUD.hitMarker\\nlocal o={}\\nfor _,name in ipairs({'scale','color','material'}) do\\n local s=d and d[name]\\n o[#o+1]=name..'.source='..type(s)\\n if s and s.GetValue then local ok,v=pcall(s.GetValue,s,0);o[#o+1]=name..'.value='..tostring(ok)..':'..tostring(v)..':'..type(v) end\\n if s and s.GetModel then local ok,v=pcall(s.GetModel,s,0);o[#o+1]=name..'.model='..tostring(ok)..':'..tostring(v)..':'..type(v) end\\nend\\nreturn table.concat(o,' | ')\\n"], [18000, "-- Equivalent binding for the exact HitMarker scale model implicated in close trace.\\nlocal cls=LUI and LUI.UIElement\\nlocal source=DataSources.alwaysLoaded.HUD.hitMarker.scale\\nlocal model=source:GetModel(0)\\nlocal model2=source:GetModel(0)\\nif type(cls)~='table' or type(cls.BindScaleToModel)~='function' then return 'scale binding class unavailable' end\\nif model~=model2 then return 'model handles not equality-stable; binding not changed' end\\nlocal original=cls.BindScaleToModel\\nlocal state={calls=0,updates=0}\\nrawset(_G,'_WZM_HITMARKER_BIND',state)\\nrawset(cls,'BindScaleToModel',function(self,m,...)\\n if m~=model then return original(self,m,...) end\\n state.calls=state.calls+1 state.el=self\\n local function update()\\n  local v=source:GetValue(0)\\n  if type(v)=='number' then self:SetScale(v,0);state.updates=state.updates+1 end\\n end\\n update()\\n return self:SubscribeToModel(m,update)\\nend)\\nreturn 'hitmarker equivalent scale binding installed; model equality stable'\\n"], [19000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"], [25000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"], [30000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"], [45000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"], [75000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"], [120000, "local function g(p) local t=DataSources for s in p:gmatch('[^.]+') do t=t and t[s] end\\n if type(t)=='table' and t.GetValue then local ok,v=pcall(t.GetValue,t,0) return tostring(v) end return 'nil' end\\nreturn 'team='..g('inGame.MP.match.team')..' spec='..g('inGame.MP.spectating.isSpectating')..' alliesAlive='..g('inGame.HUD.alliesAlive')..' axisAlive='..g('inGame.HUD.axisAlive')..' spawnCount='..g('inGame.player.spawnCount')..' activeTeams='..g('inGame.player.activeTeamCount')\\n"]]; // [[delayMs, luaSource], ...], run in order, once each
const NATURAL_UI_RESTART = false;
const LOAD_CLIENT_ZONES = false;
const UI_RETRY = true;
const UI_RESTART_DELAY_MS = 6000;
const UI_WAIT_ASSET = false;
// Skip trace-only per-call hooks (s3a566d4 alone fires ~57k times a run): the extra CPU load
// overheats the phone, and Oplus thermal control (tempLevel 5) then removes the game's task.
const QUIET = true;
// WZM_LOW_OVERHEAD=1: keep the VM53 steer writes but drop the 5 ms cursor sampler
// and the per-hit trace sends. The write path is unchanged; only logging/telemetry goes.
const LOW_OVERHEAD = true;
let matchRequest=null;
// Missing-entity guard (opt-in, memory-only): Lua spatial-query builtins
// resolve Lua handles to native objects via 0x333ae2c; when the object is
// gone it returns NULL and the getter 0x333af54 derefs NULL+0x60 (SIGSEGV on
// WZM_Main, host66 tombstone fault addr 0x60). At the two caller sites
// (0x337f800 in fn A 0x337f768, 0x337f470 in fn B 0x337f364) a NULL resolver
// result now redirects the live PC to the function's own return-0 epilog
// (0x337fa34 / 0x337f3a8) \u2014 the same "empty result" the engine produces when
// the query gate is closed. No code bytes and no game data are written.
const NULL_ENTITY_GUARD = true;
const vm53ActiveThreads = new Set();
const vm53ObjectSnapshots = new Map();
const vm53ReadObjectBytes=p=>{try{return new Uint8Array(p.readByteArray(0xe0));}catch(e){return null;}};
send({s:'jsMainInfo'});
if(OBSERVE_NET_IO||BLOCK_TELEMETRY_DNS){
  const netCounts={};
  const netLog=(item,name)=>{const n=(netCounts[name]||0)+1;netCounts[name]=n;
    if(n<=32||n%512===0){item.n=n;send(item);}};
  const cstr=p=>{try{return p.isNull()?'':(p.readCString(64)||'').replace(/[^\\x20-\\x7e].*/,'');}catch(e){return '';}};
  const gai=Module.findGlobalExportByName('getaddrinfo');
  if(gai)try{Interceptor.attach(gai,{onEnter(a){
      this.host=cstr(a[0]);this.block=BLOCK_TELEMETRY_DNS&&this.host.includes('codefusion');
      netLog({s:'netGetaddrinfo',host:this.host,block:this.block,vm53:vm53ActiveThreads.has(Process.getCurrentThreadId()),tid:Process.getCurrentThreadId()},'getaddrinfo');
    },onLeave(r){if(this.block){r.replace(ptr(8));send({s:'netTelemetryDnsFailed',host:this.host});}}});}catch(e){send({s:'netHookFailed',name:'getaddrinfo',error:String(e)});}
  try{Interceptor.attach(Module.findGlobalExportByName('connect'),{onEnter(a){
    try{const f=a[1].readU16();
      if(f===2){const p=a[1].add(2).readU16();const port=((p&255)<<8)|(p>>8);
        const ip=[4,5,6,7].map(i=>a[1].add(i).readU8()).join('.');
        netLog({s:'netConnect4',ip,port,fd:a[0].toInt32(),vm53:vm53ActiveThreads.has(Process.getCurrentThreadId()),tid:Process.getCurrentThreadId(),from:rel(this.returnAddress)},'connect');
      }else if(f===1){netLog({s:'netConnectLocal',path:cstr(a[1].add(2)),tid:Process.getCurrentThreadId()},'connect');}
    }catch(e){}
  }});}catch(e){send({s:'netHookFailed',name:'connect',error:String(e)});}
  for(const fn of ['send','sendto','recv','recvfrom']){
    try{const fp=Module.findGlobalExportByName(fn);if(!fp)continue;
      Interceptor.attach(fp,{onEnter(a){
        const tid=Process.getCurrentThreadId();
        if(!vm53ActiveThreads.has(tid))return;
        netLog({s:'netSocketIO',fn,fd:a[0].toInt32(),len:a[2].toInt32(),tid},fn);
      }});
    }catch(e){}
  }
  try{Interceptor.attach(Module.findGlobalExportByName('socket'),{onEnter(a){
    netLog({s:'netSocket',domain:a[0].toInt32(),type:a[1].toInt32(),vm53:vm53ActiveThreads.has(Process.getCurrentThreadId()),tid:Process.getCurrentThreadId()},'socket');}});}catch(e){}
  send({s:'netIoHooksArmed',blockTelemetry:BLOCK_TELEMETRY_DNS,readOnly:!BLOCK_TELEMETRY_DNS});
}
// With player data ready, host start reaches a JNI call whose Java null check faults inside
// ART. ART turns that fault into a Java exception, but only if Frida lets the signal through.
const HOST_START_PROPAGATE = true;
// Game mode before host start. The real party start 0x1625510 only sends the level request
// 0x3abb5b4 when feature bit 77 of the current mode is set (0x3abaf4c). Mode 10, the front
// end, lacks it, so the map never loads. -1 off, -2 list the mode table only, N switch to mode N.
const MP_MODE = 211;
const modeTable=()=>at(0x54d9b30).readPointer();
const modeBit=(i,bit)=>(modeTable().add(i*0x1a8+0x180+(bit>>5)*4).readU32()<<(bit&31))>>>31;
function listModes(){
  const rows=[];
  for(let i=0;i<32;i++){
    const h=modeTable().add(i*0x1a8).readU64();
    if(h.equals(0))continue;
    rows.push({i,hash:h.and(uint64('0x7fffffffffffffff')).toString(16),bit77:modeBit(i,77),c0:modeTable().add(i*0x1a8+0xc0).readU8()});
  }
  send({s:'modeTable',current:at(0xc115ea8).readU8(),pending:at(0xc115eb0).readU8(),rows});
}
const requestMode=new NativeFunction(at(0x3ab285c),'void',['uint64','int','pointer']);
const applyMode=new NativeFunction(at(0x3ab2960),'void',[]);
// Read-only, with a forced mode: log every mode request (0x3ab285c, rare) and every apply that
// changes the mode (0x3ab2960 runs each frame, so only when pending != current).
if(MP_MODE!==-1){
  // Hostname lookups (rare): the game resolves a host about 1 s before it closes itself in MP.
  try{Interceptor.attach(Module.findGlobalExportByName('getaddrinfo'),{onEnter(a){let h=null;try{h=a[0].readCString();}catch(e){}
    send({s:'dnsLookup',host:h,bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,10).map(rel)});}});}catch(e){send({s:'dnsHookFailed',e:''+e});}
  Interceptor.attach(at(0x3ab285c),{onEnter(a){send({s:'modeRequestSeen',hash:a[0].toString(),current:at(0xc115ea8).readU8(),lr:rel(this.returnAddress),bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,8).map(rel)});}});
  Interceptor.attach(at(0x3ab2960),{onEnter(){const c=at(0xc115ea8).readU8(),p=at(0xc115eb0).readU8();this.chg=c!==p;
    if(this.chg)send({s:'modeApplySeen',current:c,pending:p,lr:rel(this.returnAddress),bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,8).map(rel)});}});
}
// Mode 10 is br_mgl, 11 is mp_mgl (names from the game's FNV-1a, offset 0x47f5817a5ef961ba).
// Applying from the frame hook hangs (front-end zone reload waits on this thread). MP_MODE+100
// only requests the mode and leaves the apply to the game.
function switchMode(i){
  if(i>=200){i-=200;at(0xc115ea8).writeU8(i);at(0xc115eb0).writeU8(i);
    send({s:'modeSwitched',forced:true,current:at(0xc115ea8).readU8(),bit77:modeBit(i,77)});return;}
  const apply=i<100;if(!apply)i-=100;
  const h=modeTable().add(i*0x1a8).readU64().and(uint64('0x7fffffffffffffff'));
  send({s:'modeSwitch',from:at(0xc115ea8).readU8(),to:i,hash:h.toString(16),apply});
  requestMode(h,1,ptr(0));
  if(apply)applyMode();
  send({s:'modeSwitched',current:at(0xc115ea8).readU8(),bit77:modeBit(at(0xc115ea8).readU8(),77)});
}
// MODE_WATCH logs mode requests 0x3ab285c(hash) and real applies after host start; MODE_LOCK also
// rewrites a request for another mode to the current one, to test whether a mode change ends the match.
const MODE_WATCH = false, MODE_LOCK = false;
if(MODE_WATCH||MODE_LOCK){
  Interceptor.attach(at(0x3ab285c),{onEnter(a){
    const cur=at(0xc115ea8).readU8(),curHash=modeTable().add(cur*0x1a8).readU64().and(uint64('0x7fffffffffffffff'));
    const req=uint64(a[0].toString()).and(uint64('0x7fffffffffffffff'));
    const lock=MODE_LOCK&&cur===11&&!req.equals(curHash);
    if(lock)a[0]=ptr(curHash.toString());
    send({s:'modeRequest',hash:req.toString(16),current:cur,locked:lock,lr:rel(this.returnAddress),bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,6).map(rel)});
  }});
  Interceptor.attach(at(0x3ab2960),{onEnter(){this.c=at(0xc115ea8).readU8();this.p=at(0xc115eb0).readU8();
    if(this.c!==this.p)send({s:'modeApply',current:this.c,pending:this.p,lr:rel(this.returnAddress)});}});
}
// Quit path: 0x3a79c54 -> 0x12a1010 calls Java finish() then exit(0). QUIT_TRACE logs who asks;
// QUIT_BLOCK turns the quit into a no-op so the match can keep running (memory-only, diagnostic).
const QUIT_TRACE = false, QUIT_BLOCK = false;
if(QUIT_TRACE||QUIT_BLOCK){
  Interceptor.attach(at(0x3a79c54),{onEnter(a){send({s:'quitRequested',x0:a[0].toString(),x1:a[1].toString(),bt:Thread.backtrace(this.context,Backtracer.ACCURATE).slice(0,14).map(rel)});}});
  if(QUIT_BLOCK)Interceptor.replace(at(0x12a1010),new NativeCallback(function(){send({s:'quitBlocked'});},'void',[]));
}
const hostStart=new NativeFunction(at(0x1621ab0),'void',[],HOST_START_PROPAGATE?{exceptions:'propagate'}:{});
const worldUnload=new NativeFunction(at(0x138462c),'void',['int']); // reaches R_UnloadWorld 0x2d172f8
// The client match entry runs these three just before 0x3a876a0; they clear the scope stack that call pops.
const prep1=new NativeFunction(at(0x134754c),'void',['int']),prep2=new NativeFunction(at(0x3a545c0),'void',[]),prep3=new NativeFunction(at(0x218fbd4),'void',[]);
const rel=p=>{const q=Process.findModuleByAddress(p);return q?q.name.slice(0,12)+'+'+p.sub(q.base).toString(16):p.toString();};
// LuaFile cache. In-match LUIStartup requires LuaFile 56794f44b636e9f1 (K29); whether its zone is still
// registered when the UI restarts varies by run, and the Lua loader 0x33285f8 then fails silently.
// At the menu, copy the contiguous block of 0x50-byte LuaFile headers around K29 (+0x28 deps, low 16
// bits of +0x30 dep count, +0x34 payload size, +0x38 payload) into malloc memory, and serve the copy
// when the asset lookup 0x19a9930(0x4b, hash, 0) comes back empty. Memory-only; no game bytes change.
const LUA_ASSET_CACHE = true;
// The omnvar registry (names the HUD reads via LUI.DataSourceFromOmnvar) is built by
// 0x2b0e1c4(category, gametype, session). ftue_orientation lacks the MP HUD's omnvars, so this
// swaps in another game type hash for that build only. '' leaves it alone (args still logged).
const OMNVAR_GAMETYPE = '';
// Registry layout: buckets int[4096] at 0x7b12880 (hash & 0xfff), entries {u64 hash, int next} at
// 0x7b6d880 (hash 0 ends the list), descriptors 0x30 bytes at 0x7b16880 (+0x29 type: 0 bool,
// 1 float, 2 int, 3 bitfield, 4 hash, 5 int, 6 string). OMNVAR_ADD appends the listed names as int
// omnvars by copying an existing type-2 descriptor, so HUD models bound to them read 0, not nil.
const OMNVAR_ADD = ["0x750bd5872bb1d322"];
Interceptor.attach(at(0x2b0e1c4),{onEnter(a){
  const orig=a[1].toString();
  if(OMNVAR_GAMETYPE)a[1]=ptr(OMNVAR_GAMETYPE);
  send({s:'omnvarBuild',category:a[0].toInt32()&0xff,gametype:orig,used:a[1].toString(),lr:rel(this.returnAddress)});
},onLeave(){addOmnvars('build');}});
// The registry is reset and refilled elsewhere too (0x2b0d060), so add again just before the UI restart.
if(OMNVAR_ADD.length)Interceptor.attach(at(0x138456c),{onEnter(){addOmnvars('uiRestart');}});
function addOmnvars(when){
  if(!OMNVAR_ADD.length)return;
  try{
    const ent=at(0x7b6d880),bk=at(0x7b12880),desc=at(0x7b16880);
    let n=0;while(!ent.add(n*16).readU64().equals(0))n++;
    let tmpl=-1;for(let i=0;i<n;i++)if(desc.add(i*0x30+0x29).readU8()===2){tmpl=i;break;}
    if(tmpl<0)throw new Error('no int omnvar to copy');
    const added=[];
    for(const hx of OMNVAR_ADD){
      const h=uint64(hx);
      let i=bk.add(h.and(0xfff).toNumber()*4).readS32(),dup=false;
      while(i!==-1){if(ent.add(i*16).readU64().equals(h)){dup=true;break;}i=ent.add(i*16+8).readS32();}
      if(dup||n>=1800)continue;
      ent.add(n*16).writeU64(h);ent.add(n*16+8).writeS32(-1);
      Memory.copy(desc.add(n*0x30),desc.add(tmpl*0x30),0x30);
      const b=bk.add(h.and(0xfff).toNumber()*4);let j=b.readS32();
      if(j===-1)b.writeS32(n);else{while(ent.add(j*16+8).readS32()!==-1)j=ent.add(j*16+8).readS32();ent.add(j*16+8).writeS32(n);}
      added.push({hash:hx,index:n});n++;
    }
    send({s:'omnvarAdded',when,template:tmpl,total:n,added});
  }catch(e){send({s:'omnvarAddFailed',when,e:''+e});}
}
// For a name the registry lacks, report the registry inactive (0x2b0cdf4 -> 0) to 0x341db10 only,
// so it takes its own no-value path 0x341dd48 (returns nil, like the sibling 0x341dd78 does)
// instead of raising "9cc335ab21209deb:201". Name is in x22 there. Memory-only.
const UI_MISSING_NIL = true;
if(UI_MISSING_NIL){
  const lookup=new NativeFunction(at(0x2b0f170),'int',['uint64']);
  // Callers compare the value with numbers, so the no-value path then pushes integer 0
  // (lua_pushinteger 0x44844a0, as 0x341dcf4 does) and returns one result.
  const pushInt=new NativeFunction(at(0x44844a0),'void',['pointer','int64']);
  const site=at(0x341db50);let nils=0;const flagged=new Set();
  Interceptor.attach(at(0x2b0cdf4),{onLeave(r){
    if(!this.returnAddress.equals(site)||r.toInt32()===0)return;
    const name=uint64(this.context.x22.toString());
    if(lookup(name)!==-1)return;
    r.replace(ptr(0));nils++;flagged.add(this.threadId);
    if(nils<=5||nils%1000===0)send({s:'uiMissingNil',n:nils,hash:name.toString(16)});
  }});
  // The existence check 0x341dd78(L, name) pushes false for a missing name, and the Lua data
  // source then returns nil without reading. Push true on top (lua_pushboolean 0x448487c); it
  // returns one result, so Lua sees the top value.
  const pushBool=new NativeFunction(at(0x448487c),'void',['pointer','int']);
  let exists=0;
  Interceptor.attach(at(0x341dd78),{onEnter(a){this.L=a[0];this.name=uint64(a[1].toString());},onLeave(r){
    if(r.toInt32()!==1||lookup(this.name)!==-1)return;
    pushBool(this.L,1);exists++;
    if(exists<=5)send({s:'uiMissingExists',n:exists,hash:this.name.toString(16)});
  }});
  Interceptor.attach(at(0x341db10),{onEnter(a){this.L=a[0];},onLeave(r){
    if(!flagged.has(this.threadId))return;
    flagged.delete(this.threadId);
    const before=r.toInt32();
    if(before===0){pushInt(this.L,0);r.replace(ptr(1));}
    if(nils<=5)send({s:'uiMissingPushed',before,lr:rel(this.returnAddress)});
  }});
}
if(LUA_ASSET_CACHE)try{
  const find=new NativeFunction(at(0x19a9930),'pointer',['int','uint64','int']);
  const malloc=new NativeFunction(Module.findGlobalExportByName('malloc'),'pointer',['size_t']);
  const anchor=find(0x4b,uint64('0x56794f44b636e9f1'),0);
  if(anchor.isNull())throw new Error('K29 not registered at the menu');
  const ok=p=>{try{const h=p.readU64(),w=p.add(0x30).readU32(),n=w&0xffff,size=p.add(0x34).readU32(),pl=p.add(0x38).readPointer();
    if(h.equals(0)||size===0||size>(8<<20)||pl.isNull())return false;pl.readU8();if(n)p.add(0x28).readPointer().readPointer();return true;}catch(e){return false;}};
  let lo=anchor,hi=anchor;
  while(ok(lo.sub(0x50)))lo=lo.sub(0x50);
  while(ok(hi.add(0x50)))hi=hi.add(0x50);
  const count=hi.sub(lo).toInt32()/0x50+1;
  const remap=new Map(),byHash=new Map();let bytes=0;
  for(let i=0;i<count;i++){const old=lo.add(i*0x50),copy=malloc(0x50);Memory.copy(copy,old,0x50);remap.set(old.toString(),copy);}
  for(let i=0;i<count;i++){
    const old=lo.add(i*0x50),copy=remap.get(old.toString());
    const size=old.add(0x34).readU32(),pl=malloc(size);Memory.copy(pl,old.add(0x38).readPointer(),size);copy.add(0x38).writePointer(pl);bytes+=size;
    const n=old.add(0x30).readU32()&0xffff;
    if(n){const d=malloc(n*8),od=old.add(0x28).readPointer();
      for(let j=0;j<n;j++){const q=od.add(j*8).readPointer();d.add(j*8).writePointer(remap.get(q.toString())||q);}
      copy.add(0x28).writePointer(d);bytes+=n*8;}
    byHash.set(old.readU64().and(uint64('0x7fffffffffffffff')).toString(16),copy);
  }
  send({s:'luaCacheBuilt',entries:count,bytes,first:lo.readU64().toString(16),anchor:anchor.toString()});
  // results "containers" tab (4cadce): root is a UIButton like the other tabs
  try{
    const e=byHash.get('4cadce3a62995f92');
    if(!e)send({s:'aarFix',r:'no entry'});
    else{
      const size=e.add(0x34).readU32(),u=new Uint8Array(e.add(0x38).readPointer().readByteArray(size));
      let h=0x811c9dc5;for(let i=0;i<u.length;i++)h=Math.imul(h^u[i],0x01000193)>>>0;
      if(size!==3989||h!==0xbfb435a9)send({s:'aarFix',r:'asset differs',size,h:h.toString(16)});
      else{
        const B='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',s='eNrFWgt8FNW5/2bmzM7O7Dx2J9ndZJPIQ4RhE6PokqVl2zXAIlhALglyrfXSTTKQvSy7dLO5Pn6/2xsRii301gtU8cHD0loU1NqAD7xorljqo1oeShS9QvkJXLSgYlHwYnO/M7tJJrBb2v7gd//fb/PN+c6Z8z3OmXO+M5OKKdctKvsxA6yT4cHjGcTqBCDCAsRYFq9Zes0WvmbYWh7bOlgICxxEBCLEWJ6ZBgwwXepUM9U+MZm+RZuYbm5va7xtgelKpFrMW9VcOd6kzTWz0+MZM5VlzgJ7jGE4J4jg9wecYQ5VcAynoyoDVcU4jglzHBiEwFiOWHLdwYAu0DrC0HKE46Em3zZXduC9AoQEp9XmaoAOaiaQLY/uXy4fO7TlAQcEMubcRFvWzMT+BW2aFE+1JM1MeYOZv2xMtze3Tk4taM+SLw9u2yvtPnrPYypo1M2Z2USyjWxc8u4Xysdf3PE4D976VGJ+PGs2mN9rN1PNplI/vnHy9dMact7lQBA8zwu806kBi/EGhqnJBW85RtkJThg0aIzHwJqxWN0bcYNnIegACAoM0GgbLFegnrHVE1s9j/UOlHMoFwrcx/bdRw0hx9f9/ISy49UH1nBAlr21MLD72Mv/IZ3jHVn4wNFT2kdn3t+mAulevu5t6YsfvX0HC2Trg08fIstfOLTSwVWcdc+4RCqeuY2svrvntHPLl48d0cAKDcczDoTglBwuCzJCUd2yZ4sVEwFGjpwaKBwT7jwxIUVi0lvPYz2br+cL1Au2+x0F6p3FY7dx474u9ZMlx17C64sWLFnRXG6ERy91exE+f7k30De15uWm1uv0QQceyssXuAuHUTxPGKXzhNE1MAzFXL8w7t5vuUNw3VrEuAr7I5/HH2WgvRfOxjnUNA5EcQXjKGyaOlD1+dXZ5lSfuj41q4up0S6EmpV9a9LjTJFFyX2eSHv+zkVJL/5g7X76ld2uUysPrGL+f1alvuBvLxb8EjSe+1uCbzP73DF+vZgaX9/idSHUdBdTU3ZB1fyhmJrAhVDTvzZ8VGxtqLQt+YVm7CUXa23YZNnmAE3rYIXCtg0q8jQRrOetp8Wyae9nK5awz/37+h3aX34C/m570eK+AVvKFhmwwX/rEtO9408vi90fdG2TC8yLnxZTM+SCqllbTM3QCzH93ujbaR9hi2y1w1CP4y9Mv+B5ttrq4gvjhd9qDzC5BMzv387Khf2pKfI49U/ZwplTbXE/fvrekRPy6VfvXeW8eNMb4RRdgtz/UL5T7KG84rweWh78/vR/d8mP3Xn4LnLxrO639sNi1o7665aQrYt/uZr91ZJtH/MXz9r+xfgkW2Qxvuo8i3HoYi3Gd7sZ9hKIwfPMGXbkMi6E1hkcg4dLDnQez7Ucyxl4uqgTCISdPBgizmGn6DREweL1TlYoLOcFetgM4VE2REQI8RKEMD0OCTKEnAqERBUMCfVIEuiyBBGJlQxFgzrVDWEN+3Njf5pbM9yCxes1Vi0s59WYhHokD4RcOoTkEggppRBSvRDSfNgedbjdoOtuiLhxLSrxQ11pGYS92JevHMZ6fV7DF7B4vZctHSivyMv50pgbdbgrIeSpgpB+CYRKBkGodDAYXuzf6wXd74WIl/UaZUOgrnwohAPYTwXaGqgIGBWXWrw+wJYPlA/Ly/nymBf7916GurE/nw/0Mh9EfKzPKB8OdYEREK7A+yrxvorKCqPyUovXV7CBgfJheTkfiPmwP58Bhh/78/tBL/dDxM/6jcBIqKsIQrgS76uqhrGVVZVGVY3F6yvZipz88ry8Ni/nK2J+7M9/BYTKrgSjfBSMDoBhVFwFUZb6wUGUo/xqiBLKQxDlKR8NUQfldRAVKA9D1En5GIiKlGsQlSj/GkRdlH8dojLlYyGqUB6BqEr5NyCqUe6HqJvyb0LUQ3kUojrl10C0hPJ6iJZSPgSiXsqHQ9RH+UiI+ikfB9GyikA0UI4+jMe4TgB6bZ0Nwc9/8NSHO8gTx1Y+qwHXwp988blfcNuOLtnOAreJ5W3JNgf8fQ898I7j+Esn75Jpae1Xaz93/Hh/ZzdPS49/tPYwe+LQKxwtLHn4NxMOvnn8EZdV2LB4YvfaFRutgm2Z5F5meNs6hJW/XfjwPscLTxzutEr3/+TgaeV/D+z6lUZL/e8i0EpbBoRV+7sX75E639nzM5WWPlt6ZBWz6eSaJ3KW/PmTiQeOHMsp33DkxU/VZ7Z3dVol28sbLNl2HSytPrHsX39x17Ob8w58OuH+I/c8ahU+fmvxi47DOz99wUEdIPe/tv+PzJsrn70TTxk284ktjqQ/AKQ/SsRmDLHZTPotJv1hJLZgk357iG1EiC1exGYl6feF2CJFbONuf49FPln6+c/FRe98dkoFALLqyefOaF0nH/odtnp609pnua2b1zykADmzdUkn1/nVClzkSceunc9oX/1x7UsOYAQADqcOcFX4x77NnF1lmwhAHlm26w7XgTfu7sGKl9ctPig9+Kee5+Wzb7ENkQVyasMrHezyT9fsFDGyD771W8fyN++8VwDS1Xl0tbp10aabz+7BNm9yYCR7PccgDThh5kHWP7/iA3Xl7oPLMQxL/7DoKOl8956tEqgNs+obx0+KNVj9WF1gZy1WPy2212eDZuTfM+Z2qkQ6VWi3xb3SaSPRRpKNnDAYvgnjYRbMgQVwO3zfRv9mow4bfR/ugXXwKGyG5+F12GWj3TbaY6Nd8D78D5yAM+BmSm3ktZHPRqXMcCZoo2ob1dgoyISZsTaK2OgbNhrLTGJmMTcifRvpJqTvIN2M9E9Is5G+ixRHakJqRmpBMpHmIM1FakVKIP0z0jykJNJ8pBRSGmkB0veYNqSlzDLmJzjYDo7glnmC42txzHXMCSLIY8CyEVwpc2UWajFPiOE444jDTYyjo5bBrAVlERx0+h49iHM9xpBcxtLFd4gdSpuZbTRvzarXmtkb4sl2U0rF55slWJoQz8Yb0u2ZZrP/RTjLWeBfLWXYAPN1cog9xD7DJcOoPkzVEDSHcCRGGFbH9CTCExLEByIoMhBEm4Iu5DJy5WcQxDkV1EIQ4yWGvm+5hueJwQsQdjhxi+KJwjNwE890RHiRiTgkVnei/yKmiQ6O1bF9jQNdFlxsROCEmID6HAIYmMoYmMpEnYJDx/QnIqiOsKSB4XJjWuOSDJfH4kEXhkEgTK6N7sjZ1itDu4USokt4FBLwiCBgfw6B1ODTWucshYjoZSMiJ+ouJ8REFv0UMdVCvZIPt05R0F0CtlGFsIx6FdQrK7Kh+C0eVFCHiDqsNrqQi4VdVoYy9ixZeQFZoICs4iwZ+iGiH7KAZfRDRPsEkdSIGDepko1InBSTMG6ihLaj/a4q3PIlUZdFrFfFMKZ+BqZ+YxVVMdQqi9Mxo6ldro0uVqOugbJL8L5BEFEGKzGJy8uGoGwoVCmMTXZpXsbaZMPEGgUT7r7yZWIQywP7H44yxtZmxFll4yy7RxawO2j1238PEYN5P6o1DqrdHAQ9WNbxV/J5T7BUwrYSprPVoCvY3lUj6iqBEdrloLuxzsUzuoKxdmGsVRHLGGsaS9FFanBORWScozInx2SMtQvjLONPqcV0SnbpqgvrVVdYQ5vdV+TT6CstHnSjzTLabLXRXUHcFgbKRuF9V4HhuRpiGssOrCOuXl+qPfjT0aeS4+iLDkHvsZ6gz4NtJYb6EZHRbs2FZbRbRrtcMqnBeRlR0G6FU2IK2i0raDParWIaqSqyrslYr8tUJ41VTEG9lmyUHHajTfpoiLnRpgF1BNszttjidemJnqD3DNrjhaB/ELZFmzS0SUGb3DKW0SYFdcoKqcExiqh1nOEOw2gPOK/hRU9MxbVAwWOLirZpmMpqqqK7FWynK716Yirqt2QEZUxeN/5K8dqLMfHhGPslCJbp2Bb1u1G/ivo9CpZRv4r9KiqpwfkR0TAmGqfFNIyJimOGfhluTJ3dmqp7VKzX1d7+YxrqtWSj1LCOMSn9GsR0jMmAOqLSsakuwV8p/rw4Tr5ajMW30J79PcHyMz0xDW3yoE0a2qSreC/apKFOVSO1OCdona7zoGM8ab/0W+L1eFCFLrLztRO3b35l7zKBs794Ise3f7xOXfnko4sZKB/Xnki29CYAZgv9LEqOntqxUDi944drGG7Au48vX3vyFPP7dRvWipyv95apeLTNJOJJFbeRyfPjc03yg01dG5W31vzn+5hcdn+48yvhjRWLaTZo+/BibTHDGtqb2poziSazMT013WImG1sz6fa5rbGkOd9MZaGswcxOjd96Q6It0ZQ0pyRSZps9FdOxuqE13pK+Zca14wJYuMHMZBPN8WR9MjE3RXugLfoKHiw0ZuLN8xKpufR6VjrTMisTX1BKtSRSE9OpbEPidlOcPb2RVveWPdMzmBNlbhuXTrZ4Jl4/rXH2pPppE6bElHwbe4akz5zckL0tiUHE7fQSbDAOdZiZxtZE8zw0vm1cOptNz684t6IxvaDqXOmMxNzWbOW58inmnCxZ3fPQHscPN+57SRvwLUGdOTnXGnf3sqZztHBsedO5nXFsoKmAao6taCrkAMe64y0t+VFSrRgvaI2TH2xYtpR9e19nt1o4CZWxJY6U/cUHWfLee7Guk5/g7FBmTrZmTxWmIIkWnFPjMbiZdDJpZibTj/Te5oFluSGLjdrI5l93v+84tP6pNZj1P3zn7ne59U/vXaiAM9FC41yfam5NZ9rqUy3T020JmtmKKfMWGqR29CTlod/KrQfAzIhTZk7ecvh395Xc13n4z5wxjOno6OjhWC7/Pi4Pp1OSJPqthcLtQei6XtKLUgrrS6evrHwQxeDBg4f0YijFpRTDKC6jGE4xAmEYwWpETU3N5b2opbiC4kqKURRXIa6mCCFGI+p6EUaM6Uf0Ggv1iHHjJsQQEydOvLYXkygm53BdP76FmDJl2vWI6dOn/wPFjBwa+tGImDlz1j9auPHGG79NcVM/voO4+ebZ30XE4/EmiuYcWvphIubMSVDMm7eHxZMreKCiDu7jw5i4XscCa2WTGH9MZpkwHl3oC2eD42lyy4TAAaMZcIZYzPg4zBZZjhnDiBDCg84YxgVhBncbRmEMToUwwZ0Nk98wo2GG6sZrtu+/LZyzp2pT0s3zGuO4wNinj977nxd0ObTPkoqp6aZE0qyvn0HnZxzXpAzeDL2z8fiq3+wV1p/Y9yOBHstsyyz57L/WP+x44c17XyVcIIOnq0TGnJlK4jM1KZ1NpuMtcptpxpNJZQGuUPgYeOanW9qT5q2t8bZWBnqJy9NQGAFbGEpPMcPYYexlfTS8j+D/ACdP15k=',out=[];
        for(let i=0;i<s.length;i+=4){const n=B.indexOf(s[i])<<18|B.indexOf(s[i+1])<<12|(s[i+2]==='='?0:B.indexOf(s[i+2]))<<6|(s[i+3]==='='?0:B.indexOf(s[i+3]));
          out.push(n>>16&255);if(s[i+2]!=='=')out.push(n>>8&255);if(s[i+3]!=='=')out.push(n&255);}
        const raw=[];for(let o=0x08;o<0x50;o+=4)if(o!==0x34&&e.add(o).readU32()===9032)raw.push(o);
        const pl=malloc(out.length);pl.writeByteArray(out);
        e.add(0x38).writePointer(pl);e.add(0x34).writeU32(out.length);
        if(raw.length===1)e.add(raw[0]).writeU32(9031);
        send({s:'aarFix',r:'ok',size:out.length,rawSizeAt:raw.map(x=>x.toString(16)).join(','),head:hexdump(e,{length:0x50,header:false,ansi:false}).replace(/\s+/g,' ').slice(0,400)});
      }
    }
  }catch(err){send({s:'aarFix',r:'error '+err});}
  // read-only dump: winner circle and supply drop loadout UI scripts (search after unpacking, dump raw data)
  setTimeout(()=>{try{
    const path='/data/user/0/com.activision.callofduty.warzone/files/wzm_luadump.txt';
    const tag='#b'+'9099';
    try{if(File.readAllText(path).startsWith(tag)){send({s:'luaDumpSkip'});return;}}catch(_){}
    const hexOf=t=>Array.from(t,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(' ');
    const pats=['winners_circle','loadout_drop','LoadoutDrop','buy_station','BuyStation'].map(t=>[t,hexOf(t)]);
    const uf=Module.findGlobalExportByName('uncompress');
    const unc=uf?new NativeFunction(uf,'int',['pointer','pointer','pointer','ulong']):null;
    const CAP=8<<20,buf=Memory.alloc(CAP),lenP=Memory.alloc(8);
    const B='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const b64=u=>{let o='';for(let i=0;i<u.length;i+=3){const a=u[i],b=u[i+1],c=u[i+2],n=(a<<16)|((b||0)<<8)|(c||0);
      o+=B[n>>18&63]+B[n>>12&63]+(b===undefined?'=':B[n>>6&63])+(c===undefined?'=':B[n&63]);}return o;};
    const found=[];let scanned=0,bad=0;
    for(const [k,e] of byHash){
      const size=e.add(0x34).readU32(),pl=e.add(0x38).readPointer();
      let at0=pl,len=size;
      try{
        if(unc&&pl.readU8()===0x78){lenP.writeU64(CAP);if(unc(buf,lenP,pl,size)!==0){bad++;continue;}at0=buf;len=lenP.readU64().toNumber();}
        const hit=[];
        for(const [t,h] of pats){const c=Memory.scanSync(at0,len,h).length;if(c)hit.push(t+'x'+c);}
        scanned++;
        if(hit.length)found.push({k,size,raw:len,hit,win:hit[0].startsWith('winners')?0:1});
      }catch(_){bad++;}
    }
    found.sort((x,y)=>x.win-y.win);
    const out=[tag];let total=0;
    for(const f of found){
      if(total+f.size>1800000||out.length>12)continue;
      total+=f.size;
      const e=byHash.get(f.k);
      out.push('#'+f.k+' '+f.size+'\\n'+b64(new Uint8Array(e.add(0x38).readPointer().readByteArray(f.size))));
    }
    const fl=new File(path,'w');fl.write(out.join('\\n')+'\\n');fl.close();
    const list=found.map(f=>f.k+':'+f.raw+':'+f.hit.join('/')).join(',');
    send({s:'luaDump',n:found.length,saved:out.length-1,bytes:total,scanned,bad,unc:!!unc,part:0,list:list.slice(0,700)});
    for(let i=700;i<list.length&&i<4200;i+=700)send({s:'luaDump',part:i/700,list:list.slice(i,i+700)});
  }catch(e){send({s:'luaDumpFailed',e:''+e});}},20000);

  {const ks=[...byHash.keys()].map(k=>BigInt('0x'+k)).sort((x,y)=>x<y?-1:x>y?1:0).slice(0,LC_CAP);
   ks.forEach((k,i)=>{FASTMEM.add(112+8*i).writeU64(uint64(k.toString()));FASTMEM.add(112+8*LC_CAP+8*i).writePointer(byHash.get(k.toString(16)));});
   FASTMEM.add(104).writeS32(ks.length);
   Interceptor.attach(at(0x19a9930),{onEnter:FAST.lc_enter,onLeave:FAST.lc_leave});
   send({s:'luaCacheNative',entries:ks.length,total:byHash.size});
   let lastServed=0;setInterval(()=>{const n=FASTMEM.add(72).readU64().toNumber();if(n!==lastServed){lastServed=n;send({s:'luaCacheServed',n});}},30000);}
}catch(e){send({s:'luaCacheFailed',e:''+e});}
if(OBSERVE_PROTECTED_WRAPPERS){
  try{
    const vm=Process.getModuleByName('libeevsdgz.so').base;
    const wrappers=[[0,0x2569d8],[1,0x21216c],[2,0x2413e4],[3,0x248268],[4,0x24a038],[5,0x24bd00],[7,0x250e8c],[8,0x252cf8],[9,0x2413b8],[10,0x2413c4],[11,0x254aa0],[12,0x21a378],[14,0x259430],[15,0x21c624],[16,0x24bcf0],[17,0x2413d0],[19,0x2569f0],[20,0x25b254],[21,0x24bd14],[22,0x24bd20],[23,0x21e43c],[24,0x25d02c],[25,0x2569e4],[26,0x2201d8],[27,0x25f2f8],[28,0x222294],[30,0x223e98],[31,0x2611b8],[32,0x2311b8],[33,0x223ea8],[34,0x233510],[35,0x25d01c],[37,0x236f10],[38,0x238b70],[39,0x2311ac],[41,0x23b0b4],[42,0x2185e4],[43,0x2413ac],[46,0x2569fc],[52,0x226608],[53,0x216818],[54,0x2283d0],[55,0x22a1a0],[56,0x22bda4],[57,0x22d9b0],[58,0x22f5a4],[59,0x2448b4],[60,0x246648]];
    for(const [idx,off] of wrappers){
      try{
        Interceptor.attach(vm.add(off),{onEnter(a){
          if(!flowOverride)return;
          const tid=Process.getCurrentThreadId();vm53ActiveThreads.add(tid);
          if(idx===53){
          }
          send({s:'actualProtectedWrapperEnter',idx,thread:Process.getCurrentThreadId(),x0:a[0].toString(),x1:a[1].toString(),x2:a[2].toString(),caller:rel(this.returnAddress)});
        },onLeave(ret){
          if(flowOverride)send({s:'actualProtectedWrapperReturned',idx,ret:ret.toString()});
          const tid=Process.getCurrentThreadId();vm53ActiveThreads.delete(tid);
          if(idx===53){vm53ObjectSnapshots.delete(tid);}
        }});
        send({s:'actualProtectedWrapperHookInstalled',idx,off:'0x'+off.toString(16)});
      }catch(e){send({s:'actualProtectedWrapperHookFailed',idx,error:String(e)});}
    }
  }catch(e){send({s:'vmModuleUnavailable',error:String(e)});}
}
if(OBSERVE_VM53_CURSOR){
  try{
    const vmC=Process.getModuleByName('libeevsdgz.so').base;
    const bcBase=vmC.add(0x5d6ce6);
    let ctxPtr=null,sampleTimer=null,lastCursor=-1,sampleN=0;
    let cMin=Infinity,cMax=-1;const seen=new Set();
    const cursorHits={};
    const startSampler=p=>{
      if(sampleTimer||p.isNull())return;
      ctxPtr=p;
      if(LOW_OVERHEAD)return;
      send({s:'vm53CursorSamplerArmed',ctx:p.toString()});
      sampleTimer=setInterval(()=>{
        if(!flowOverride)return;
        let cur;
        try{cur=ctxPtr.add(0x160).readPointer().sub(bcBase).toInt32();}
        catch(e){send({s:'vm53CursorUnreadable',error:String(e).slice(0,120)});
          clearInterval(sampleTimer);sampleTimer=null;return;}
        sampleN++;
        if(cur<cMin)cMin=cur;if(cur>cMax)cMax=cur;seen.add(cur);
        if(cur!==lastCursor){send({s:'vm53Cursor',cursor:cur,n:sampleN});lastCursor=cur;}
        if(sampleN%400===0)send({s:'vm53CursorRange',min:cMin,max:cMax,distinct:seen.size,n:sampleN});
      },5);
    };
    let steerFired=false;
    // Critical VM53/VM60/VM56 branch sites (logged cursor = stream_ptr - 0x5d6ce6):
    // VM53 (base 0x5d6ce6, delta 0x0):
    //   0x3d6a (op@0x3d66, branchE4): ctx+0=1 -> jumps to 0x3d78..0x4698 (224B ctor + ret).
    // VM60 (base 0x77d8e6, delta +0x1a6c00):
    //   0x1a6ecc (op@0x02c8, branchBC): ctx+0xbc=1 -> 0x042c -> 0x7f1a (skips 11x raise(SIGTRAP) & scan).
    //   0x1aecda (op@0x80d6, branchE4): ctx+0=0 -> 0x80de -> 0x8902 -> 0x8128 (skips 0x3b9534 kill).
    //   0x1aed38 (op@0x8134, branchE4): ctx+0=1 -> 0x876a..0x88fe (VM60 ctor + ret).
    // VM56 (base 0x6637c6, delta +0x8cae0):
    //   0x8cd84  (op@0x02a0, branchBC): ctx+0xbc=1 -> 0x03f4 -> 0x7ed6 (skips 11x raise(SIGTRAP) & scan).
    //   0x94b02  (op@0x801e, branchE4): ctx+0=0 -> 0x8026 -> 0x8776 -> 0x8080 (skips 0x3b9534 kill).
    //   0x94b70  (op@0x808c, branchE4): ctx+0=1 -> 0x86d6..0x8772 (VM56 ctor + ret).
    // VM52 (base 0x64248e, delta +0x6b7a8): 0x6f502 (op@0x3d56, branchE4): ctx+0=1 -> 0xb90e..0xc28a (ret).
    // VM54 (base 0x64e9a0, delta +0x77cba): 0x7bb84 (op@0x3ec6, branchE4): ctx+0=1 -> 0x3ed8..0x47f0 (ret).
    // VM55 (base 0x65adb2, delta +0x840cc): 0x843c4 (branchBC=1), 0x8c142 (branchE4=0), 0x8c1b0 (branchE4=1).
    // VM58 (base 0x674914, delta +0x9dc2e): 0xa5a62 (branchBC=0), 0xa5ab8 (branchE4=1).
    // VM59 (base 0x771498, delta +0x19a7b2): 0x19e4a8 (branchE4=1).
    // VM16 (base 0x79b768, delta +0x1c4a82): 0x1c662a (op@0x1ba4, branchE4): ctx+0=1 -> 0x1f80..0x968a (ret).
    // VM34 (base 0x691e96, delta +0xbb1b0): 0xbb484 (branchBC=1), 0xc3272 (branchE4=0), 0xc32e0 (branchE4=1).
    // VM35 (base 0x85fcd0, delta +0x288fea): 0x28cee4 (op@0x3ef6, branchE4): ctx+0=1 -> 0x3f08..0x4b02 (ret).
    // VM37 (base 0x6a6d70, delta +0xd008a): 0xd0346 (branchBC=1), 0xd80c4 (branchE4=0), 0xd811a (branchE4=1).
    // VM38 (base 0x6bb9f2, delta +0xe4d0c): 0xe9a18 (op@0x4d08, branchE4): ctx+0=1 -> 0xc828..0xcec6 (ret).
    // Complete 48-VM-stub steer table (cursors = stream_ptr - 0x5d6ce6):
    // Includes all Template A (single branchE4/BC/150 -> ctor), Template B
    // (early branchBC=1 to skip 11x raise(SIGTRAP), plus gate0=0 + next=1),
    // and Stub 11 (0x22f3d0) where host61 stopped.
    const STEER_SITES=[
      0x3d6a,0x54e0, // VM53
      0x1a6ecc,0x1aecda,0x1aed38, // VM60
      0x8cd84,0x94b02,0x94b70, // VM56
      0x843c4,0x8c142,0x8c1b0, // VM55
      0xbb484,0xc3272,0xc32e0,0xc397e, // VM34
      0xd0346,0xd80c4,0xd811a, // VM37
      0x6f502, // VM52
      0x7bb84, // VM54
      0x9d2f4,0x9d362, // VM57
      0xa5a62,0xa5ab8, // VM58
      0x19e4a8, // VM59
      0x243498, // VM0
      -0xaf80, // VM1
      0x184cda, // VM2
      0x1b34a8,0x1bb008, // VM3
      0x1cfed4, // VM5
      0x21d830,0x21d876, // VM7
      0x220704, // VM8
      0x15bcbc, // VM9
      0x1680c8, // VM10
      0x22f3d0, // VM11
      0x1df04,0x1df4a, // VM12
      0x273f8a, // VM14
      0x289e8, // VM15
      0x1c662a, // VM16
      0x174894, // VM17
      0x25d582,0x25d5e0, // VM19
      0x28063a, // VM20
      0x1d9e1e, // VM21
      0x1e3630, // VM22
      0x352b8, // VM23
      0x2996d4, // VM24
      0x24d0ee,0x24d134, // VM25
      0x3f70c, // VM26
      0x2a759c, // VM27
      0x500a6,0x50124, // VM28
      0x5558e, // VM30
      0x2b7f08,0x2b7f66, // VM31
      0xba438,0xba496, // VM32
      0x62e3c, // VM33
      0x28cee4, // VM35
      0xe9a18, // VM38
      0xafc4c,0xafcaa, // VM39
      0xf5a68, // VM41
      0x191590, // VM43
      0x2694da // VM46
    ];
    const ZERO_SITES=new Set([
      0x54e0,0x1aecda,0x94b02,0x8c142,0xc3272,0xd80c4,0x9d2f4,0xa5a62,
      0x21d830,0x1df04,0x25d582,0x24d0ee,0x500a6,0x2b7f08,0xba438,0xafc4c
    ]);
    const branchHooks=STEER_VM53_PIN_PRED?[['branchE4',0x36b5d8],['branchBC',0x36b614],['branch150',0x36b650]]:[['branchE4',0x36b5d8],['branchBC',0x36b614],['branch150',0x36b650],['branchEC',0x36b59c]];
    for(const [nm,off] of branchHooks){
      try{Interceptor.attach(vmC.add(off),{onEnter(){
        const tid=Process.getCurrentThreadId();
        if(!flowOverride||!vm53ActiveThreads.has(tid))return;
        try{
          const ctx=this.context.x0;
          startSampler(ctx);
          const cur=ctx.add(0x160).readPointer().sub(bcBase).toInt32();
          if((STEER_VM53_ZERO_PRED||STEER_VM53_PIN_PRED)&&!steerFired&&(nm==='branchE4'||nm==='branchBC'||nm==='branch150')&&
             (cur===0x54e0||(STEER_VM53_PIN_PRED&&STEER_SITES.includes(cur)))){
            const want=ZERO_SITES.has(cur)?0:1;
            const slot=(nm==='branchBC')?ctx.add(0xbc):((nm==='branch150')?ctx.add(0x150):ctx);
            if(STEER_VM53_PIN_PRED){
              const k='pin'+cur.toString(16);
              const n=(cursorHits[k]||0)+1;cursorHits[k]=n;
              slot.writeU16(want);
              if(!LOW_OVERHEAD&&(n<=20||n%1024===0))send({s:'vm53SteerPinned',cursor:cur,want,n,tid});
            }else{
              steerFired=true;
              const prior=ctx.readU16();
              ctx.writeU16(0);
              send({s:'vm53SteerFired',cursor:cur,prior,after:ctx.readU16(),tid});
            }
          }
          const c=(cursorHits[nm]||0)+1;cursorHits[nm]=c;
          if(!LOW_OVERHEAD&&(c<=128||c%2048===0)){
            send({s:'vm53BranchCursor',name:nm,count:c,cursor:cur,tid});
          }
        }catch(e){}
      }});}catch(e){send({s:'vm53CursorHookFailed',name:nm,error:String(e)});}
    }
    send({s:'vm53CursorHooksArmed',readOnly:true});
  }catch(e){send({s:'vm53CursorUnavailable',error:String(e).slice(0,200)});}
}
const safe=p=>{try{return p.isNull()?null:p.readCString(120);}catch(e){return 'unreadable';}};
let pending=null,flowOverride=false;
// A replacement, not a hook: hooks stay active for everything called from here.
let mgrOriginal=null;
const mgrReplacement=new NativeCallback(function(a0,a1,a2){
 if(pending){const j=pending;pending=null;let startMode=MP_MODE;
  try{const k=gameMalloc(j.map.length+1);k.writeUtf8String(j.map);mapDvar.add(0x28).writePointer(k);const svWaitDvar=at(0x600f968).readPointer();if(!svWaitDvar.isNull())svWaitDvar.add(0x28).writeU32(60000);
  // match mode is set once: BR 10, otherwise MP_MODE; write the mode, then clear the 0xc115e88 cache, 0x3ab0c10 rebuilds it
  const brStart=String(j.gametype).toLowerCase()==='0x5a3ad5c06d772821';
  if(MP_MODE>=200&&brStart)startMode=210;
  if(MP_MODE>=200){switchMode(startMode);at(0xc115e88).writePointer(ptr(0));send({s:'gametypeCacheCleared',br:brStart});}
  setGametype(uint64(j.gametype));send({s:'gametypeSet',gametype:j.gametype,current:at(0x6ba3db0).readPointer().toString(),mode:at(0xc115ea8).readU8(),bit77:modeBit(at(0xc115ea8).readU8(),77)});try{const g=at(0x6ba3db0).readPointer(),b=g.isNull()?null:g.add(0x20).readPointer();send({s:'gametypeAsset',head:g.isNull()?'':hexdump(g,{length:0x60,header:false,ansi:false}).replace(/\\s+/g,' '),bundle:b&&!b.isNull()?b.readU64().toString(16):'0'});}catch(e){send({s:'gametypeAssetFailed',e:''+e});}flowOverride=true;fastSetFlow();send({s:'mainTid',t:Process.getCurrentThreadId()});}catch(e){send({s:'err',e:''+e});}
  const r=mgrOriginal(a0,a1,a2);
  if(MP_MODE!==-1)try{listModes();if(MP_MODE>=0&&MP_MODE<200)switchMode(MP_MODE);}catch(e){send({s:'modeSwitchFailed',e:''+e});}
  send({s:'startMode',want:startMode>=200?startMode-200:startMode,current:at(0xc115ea8).readU8()});
  send({s:'hostStart',after:'frame'});try{prep1(0);prep2();prep3();worldUnload(1);send({s:'prepDone',depth:at(0xb1beb40).add(0x58).readU32()});hostStart();send({s:'hostStartReturned'});}catch(e){send({s:'err',e:''+e,pc:e.context?rel(e.context.pc):null,lr:e.context?rel(e.context.lr):null,x0:e.context?''+e.context.x0:null,x8:e.context?''+e.context.x8:null,bt:e.context?Thread.backtrace(e.context,Backtracer.FUZZY).slice(0,10).map(rel):[]});}
  return r;
 }
 return mgrOriginal(a0,a1,a2);
},'pointer',['pointer','int','int']);
mgrOriginal=new NativeFunction(Interceptor.replaceFast(at(0x1617e74),mgrReplacement),'pointer',['pointer','int','int']);
try{Interceptor.attach(at(0x375afcc),{onLeave(r){if(flowOverride)r.replace(ptr(1));}});}catch(e){Interceptor.attach(at(0x375afd8),{onEnter(){if(flowOverride)this.context.x0=ptr(2);}});send({s:'hookFallback',site:'0x375afcc->0x375afd8'});}
// The early UI restart in 0x15c7bd0 needs scripts from zones that were just unloaded, so skip it at this one call site.
const uiRestartSite=at(0x15c7bdc);
Interceptor.attach(at(0x1384370),{onLeave(r){if(flowOverride&&!NATURAL_UI_RESTART&&this.returnAddress.equals(uiRestartSite)){r.replace(ptr(0));send({s:'uiRestartSkipped'});}}});
// Stack argument +8 becomes request byte +0xa6, 'zones already loaded'. Nothing is loaded here, so ask for the load.
Interceptor.attach(at(0x3cc9780),{onEnter(){this.context.sp.add(8).writeU8(0);}});
for(const[n,x]of[['spawnWrap',0x3cc9780],['spawnReq',0x3cc97a0],['sessSpawn',0x3cf0cf0],['serverSpawn',0x3ce8bec],['svInitGame',0x29b8244],['svSettleFrames',0x3cf24dc],['zoneLoadStep',0x3a7fc24],['entryLike_15db318',0x15db318],['wait_15d6684',0x15d6684],['after_19adc08',0x19adc08],['net_3ce70b8',0x3ce70b8]])Interceptor.attach(at(x),{onEnter(){const m={s:n,th:Process.getCurrentThreadId()};if(n==='after_19adc08'&&typeof rel==='function')m.bt=Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,12).map(rel);send(m);}});
let svFrameCount=0;if(!QUIET)Interceptor.attach(at(0x3cf10e0),{onEnter(){svFrameCount++;if(svFrameCount<=10||svFrameCount%200===0)send({s:'svFrame',n:svFrameCount,th:Process.getCurrentThreadId()});}});
if(FORCE_LOOPBACK_CHAN){
  let loopbackHits=0,lbCtorHits=0;
  Interceptor.attach(at(0x1b2fee8),{onEnter(a){if(!flowOverride)return;a[2]=a[2].or(2);
    try{this.chan=a[1].readPointer();this.st0=this.chan.add(0x28).readU32();
      this.tp=this.chan.add(0x10).readPointer();this.vt=this.tp.isNull()?null:this.tp.readPointer();}catch(e){this.chan=null;}
  },onLeave(r){if(!flowOverride||!this.chan)return;loopbackHits++;
    if(loopbackHits<=32||loopbackHits%256===0){let st1=-1;try{st1=this.chan.add(0x28).readU32();}catch(e){}
      send({s:'loopbackForced',n:loopbackHits,st0:this.st0,st1,ret:r.toInt32(),lr:rel(this.returnAddress),
        transport:rel(this.tp),vt:this.vt?rel(this.vt):null,lbByte:(()=>{try{return this.tp.add(0x3c0).readU8();}catch(e){return -1;}})(),th:Process.getCurrentThreadId()});}
  }});
  Interceptor.attach(at(0x412144c),{onEnter(){if(!flowOverride)return;lbCtorHits++;
    if(lbCtorHits<=16)send({s:'loopbackTransportCreated',n:lbCtorHits,obj:rel(this.context.x0),lr:rel(this.returnAddress),th:Process.getCurrentThreadId()});}});
  send({s:'loopbackForceArmed'});
}
if(NULL_ENTITY_GUARD){
  let nullEntHits=0;
  // Hook the resolver's real entry rather than its one-instruction BL callers.
  // Only the two verified spatial-query callers may use their own zero epilog.
  FASTMEM.add(8).writePointer(at(0x337f800));FASTMEM.add(16).writePointer(at(0x337fa34));
  FASTMEM.add(24).writePointer(at(0x337f470));FASTMEM.add(32).writePointer(at(0x337f3a8));
  Interceptor.attach(at(0x333ae2c),{onEnter:FAST.ne_enter,onLeave:FAST.ne_leave});
  setInterval(()=>{const n=FASTMEM.add(80).readU64().toNumber();if(n!==nullEntHits){nullEntHits=n;send({s:'nullEntityResolverGuard',n});}},30000);
  send({s:'nullEntityGuardArmed',strategy:'resolver-return'});
}
let routeStrt=false,serverToClient=false;
if(ROUTE_LOCAL_HOST_PACKET){
  let reroutes=0,delivered=0;
  const oobSendSite=at(0x3ba1884),reliableSendSite=at(0x3ba1310),replySendSite=at(0x3ba1954),textSendSite=at(0x3ba17ac);
  Interceptor.attach(at(0x3badfa0),{onEnter(a){
    if(!flowOverride)return;
    const fromReply=this.returnAddress.equals(replySendSite);
    const fromText=routeStrt&&this.returnAddress.equals(textSendSite);
    const fromReliable=this.returnAddress.equals(reliableSendSite);
    if(!this.returnAddress.equals(oobSendSite)&&!fromReliable&&!fromReply&&!fromText)return;
    const address=a[0].add(0x10);
    // The connect packet is rewritten to local before the server stores the
    // client address, so a later reliable send is already type 1 on queue 2.
    // Queue 2 is the server's own incoming bucket. The client reads queue 0.
    // Both sides share this send. Queue 2 is the client talking to the server,
    // and looping that back makes the client parse its own packets.
    const toClient=fromReliable&&serverToClient&&address.add(8).readU32()!==2;
    if(address.add(6).readU8()!==3&&!toClient)return;
    if(!fromReply&&!fromText&&!toClient&&address.add(8).readU32()!==2)return;
    if(fromReply&&address.add(8).readU32()!==0)return;
    if(fromText&&address.add(8).readU32()>2)return;
    const queue=address.add(8).readU32();
    // The reliable sender always builds queue 2. That bucket is the server's
    // incoming pump, so a server map message never reaches the client pump,
    // which reads queue 0. Move it after strt_resp has been accepted.
    this.retarget=toClient;
    this.q=queue;
    if(this.retarget)address.add(8).writeU32(0);
    address.add(6).writeU8(1);
    reroutes++;
    if(reroutes<=16)send({s:'localHostPacketRouted',n:reroutes,queue,toQueue:this.retarget?0:queue,fromType:3,toType:1});
  },onLeave(r){
    if(!this.retarget||delivered>=6)return;
    delivered++;
    send({s:'serverPacketToClient',n:delivered,ret:r.toInt32(),queue:this.q});
  }});
  send({s:'localHostPacketRoutingArmed'});
}
if(FORCE_OOB_CMD){
  const oobKeep=[];
  let oobTok=null,slotSeeded=false,clientReplyLogged=false,gsClient=null,gsGate=null,gsArmed=false;
  const replyText=Memory.allocUtf8String('connectResponse');
  const startText=Memory.allocUtf8String('strt_resp');
  const cmdSite=at(0x3cefc4c);
  Interceptor.attach(at(0x3b8d19c),{onEnter(a){
    this.capture=flowOverride&&this.returnAddress.equals(cmdSite);
    this.out=a[1];
  },onLeave(){
    if(!this.capture)return;
    let text='';
    try{text=(this.out.readCString(80)||'').split('\\n')[0].split(' ')[0];}catch(e){text='';}
    if(text.indexOf('strt_cmd')===0)text='strt_cmd';
    oobTok=text;
    send({s:'oobCmd',text});
  }});
  try{Interceptor.attach(at(0x3cefcfc),{onEnter(){
    if(!flowOverride||!oobTok)return;
    if(oobTok!=='getchallenge'&&oobTok!=='connect'&&oobTok!=='stats'&&oobTok!=='strt_cmd')return;
    const p=Memory.allocUtf8String(oobTok);
    oobKeep.push(p);
    this.context.x8=p;
    send({s:'oobCmdForced',text:oobTok});
    oobTok=null;
  }});}catch(e){send({s:'oobCmdHookFailed',error:String(e)});}
  // A local connect (address type 1) never reaches the challenge-slot walk at
  // 0x3cce4e0, so the handler falls through to the unregistered-connection
  // send. Keep the handler on the path that parses the challenge, then enter
  // the walk and seed its first slot with that challenge and this address.
  // The original accept path then sends the real connectResponse.
  try{steerHooks.push(Interceptor.attach(at(0x3ccca68),{onEnter(){
    if(!steerOn())return;
    if(this.context.x26.and(0xff).toUInt32()===0)this.context.x26=ptr(1);
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{steerHooks.push(Interceptor.attach(at(0x3ccd18c),{onEnter(){
    if(!steerOn())return;
    this.context.x26=ptr(0);
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{steerHooks.push(Interceptor.attach(at(0x3ba1518),{onLeave(r){
    if(!steerOn()||!this.returnAddress.equals(at(0x3ccd738)))return;
    r.replace(ptr(0));
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  const walkCaller=at(0x3cce510);
  try{steerHooks.push(Interceptor.attach(at(0x3ba1478),{onEnter(a){
    if(!steerOn()||slotSeeded||!this.returnAddress.equals(walkCaller))return;
    slotSeeded=true;
    const slot=a[1].sub(0x88);
    const challenge=this.context.x21.toUInt32();
    try{slot.add(0x88).writeByteArray(a[0].readByteArray(16));}catch(e){}
    slot.add(0x98).writeU32(challenge);
    slot.add(0xa0).writeU8(0);
    try{
      const src=this.context.x29.sub(0x710).add(0x78);
      slot.add(0xa1).writeByteArray(src.readByteArray(0x15));
    }catch(e){}
    send({s:'challengeSlotSeeded',challenge});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // The seeded slot matches the address and the challenge. The protocol text
  // still fails strcmp, and that miss sends the error at 0x3ccd5cc. A zero
  // result here is the match, and it enters the handler's real accept path.
  try{steerHooks.push(Interceptor.attach(at(0x5334a20),{onLeave(r){
    if(!steerOn()||!this.returnAddress.equals(at(0x3cce530)))return;
    r.replace(ptr(0));
    send({s:'protocolMatched'});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // A matched challenge with queue 2 fails 0x3f02e0c and the handler sends the
  // error. Returning 1 takes the free-slot path at 0x3ccd784, which is where a
  // new client is filled in.
  try{steerHooks.push(Interceptor.attach(at(0x3f02e0c),{onLeave(r){
    if(!steerOn()||!this.returnAddress.equals(at(0x3ccf028)))return;
    r.replace(ptr(1));
    let n=-1;
    try{n=at(0x54cafa8).readPointer().readS32();}catch(e){}
    send({s:'addressAccepted',clients:n});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{steerHooks.push(Interceptor.attach(at(0x3ccd784),{onEnter(){
    if(!steerOn())return;
    send({s:'clientSlotChosen'});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // The free slot then looks up a channel by the address port. A loopback
  // connect has no such channel, and the miss builds another error. The next
  // call only needs the boolean, so report the lookup as found.
  try{steerHooks.push(Interceptor.attach(at(0x3ba22a4),{onLeave(r){
    if(!steerOn()||!this.returnAddress.equals(at(0x3ccd860)))return;
    r.replace(ptr(1));
    send({s:'channelBound'});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // A non-empty result here takes an error string. An empty result continues
  // into the setup that sends connectResponse, once the client byte is 5.
  try{steerHooks.push(Interceptor.attach(at(0x3f0a088),{onLeave(r){
    if(!steerOn()||!this.returnAddress.equals(at(0x3ccebbc)))return;
    r.replace(ptr(0));
    send({s:'setupContinued'});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{steerHooks.push(Interceptor.attach(at(0x3ccee30),{onEnter(){
    if(!steerOn())return;
    try{this.context.x22.add(8).writeU8(5);}catch(e){return;}
    gsClient=this.context.x22;
    send({s:'clientMarkedConnected'});
  }}));}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // State 4 walks the server entries and, with no overlap, keeps index 0xf.
  // That index is what raises the transmission error. Use the first entry.
  try{Interceptor.attach(at(0x15e169c),{onEnter(){
    if(!flowOverride)return;
    const idx=this.context.x23.toUInt32();
    if(idx===0xf)this.context.x23=ptr(0);
    send({s:'state4Exit',idx});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // The host path calls this after a successful connect and it stores client
  // state 3, which is the resend path that raises a dev error. Skip it.
  try{Interceptor.attach(at(0x15d9f58),{onEnter(){
    if(!flowOverride)return;
    this.context.pc=this.returnAddress;
    send({s:'clientResetSkipped',caller:rel(this.returnAddress)});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // An empty follow-up body stores state 3, and state 3's resend raises a dev
  // error. State 5 is the forward step from that same store: it sends strt_cmd.
  try{Interceptor.attach(at(0x15e58cc),{onEnter(){
    if(!flowOverride||this.context.x9.toUInt32()!==3)return;
    this.context.x9=ptr(5);
    send({s:'state5Forced'});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // The store at 0x15e58e0 writes 3 and a register edit there does not stick.
  // Remove the store and write 5 ourselves when that path runs.
  try{
    Memory.patchCode(at(0x15e58e0),4,code=>{code.writeByteArray([0x1f,0x20,0x03,0xd5]);});
    send({s:'stateStoreNopped'});
  }catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let clcWatch=false;
  try{Interceptor.attach(at(0x15e58e0),{onEnter(){
    if(!flowOverride)return;
    let idx=-1;
    try{
      const base=at(0x54bb7e8).readPointer();
      const ctx=this.context;
      const addr=ctx.x8;
      idx=addr.sub(base).toInt32()/0x1ec;
      addr.add(8).writeU32(5);
      // The monitor write-protects the whole page, and workers fault on it.
      if(!clcWatch&&!SEND_GAMESTATE){
        clcWatch=true;
        const word=base.add(8);
        let writes=0;
        MemoryAccessMonitor.enable([{base:word,size:4}],{onAccess(d){
          if(d.operation!=='write'||writes>=8)return;
          writes++;
          send({s:'clcWrite',from:rel(d.from),value:word.readU32()});
        }});
      }
    }catch(e){}
    send({s:'state5Stored',idx});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // Whatever puts the client back at 3 does it after this function has
  // returned. The resend reads the word on entry, so a 3 or 4 there becomes
  // 5 and the resend sends strt_cmd.
  let sawState4=false;
  try{Interceptor.attach(at(0x15e1100),{onEnter(a){
    if(!flowOverride)return;
    try{
      const idx=a[0].toInt32();
      if(idx<0||idx>8)return;
      const base=at(0x54bb7e8).readPointer();
      if(base.isNull())return;
      const word=base.add(idx*0x1ec+8);
      const st=word.readU32();
      if(st===4)sawState4=true;
      if(!sawState4||st!==3)return;
      word.writeU32(5);
      send({s:'statePromoted',from:st,idx});
    }catch(e){}
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x3ba2ccc),{onEnter(a){
    this.strt=false;
    if(!flowOverride)return;
    try{this.strt=(a[1].readCString(12)||'').indexOf('strt')===0;}catch(e){this.strt=false;}
  },onLeave(r){
    if(!this.strt)return;
    send({s:'strtSent',ret:r.toInt32()});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x3ba1708),{onEnter(a){
    routeStrt=false;
    if(!flowOverride)return;
    try{routeStrt=(a[2].readCString(8)||'').indexOf('strt')===0;}catch(e){routeStrt=false;}
  },onLeave(){routeStrt=false;}});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let svStep=0,startReleased=false,worldByte=false,dropsHeld=0;
  const svsPtr=at(0x54d1118).readPointer(),clientsPtr=at(0x54cafb0).readPointer();
  // The tick stores 1 for every byte other than 4, and a client below 5
  // is left out of the snapshot. Let one post-start tick through and
  // store 7, which is the byte the gamestate writer requires, then hold
  // it there.
  try{Interceptor.attach(at(0x3ccf884),{onEnter(){
    if(!flowOverride)return;
    const byte=this.context.x20.toUInt32()&255;
    if((byte===5||byte===7)&&(!startReleased||worldByte))this.context.x20=ptr(0);
    // 0x3ccf854 is the drop function: the store at 0x3ccf91c is the zombie state.
    if(SEND_GAMESTATE&&byte>=5){
      this.context.x20=ptr(0);
      if(dropsHeld<12){dropsHeld++;send({s:'svDropHeld',n:dropsHeld,byte,caller:rel(this.context.lr)});}
    }
    if(svStep>=6)return;
    svStep++;
    send({s:'svTransition',n:svStep,byte,released:startReleased});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let dropCalls=0;
  // evidence: who kicks which client and the reason args, max 16 per process
  try{Interceptor.attach(at(0x3ccf854),{onEnter(a){
    if(!flowOverride||dropCalls>=16)return;
    dropCalls++;
    let why='?';
    try{why=Array.from(new Uint8Array(a[1].readByteArray(16))).map(b=>(b<16?'0':'')+b.toString(16)).join('');}catch(e){}
    let st=-1;try{st=a[0].add(8).readU8();}catch(e){}
    send({s:'svDropCall',n:dropCalls,slot:a[0].sub(clientsPtr).toString(),st,why,lr:rel(this.returnAddress),bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,10).map(rel)});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x3ccf91c),{onEnter(){
    if(!flowOverride||!startReleased||worldByte)return;
    const c=this;c.context.x8=ptr(7);
    worldByte=true;
    send({s:'svByte7'});
    // one-shot: the drop/enterworld seam must be stock code now
    try{send({s:'svSeam',hex:hexdump(at(0x3cd09f0),{length:0x20,header:false,ansi:false}).replace(/\s+/g,' ').slice(0,200)});}catch(e){}
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x15d8a74),{onEnter(){if(flowOverride)send({s:'state6Enter'});}});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let gateHeld=0,mapFollows=0,endAltered=0;
  const noteEndAlter=(site,v)=>{if(!globalThis.__wzmEndAt||endAltered>=12)return;endAltered++;send({s:'endAltered',n:endAltered,site,v,endMs:Date.now()-globalThis.__wzmEndAt});};
  try{Interceptor.attach(at(0x3ba2388),{onLeave(r){
    if(!flowOverride||!startReleased||(r.toInt32()&1)!==0)return;
    r.replace(ptr(1));
    noteEndAlter('3ba2388',0);
    if(gateHeld>=4)return;
    gateHeld++;
    send({s:'chanGateHeld',n:gateHeld});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x369a4b0),{onLeave(r){
    if(!flowOverride||!startReleased||!this.returnAddress.equals(at(0x36a14ac)))return;
    const bit=r.toInt32()&1;
    if(bit===0){r.replace(ptr(1));noteEndAlter('369a4b0',0);}
    if(mapFollows>=4)return;
    mapFollows++;
    send({s:'mapFollow',n:mapFollows,ret:bit});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let type6=0;
  const setX8=(c,v)=>{c.context.x8=v;};
  const getX8=c=>c.context.x8.toUInt32();
  try{Interceptor.attach(at(0x3d0cf84),{onEnter(){
    if(!flowOverride||!startReleased||SEND_GAMESTATE)return;
    let st=0;
    try{st=this.context.x20.add(8).readU8();}catch(e){return;}
    if(st!==1&&st!==5&&st!==7)return;
    if((getX8(this)&255)===0){setX8(this,ptr(1));noteEndAlter('3d0cf84',st);}
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x3cd0c14),{onEnter(){
    if(!flowOverride||!startReleased||SEND_GAMESTATE)return;
    const flag=getX8(this)&255;
    if(flag!==0){setX8(this,ptr(0));noteEndAlter('3cd0c14',flag);}
    if(type6>=4)return;
    type6++;
    send({s:'type6Gate',n:type6,serverFlag:flag});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let type6Writes=0;
  try{Interceptor.attach(at(0x3cd0c44),{onEnter(){
    if(!flowOverride||type6Writes>=6)return;
    type6Writes++;
    if(!globalThis.__wzmEndAt){globalThis.__wzmEndAt=Date.now();globalThis.wzmWatchFiles('endFile',90000,40,globalThis.__wzmEndAt);setTimeout(()=>globalThis.wzmCensus('end'),2000);}
    send({s:'type6Write',n:type6Writes});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let seqSeen=0;
  try{Interceptor.attach(at(0x13972d8),{onEnter(){
    if(!flowOverride||!serverToClient||seqSeen>=(globalThis.__wzmEndAt?20:8))return;
    seqSeen++;
    send({s:'clientSequenced',n:seqSeen,st:getX8(this),endMs:globalThis.__wzmEndAt?Date.now()-globalThis.__wzmEndAt:-1});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let parsed=0;
  try{Interceptor.attach(at(0x15f27a0),{onEnter(){
    if(!flowOverride||parsed>=(globalThis.__wzmEndAt?20:8))return;
    parsed++;
    send({s:'reliableType',n:parsed,type:this.context.x0.toUInt32()&255,endMs:globalThis.__wzmEndAt?Date.now()-globalThis.__wzmEndAt:-1});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let tx=0;
  try{Interceptor.attach(at(0x3d0ca50),{onEnter(){
    if(!flowOverride||!serverToClient||tx>=(globalThis.__wzmEndAt?16:4))return;
    tx++;
    send({s:'serverTransmit',n:tx,endMs:globalThis.__wzmEndAt?Date.now()-globalThis.__wzmEndAt:-1});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  let relSends=0;
  try{Interceptor.attach(at(0x3ba12a4),{onEnter(){
    if(!flowOverride||!serverToClient||relSends>=(globalThis.__wzmEndAt?16:4))return;
    relSends++;
    send({s:'reliableSend',n:relSends,endMs:globalThis.__wzmEndAt?Date.now()-globalThis.__wzmEndAt:-1});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // A server text command reaches 0x15daf98 and that call stores state 3.
  // Leave the client on state 5 so its next resend sends strt_cmd.
  try{Interceptor.attach(at(0x3b8d19c),{onLeave(r){
    if(!flowOverride||!this.returnAddress.equals(at(0x15daf74)))return;
    let text='';
    try{text=(r.readCString(80)||'').split('\\n')[0];}catch(e){text='';}
    send({s:'clientCmd',text});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  try{Interceptor.attach(at(0x15d9fb8),{onEnter(){
    if(!flowOverride||!this.returnAddress.equals(at(0x15daf9c)))return;
    this.context.pc=this.returnAddress;
    send({s:'disconnectIgnored'});
  }});}catch(e){send({s:'connectSteerFailed',error:String(e)});}
  // Queue 2 is drained without the dispatcher when this gate is clear, which
  // drops the client's later packets. Open it only for the server pump.
  FASTMEM.add(40).writePointer(at(0x3cf0908));FASTMEM.add(48).writePointer(at(0x3cf0910));
  try{Interceptor.attach(at(0x3a566d4),{onLeave:FAST.g1_leave});}catch(e){send({s:'dispatchGateFailed',error:String(e)});}
  try{Interceptor.attach(at(0x3a5670c),{onLeave:FAST.g2_leave});}catch(e){send({s:'dispatchGateFailed',error:String(e)});}
  // State 2 only advances on connectResponse. The compare uses the protocol
  // slot, which is empty for this reply, so point it at the command.
  try{Interceptor.attach(at(0x15da2d8),{onEnter(){
    if(!flowOverride)return;
    let st=-1;
    try{const base=at(0x54bb7e8).readPointer();if(!base.isNull())st=base.add(8).readU32();}catch(e){return;}
    if(st===5){
      let cur='';
      try{cur=this.context.x21.readCString(12)||'';}catch(e){cur='';}
      if(cur.indexOf('strt_resp')!==0)return;
      this.context.x21=startText;
      send({s:'strtRespToken'});
      return;
    }
    if(st!==2)return;
    this.context.x21=replyText;
    if(!clientReplyLogged){clientReplyLogged=true;send({s:'clientReplyToken',state:st});}
  }});}catch(e){send({s:'clientReplyHookFailed',error:String(e)});}
  try{Interceptor.attach(at(0x15da5f4),{onEnter(){
    if(!flowOverride)return;
    send({s:'connectResponseAccepted'});
  }});}catch(e){send({s:'clientReplyHookFailed',error:String(e)});}
  try{Interceptor.attach(at(0x15da794),{onEnter(){if(!flowOverride)return;startReleased=true;serverToClient=true;if(gsGate&&gsClient&&!gsArmed){gsArmed=true;gsGate.add(8).writeU64(uint64(gsClient.toString()));gsGate.writeU64(1);}send({s:'strtRespAccepted'});}});}catch(e){send({s:'clientReplyHookFailed',error:String(e)});}
  // The client never sends the sequenced packet that makes 0x3cd4c1c call the
  // gamestate sender. A thunk on the frame call runs the same two calls once,
  // as plain code on the server thread, so the route hook still fires.
  if(SEND_GAMESTATE){
    try{
      const framePatch=at(0x3cf2570);
      const thunk=Memory.alloc(Process.pageSize);
      oobKeep.push(thunk);
      gsGate=Memory.alloc(16);
      gsGate.writeU64(0);
      Memory.protect(thunk,Process.pageSize,'rwx');
      const w=new Arm64Writer(thunk,{pc:thunk});
      w.putPushRegReg('x29','lr');
      for(const[x,y]of[['x0','x1'],['x2','x3'],['x4','x5'],['x6','x7']])w.putPushRegReg(x,y);
      w.putLdrRegAddress('x16',gsGate);
      w.putLdrRegRegOffset('x17','x16',0);
      w.putCbzRegLabel('x17','frame');
      w.putStrRegRegOffset('xzr','x16',0);
      w.putLdrRegAddress('x16',at(0x3d160c0));
      w.putBlrReg('x16');
      w.putLdrRegAddress('x16',gsGate);
      w.putLdrRegRegOffset('x0','x16',8);
      w.putLdrRegAddress('x16',at(0x3cd53bc));
      w.putBlrReg('x16');
      w.putLabel('frame');
      for(const[x,y]of[['x6','x7'],['x4','x5'],['x2','x3'],['x0','x1']])w.putPopRegReg(x,y);
      w.putPopRegReg('x29','lr');
      w.putLdrRegAddress('x16',at(0x3cf10e0));
      w.putBrReg('x16');
      w.flush();
      // A page within branch range is not always free, so the call goes through
      // a veneer in the wiped body after protected stub 38.
      const veneer=at(0x3cd7b20);
      if(!veneer.readU64().equals(0)||!veneer.add(8).readU64().equals(0))throw new Error('veneer padding not empty');
      Memory.patchCode(veneer,16,code=>{const p=new Arm64Writer(code,{pc:veneer});p.putLdrRegAddress('x16',thunk);p.putBrReg('x16');p.flush();});
      Memory.patchCode(framePatch,4,code=>{const p=new Arm64Writer(code,{pc:framePatch});p.putBlImm(veneer);p.flush();});
      let gsTx=0;
      Interceptor.attach(at(0x3cd53bc),{onEnter(){if(flowOverride)send({s:'gamestateSent',byte:this.context.x0.add(8).readU8()});}});
      let svMsgs=0;
      Interceptor.attach(at(0x3cd4c1c),{onEnter(){if(!flowOverride||svMsgs>=6)return;svMsgs++;send({s:'svClientMessage',n:svMsgs});}});
      Interceptor.attach(at(0x3cd0a00),{onEnter(a){
        if(!flowOverride)return;
        const gate=a[0].add(0x280).readU8();
        if(BOTS&&!humanInWorld){humanInWorld=true;
          // remove connect-steering hooks: mid-function patches in 0x3ccc9b0 (e.g. 0x3ccca68) are branch targets
          // for later connects (bots) and jumping into a patch crashes (fault 0x7405176050 from 0x3ccde74)
          let d=0;for(const h of steerHooks){try{h.detach();d++;}catch(e){}}Interceptor.flush();send({s:'humanInWorld',steerHooksRemoved:d});}
        send({s:'clientEnterWorld',gate,state:a[0].add(8).readU8()});
        if(JOIN_ALLIES&&gate===7){a[0].add(0x280).writeU8(2);send({s:'joinAllies',gate});}
      }});
      Interceptor.attach(at(0x3d0ca50),{onLeave(r){
        if(!flowOverride||!this.returnAddress.equals(at(0x3cd59bc))||gsTx>=4)return;
        gsTx++;
        send({s:'gamestateTransmit',n:gsTx,ret:r.toInt32()});
      }});
      send({s:'gamestateThunkArmed'});

    }catch(e){send({s:'connectSteerFailed',error:String(e)});}
  }
  send({s:'oobCmdForceArmed'});
}
if(SEND_GAMESTATE){
  // 0x3b71818 is the only allocator of the player data buffers the server's
  // chunked data lands in. Its task loop waits on online fetches that never
  // finish offline, so do what its success path does at 0x3b71ac8.
  // The resolver hook's onLeave pc edit does not stop 0x337f800 reading a null
  // entity. Check it natively and take the same zero epilog on a null result.
  const nullVeneer=at(0x3cd7b30);
  if(!nullVeneer.readU64().equals(0))throw new Error('veneer padding not empty');
  Memory.patchCode(nullVeneer,36,code=>{
    const w=new Arm64Writer(code,{pc:nullVeneer});
    w.putCbnzRegLabel('x0','entity');
    w.putLdrRegAddress('x16',at(0x337fa34));
    w.putBrReg('x16');
    w.putLabel('entity');
    w.putLdrRegAddress('x16',at(0x333af54));
    w.putBrReg('x16');
    w.flush();
  });
  Memory.patchCode(at(0x337f800),4,code=>{const w=new Arm64Writer(code,{pc:at(0x337f800)});w.putBlImm(nullVeneer);w.flush();});
  const luaVar=at(0x54bcd08).readPointer();
  const uiWitness=(name,x)=>{
    let n=0;
    try{Interceptor.attach(at(x),{onEnter(a){
      n++;
      if(n<=4||n%500===0)send({s:'ui',name,n,a0:a[0].toString(),a1:a[1].toString(),L:luaVar.readPointer().toString(),th:Process.getCurrentThreadId(),lr:rel(this.returnAddress)});
    },onLeave(){if(n<=4||name==='reinit33790e8')send({s:'uiDone',name,n,L:luaVar.readPointer().toString()});}});}catch(e){send({s:'uiWitnessFailed',name,error:String(e)});}
  };
  for(const[name,x]of[['reinit33790e8',0x33790e8],['stateNew3364384',0x3364384],['shutdown33837bc',0x33837bc],['init13d1c28',0x13d1c28],['init138456c',0x138456c]])uiWitness(name,x);
  // 0x15c7bd0 restarts the UI before global has loaded, which is why that call
  // stays skipped. Run the same two calls once the world is up, from the client
  // packet pump on the main thread rather than inside the UI frame.
  let worldAt=0;
  // Kept on the real global: a later host reuses them, so a call already patched
  // to the veneer never lands on freed memory when a host is swapped.
  const __U=(()=>{const g=Object.getPrototypeOf(globalThis);return g.__wzmUi||(g.__wzmUi={});})();
  const uiReuse=!!__U.thunk;
  const uiGate=__U.gate||(__U.gate=Memory.alloc(8));
  uiGate.writeU64(0);
  const uiThunk=__U.thunk||(__U.thunk=Memory.alloc(Process.pageSize));
  if(!uiReuse)Memory.protect(uiThunk,Process.pageSize,'rwx');
  if(!uiReuse){
    const w=new Arm64Writer(uiThunk,{pc:uiThunk});
    w.putPushRegReg('x29','lr');
    for(const[x,y]of[['x0','x1'],['x2','x3'],['x4','x5'],['x6','x7']])w.putPushRegReg(x,y);
    w.putLdrRegAddress('x16',uiGate);
    w.putLdrRegRegOffset('x17','x16',0);
    w.putCbzRegLabel('x17','pump');
    w.putStrRegRegOffset('xzr','x16',0);
    w.putLdrRegAddress('x16',at(0x1384ee4));
    w.putBlrReg('x16');
    w.putLdrRegAddress('x16',at(0x138456c));
    w.putBlrReg('x16');
    w.putLabel('pump');
    for(const[x,y]of[['x6','x7'],['x4','x5'],['x2','x3'],['x0','x1']])w.putPopRegReg(x,y);
    w.putPopRegReg('x29','lr');
    w.putLdrRegAddress('x16',at(0x1397098));
    w.putBrReg('x16');
    w.flush();
  }
  const uiVeneer=at(0x3cd7b58);
  const veneerEmpty=uiVeneer.readU64().equals(0)&&uiVeneer.add(8).readU64().equals(0);
  if(!veneerEmpty&&!uiReuse)throw new Error('veneer padding not empty');
  if(veneerEmpty)Memory.patchCode(uiVeneer,16,code=>{const w=new Arm64Writer(code,{pc:uiVeneer});w.putLdrRegAddress('x16',uiThunk);w.putBrReg('x16');w.flush();});
  for(const site of [0x3a564bc,0x3a5666c]){
    const off=(uiVeneer.sub(at(site)).toInt32()>>2)&0x3ffffff;
    if(at(site).readU32()===((0x94000000|off)>>>0))continue;
    Memory.patchCode(at(site),4,code=>{const w=new Arm64Writer(code,{pc:at(site)});w.putBlImm(uiVeneer);w.flush();});
  }
  let ddlThunk=null;
  if(JOIN_ALLIES){
    const teamCaller=at(0x298f8bc);
    // 0x3cd7598(clientNum) returns the client's party team; 0 offline. Client 0 (you) -> 2.
    // With WZM_BOTS the marker-1 test clients and the first ENEMY_AI genuine marker-2 bots
    // go to team 1; any later marker-2 bot joins team 2 so both sides have bots.
    try{Interceptor.attach(at(0x3cd7598),{onEnter(a){this.cn=a[0].toInt32();},onLeave(r){
      if(!this.returnAddress.equals(teamCaller))return;
      const v=r.toInt32();let want=2,mark=-1;
      if(BOTS&&this.cn!==0){
        want=1;
        try{const c=at(0x54cafb0).readPointer().add(this.cn*8).readPointer();
          mark=c.isNull()?0:c.add(0xb668).readU32();}catch(e){mark=-1;}
        if(mark===2){mark2EnterSeq++;if(ENEMY_AI_RT>=0&&mark2EnterSeq>ENEMY_AI_RT)want=2;}
        send({s:'teamAssign',client:this.cn,mark,markSeq:mark2EnterSeq,team:want});
      }
      if(v===0)r.replace(ptr(want));
      send({s:'teamByte',client:this.cn,was:v,now:v===0?want:v});
    }});}catch(e){send({s:'teamByteFailed',error:String(e)});}
    // 0x362c048 indexes *(0x54bd120) by the word at 0xaffa56c. That word is still
    // -1, so the load reads the header qword 0x100000002 and faults. Client 0's
    // slot is the pointer this same function already loaded at 0x362b7bc.
    const ddlCave=at(0x3cd7b00);
    if(!ddlCave.readU64().equals(0)||!ddlCave.add(8).readU64().equals(0))throw new Error('ddl veneer padding not empty');
    ddlThunk=Memory.alloc(Process.pageSize);
    Memory.protect(ddlThunk,Process.pageSize,'rwx');
    {
      const w=new Arm64Writer(ddlThunk,{pc:ddlThunk});
      w.putPushRegReg('x29','lr');
      w.putLdrRegAddress('x16',at(0x337ef88));
      w.putBlrReg('x16');
      w.putInstruction(0x11000408);
      w.putCbzRegLabel('w8','none');
      w.putBLabel('back');
      w.putLabel('none');
      w.putInstruction(0x2a1f03e0);
      w.putLabel('back');
      w.putPopRegReg('x29','lr');
      w.putRet();
      w.flush();
    }
    Memory.patchCode(ddlCave,16,code=>{const w=new Arm64Writer(code,{pc:ddlCave});w.putLdrRegAddress('x16',ddlThunk);w.putBrReg('x16');w.flush();});
    Memory.patchCode(at(0x362c038),4,code=>{const w=new Arm64Writer(code,{pc:at(0x362c038)});w.putBlImm(ddlCave);w.flush();});
    let updates=0;
    Interceptor.attach(at(0x362b740),{onEnter(a){
      if(updates>=2)return;
      updates++;
      const client=a[0].toInt32();
      const info={client,slot:'unread'};
      try{info.slot=at(0x54bd120).readPointer().add(client*8).readPointer().toString();}catch(e){info.slot=String(e);}
      try{
        const ps=at(0x54bfb78).readPointer().readPointer().add(client*0x31270);
        info.team=ps.add(0x7f20).readU8();
        info.pm=ps.add(0x10).readU32();
      }catch(e){info.ps=String(e);}
      try{info.spawn=at(0x54cafb0).readPointer().readPointer().add(client*0x8fad8).add(0xb668).readU32();}catch(e){info.spawnErr=String(e);}
      send({s:'playerUpdate',info});
    }});
    let ddlLogged=0;
    Interceptor.attach(at(0x362c03c),{onEnter(){
      if(ddlLogged>=3)return;
      ddlLogged++;
      send({s:'ddlIndex',w0:this.context.x0.toInt32()});
    }});
  }
  Interceptor.attach(at(0x3cd0a00),{onEnter(a){
    if(!flowOverride||worldAt)return;
    worldAt=Date.now();
    for(const [t,d] of [['spawn5',5000],['spawn60',60000],['spawn180',180000]])setTimeout(()=>globalThis.wzmCensus(t),d);
    globalThis.wzmGrpInstall();
    for(const [t,d] of [['g12',12000],['g60',60000],['g150',150000],['g300',300000]])setTimeout(()=>{globalThis.__wzmGrpDue=t;},d);
    if(JOIN_ALLIES){
      try{
        const client=a[0];
        const base=at(0x54cafb0).readPointer().readPointer();
        const delta=client.sub(base).toUInt32();
        const index=delta/0x8fad8;
        const members=at(0x613a4f0).add(0x20f8).readPointer();
        if(!Number.isInteger(index)||index>=18||members.isNull())send({s:'partyMember',index,delta,members:members.toString()});
        else{
        const slot=members.add(index*0x240);
        const info={index,state:slot.add(0x1f2).readU8(),team:slot.add(0x1e0).readU32(),obj:slot.add(0x1f8).readPointer().toString()};
        if(!slot.add(0x1f8).readPointer().isNull()&&(info.state!==4||info.team===0)){
          slot.add(0x1f2).writeU8(4);
          if(info.team===0)slot.add(0x1e0).writeU32(2);
          info.wrote=true;
          info.state=slot.add(0x1f2).readU8();
          info.team=slot.add(0x1e0).readU32();
        }
        send({s:'partyMember',info});
        }
        try{
          const obj=client.add(0x6c0).readPointer();
          const spawn=client.add(0xb668).readU32();
          send({s:'spawnState',was:spawn,obj:obj.toString()});
        }catch(e){send({s:'spawnStateFailed',error:String(e)});}
      }catch(e){send({s:'partyMemberFailed',error:String(e)});}
    }
    if(UI_RETRY&&!UI_WAIT_ASSET)setTimeout(()=>{uiGate.writeU64(1);send({s:'uiRetryArmed'});},UI_RESTART_DELAY_MS);
    // LUIStartup's in-game branch requires LuaFile K29. The game's loader 0x33285f8 finds it with
    // 0x19a9930(0x4b, hash, 0) and fails silently while its zone is still loading. Wait for it.
    if(UI_RETRY&&UI_WAIT_ASSET){
      const find=new NativeFunction(at(0x19a9930),'pointer',['int','uint64','int']);
      let polls=0;
      const t=setInterval(()=>{
        polls++;
        let h=ptr(0);try{h=find(0x4b,uint64('0x56794f44b636e9f1'),0);}catch(e){send({s:'uiAssetPollFailed',e:''+e});clearInterval(t);return;}
        if(polls<=3||polls%10===0||!h.isNull())send({s:'uiAssetPoll',polls,found:!h.isNull(),ms:Date.now()-worldAt});
        if(!h.isNull()||polls>=180){clearInterval(t);setTimeout(()=>{uiGate.writeU64(1);send({s:'uiRetryArmed',afterAsset:!h.isNull()});},1000);}
      },1000);
    }
  }});
  Interceptor.attach(at(0x1384ee4),{onEnter(){if(worldAt)send({s:'uiPrepareEnter'});}});
  Interceptor.attach(at(0x138456c),{onEnter(){if(worldAt)send({s:'uiRestartEnter'});},onLeave(){if(worldAt)send({s:'uiRestartReturned',L:luaVar.readPointer().toString()});}});
  if(MATCH_PROBE){
    const probeSrc=[
      "local out={}",
      "local seen={}",
      "local function relevant(s) s=tostring(s):lower(); return s:find('team') or s:find('spectat') or s:find('spawn') or s:find('class') or s:find('alive') end",
      "local function walk(t,path,depth)",
      " if type(t)~='table' or seen[t] or depth>4 or #out>80 then return end",
      " seen[t]=true",
      " for k,v in pairs(t) do",
      "  local n=tostring(k); local p=path..'.'..n",
      "  if type(v)=='table' and type(v.GetValue)=='function' then",
      "   if relevant(p) then local ok,x=pcall(v.GetValue,v,0); out[#out+1]=p..'='..(ok and tostring(x) or 'ERROR') end",
      "  elseif type(v)=='table' then walk(v,p,depth+1)",
      "  elseif type(v)=='function' and relevant(n) then out[#out+1]=p..'=function' end",
      " end",
      "end",
      "walk(DataSources and DataSources.inGame,'inGame',0)",
      "out[#out+1]='inGameType='..type(DataSources and DataSources.inGame)",
      "local cmds=LUI and LUI.Commands and LUI.Commands.InGame",
      "if type(cmds)=='table' then for k,v in pairs(cmds) do if relevant(k) then out[#out+1]='cmd.'..tostring(k)..'='..type(v) end end end",
      "table.sort(out); return table.concat(out,' | ')"
    ].join('\\n');
    const probeSrc2=MATCH_LUA_OVERRIDE||probeSrc;
    const load=new NativeFunction(at(0x4490778),'int',['pointer','pointer','uint64','pointer','pointer']);
    const pcallk=new NativeFunction(at(0x4486bc4),'int',['pointer','int','int','int']);
    const tostr=new NativeFunction(at(0x4483720),'pointer',['pointer','int','pointer']);
    const probeName=Memory.allocUtf8String('=wzm_match_probe');
    const probeBuf=Memory.allocUtf8String(probeSrc2);
    const steps=(MATCH_LUA_STEPS||[[MATCH_LUA_DELAY,probeSrc2]]).map(([d,src],i)=>({d,i,buf:Memory.allocUtf8String(src),n:unescape(encodeURIComponent(src)).length}));
    let stepAt=0,endStep=0,setStep=0;
    const SET_SRC='local S=rawget(_G,[[_WZM_SET]]) local first=false if not S then S={prev={}} rawset(_G,[[_WZM_SET]],S) first=true end local want={[[squad]],[[team]],[[maxplayer]],[[numplayer]],[[playercount]],[[players]],[[numteams]],[[loadout]],[[drop]],[[buy]],[[kiosk]],[[cash]],[[plunder]],[[contract]],[[bot]],[[lives]],[[redeploy]]} local function rel(k) k=string.lower(tostring(k)) for _,w in ipairs(want) do if k:find(w,1,true) then return true end end return false end local o,vis,n={},0,0 local function walk(t,p,d,hit) if vis>9000 or type(t)~=[[table]] then return end vis=vis+1 if type(t.GetValue)==[[function]] then if hit then n=n+1 local ok,v=pcall(t.GetValue,t,0) local s=ok and string.sub(tostring(v),1,32) or [[err]] if first then if #o<200 then o[#o+1]=p..[[=]]..s end elseif S.prev[p]~=s and #o<200 then o[#o+1]=p..[[:]]..tostring(S.prev[p])..[[>]]..s end S.prev[p]=s end return end if d>6 then return end for k,v in pairs(t) do if type(v)==[[table]] and not tostring(k):find([[killcam]],1,true) and not tostring(k):find([[gulag]],1,true) then walk(v,p..[[.]]..tostring(k),d+1,hit or rel(k)) end end end local D=DataSources if type(D)==[[table]] then walk(D.inGame,[[inGame]],0,false) walk(D.alwaysLoaded,[[alwaysLoaded]],0,false) end return [[set probe ]]..(first and [[all]] or [[changed]])..[[: values ]]..n..[[ visited ]]..vis..[[ | ]]..table.concat(o,[[ ; ]])';
    const END_SRC='local S=rawget(_G,[[_WZM_END]]) local first=false if not S then S={prev={}} rawset(_G,[[_WZM_END]],S) first=true end local want={[[winner]],[[circle]],[[cinem]],[[camera]],[[podium]],[[exfil]],[[outro]],[[placement]],[[victor]],[[squadsleft]],[[playersleft]],[[alive]],[[endgame]],[[matchend]],[[gameend]],[[aar]],[[skip]],[[bink]]} local function rel(k) k=string.lower(tostring(k)) for _,w in ipairs(want) do if k:find(w,1,true) then return true end end return false end local o,vis,n={},0,0 local function walk(t,p,d,hit) if vis>9000 or type(t)~=[[table]] then return end vis=vis+1 if type(t.GetValue)==[[function]] then if hit then n=n+1 local ok,v=pcall(t.GetValue,t,0) local s=ok and string.sub(tostring(v),1,32) or [[err]] if first then if #o<160 then o[#o+1]=p..[[=]]..s end elseif S.prev[p]~=s and #o<160 then o[#o+1]=p..[[:]]..tostring(S.prev[p])..[[>]]..s end S.prev[p]=s end return end if d>6 then return end for k,v in pairs(t) do if type(v)==[[table]] and not tostring(k):find([[killcam]],1,true) and not tostring(k):find([[gulag]],1,true) then walk(v,p..[[.]]..tostring(k),d+1,hit or rel(k)) end end end local D=DataSources if type(D)==[[table]] then walk(D.inGame,[[inGame]],0,false) walk(D.alwaysLoaded,[[alwaysLoaded]],0,false) end local m={} local R=LUI and LUI.primaryRoot if R then local ok,c=pcall(R.getFirstChild,R) while ok and c and #m<30 do local okid,id=pcall(function() return c.id end) local okv,vis2=pcall(function() return c:getAlpha() end) m[#m+1]=tostring(okid and id)..[[@]]..tostring(okv and vis2) ok,c=pcall(c.getNextSibling,c) end end return [[end probe ]]..(first and [[all]] or [[changed]])..[[: values ]]..n..[[ visited ]]..vis..[[ | menus ]]..table.concat(m,[[,]])..[[ | ]]..table.concat(o,[[ ; ]])';
    const END_AT=[1000,13000,26000,40000];
    const endStepDef={buf:Memory.allocUtf8String(END_SRC),n:END_SRC.length};
    const SET_AT=[];
    const setStepDef={buf:Memory.allocUtf8String(SET_SRC),n:SET_SRC.length};
    Interceptor.attach(at(0x337c1c0),{onEnter(){
      if(!worldAt||globalThis.wzmFrontend)return;
      const endT=globalThis.__wzmEndAt;
      const endDue=endT&&endStep<END_AT.length&&Date.now()-endT>=END_AT[endStep];
      const setDue=!endDue&&setStep<SET_AT.length&&Date.now()-worldAt>=SET_AT[setStep];
      if(!endDue&&!setDue&&(stepAt>=steps.length||Date.now()-worldAt<steps[stepAt].d))return;
      const L=luaVar.readPointer();
      if(L.isNull())return;
      const st=endDue?Object.assign({i:'end'+endStep++},endStepDef):setDue?Object.assign({i:'set'+setStep++},setStepDef):steps[stepAt++];
      const top=L.add(0x28).readPointer();
      let text='';
      try{
        const rc=load(L,st.buf,st.n,probeName,ptr(0));
        const pc=rc===0?pcallk(L,0,1,0):-1;
        const s=tostr(L,-1,ptr(0));
        text=s.isNull()?'':(s.readCString()||'');
        if(endDue||setDue){for(let i=0;i<text.length&&i<12800;i+=700)send({s:'matchProbe',step:st.i,part:i/700,endMs:endT?Date.now()-endT:-1,text:text.slice(i,i+700)});}
        else send({s:'matchProbe',step:st.i,load:rc,pcall:pc,ms:Date.now()-worldAt,text});
        if(!setDue&&pc===0&&text.includes('spec=false')&&typeof globalThis.wzmBotArm==='function')globalThis.wzmBotArm();
      }catch(e){send({s:'matchProbeFailed',step:st.i,error:String(e)});}
      try{L.add(0x28).writePointer(top);}catch(e){}
    }});
  }
  let luaErrors=0;
  // Perf: ~750 calls/s; Lua error trace only, off in quiet play.
  if(!QUIET)try{Interceptor.attach(at(0x1699b80),{onEnter(a){
    if(luaErrors>=24||!this.returnAddress.equals(at(0x3362f54)))return;
    luaErrors++;
    let text='';
    try{text=a[3].readUtf8String(700)||'';}catch(e){try{text=a[3].readCString(700)||'';}catch(e2){text='unreadable';}}
    send({s:'luaError',n:luaErrors,text});
  }});}catch(e){send({s:'uiWitnessFailed',name:'luaError',error:String(e)});}
  const dataKeep=[uiThunk,ddlThunk];
  let lastLevel=-1;
  // 0x199f51c builds the zone list. A true result from 0x37a0e18 at 0x199f7e4
  // leaves out code_post_gfx, global, ingame and ingame_mp.
  // Perf: ~4.9k calls/s; only matters with LOAD_CLIENT_ZONES, else trace only.
  if(LOAD_CLIENT_ZONES||!QUIET)try{Interceptor.attach(at(0x37a0e18),{onLeave(r){
    if(!this.returnAddress.equals(at(0x199f7e4)))return;
    send({s:'zoneListGate',ret:r.toInt32()&1});
  }});
  Interceptor.attach(at(0x199fb60),{onEnter(a){send({s:'zoneQueued',name:a[1].readCString()});}});}catch(e){send({s:'uiWitnessFailed',name:'zones',error:String(e)});}
  setInterval(()=>{const v=at(0xc11a688).readS32();if(v!==lastLevel){lastLevel=v;send({s:'levelState',v});}},250);
  let dataDone=false;
  Interceptor.attach(at(0x15d8a74),{onEnter(){
    if(!flowOverride||dataDone)return;
    dataDone=true;
    const table=at(0x54bcb10).readPointer();
    const size=at(0xc13b090).readU32();
    for(const group of [0,1]){
      const entry=table.add(group*0x248);
      if(!entry.readPointer().isNull())continue;
      const buffer=Memory.alloc(0x66000);
      dataKeep.push(buffer);
      entry.writePointer(buffer);
      entry.add(8).writeU32(size);
    }
    send({s:'playerDataPrepared',size,slots:[table.readPointer().toString(),table.add(0x248).readPointer().toString()]});
  }});
}
{let _wzmLastSt=-1;Interceptor.attach(at(0x15e1100),{onEnter(a){try{const _i=a[0].toInt32();if(_i<0||_i>8)return;const _b=at(0x54bb7e8).readPointer();if(_b.isNull())return;const _v=_b.add(_i*0x1ec+8).readU32();if(_v!==_wzmLastSt){_wzmLastSt=_v;send({s:'clState',state:_v,idx:_i,at:Date.now()});}}catch(e){}}});send({s:'clStateArmed'});}
Interceptor.attach(at(0x199efac),{onEnter(a){send({s:'zoneList',map:safe(a[0]),flag:a[1].toInt32()});}});
Interceptor.attach(at(0x3abb5b4),{onEnter(a){send({s:'levelRequest',map:safe(a[0])});}});
// Mode feature test: log the bit-77 checks (the map-load decision in party start 0x1625510).
let featN=0;
// Perf: ~51k calls/s in a match; trace only, so off in quiet play.
if(!QUIET)Interceptor.attach(at(0x3ab13f4),{onEnter(a){this.b=a[0].toInt32();},onLeave(r){if(this.b!==77||++featN>12)return;
  send({s:'feature77',mode:at(0xc115ea8).readU8(),table:modeTable().toString(),r:r.toInt32()&1,lr:rel(this.returnAddress)});}});
Interceptor.attach(at(0x199efac),{onEnter(){send({s:'zoneListCaller',lr:rel(this.returnAddress),mode:at(0xc115ea8).readU8()});}});
Interceptor.attach(at(0x12a1104),{onEnter(a){send({s:'FATAL',code:(a[0].toUInt32()>>>0).toString(16),arg:(safe(a[2])||'').split('\ufffd')[0],lr:rel(this.context.lr)});}});
Interceptor.attach(at(0x3a55cc4),{onEnter(a){send({s:'comError',code:a[0].toInt32(),fmt:(safe(a[1])||'').split('\ufffd')[0].slice(0,40),a2:(safe(a[2])||a[2].toString()).split('\ufffd')[0].slice(0,120),model:this.context.lr.equals(at(0x35fcf34))?(safe(this.context.sp.add(0x210))||'?').slice(0,160):undefined,lr:rel(this.context.lr)});}});
Interceptor.attach(at(0x375ab30),{onEnter(a){send({s:'sessionError',hash:a[1].toString(),lr:rel(this.context.lr)});}});
if(!QUIET)Interceptor.attach(at(0x3663500),{onEnter(a){if(!flowOverride)return;const t=a[1].toInt32(),e=at(0xb1beb40).add(t*0x340),n=e.add(0x58).readU32();const es=[];for(let i=0;i<n;i++){const q=e.add(i*32+0x60);const v=q.readPointer();es.push([rel(v),safe(q.add(8).readPointer())]);}send({s:'stackPop',ctx:t,arg:rel(a[0]),depth:n,entries:es,lr:rel(this.returnAddress)});}});
if(!QUIET)for(const[n,x]of[['s3a876a0',0x3a876a0],['s3ce70b8b',0x392d054],['s2e8dd0c',0x2e8dd0c],['s3a566d4_',0x15d8780],['s138462c',0x138462c],['s3a61660',0x3a61660],['s13ce534',0x13ce534]])Interceptor.attach(at(x),{onEnter(){if(flowOverride)send({s:n});}});
if(!QUIET)for(const[n,x]of[['s13ce274',0x13ce274],['s13c20bc',0x13c20bc],['s1ab0e50',0x1ab0e50],['s13c7960',0x13c7960],['s199f97c',0x199f97c],['s28f839c',0x28f839c],['s15c7bd0',0x15c7bd0],['s3655138',0x3655138],['s2b0e1c4',0x2b0e1c4],['s19addf4',0x19addf4],['s15fb6e0',0x15fb6e0],['s19ade38',0x19ade38],['s2b0d0f0',0x2b0d0f0],['s367c818',0x367c818],['s2b0efcc',0x2b0efcc],['s2064cc8',0x2064cc8],['s2949874',0x2949874],['s1f0db10',0x1f0db10],['s3ce7054',0x3ce7054],['s294982c',0x294982c],['s3a566d4',0x3a566d4],['s3ab285c',0x3ab285c],['s3ab2960',0x3ab2960],['s3a54618',0x3a54618],['s19ae_zoneBegin',0x199ef98],['s3cbd030',0x3cbd030],['s3beecec',0x3beecec]])try{Interceptor.attach(at(x),{onEnter(){if(flowOverride)send({s:n});}});}catch(e){send({s:'noHook',n});}
for(const n of['exit','_exit','abort','__cxa_throw','raise'])try{const f=Module.findGlobalExportByName(n);if(f)Interceptor.attach(f,{onEnter(){if(flowOverride)send({s:'libc_'+n,th:Process.getCurrentThreadId(),bt:Thread.backtrace(this.context,Backtracer.FUZZY).slice(0,10).map(rel)});}});}catch(e){}
const protectionStubs=[[0x139a7d4, 31], [0x1e1ee74, 42], [0x1e51580, 30], [0x1e51644, 33], [0x20dbea4, 39], [0x20dc920, 32], [0x22271b0, 36], [0x23ec8f8, 55], [0x255c5f4, 11], [0x26f0064, 12], [0x2770020, 14], [0x279e694, 26], [0x27a4128, 8], [0x27d6070, 16], [0x27d6188, 5], [0x27e330c, 21], [0x27e3398, 22], [0x27fac0c, 23], [0x2814f2c, 0], [0x2814fdc, 25], [0x2815528, 19], [0x287e900, 46], [0x28d5354, 15], [0x28eafa8, 59], [0x2900994, 52], [0x2903c24, 4], [0x290cb3c, 57], [0x292d784, 43], [0x2930594, 9], [0x2938400, 10], [0x2938528, 17], [0x293853c, 2], [0x2949790, 41], [0x298789c, 20], [0x298b108, 34], [0x29c1a58, 56], [0x29c4bb0, 35], [0x29c5080, 24], [0x29de998, 53], [0x2a0df4c, 3], [0x2a1a144, 1], [0x2a1a4bc, 60], [0x2a1a90c, 54], [0x2a20568, 37], [0x33e99f0, 13], [0x33ead9c, 18], [0x33eedb0, 6], [0x3497e20, 47], [0x349a914, 45], [0x34b882c, 44], [0x35128b8, 48], [0x351e858, 49], [0x3520d0c, 50], [0x3523a20, 51], [0x36709c8, 7], [0x379507c, 58], [0x3a7f3a0, 27], [0x3af171c, 28], [0x3bfccc0, 29], [0x3cd646c, 40], [0x3cd7af0, 38]];
// Read-only discriminator: stub53 gets a 0xe0-stride allocated object (x0),
// NOT the arena header (x19). Record both before the virtualized call.
const boundedHex=(p,n)=>{try{return Array.from(new Uint8Array(p.readByteArray(n))).map(v=>v.toString(16).padStart(2,'0')).join('');}catch(e){return 'unreadable';}};
let stubHooks=0;if(!QUIET)for(const[x,n]of protectionStubs)try{if((BYPASS_STUB53&&n===53)||(BYPASS_STUB60&&n===60))continue;Interceptor.attach(at(x),{onEnter(){if(!flowOverride)return;send({s:'stubIn',idx:n,th:Process.getCurrentThreadId(),lr:rel(this.context.lr)});if(n===53){this.stub53Object=this.context.x0;send({s:'stub53ObjectBefore',object:this.context.x0.toString(),arena:this.context.x19.toString(),objectHex:boundedHex(this.context.x0,0xe0),arenaHeaderHex:boundedHex(this.context.x19,0x30)});}},onLeave(){if(!flowOverride)return;if(n===53)send({s:'stub53ObjectAfter',object:this.stub53Object?this.stub53Object.toString():null,objectHex:this.stub53Object?boundedHex(this.stub53Object,0xe0):null});send({s:'stubOut',idx:n});}});stubHooks++;}catch(e){}
send({s:'stubHooks',ok:stubHooks,of:protectionStubs.length});
const classify=p=>{try{const m=Process.findModuleByAddress(p);if(!m)return 'heap/anon '+p;const off=p.sub(m.base);return m.name+'+'+off+(m.name==='libgame.so'?(off.compare(0x10a7000)<0?' <.text?>':' <data>'):'');}catch(e){return 'bad';}};
if(!QUIET)Interceptor.attach(at(0x29b6ae0),{onEnter(a){if(!flowOverride)return;this.triggerPhase=true;const hx=(p,n)=>{try{return Array.from(new Uint8Array(p.readByteArray(n))).map(x=>x.toString(16).padStart(2,'0')).join('');}catch(e){return 'bad';}};send({s:'trigger29b6ae0',x0:classify(a[0]),x1:classify(a[1]),w2:a[2].toInt32(),w3:a[3].toInt32(),x0hex:hx(a[0],64),x1hex:hx(a[1],160)});}});
if(!QUIET)Interceptor.attach(at(0x365eba0),{onEnter(a){this.src=a[0];this.n=a[1];},onLeave(r){if(flowOverride&&this.triggerPhase)send({s:'alloc365',src:classify(this.src),n:this.n.toInt32(),ret:classify(r)});}});
Process.setExceptionHandler(d=>{const pc=d.context.pc;const m=Process.findModuleByAddress(pc);if(m&&m.name==='libgame.so')send({s:'FAULT',pc:rel(pc),fault:d.address?d.address.toString():null,x0:d.context.x0.toString(),lr:rel(d.context.lr),bt:Thread.backtrace(d.context,Backtracer.FUZZY).slice(0,8).map(rel)});return false;});
function zones(){const o=[];let n=at(0xc0e4d78).readPointer();for(let i=0;i<14&&!n.isNull();i++){o.push(n.add(0x20).readU8()+':'+n.add(0x2a).readCString()+'>'+n.add(0xea).readCString());n=n.add(0x10).readPointer();}return o;}
rpc.exports={go(m,g,e){if(!globalThis.__wzmFdOn){globalThis.__wzmFdOn=1;globalThis.wzmFdPoll(150000,'start');}if(!globalThis.__wzmStartFiles){globalThis.__wzmStartFiles=Date.now();globalThis.wzmWatchFiles('startFile',240000,150,globalThis.__wzmStartFiles);}if(e!==undefined&&e!==null)ENEMY_AI_RT=e;pending={map:m,gametype:g};matchRequest=pending;return 1;},snap(){let clc0=-2;try{const q=at(0x54bb7e8).readPointer();clc0=q.isNull()?-1:q.add(8).readU32();}catch(e){}let netState=-2;try{netState=at(0x67efe20).readU32();}catch(e){}return{level:at(0xc11a688).readS32(),mode:at(0xc115ea8).readU8(),cls:at(0xcdcd768).readU32(),clc0,netState,zones:zones()};}};

// WZM_LUI_SEND="name:value@ms,name:value@ms,...": queue LUI menu responses the
// way the real menus do (0x21cca38(client 0, name, value) -> reliable
// \`lui <index> <value> <session>\`), with no menu open. Each item fires once,
// <ms> after client connection word 0 first reads 8. The call runs from the UI
// frame's own caller (bl 0x337c1c0 at 0x337d25c), not inside a Frida callback.
// The server side already turns these into luinotifyserver(name, value) on the
// player entity (verified 4 Nov t042051 for team_select).
// class_select:__WZM_CLASS_INDEX__@22000 is replaced by host_spawn.py.
{
 const spec='class_select:__WZM_CLASS_INDEX__@22000'.split(',').filter(x=>x).map(x=>{
  const m=/^([A-Za-z0-9_]+):(-?\\d+)@(\\d+)$/.exec(x.trim());
  if(!m)throw new Error('bad WZM_LUI_SEND item '+x);
  return {name:m[1],value:parseInt(m[2]),at:parseInt(m[3]),done:false};
 });
 send({s:'luiSendArmed',items:spec.map(i=>i.name+':'+i.value+'@'+i.at)});
 const site=at(0x337d25c);
 const word=site.readU32();
 let imm=word&0x03ffffff;
 if((word>>>26)!==0x25)throw new Error('ui frame site is not a bl');
 if(imm&0x02000000)imm-=0x04000000;
 if(!site.add(imm*4).equals(at(0x337c1c0)))throw new Error('ui frame bl target changed (another frame patch loaded?)');
 const cave=at(0x3cd7b10);
 if(!cave.readU64().equals(0)||!cave.add(8).readU64().equals(0))throw new Error('frame veneer padding not empty');
 const page=Memory.alloc(Process.pageSize);
 Memory.protect(page,Process.pageSize,'rwx');
 const flag=page.add(0xc00), valueSlot=page.add(0xc04), nameBuf=page.add(0xc40);
 flag.writeU8(0);
 const w=new Arm64Writer(page,{pc:page});
 w.putPushRegReg('x29','lr');
 w.putPushRegReg('x0','x1');
 w.putPushRegReg('x2','x3');
 w.putPushRegReg('x4','x5');
 w.putPushRegReg('x6','x7');
 w.putLdrRegAddress('x16',flag);
 w.putInstruction(0x39400208);          // ldrb w8, [x16]
 w.putCbzRegLabel('w8','orig');
 w.putInstruction(0x3900021f);          // strb wzr, [x16]
 w.putInstruction(0xb9400602);          // ldr w2, [x16, #4]
 w.putInstruction(0x2a1f03e0);          // mov w0, wzr
 w.putLdrRegAddress('x1',nameBuf);
 w.putLdrRegAddress('x16',at(0x21cca38));
 w.putBlrReg('x16');
 w.putLabel('orig');
 w.putPopRegReg('x6','x7');
 w.putPopRegReg('x4','x5');
 w.putPopRegReg('x2','x3');
 w.putPopRegReg('x0','x1');
 w.putLdrRegAddress('x16',at(0x337c1c0));
 w.putBlrReg('x16');
 w.putPopRegReg('x29','lr');
 w.putRet();
 w.flush();
 Memory.patchCode(cave,16,code=>{const p=new Arm64Writer(code,{pc:cave});p.putLdrRegAddress('x16',page);p.putBrReg('x16');p.flush();});
 Memory.patchCode(site,4,code=>{const p=new Arm64Writer(code,{pc:site});p.putBlImm(cave);p.flush();});
 let readyAt=0;
 Interceptor.attach(at(0x337c1c0),{onEnter(){
  if(flag.readU8())return;               // previous item not consumed yet
  let conn=-1;
  try{conn=at(0x54bb7e8).readPointer().add(8).readU32();}catch(e){return;}
  if(conn!==8)return;
  if(!readyAt){readyAt=Date.now();return;}
  const t=Date.now()-readyAt;
  const it=spec.find(i=>!i.done&&t>=i.at);
  if(!it)return;
  it.done=true;
  nameBuf.writeUtf8String(it.name);
  valueSlot.writeS32(it.value);
  flag.writeU8(1);
  send({s:'luiSendFired',name:it.name,value:it.value,t});
 }});
 globalThis.luiSendPage=page;
 globalThis.luiSendReset=(cls)=>{readyAt=0;for(const i of spec){i.done=cls===-1&&i.name==='class_select';if(i.name==='class_select'&&Number.isInteger(cls)&&cls>=0)i.value=cls;}send({s:'luiSendReset',items:spec.map(i=>i.name+':'+i.value+'@'+i.at)});};
}

globalThis.WZM_GFX_ENV=Object.assign({}, {pct:75}, globalThis.WZM_GFX_ENV||{});

`;
  // Verdansk = same host + data pack installed marks
  var HOST_VERDANSK_EXTRA = `
globalThis.WZM_PACK_FILES=["zone/ara_maps_sierra-00000.xsub", "zone/ara_maps_sierra.xpak", "zone/ara_mp_mgl_wz2_sierra.ff", "zone/deu_maps_sierra-00000.xsub", "zone/deu_maps_sierra.xpak", "zone/deu_mp_mgl_wz2_sierra.ff", "zone/eng_maps_sierra-00000.xsub", "zone/eng_maps_sierra.xpak", "zone/eng_mp_mgl_wz2_sierra.ff", "zone/ens_maps_sierra-00000.xsub", "zone/ens_maps_sierra.xpak", "zone/ens_mp_mgl_wz2_sierra.ff", "zone/fra_maps_sierra-00000.xsub", "zone/fra_maps_sierra.xpak", "zone/fra_mp_mgl_wz2_sierra.ff", "zone/jp_maps_sierra-00000.xsub", "zone/jp_maps_sierra.xpak", "zone/jp_maps_sierra_device_base_cdn.xpak", "zone/jp_maps_sierra_device_low-00000.xsub", "zone/jp_maps_sierra_device_low.xpak", "zone/jp_maps_sierra_device_low_cdn.xpak", "zone/jp_mp_mgl_wz2_sierra.ff", "zone/jpf_maps_sierra-00000.xsub", "zone/jpf_maps_sierra.xpak", "zone/jpf_mp_mgl_wz2_sierra.ff", "zone/jpp_maps_sierra-00000.xsub", "zone/jpp_maps_sierra.xpak", "zone/jpp_mp_mgl_wz2_sierra.ff", "zone/maps_sierra-00000.xsub", "zone/maps_sierra.xpak", "zone/maps_sierra_cdn.xpak", "zone/maps_sierra_device_base-00000.xsub", "zone/maps_sierra_device_base.xpak", "zone/maps_sierra_device_base_cdn.xpak", "zone/maps_sierra_device_low-00000.xsub", "zone/maps_sierra_device_low.xpak", "zone/maps_sierra_device_low_cdn.xpak", "zone/maps_sierra_shader_alq-00000.xsub", "zone/maps_sierra_shader_alq.xpak", "zone/maps_sierra_shader_default-00000.xsub", "zone/maps_sierra_shader_default.xpak", "zone/maps_sierra_shader_gcn-00000.xsub", "zone/maps_sierra_shader_gcn.xpak", "zone/maps_sierra_shader_lqnf16-00000.xsub", "zone/maps_sierra_shader_lqnf16.xpak", "zone/maps_sierra_shader_nf16-00000.xsub", "zone/maps_sierra_shader_nf16.xpak", "zone/maps_sierra_shader_nsplg-00000.xsub", "zone/maps_sierra_shader_nsplg.xpak", "zone/mp_infil_br_sierra_cer_s3_mgl_tr.ff", "zone/mp_infil_sierra_ending_cer_s3_mgl_tr.ff", "zone/mp_mgl_wz2_sierra.ff", "zone/mp_mgl_wz2_sierra_cg_00_0234_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0235_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0236_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0237_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0238_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0239_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0240_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0241_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0242_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0243_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0244_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0245_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0246_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0247_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0248_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0249_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0264_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0266_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0267_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0268_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0269_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0270_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0271_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0272_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0273_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0274_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0275_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0276_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0277_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0278_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0279_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0280_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0281_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0296_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0297_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0298_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0299_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0300_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0301_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0302_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0303_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0304_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0305_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0306_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0307_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0308_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0309_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0310_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0311_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0312_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0313_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0328_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0329_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0330_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0331_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0332_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0333_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0334_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0335_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0336_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0337_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0338_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0339_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0340_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0341_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0342_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0343_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0344_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0345_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0360_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0361_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0362_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0363_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0364_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0365_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0366_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0367_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0368_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0369_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0370_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0371_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0372_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0373_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0374_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0375_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0376_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0377_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0392_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0393_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0394_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0395_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0396_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0397_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0398_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0399_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0400_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0401_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0402_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0403_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0404_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0405_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0406_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0407_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0408_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0409_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0424_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0425_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0426_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0427_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0428_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0429_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0430_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0431_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0432_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0433_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0434_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0435_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0436_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0437_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0438_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0439_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0440_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0441_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0456_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0457_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0458_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0459_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0460_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0461_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0462_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0463_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0464_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0465_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0466_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0467_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0468_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0469_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0470_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0471_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0472_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0473_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0488_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0489_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0490_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0491_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0492_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0493_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0494_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0495_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0496_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0497_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0498_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0499_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0500_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0501_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0502_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0503_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0504_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0505_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0520_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0521_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0522_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0523_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0524_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0525_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0526_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0527_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0528_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0529_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0530_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0531_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0532_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0533_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0534_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0535_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0536_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0537_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0552_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0553_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0554_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0555_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0556_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0557_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0558_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0559_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0560_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0561_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0562_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0563_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0564_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0565_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0566_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0567_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0568_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0569_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0584_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0585_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0586_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0587_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0588_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0589_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0590_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0591_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0592_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0593_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0594_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0595_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0596_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0597_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0598_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0599_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0600_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0601_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0616_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0617_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0618_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0619_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0620_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0621_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0622_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0623_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0624_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0625_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0626_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0627_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0628_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0629_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0630_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0631_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0632_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0633_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0648_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0649_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0650_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0651_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0652_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0653_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0654_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0655_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0656_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0657_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0658_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0659_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0660_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0661_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0662_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0663_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0664_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0665_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0680_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0681_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0682_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0683_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0684_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0685_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0686_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0687_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0688_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0689_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0690_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0691_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0692_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0693_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0694_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0695_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0696_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0697_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0712_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0713_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0714_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0715_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0716_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0717_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0718_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0719_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0720_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0721_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0722_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0723_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0724_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0725_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0726_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0727_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0728_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0729_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0744_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0745_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0746_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0747_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0748_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0749_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0750_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0751_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0752_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0753_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0754_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0755_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0756_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0757_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0758_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0759_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0760_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0761_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0776_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0777_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0778_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0779_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0780_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0781_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0782_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0783_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0784_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0785_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0786_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0787_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0788_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0789_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0790_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0791_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0792_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0793_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0808_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0809_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0810_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0811_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0812_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0813_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0814_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0815_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0816_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0817_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0818_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0819_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0820_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0821_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0822_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0823_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0824_tr.ff", "zone/mp_mgl_wz2_sierra_cg_00_0825_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_0_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_0_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_0_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_0_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_0_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_19_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_19_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_19_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_19_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_19_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_39_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_39_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_39_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_39_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_58_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_58_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_2d6c6d4c_58_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_117_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_117_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_117_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_117_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_117_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_58_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_58_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_58_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_58_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_78_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_78_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_78_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_78_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_78_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_97_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_97_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_97_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_97_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_39241efb_97_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_3f82ed99_-79_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_3f82ed99_-79_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_58_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_58_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_58_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_58_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_78_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_78_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_78_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_97_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_54373269_97_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-118_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-118_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-118_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_-20_0_2_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_-40_0_2_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-79_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-98_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-98_-20_0_2_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-98_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-98_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_5842f444_-98_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-118_-118_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-118_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-118_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-118_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-137_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-79_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-79_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-98_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-98_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_8ccf2e96_-98_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_0_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_0_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_0_-79_0_2_tr.ff", "zone/mp_wz2_sierra_low_953b081e_0_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_19_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_19_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_19_-79_0_2_tr.ff", "zone/mp_wz2_sierra_low_953b081e_39_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_39_-59_0_2_tr.ff", "zone/mp_wz2_sierra_low_953b081e_39_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_58_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_953b081e_58_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_117_-118_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_117_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_117_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_117_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-40_0_2_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-59_0_2_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-79_0_2_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_58_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_78_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_78_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_78_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_78_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_78_-98_0_2_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_97_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_97_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_97_-79_0_2_tr.ff", "zone/mp_wz2_sierra_low_9dbe4fe8_97_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_-20_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_-20_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_58_0_2_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_0_78_0_2_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_19_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_19_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_19_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_19_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_39_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_39_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_39_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_39_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_39_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_58_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_58_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_58_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_58_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_a2ceb501_58_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-20_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-20_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-20_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-40_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-40_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-40_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-40_-98_0_2_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-59_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-59_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-59_-98_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-79_-59_0_0_tr.ff", "zone/mp_wz2_sierra_low_a556eb2a_-79_-79_0_0_tr.ff", "zone/mp_wz2_sierra_low_airport_01_art_866b922e_0_tr.ff", "zone/mp_wz2_sierra_low_airport_01_art_866b922e_2_tr.ff", "zone/mp_wz2_sierra_low_airport_01_lettering_c387b1fc_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_01_ground_4134b4e5_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_01_ground_4134b4e5_2_tr.ff", "zone/mp_wz2_sierra_low_airport_district_02_35d7fd7f_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_02_35d7fd7f_2_tr.ff", "zone/mp_wz2_sierra_low_airport_district_03_69d2b55c_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_03_69d2b55c_2_tr.ff", "zone/mp_wz2_sierra_low_airport_district_04_ground_2b4824c5_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_05_2c07db69_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_05_2c07db69_2_tr.ff", "zone/mp_wz2_sierra_low_airport_district_06_58fa0aa8_0_tr.ff", "zone/mp_wz2_sierra_low_airport_district_06_58fa0aa8_2_tr.ff", "zone/mp_wz2_sierra_low_airport_district_07_ground_284c9a58_0_tr.ff", "zone/mp_wz2_sierra_low_airport_upper_district_01_406f21ba_0_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_50509206_0_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_50509206_2_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_bf558241_0_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_bf558241_2_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_db2a8e46_0_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_db2a8e46_2_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_ecf69881_0_tr.ff", "zone/mp_wz2_sierra_low_apartment_01_art_ecf69881_2_tr.ff", "zone/mp_wz2_sierra_low_art_spomenik_monument_02_57dc20e3_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_117_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_117_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_58_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_58_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_58_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_58_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_78_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_78_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_78_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_78_58_0_2_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_78_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_97_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_97_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_97_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_97_58_0_2_tr.ff", "zone/mp_wz2_sierra_low_b42c634d_97_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-20_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-20_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-20_-40_0_2_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-20_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-20_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-40_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-40_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-40_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-40_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-59_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-59_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-59_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-59_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-79_-20_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-79_-40_0_0_tr.ff", "zone/mp_wz2_sierra_low_b5112e91_-79_0_0_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_01_5d59e793_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_01_5d59e793_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_02_392a3033_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_02_392a3033_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_03_dc77499e_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_03_dc77499e_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_04_ec9c1150_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_04_ec9c1150_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_05_4019194c_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_05_4019194c_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_06_815f757b_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_06_815f757b_2_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_07_7ab50cf6_0_tr.ff", "zone/mp_wz2_sierra_low_boneyard_district_07_7ab50cf6_2_tr.ff", "zone/mp_wz2_sierra_low_br_winners_circle_var_1_5192bcc6_0_tr.ff", "zone/mp_wz2_sierra_low_bridge_01_art_district01_77977838_0_tr.ff", "zone/mp_wz2_sierra_low_bridge_02_art_district01_e8aff08f_0_tr.ff", "zone/mp_wz2_sierra_low_bridge_02_art_district02_7257a344_0_tr.ff", "zone/mp_wz2_sierra_low_bridge_stone_01_art_47482289_0_tr.ff", "zone/mp_wz2_sierra_low_bridge_stone_03_art_54a7f09f_0_tr.ff", "zone/mp_wz2_sierra_low_bunker_10_art_1b7378da_0_tr.ff", "zone/mp_wz2_sierra_low_bunker_10_art_1b7378da_2_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_01_42918625_0_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_01_42918625_2_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_02_be74123f_0_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_02_be74123f_2_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_03_381d6790_0_tr.ff", "zone/mp_wz2_sierra_low_bunker_town_district_03_381d6790_2_tr.ff", "zone/mp_wz2_sierra_low_canal_lock_01_450681b5_0_tr.ff", "zone/mp_wz2_sierra_low_canal_lock_02_ae7a089a_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_east_cana_b239d4fe_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_east_dist_758f769b_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_east_dist_e0be218f_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_west_dist_61f47401_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_west_dist_8b14b4bb_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_west_dist_aad52fec_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_west_dist_ac0bf2f1_0_tr.ff", "zone/mp_wz2_sierra_low_canals_01_concrete_west_dist_ffe7814a_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_0_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_0_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_0_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_0_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_19_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_19_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_19_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_19_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_39_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_39_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_39_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_39_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_58_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_58_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_cea56e46_58_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_coast_district_01_dd25fa07_0_tr.ff", "zone/mp_wz2_sierra_low_coast_district_01_dd25fa07_2_tr.ff", "zone/mp_wz2_sierra_low_coast_district_02_06a95fad_0_tr.ff", "zone/mp_wz2_sierra_low_coast_district_02_06a95fad_2_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_082b08d1_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_0bfc11a6_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_1d78bae3_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_280b274c_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_42008aa8_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_64060639_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_6d254106_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_72c8e4cd_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_7f54d903_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_8721571f_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_8cba4724_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_8d2c3b53_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_99b1e9ea_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_9c5776a8_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_bae975e1_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_bee9206e_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_e1b138b7_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_eb1cd229_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_ece95f90_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_f6cacce8_0_tr.ff", "zone/mp_wz2_sierra_low_com_power_tower_01_f77c419d_0_tr.ff", "zone/mp_wz2_sierra_low_controltower_01_4fd5cd23_0_tr.ff", "zone/mp_wz2_sierra_low_controltower_01_4fd5cd23_2_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-79_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-79_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-79_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-79_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-98_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-98_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_d82a29a0_-98_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_dam_district_01_b7e40cbe_0_tr.ff", "zone/mp_wz2_sierra_low_dam_district_01_b7e40cbe_2_tr.ff", "zone/mp_wz2_sierra_low_dam_district_02_ef342071_0_tr.ff", "zone/mp_wz2_sierra_low_dam_district_02_ef342071_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_01_c6fcd423_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_01_c6fcd423_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_02_eac85524_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_02_eac85524_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_03_6de09376_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_03_6de09376_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_04_91ac1477_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_04_91ac1477_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_05_4e599c55_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_05_4e599c55_2_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_top_01_75655cc6_0_tr.ff", "zone/mp_wz2_sierra_low_dead_end_district_top_02_2342e931_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_01_ee228b79_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_02_f946f2f6_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_03_a03ad077_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_03_a03ad077_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_04_472eadf8_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_04_472eadf8_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_05_5a1f73bb_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_05_5a1f73bb_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_06_0113513c_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_06_0113513c_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_07_9d90b1b4_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_07_9d90b1b4_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_08_44848f35_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_08_44848f35_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_09_38b23d44_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_10_2e06fb45_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_10_2e06fb45_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_11_f59f1eca_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_11_f59f1eca_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_12_0f98cdc0_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_12_0f98cdc0_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_13_b68cab41_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_13_b68cab41_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_16_8ee072c4_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_16_8ee072c4_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_17_0a7e5ff4_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_17_0a7e5ff4_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_18_b1723d75_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_18_b1723d75_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_19_58661af6_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_19_58661af6_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_20_d3f1f2b4_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_20_d3f1f2b4_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_21_7ae5d035_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_21_7ae5d035_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_22_af3d8924_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_22_af3d8924_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_22_ground_8f2fd1e7_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_23_c8cd8b37_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_23_c8cd8b37_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_24_aa177998_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_24_aa177998_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_25_510b5719_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_25_510b5719_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_26_f7ff349a_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_26_f7ff349a_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_27_8fe7e1dd_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_27_8fe7e1dd_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_28_ee9bacfa_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_28_ee9bacfa_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_29_36dbbf5e_0_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_29_36dbbf5e_2_tr.ff", "zone/mp_wz2_sierra_low_downtown_district_30_b37a2c29_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_01_3ff6d925_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_01_s_c64ca426_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_01_s_c64ca426_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_01_s_f52c1f61_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_01_s_f52c1f61_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_02_63c25a26_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_02_s_ab257ec8_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_02_s_ab257ec8_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_02_s_d01135ce_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_02_s_d01135ce_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_03_1252f35c_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_03_s_d4eea5af_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_03_s_d4eea5af_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_03_s_f8f2d58d_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_03_s_f8f2d58d_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_04_361e745d_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_04_s_5dbaddd1_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_04_s_5dbaddd1_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_04_s_da7dace6_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_04_s_da7dace6_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_05_59e9f55e_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_05_59e9f55e_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_06_8e784ed8_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_06_s_50ba97ce_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_06_s_50ba97ce_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_06_s_6980374b_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_06_s_6980374b_2_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_07_1836d9e3_0_tr.ff", "zone/mp_wz2_sierra_low_east_promenade_district_07_1836d9e3_2_tr.ff", "zone/mp_wz2_sierra_low_er_eastside_district_01_fc710640_0_tr.ff", "zone/mp_wz2_sierra_low_er_eastside_district_02_91b8c524_0_tr.ff", "zone/mp_wz2_sierra_low_er_eastside_district_03_9016a54b_0_tr.ff", "zone/mp_wz2_sierra_low_er_eastside_district__subdis_00036be2_0_tr.ff", "zone/mp_wz2_sierra_low_er_eastside_district__subdis_00036be2_2_tr.ff", "zone/mp_wz2_sierra_low_er_westside_district_01_ed1168d1_0_tr.ff", "zone/mp_wz2_sierra_low_er_westside_district_02_65b579bb_0_tr.ff", "zone/mp_wz2_sierra_low_er_westside_district_03_b0ade7a1_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-20_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-20_117_0_2_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-20_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-20_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-20_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-40_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-40_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-40_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-40_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-59_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-59_136_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-59_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-59_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-79_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-79_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_-79_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_0_117_0_0_tr.ff", "zone/mp_wz2_sierra_low_f1117a53_0_97_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-20_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-20_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-20_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-20_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-40_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-40_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-40_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-40_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-40_78_0_2_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-59_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-59_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-59_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-59_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_19_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_39_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_58_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_58_0_2_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_78_0_0_tr.ff", "zone/mp_wz2_sierra_low_f24cda7b_-79_78_0_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_01_28255253_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_01_subdist_01_a7e21921_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_01_subdist_01_a7e21921_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_01_subdist_02_590552de_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_01_subdist_02_590552de_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_02_0459d152_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_02_subdist_01_7aa4f7c9_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_02_subdist_01_7aa4f7c9_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_02_subdist_02_8b3ea017_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_03_e08e5051_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_03_subdist_04_6a17ba87_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_03_subdist_04_6a17ba87_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_04_subdist_01_eb35e323_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_04_subdist_01_eb35e323_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_05_d29a1f79_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_05_d29a1f79_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_48db946e_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_01_a4017a87_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_01_a4017a87_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_02_87346f01_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_02_87346f01_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_04_2cd3bf63_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_05_71cce08f_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_06_subdist_06_8a2796ae_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_07_c1feb6ec_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_07_subdist_01_584b4f6e_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_07_subdist_01_584b4f6e_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_07_subdist_02_aa72aad9_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_07_subdist_02_aa72aad9_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_08_e5ca37ed_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_08_subdist_01_7672ef56_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_08_subdist_01_7672ef56_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_08_subdist_02_8001f52d_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_08_subdist_02_8001f52d_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_09_9e3335eb_0_tr.ff", "zone/mp_wz2_sierra_low_farm_district_09_9e3335eb_2_tr.ff", "zone/mp_wz2_sierra_low_farm_district_10_b95beeeb_0_tr.ff", "zone/mp_wz2_sierra_low_garage_district_01_7f5e6d1f_0_tr.ff", "zone/mp_wz2_sierra_low_garage_district_01_7f5e6d1f_2_tr.ff", "zone/mp_wz2_sierra_low_garage_district_02_619625d0_0_tr.ff", "zone/mp_wz2_sierra_low_garage_district_02_619625d0_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub01_36468642_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub01_36468642_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub02_bd139b0c_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub02_bd139b0c_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub03_3b041b65_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_01_sub03_3b041b65_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_02_sub01_3ba6a464_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_02_sub01_3ba6a464_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_02_sub02_3a6a9de9_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_02_sub02_3a6a9de9_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub01_552b623f_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub01_552b623f_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub02_0e990b16_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub02_0e990b16_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub03_b4f1a497_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub03_b4f1a497_2_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub04_14b6b5a7_0_tr.ff", "zone/mp_wz2_sierra_low_grave_dist_04_sub04_14b6b5a7_2_tr.ff", "zone/mp_wz2_sierra_low_graveyard_district_01_1c4174c8_0_tr.ff", "zone/mp_wz2_sierra_low_graveyard_district_02_c3accad4_0_tr.ff", "zone/mp_wz2_sierra_low_graveyard_district_03_2bbc8bbd_0_tr.ff", "zone/mp_wz2_sierra_low_graveyard_district_03_2bbc8bbd_2_tr.ff", "zone/mp_wz2_sierra_low_graveyard_district_04_20fe5a25_0_tr.ff", "zone/mp_wz2_sierra_low_highrise_04_art_0e971f9e_0_tr.ff", "zone/mp_wz2_sierra_low_highrise_04_art_0e971f9e_2_tr.ff", "zone/mp_wz2_sierra_low_highrise_05_art_f2a08119_0_tr.ff", "zone/mp_wz2_sierra_low_highrise_05_art_f2a08119_2_tr.ff", "zone/mp_wz2_sierra_low_highrise_06_art_e94e3604_0_tr.ff", "zone/mp_wz2_sierra_low_highrise_06_art_e94e3604_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_01_9de98c67_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_01_9de98c67_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_02_d5d0a9d0_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_02_d5d0a9d0_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_03_16ef2dc9_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_03_16ef2dc9_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_04_3dc5caeb_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_04_3dc5caeb_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_05_f335a3ce_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_05_f335a3ce_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_06_0ed5f26f_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_06_0ed5f26f_2_tr.ff", "zone/mp_wz2_sierra_low_hills_district_08_8a77aa28_0_tr.ff", "zone/mp_wz2_sierra_low_hills_district_08_8a77aa28_2_tr.ff", "zone/mp_wz2_sierra_low_hillside_5844de1f_0_tr.ff", "zone/mp_wz2_sierra_low_hillside_5844de1f_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_01_0b096a93_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_01_0b096a93_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_02_2ed4eb94_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_02_2ed4eb94_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_03_4284835e_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_03_4284835e_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_04_6650045f_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_04_6650045f_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_05_b778fcdf_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_05_b778fcdf_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_06_db447de0_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_06_db447de0_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_07_6fe1fadd_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_07_6fe1fadd_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_09_8a1b8560_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_09_8a1b8560_2_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_10_93ad7bde_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_11_008c21f9_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_up_01_5f2d16e4_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_up_02_e0d8190b_0_tr.ff", "zone/mp_wz2_sierra_low_hospital_district_up_03_1399fc36_0_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_01_b76a6076_0_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_01_b76a6076_2_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_02_bcf76a99_0_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_02_bcf76a99_2_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_03_c5a256bc_0_tr.ff", "zone/mp_wz2_sierra_low_hotel_district_03_c5a256bc_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_fab405c7_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_fab405c7_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_5327cc88_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_71a06ed9_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_9e2a4c21_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_9e2a4c21_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_e3d51a37_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_01_sub_dis_e4694c61_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_983b07f0_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_030e3be4_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_030e3be4_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_5013aad8_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_5013aad8_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_79b3d018_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_79b3d018_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_f303e8a7_0_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_02_sub_dis_f303e8a7_2_tr.ff", "zone/mp_wz2_sierra_low_junkyard_district_03_6fcf95d8_0_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_01_f5278e8a_0_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_01_f5278e8a_2_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_02_d15c0d89_0_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_02_d15c0d89_2_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_03_e5777125_0_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_03_e5777125_2_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_04_0942f226_0_tr.ff", "zone/mp_wz2_sierra_low_lumber_district_04_0942f226_2_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist01_77f0d35d_0_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist01_77f0d35d_2_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist02_eb8c35b1_0_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist02_eb8c35b1_2_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist03_ad76defb_0_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist03_ad76defb_2_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist04_a7998fab_0_tr.ff", "zone/mp_wz2_sierra_low_maint_district_02_sub_dist04_a7998fab_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_01_1db5577a_0_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_01_1db5577a_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_02_120d0502_0_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_02_120d0502_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_03_47474ab7_0_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_03_47474ab7_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_04_e6654489_0_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_04_e6654489_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_05_f6a214b2_0_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_05_f6a214b2_2_tr.ff", "zone/mp_wz2_sierra_low_maintenance_district_07_539f8b4d_0_tr.ff", "zone/mp_wz2_sierra_low_map_ferriswheel_f54fd36a_0_tr.ff", "zone/mp_wz2_sierra_low_med_camp_district_01_e6629d10_0_tr.ff", "zone/mp_wz2_sierra_low_med_camp_district_02_68b793ec_0_tr.ff", "zone/mp_wz2_sierra_low_med_camp_district_03_88eeaba0_0_tr.ff", "zone/mp_wz2_sierra_low_med_camp_district_03_88eeaba0_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub01_dc6487db_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub01_dc6487db_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub02_31019f47_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub02_31019f47_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub03_c66cfeaf_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub04_d7c055dd_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_01_sub04_d7c055dd_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub01_96d815d4_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub01_96d815d4_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub02_b646cde7_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub02_b646cde7_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub03_f69782ec_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub03_f69782ec_2_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub04_99df644e_0_tr.ff", "zone/mp_wz2_sierra_low_medcamp_dist_02_sub04_99df644e_2_tr.ff", "zone/mp_wz2_sierra_low_military_base_district_01_86e9a081_0_tr.ff", "zone/mp_wz2_sierra_low_military_base_district_01_86e9a081_2_tr.ff", "zone/mp_wz2_sierra_low_military_base_district_02_f45842cb_0_tr.ff", "zone/mp_wz2_sierra_low_military_base_district_02_f45842cb_2_tr.ff", "zone/mp_wz2_sierra_low_military_guard_tower_8ab2ae6d_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_01_e7c980bc_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_01_e7c980bc_2_tr.ff", "zone/mp_wz2_sierra_low_park_district_02_9046fb01_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_02_sub1_e03b9b05_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_02_sub1_e03b9b05_2_tr.ff", "zone/mp_wz2_sierra_low_park_district_02_sub2_97ad9592_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_02_sub2_97ad9592_2_tr.ff", "zone/mp_wz2_sierra_low_park_district_03_b4127c02_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_03_b4127c02_2_tr.ff", "zone/mp_wz2_sierra_low_park_district_04_c3fdffbb_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_04_c3fdffbb_2_tr.ff", "zone/mp_wz2_sierra_low_park_district_05_6c7b7a00_0_tr.ff", "zone/mp_wz2_sierra_low_park_district_05_6c7b7a00_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_01_84193233_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_01_84193233_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_02_860e0045_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_02_860e0045_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_03_a7b62cf3_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_03_a7b62cf3_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_04_0ffc01e0_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_04_0ffc01e0_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_05_1f1500b7_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_05_1f1500b7_2_tr.ff", "zone/mp_wz2_sierra_low_port_district_06_7dcae764_0_tr.ff", "zone/mp_wz2_sierra_low_port_district_06_7dcae764_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_01_3c515ea4_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_51a32988_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_51a32988_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_57ae3295_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_57ae3295_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_7eab9964_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_7eab9964_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_c187b05b_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_c187b05b_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_c1ad037b_0_tr.ff", "zone/mp_wz2_sierra_low_prison_district_02_subdist_0_c1ad037b_2_tr.ff", "zone/mp_wz2_sierra_low_prison_district_03_ef8c3c96_0_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_01_92a49b0b_0_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_01_92a49b0b_2_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_02_6ed91a0a_0_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_02_6ed91a0a_2_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_03_b9f91406_0_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_03_b9f91406_2_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_04_962d9305_0_tr.ff", "zone/mp_wz2_sierra_low_quarry_district_04_962d9305_2_tr.ff", "zone/mp_wz2_sierra_low_quarters_district_01_de966e21_0_tr.ff", "zone/mp_wz2_sierra_low_quarters_district_01_de966e21_2_tr.ff", "zone/mp_wz2_sierra_low_quarters_district_02_23a09cca_0_tr.ff", "zone/mp_wz2_sierra_low_quarters_district_02_23a09cca_2_tr.ff", "zone/mp_wz2_sierra_low_quarters_ground_af45c85f_0_tr.ff", "zone/mp_wz2_sierra_low_respawn_arenas_4ceae013_0_tr.ff", "zone/mp_wz2_sierra_low_respawn_arenas_4ceae013_2_tr.ff", "zone/mp_wz2_sierra_low_retail_district_01_8af19237_0_tr.ff", "zone/mp_wz2_sierra_low_retail_district_01_8af19237_2_tr.ff", "zone/mp_wz2_sierra_low_retail_district_02_bc8858e7_0_tr.ff", "zone/mp_wz2_sierra_low_retail_district_02_bc8858e7_2_tr.ff", "zone/mp_wz2_sierra_low_retail_district_03_eb2c0928_0_tr.ff", "zone/mp_wz2_sierra_low_retail_district_03_eb2c0928_2_tr.ff", "zone/mp_wz2_sierra_low_retail_district_04_05163d2e_0_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_01_1515bd31_0_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_01_1515bd31_2_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_02_05285f85_0_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_02_05285f85_2_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_03_8a665e53_0_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_03_8a665e53_2_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_04_e71bf8df_0_tr.ff", "zone/mp_wz2_sierra_low_riverside_district_04_e71bf8df_2_tr.ff", "zone/mp_wz2_sierra_low_shed_res_01_art_7676dad8_0_tr.ff", "zone/mp_wz2_sierra_low_shed_res_01_art_7676dad8_2_tr.ff", "zone/mp_wz2_sierra_low_stad_dist_01_subdist_01_ab019a3a_0_tr.ff", "zone/mp_wz2_sierra_low_stad_dist_01_subdist_01_ab019a3a_2_tr.ff", "zone/mp_wz2_sierra_low_stad_dist_01_subdist_02_e18eaa7e_0_tr.ff", "zone/mp_wz2_sierra_low_stad_dist_01_subdist_02_e18eaa7e_2_tr.ff", "zone/mp_wz2_sierra_low_stad_dist_01_subdist_03_42df8042_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_02_49c913f5_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_02_49c913f5_2_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_03_7fc76ee0_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_04_25fd92f4_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_04_25fd92f4_2_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_05_f22ae2b7_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_06_3805cbfc_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_07_15f663b8_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_07_15f663b8_2_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_08_0593d523_0_tr.ff", "zone/mp_wz2_sierra_low_stadium_district_roof_c671258c_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_01_856949f4_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_01_856949f4_2_tr.ff", "zone/mp_wz2_sierra_low_storage_district_02_502f1913_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_02_502f1913_2_tr.ff", "zone/mp_wz2_sierra_low_storage_district_03_aaea240c_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_03_aaea240c_2_tr.ff", "zone/mp_wz2_sierra_low_storage_district_04_a37877dc_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_04_a37877dc_2_tr.ff", "zone/mp_wz2_sierra_low_storage_district_05_c8fd8e6a_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_05_c8fd8e6a_2_tr.ff", "zone/mp_wz2_sierra_low_storage_district_06_069d3868_0_tr.ff", "zone/mp_wz2_sierra_low_storage_district_06_069d3868_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_01_art_604fd9a2_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_01_art_604fd9a2_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_02_art_cb868339_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_02_art_cb868339_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_03_art_9a3065c7_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_03_art_9a3065c7_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_04_art_d9de7f3d_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_04_art_d9de7f3d_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_05_art_7583a3ba_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_05_art_7583a3ba_2_tr.ff", "zone/mp_wz2_sierra_low_subway_station_06_art_133dc417_0_tr.ff", "zone/mp_wz2_sierra_low_subway_station_06_art_133dc417_2_tr.ff", "zone/mp_wz2_sierra_low_subways_station_transit_art_1b696642_0_tr.ff", "zone/mp_wz2_sierra_low_subways_station_transit_art_1b696642_2_tr.ff", "zone/mp_wz2_sierra_low_super_district_01_a277b397_0_tr.ff", "zone/mp_wz2_sierra_low_super_district_02_5dae96d8_0_tr.ff", "zone/mp_wz2_sierra_low_super_district_03_4a94a0a0_0_tr.ff", "zone/mp_wz2_sierra_low_super_main_building_01_art_8dacc534_0_tr.ff", "zone/mp_wz2_sierra_low_super_main_building_01_art_8dacc534_2_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_a_3f82ed99_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_b_f1117a53_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_c_cea56e46_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_d_54373269_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_e_d82a29a0_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_f_f24cda7b_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_f_f24cda7b_2_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_g_a2ceb501_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_h_b42c634d_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_i_5842f444_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_j_b5112e91_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_k_2d6c6d4c_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_l_39241efb_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_m_8ccf2e96_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_n_a556eb2a_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_o_953b081e_0_tr.ff", "zone/mp_wz2_sierra_low_superterrain_tile_p_9dbe4fe8_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_01_be797e8f_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_01_be797e8f_2_tr.ff", "zone/mp_wz2_sierra_low_transit_district_02_subdistr_0b4554e2_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_02_subdistr_574e3c31_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_02_subdistr_574e3c31_2_tr.ff", "zone/mp_wz2_sierra_low_transit_district_02_subdistr_c313cc58_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_02_subdistr_c313cc58_2_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_a61dbbb0_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_88f5d1b3_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_88f5d1b3_2_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_ab944aeb_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_ab944aeb_2_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_c7f8ba65_0_tr.ff", "zone/mp_wz2_sierra_low_transit_district_03_subdistr_c7f8ba65_2_tr.ff", "zone/mp_wz2_sierra_low_transit_ground_station_front_d629c07b_0_tr.ff", "zone/mp_wz2_sierra_low_transit_ground_station_front_d629c07b_2_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_02_district_ef8ecab3_0_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_02_district_ef8ecab3_2_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_wing_01_art_936a2c3b_0_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_wing_01_art_936a2c3b_2_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_wing_02_art_a177c958_0_tr.ff", "zone/mp_wz2_sierra_low_transit_terminal_wing_02_art_a177c958_2_tr.ff", "zone/mp_wz2_sierra_low_transit_up_district_01_8d96fc06_0_tr.ff", "zone/mp_wz2_sierra_low_transit_up_district_02_2891eb37_0_tr.ff", "zone/mp_wz2_sierra_low_tunnel_road_01_art_0f647fcb_0_tr.ff", "zone/mp_wz2_sierra_low_tunnel_road_01_art_0f647fcb_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_01_02afd8f8_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_01_02afd8f8_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_02_3841422b_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_02_3841422b_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_03_9daf01f5_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_03_9daf01f5_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_04_ec71432a_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_04_ec71432a_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_05_db982cb1_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_05_db982cb1_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_06_b10dc474_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_06_b10dc474_2_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_07_554452b6_0_tr.ff", "zone/mp_wz2_sierra_low_tv_station_district_07_554452b6_2_tr.ff", "zone/mp_wz2_sierra_low_upper_westside_district_01_f8bb563e_0_tr.ff", "zone/mp_wz2_sierra_low_upper_westside_district_02_795b2c66_0_tr.ff", "zone/mp_wz2_sierra_low_upper_westside_district_03_c4b81e1a_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_cff788d2_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_31c8e780_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_31c8e780_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_9dc92161_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_9dc92161_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_ca0202dc_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_01_s_ca0202dc_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_5e7e197e_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_2c57bd46_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_2c57bd46_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_312fb07f_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_312fb07f_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_659d1939_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_02_s_659d1939_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_27a60c03_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_4f9c0264_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_4f9c0264_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_bd149e01_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_bd149e01_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_ce437207_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_03_s_ce437207_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_04_188dbb0a_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_04_s_54b06a0c_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_04_s_54b06a0c_2_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_04_s_cd403537_0_tr.ff", "zone/mp_wz2_sierra_low_west_promenade_district_04_s_cd403537_2_tr.ff", "zone/por_maps_sierra-00000.xsub", "zone/por_maps_sierra.xpak", "zone/por_mp_mgl_wz2_sierra.ff", "zone/sa_maps_sierra-00000.xsub", "zone/sa_maps_sierra.xpak", "zone/sa_maps_sierra_device_base_cdn.xpak", "zone/sa_maps_sierra_device_low-00000.xsub", "zone/sa_maps_sierra_device_low.xpak", "zone/sa_maps_sierra_device_low_cdn.xpak", "zone/sa_mp_mgl_wz2_sierra.ff", "zone/sch_maps_sierra-00000.xsub", "zone/sch_maps_sierra.xpak", "zone/sch_mp_mgl_wz2_sierra.ff", "zone/sna_maps_sierra-00000.xsub", "zone/sna_maps_sierra.xpak", "zone/sna_mp_mgl_wz2_sierra.ff", "zone/spa_maps_sierra-00000.xsub", "zone/spa_maps_sierra.xpak", "zone/spa_mp_mgl_wz2_sierra.ff", "zone/srv_mp_mgl_wz2_sierra.ff", "zone/techsets_mp_mgl_wz2_sierra_alq.ff", "zone/techsets_mp_mgl_wz2_sierra_default.ff", "zone/techsets_mp_mgl_wz2_sierra_gcn.ff", "zone/techsets_mp_mgl_wz2_sierra_lqnf16.ff", "zone/techsets_mp_mgl_wz2_sierra_nf16.ff", "zone/techsets_mp_mgl_wz2_sierra_nsplg.ff", "zone/ww_maps_sierra-00000.xsub", "zone/ww_maps_sierra.xpak", "zone/ww_maps_sierra_device_base_cdn.xpak", "zone/ww_maps_sierra_device_low-00000.xsub", "zone/ww_maps_sierra_device_low.xpak", "zone/ww_maps_sierra_device_low_cdn.xpak", "zone/ww_mp_mgl_wz2_sierra.ff"];
// WZM_PACK_INSTALLED: mark an optional content pack's files as installed in the game's file registry.
// The registry (root ptr at libgame+0x575a880; u16 count at +0x22; table at +0x50; 0x78-byte records,
// name at +0, "installed" byte at +0x50) is only set to 1 by the online downloader. Offline, Verdansk
// (maps_sierra) shards are present and verified but 1,227/1,233 records stay 0, so its world FF fails
// to open (DEV ERROR 0x723AC2A5). Memory-only; re-applied every 2 s in case the registry is rebuilt.
{
const b=Process.getModuleByName('libgame.so').base;
const NAMES=new Set(globalThis.WZM_PACK_FILES||[]);
const untag=p=>p.and(ptr('0x00ffffffffffffff'));
let lastSet=-1,rounds=0;
let cache=null;
function apply(){
 const root=untag(b.add(0x575a880).readPointer());if(root.isNull())return -1;
 const count=root.add(0x22).readU16(),table=untag(root.add(0x50).readPointer());
 if(table.isNull()||count<1||count>20000)return -1;
 if(!cache||cache.count!==count||!cache.table.equals(table)){
  const idx=[];for(let i=0;i<count;i++){let n;try{n=table.add(i*0x78).readCString();}catch(e){continue;}if(NAMES.has(n))idx.push(i);}
  const sample=[];for(const i of [0,1,17393,18574])if(i<count){try{sample.push(i+':'+JSON.stringify(table.add(i*0x78).readCString()));}catch(e){sample.push(i+':ERR '+e);}}
  send({s:'packInstalledScan',names:NAMES.size,count,found:idx.length,sample});
  cache={count,table,idx};
 }
 let set=0;
 for(const i of cache.idx){const r=table.add(i*0x78);if(r.add(0x50).readU8()!==1){r.add(0x50).writeU8(1);set++;}}
 return {count,matched:cache.idx.length,set};
}
function tick(){try{const r=apply();if(r!==-1&&(r.set>0||rounds===0)){send({s:'packInstalledApplied',...r});}rounds++;}catch(e){send({s:'packInstalledError',e:String(e)});}}
tick();setInterval(tick,2000);
}
`;
  var HOST_VERDANSK = (() => {
    const i = HOST_PLAY.indexOf("\n\nglobalThis.WZM_GFX_ENV=Object.assign({}, {pct:75}") + 1;
    return HOST_PLAY.slice(0, i) + HOST_VERDANSK_EXTRA + HOST_PLAY.slice(i);
  })();
  var LUA_EXEC = "'use strict';\n// Runs one Lua source chunk on the game's own thread, at entry of the native\n// LUI frame (0x337c1c0), where no Lua is executing. Never call from an RPC thread.\nconst b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);\nconst lVar=at(0x54bcd08).readPointer();\nconst load=new NativeFunction(at(0x4490778),'int',['pointer','pointer','size_t','pointer','pointer']);\nconst pcall=new NativeFunction(at(0x4486bc4),'int',['pointer','int','int','int']);\nconst tostr=new NativeFunction(at(0x4483720),'pointer',['pointer','int','pointer']);\nconst name=Memory.allocUtf8String('=wzm_bridge');const rdStr=p=>{try{return p.readUtf8String();}catch(e){let n=0;while(n<4194304&&p.add(n).readU8()!==0)n++;const u=new Uint8Array(p.readByteArray(n));let o='',i=0;while(i<n){const c=u[i];let cp=0xfffd,l=1;if(c<0x80)cp=c;else if(c>=0xc2&&c<0xe0&&i+1<n&&(u[i+1]&0xc0)===0x80){cp=((c&31)<<6)|(u[i+1]&63);l=2;}else if(c>=0xe0&&c<0xf0&&i+2<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80){cp=((c&15)<<12)|((u[i+1]&63)<<6)|(u[i+2]&63);l=3;}else if(c>=0xf0&&c<0xf5&&i+3<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80&&(u[i+3]&0xc0)===0x80){cp=((c&7)<<18)|((u[i+1]&63)<<12)|((u[i+2]&63)<<6)|(u[i+3]&63);l=4;}o+=String.fromCodePoint(cp);i+=l;}return o;}};\nlet pending=null;\nInterceptor.attach(at(0x337c1c0),{onEnter(){\n if(pending===null)return;\n const L=lVar.readPointer();\n if(L.isNull())return;\n const src=pending;pending=null;\n const top=L.add(0x28).readPointer(),stk0=L.add(0x38).readPointer(),topOff=(top.compare(stk0)>=0&&top.compare(L.add(0x30).readPointer())<=0)?top.sub(stk0):null;\n let out={tid:Process.getCurrentThreadId(),L:L.toString()};\n try{\n  const buf=Memory.allocUtf8String(src);\n  out.load=load(L,buf,unescape(encodeURIComponent(src)).length,name,ptr(0));\n  if(out.load===0)out.pcall=pcall(L,0,1,0);\n  const s=tostr(L,-1,ptr(0));\n  out.result=s.isNull()?null:rdStr(s);\n }catch(e){out.exception=String(e);}\n L.add(0x28).writePointer(topOff===null?top:L.add(0x38).readPointer().add(topOff));\n send({kind:'lua_result',out});\n}});\nrpc.exports={run(src){pending=src;return true;}};\nsend({kind:'ready',base:b.toString(),L:lVar.readPointer().toString()});\n";
  var FAKE_PLAYER_JS = "\nconst b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);\nconst mmap=new NativeFunction(Module.getGlobalExportByName('mmap'),'pointer',['pointer','size_t','int','int','int','long']);\nconst bindStats=new NativeFunction(at(0x331aaec),'void',['int','int','int']);\nlet done=false;\nInterceptor.attach(at(0x337c1c0),{onEnter(){\n if(done)return;\n done=true;\n const table=at(0x54bcb10).readPointer(),size=at(0xc13b090).readU32();\n for(const group of [0,1]){\n  const entry=table.add(group*0x248);\n  if(entry.readPointer().isNull()){entry.writePointer(mmap(ptr(0),0x66000,3,0x22,-1,0));entry.add(8).writeU32(size);}\n  entry.add(0x247).writeU8(0);\n  entry.add(0x244).writeU8(1);\n }\n const bound=[];\n for(let group=0;group<14;group++){\n  const slot=at(0xc1df528+group*16).readS32();\n  if(slot>=0)at(0xc1de450).add(slot*0x68+0x18).writeU32(2);\n  if(at(0xc1df520+group*16).readPointer().isNull())continue;\n  bindStats(0,0,group);\n  bindStats(0,1,group);\n  bound.push(group);\n }\n send({size,bound});\n}});\n";
  var FAKE_PLAYER_LUA = '-- Fake local profile. Runs after fake_player_data.py has bound the stats handles.\nlocal W=rawget(_G,"_WZM")\nlocal core\nfor k,f in pairs(W.pdo) do if tostring(k):find("08b73907b55") then core=f end end\nlocal r=core(0,CoD.StatsGroup.Ranked)\nr.progression.playerLevel.xp:set(100000)\nr.kills:set(1234)\nr.deaths:set(617)\nr.gamesPlayed:set(100)\nreturn "profile xp="..tostring(r.progression.playerLevel.xp:get()).." kills="..tostring(r.kills:get())\n';
  var PARTY_INJECT = `// Offline bot injection experiment (memory-only, one shot).
// Real path: Lobby.AddBots -> 0x1604408 -> local apply 0x162a90c (pa_manage_bots)
//   -> party bot members; game script -> addtestclient 0x3cd64e8 -> 0x3cd6670 -> 0x3ccc9b0.
// Offline, the local party has no session: party+0x4650 and party+0x54 are 0, so
// the host gate 0x160ac1c and eligibility 0x3910ee0 both fail. This fills them
// with a nonzero local marker, then asks for bots through the original code.
// addtestclient is called natively on the server thread (chained in front of the
// host's frame thunk via the veneer at 0x3cd7b20) so that hooks and Stalker see it.
{
'use strict';
const b=Process.getModuleByName('libgame.so').base,at=n=>b.add(n);
const E=globalThis.WZM_BOT_ENV||{};
const COUNT=E.count||5, TEAM=E.team===undefined?1:E.team, DIFF=E.diff||0, CALLS=E.calls===undefined?1:E.calls;
const getParty=new NativeFunction(at(0x1601ffc),'pointer',[]);
const gate=new NativeFunction(at(0x160ac1c),'int',['pointer']);
const cap=new NativeFunction(at(0x160aa70),'int',['pointer','int']);
const apply=new NativeFunction(at(0x162a90c),'int',['pointer','pointer'],{traps:'all'});
const req=Memory.alloc(16);
const keep=globalThis.wzmBotKeep=globalThis.wzmBotKeep||[];
function slots(){const n=at(0x54cafa8).readPointer().readS32(),s=at(0x54cafb0).readPointer(),v=[];for(let i=0;i<Math.min(n,20);i++){const p=s.add(i*8).readPointer();if(!p.isNull()&&p.add(8).readU8())v.push([i,p.add(8).readU8(),p.add(0xb668).readU32()]);}return v;}
function members(p){const arr=p.add(0x20f8).readPointer(),n=p.add(0x4050+0x3c0).readS32(),v=[];if(arr.isNull())return {n,arr:'null'};for(let i=0;i<Math.min(Math.max(n,0),24);i++){const st=arr.add(i*0x240+0x1f2).readU8();if(st)v.push([i,st]);}return {n,v};}
function fields(p){return {f4650:p.add(0x4650).readU64().toString(16),f54:p.add(0x54).readU64().toString(16),gate:gate(p)&1,cap:cap(p,COUNT)&1,members:members(p)};}

// ---- native server-thread call gate ----
const veneer=at(0x3cd7b20);
const oldThunk=veneer.add(8).readPointer();
const cg=Memory.alloc(64);cg.writeU64(0);keep.push(cg);  // +0 request, +8 result, +0x10 inCall, +0x18 fn, +0x20 x0, +0x28 x1
const thunk=Memory.alloc(Process.pageSize);keep.push(thunk);
Memory.protect(thunk,Process.pageSize,'rwx');
{const w=new Arm64Writer(thunk,{pc:thunk});
 w.putPushRegReg('x29','lr');
 for(const[x,y]of[['x0','x1'],['x2','x3'],['x4','x5'],['x6','x7']])w.putPushRegReg(x,y);
 w.putLdrRegAddress('x16',cg);w.putLdrRegRegOffset('x17','x16',0);w.putCbzRegLabel('x17','skip');
 w.putStrRegRegOffset('xzr','x16',0);
 w.putLdrRegRegOffset('x0','x16',0x20);w.putLdrRegRegOffset('x1','x16',0x28);w.putLdrRegRegOffset('x16','x16',0x18);w.putBlrReg('x16');
 w.putLdrRegAddress('x16',cg);w.putStrRegRegOffset('x0','x16',8);
 w.putLabel('skip');
 for(const[x,y]of[['x6','x7'],['x4','x5'],['x2','x3'],['x0','x1']])w.putPopRegReg(x,y);
 w.putPopRegReg('x29','lr');
 w.putLdrRegAddress('x16',oldThunk);w.putBrReg('x16');w.flush();}
const ins0=veneer.readU32(),ins1=veneer.add(4).readU32();
// veneer is "ldr x16,#8; br x16; .quad target": only the literal changes
if(ins0!==0x58000050||ins1!==0xd61f0200)throw Error('unexpected veneer '+ins0.toString(16)+' '+ins1.toString(16));
Memory.patchCode(veneer.add(8),8,c=>c.writePointer(thunk));
function restore(){Memory.patchCode(veneer.add(8),8,c=>c.writePointer(oldThunk));}
globalThis.wzmBotRestore=restore;

// ---- trace of the connection handler while our call runs ----
let inCall=false;const blocks=[],calls=[];const LO=0x3ccc9b0,HI=0x3cd0000;
Interceptor.attach(at(0x3cd64e8),{onEnter(){inCall=cg.add(16).readU32()===1;},onLeave(r){if(inCall)send({s:'botAddTestLeave',ret:r.toString()});inCall=false;}});
Interceptor.attach(at(0x3cd6670),{onEnter(a){if(inCall)send({s:'botFactoryEnter',name:a[0].readCString(),head:a[1].toInt32(),body:a[2].toInt32()});},onLeave(r){if(inCall)send({s:'botFactoryLeave',ret:r.toString()});}});
Interceptor.attach(at(LO),{onEnter(a){
 if(!inCall)return;this.st=true;
 if(E.fixType!==false){const ad=a[0];const before=Array.from(new Uint8Array(ad.readByteArray(16)),x=>x.toString(16).padStart(2,'0')).join('');
  // known-good bot address (all successful runs): 00ff00ff 0000 | type 01 | 03 | id | channel 1
  // an all-zero prefix sends the handler down a path that faults (0x7405176050); keep the channel as built
  if(ad.readU32()===0)ad.writeByteArray([0x00,0xff,0x00,0xff,0x00,0x00]);ad.add(6).writeU8(1);
  send({s:'botAddrFixed',before});}
 try{send({s:'botHandlerEnter',addr:Array.from(new Uint8Array(a[0].readByteArray(24)),x=>x.toString(16).padStart(2,'0')).join('')});}catch(e){}
 if(!E.stalk){send({s:'botHandlerFast'});return;}
 this.stalked=true;
 Stalker.follow(Process.getCurrentThreadId(),{transform(it){let ins;while((ins=it.next())!==null){
  const off=ins.address.sub(b).toInt32();
  if(off>=LO&&off<HI){
   if(ins.mnemonic==='bl'){const tgt=ptr(ins.operands[0].value).sub(b).toInt32();it.putCallout(()=>{if(calls.length<3000)calls.push([off,tgt]);});}
   else if(ins.mnemonic==='blr'){it.putCallout(()=>{if(calls.length<3000)calls.push([off,-1]);});}
   if(ins.mnemonic.startsWith('b.')||['cbz','cbnz','tbz','tbnz','ret'].includes(ins.mnemonic))it.putCallout(()=>{if(blocks.length<3000)blocks.push(off);});
  }
  it.keep();}}});
},onLeave(r){if(!this.st)return;if(!this.stalked){send({s:'botHandlerLeave',ret:r.toString(),slots:slots()});return;}Stalker.unfollow(Process.getCurrentThreadId());Stalker.flush();
 const hx=x=>'0x'+(x>>>0).toString(16);
 send({s:'botHandlerTrace',ret:r.toString(),blocks:blocks.map(hx),calls:calls.map(([a,c])=>hx(a)+'>'+(c<0?'blr':hx(c)))});}});

for(const [n,o] of [['botClientInit',0x3cd9fc4],['botRejectSend',0x3ba1708],['botSetupCheck',0x3f0a088]]){try{Interceptor.attach(at(o),{onEnter(){if(inCall)send({s:n,t:Date.now()});},onLeave(r){if(inCall)send({s:n+'Ret',r:r.toString()});}});}catch(e){send({s:'hookSkip',n,e:String(e)});}}

// Bots have no network endpoint: the send routine 0x3b9eab4 gets a null
// network object for them and faults at 0x3b9eb90. Make that case a no-op.
{const sendTarget=at(0x3b9eab4);const sendOrig=new NativeFunction(sendTarget,'uint64',['pointer','pointer','pointer','pointer']);
 let skipped=0;
 const cb=new NativeCallback((x0,x1,x2,x3)=>{if(x0.isNull()){if(skipped++<3)send({s:'botNullSendSkipped',n:skipped});return uint64(0);}return sendOrig(x0,x1,x2,x3);},'uint64',['pointer','pointer','pointer','pointer']);
 keep.push(cb);Interceptor.replace(sendTarget,cb);send({s:'botSendGuardInstalled'});}

// Second bot-network crash: lookup 0x3baa1c4 returns a garbage handle (e.g. 0x8e0000) for a bot
// address and 0x3ba2b8c dereferences it (fault at 0x3ba2b8c from 0x3ba8420). Treat invalid handles as not found.
{let bad=0;Interceptor.attach(at(0x3baa1c4),{onLeave(r){if(r.isNull())return;
  if(r.compare(ptr('0x10000000'))<0||(r.and(7).toInt32()!==0)){if(bad++<3)send({s:'botBadChannelHandle',h:r.toString(),n:bad});r.replace(ptr(0));}}});
 send({s:'botChannelGuardInstalled'});}

// Crash reporter: log pc/lr/backtrace for any native fault, then let the normal handling continue.
Process.setExceptionHandler(d=>{try{
 // ART uses SIGSEGV for ordinary Java null checks. Leave those (and anything outside libgame) to ART
 // at once: walking the stack from inside ART's fault path is what took the game down mid-match.
 const pm=Process.findModuleByAddress(d.context.pc);if(!pm||pm.name!=='libgame.so')return false;
 const f=x=>{const m=Process.findModuleByAddress(x);return m?m.name+'+'+x.sub(m.base).toString(16):x.toString();};
 send({s:'botCrash',type:d.type,addr:d.memory?d.memory.address.toString():null,op:d.memory?d.memory.operation:null,pc:f(d.context.pc),lr:f(d.context.lr),
  bt:Thread.backtrace(d.context,Backtracer.FUZZY).slice(0,10).map(f),tid:Process.getCurrentThreadId()});}catch(e){}return false;});
let newClients=[];
Interceptor.attach(at(0x3cd9fc4),{onLeave(r){if(!inCall)return;try{const n=at(0x54cafa8).readPointer().readS32(),sl=at(0x54cafb0).readPointer();for(let i=0;i<n;i++){if(sl.add(i*8).readPointer().equals(r)){r.add(0xb668).writeU32(1);newClients.push(i);send({s:'botClientFlagged',slot:i});}}}catch(e){send({s:'botFlagError',e:String(e)});}}});
let armed=false,uiDone=false,svStage=0,svAt=0,nCalls=0,cur=null;const queue=[],entered={},teamOf={};let friendsLeft=E.friends||0;const zeroCmd=Memory.alloc(0x400);keep.push(zeroCmd);
globalThis.wzmBotArm=()=>{if(!armed){armed=true;if(E.skipParty){uiDone=true;svStage=1;svAt=Date.now();}send({s:'botInjectArmed',count:COUNT,team:TEAM});}};
Interceptor.attach(at(0x337c1c0),{onEnter(){
 if(!armed||uiDone)return;uiDone=true;
 try{
  const p=getParty();const before=fields(p);
  if(p.add(0x4650).readU64().equals(0))p.add(0x4650).writeU64(uint64('0x0f0f1ce5'));
  if(p.add(0x54).readU64().equals(0))p.add(0x54).writeU64(uint64('0x0f0f1ce5'));
  let r=-1;
  // Adding bot party members (pa_manage_bots) makes the party send real connect packets that crash the
  // network-thread handler (fault 0x7405176050 from 0x3ccde74). addtestclient only needs the two fields.
  if(E.partyMembers){req.writeU32(DIFF);req.add(4).writeS32(-1);req.add(8).writeS32(COUNT);req.add(12).writeU8(0);req.add(13).writeU8(TEAM);r=apply(p,req);}
  send({s:'botInjectParty',before,applyRet:r,after:fields(p),slots:slots()});
  svStage=1;svAt=Date.now();
 }catch(e){send({s:'botInjectError',where:'party',error:String(e),stack:e.stack});}
}});
// Perf: runs every server tick; detaches itself once bot injection has finished (stage 5) or failed (9).
let tickHook=null,tickGone=false;
tickHook=Interceptor.attach(at(0x3cf10e0),{onEnter(){
 if(svStage>=5){if(!tickGone){tickGone=true;setTimeout(()=>{try{tickHook.detach();send({s:'botTickDetached'});}catch(e){}},0);}return;}
 if(!svStage)return;const dt=Date.now()-svAt;
 try{
  if(svStage===1&&dt>2000){svStage=2;
   // runs that worked started bot ids at 8 (ids 3-7 used by party connects); the first bot at id 3 faulted
   try{const sv=at(0x54d1118).readPointer().readPointer();const c=sv.add(0x80).readU16();if(c<5){sv.add(0x80).writeU16(E.botIdStart||5);send({s:'botCounterBumped',from:c,to:E.botIdStart||5});}}catch(e){send({s:'botCounterErr',e:String(e)});}
send({s:'botInjectSlots2s',slots:slots()});svAt=Date.now();}
  else if(svStage===2&&dt>300){
   let job=queue.shift();
   if(!job){if(nCalls>=CALLS){svStage=4;svAt=Date.now();return;}nCalls++;job=[0x3cd64e8,0,0,'addtest'];}
   cur=job;cg.add(16).writeU32(job[3]==='addtest'?1:0);cg.add(0x18).writePointer(at(job[0]));cg.add(0x20).writePointer(ptr(job[1]));cg.add(0x28).writePointer(ptr(job[2]));
   cg.writeU64(1);svStage=3;svAt=Date.now();}
  else if(svStage===3&&cg.readU64().equals(0)&&dt>300){
   cg.add(16).writeU32(0);const ret=cg.add(8).readPointer();
   if(cur[3]==='addtest'){
    send({s:'botAddTestClient',ent:ret.toString(),slots:slots()});
    if(!ret.isNull()){const n=at(0x54cafa8).readPointer().readS32(),sl=at(0x54cafb0).readPointer();
     for(let i=1;i<Math.min(n,20);i++){const c=sl.add(i*8).readPointer();if(c.isNull())continue;const k=c.toString();
      if(c.add(8).readU8()===5&&c.add(0xb668).readU32()===1&&!entered[k]){entered[k]=1;const tb=(E.friends&&friendsLeft-->0)?2:(E.teamByte===undefined?1:E.teamByte);c.add(0x280).writeU8(tb);teamOf[i]=tb;send({s:'botTeamSet',slot:i,teamByte:tb});queue.push([0x3cd53bc,c,0,'gamestate '+i]);queue.push([0x3cd0a00,c,zeroCmd,'enterworld '+i]);}}}
   }else{
    if(cur[3].startsWith('enterworld')&&E.teamFields!==false){try{
     const i=parseInt(cur[3].split(' ')[1]);const ent=at(0x54beee0).readPointer().readPointer().add(0x18).readPointer().add(i*0x6f0);
     const tb=teamOf[i]||1;const g=ent.add(0x170).readPointer(),c=ent.add(0x178).readPointer();
     const before=[g.add(0x1a8).readU8(),g.add(0x1ac).readU8(),c.add(0x10).readU8()];
     // candidate team fields (value 2 = your team for you and every bot): game client +0x1a8/+0x1ac, client info +0x10
     g.add(0x1a8).writeU8(tb);g.add(0x1ac).writeU8(tb);c.add(0x10).writeU8(tb);
     send({s:'botTeamFields',slot:i,before,set:tb});}catch(e){send({s:'botTeamFieldsErr',e:String(e)});}}
    send({s:'botStep',step:cur[3],ret:ret.toString(),slots:slots()});}
   svStage=2;svAt=Date.now();}
  else if(svStage===4&&dt>3000){svStage=5;restore();send({s:'botInjectFinal',slots:slots(),members:members(getParty())});}
 }catch(e){svStage=9;try{restore();}catch(_){}send({s:'botInjectError',where:'server',error:String(e),stack:e.stack});}
}});
send({s:'botInjectLoaded',pid:Process.id,oldThunk:oldThunk.toString()});
}
`;
  var BOTH_SIDES_AI = "// Create genuine marker-2 AI clients on BOTH teams in one pass.\n// Derived from the live-proven add_more_native_ai.js stage machine (creator ->\n// gamestate -> enterworld -> original Veteran setter). The team itself is decided\n// by the host's enter-world team hook (WZM_ENEMY_AI=N): the first N marker-2 bots\n// stay team 1, later ones get team 2 like the local player. This script never\n// writes a team field itself; it only reads the engine team back as evidence.\n// Chains in front of whatever thunk the server veneer already points at (for\n// example the Veteran guard) and links that thunk back when finished.\n{\n'use strict';\nconst b=Process.getModuleByName('libgame.so').base,at=n=>b.add(n);\nconst opt=globalThis.WZM_BOTH_SIDES_AI||{},goal=opt.count===undefined?6:opt.count;\nif(!Number.isInteger(goal)||goal<1||goal>19)throw Error('bot count must be 1..19');\nconst veneer=at(0x3cd7b20);\nif(veneer.readU32()!==0x58000050||veneer.add(4).readU32()!==0xd61f0200)throw Error('server veneer mismatch');\nif(at(0x3cd6960).readU32()!==0xd10243ff)throw Error('creator opcode mismatch');\nif(at(0x265ea3c).readU32()!==0xd10183ff)throw Error('difficulty setter opcode mismatch');\nconst prior=veneer.add(8).readPointer();\nconst keep=globalThis.wzmBothSidesAiKeep=[];\nconst gate=Memory.alloc(0x80),code=Memory.alloc(Process.pageSize),zero=Memory.alloc(0x400);\nkeep.push(gate,code,zero);Memory.protect(code,Process.pageSize,'rwx');\nconst names=[];\nfor(let i=0;i<goal;i++){const nm=Memory.allocUtf8String('');keep.push(nm);names.push(nm);}\n{const w=new Arm64Writer(code,{pc:code});\n w.putPushRegReg('x29','lr');\n for(const [x,y] of [['x0','x1'],['x2','x3'],['x4','x5'],['x6','x7']])w.putPushRegReg(x,y);\n w.putLdrRegAddress('x16',gate);w.putLdrRegRegOffset('x17','x16',0);w.putCbzRegLabel('x17','skip');\n w.putStrRegRegOffset('xzr','x16',0);\n for(let i=0;i<4;i++)w.putLdrRegRegOffset('x'+i,'x16',0x20+i*8);\n w.putLdrRegRegOffset('x16','x16',0x18);w.putBlrReg('x16');\n w.putLdrRegAddress('x16',gate);w.putStrRegRegOffset('x0','x16',8);\n w.putLabel('skip');\n for(const [x,y] of [['x6','x7'],['x4','x5'],['x2','x3'],['x0','x1']])w.putPopRegReg(x,y);\n w.putPopRegReg('x29','lr');\n w.putLdrRegAddress('x16',prior);w.putBrReg('x16');w.flush();}\nMemory.patchCode(veneer.add(8),8,p=>p.writePointer(code));\nfunction restore(){Memory.patchCode(veneer.add(8),8,p=>p.writePointer(prior));}\nfunction slots(){const n=at(0x54cafa8).readPointer().readS32(),a=at(0x54cafb0).readPointer(),o=[];\n for(let i=0;i<Math.min(n,24);i++){const c=a.add(i*8).readPointer();if(c.isNull()||!c.add(8).readU8())continue;\n  const ai=c.add(0x6c0).readPointer();o.push({slot:i,client:c.toString(),state:c.add(8).readU8(),flag:c.add(0xb668).readU32(),ai:ai.isNull()?'0':ai.toString()});}return o;}\nfunction teamOf(slot){try{return at(0x54bfb78).readPointer().readPointer().add(slot*0x31270).add(0x7f20).readU8();}catch(e){return null;}}\nfunction tally(){const rows=slots().filter(r=>r.flag===2);const byTeam={};for(const r of rows){const t=teamOf(r.slot);byTeam[t]=(byTeam[t]||0)+1;}\n return {genuineAi:rows.length,byTeam,slots:rows.map(r=>({slot:r.slot,team:teamOf(r.slot),state:r.state}))};}\nconst active=new Set();\nInterceptor.attach(at(0x3cd6960),{onEnter(){active.add(Process.getCurrentThreadId());},onLeave(){active.delete(Process.getCurrentThreadId());}});\nInterceptor.attach(at(0x3ccc9b0),{onEnter(a){if(!active.has(Process.getCurrentThreadId()))return;const p=a[0];if(p.readU32()===0)p.writeByteArray([0,255,0,255,0,0]);p.add(6).writeU8(1);send({s:'bothSidesConnectionGuard'});}});\nlet armed=false,stage=0,current=null,lastAt=0,miss=0;\nconst created=[],seen=new Set();\nfunction queue(fn,args){if(gate.readU64().equals(1))throw Error('gate busy');\n gate.add(0x18).writePointer(at(fn));for(let i=0;i<4;i++)gate.add(0x20+i*8).writePointer(args[i]||ptr(0));\n gate.writeU64(1);lastAt=Date.now();}\nglobalThis.wzmBotArm=()=>{\n if(armed)return;const rows=slots();\n if(!rows.some(r=>r.slot===0&&r.state===7))throw Error('local player not in world');\n rows.forEach(r=>seen.add(r.client));armed=true;\n send({s:'bothSidesArmed',pid:Process.id,goal,already:tally(),rows});\n};\nInterceptor.attach(at(0x3cf10e0),{onEnter(){if(!armed||stage===99)return;try{\n if(gate.readU64().equals(1)){if(Date.now()-lastAt>8000)throw Error('gate timeout at stage '+stage);return;}\n if(Date.now()-lastAt<250)return;\n if(stage===0){\n  if(created.length===goal){stage=99;restore();\n   send({s:'botInjectFinal',experiment:'both_sides_native_ai',created,summary:tally(),rows:slots()});return;}\n  stage=1;queue(0x3cd6960,[names[created.length],ptr(0),ptr(0),ptr(0)]);return;}\n if(stage===1){const result=gate.add(8).readPointer(),rows=slots();\n  const row=rows.find(r=>r.flag===2&&!seen.has(r.client));\n  if(result.isNull()||!row){if(++miss<=3){stage=0;lastAt=Date.now()+1250;send({s:'bothSidesCreatorMiss',n:miss,made:created.length,ret:result.toString(),cap:at(0x54cafa8).readPointer().readS32(),used:slots().length,ai:slots().filter(r=>r.flag===2).length});return;}throw Error('creator returned no new marker-2 client');}\n  seen.add(row.client);current={slot:row.slot,client:row.client};stage=2;queue(0x3cd53bc,[ptr(row.client)]);return;}\n if(stage===2){const row=slots().find(r=>r.client===current.client);\n  if(!row||row.state!==6)throw Error('gamestate did not reach state 6');\n  stage=3;queue(0x3cd0a00,[ptr(row.client),zero]);return;}\n if(stage===3){const row=slots().find(r=>r.client===current.client);\n  if(!row||row.state!==7||row.flag!==2)throw Error('enterworld state/marker mismatch');\n  const ai=ptr(row.ai);if(ai.isNull())throw Error('AI pointer missing after enter');\n  stage=4;queue(0x265ea3c,[ai,ptr(3)]);return;}\n if(stage===4){const row=slots().find(r=>r.client===current.client),ai=ptr(row.ai),df=ai.add(0xb258).readU8();\n  if(df!==3)throw Error('Veteran readback failed');\n  const team=teamOf(row.slot);\n  created.push({slot:row.slot,team,difficulty:df});\n  send({s:'bothSidesVeteran',slot:row.slot,team,difficulty:df,n:created.length});\n  current=null;stage=0;lastAt=Date.now();}\n}catch(e){stage=99;restore();send({s:'botInjectError',experiment:'both_sides_native_ai',error:String(e),created,cap:at(0x54cafa8).readPointer().readS32(),rows:slots()});}}});\nsend({s:'bothSidesLoaded',pid:Process.id,goal,guardThunk:prior.toString()});\n}\n";
  var VETERAN_GUARD = "// Apply original Veteran AI setter to every active genuine AI bot, both teams.\n// Existing tested host + party-network guards must remain retained.\n{\n'use strict';\nconst BOT_DIFF=(globalThis.WZM_BOT_DIFF===undefined)?3:globalThis.WZM_BOT_DIFF; // 0 Recruit,1 Regular,2 Hardened,3 Veteran\nconst b=Process.getModuleByName('libgame.so').base,at=n=>b.add(n),keep=globalThis.wzmNativeAiDifficultyKeep=[];\nconst v=at(0x3cd7b20);if(v.readU32()!==0x58000050||v.add(4).readU32()!==0xd61f0200)throw Error('server veneer mismatch');\nif(at(0x265ea3c).readU32()!==0xd10183ff)throw Error('difficulty setter opcode mismatch');\nconst prior=v.add(8).readPointer(),gate=Memory.alloc(80),code=Memory.alloc(Process.pageSize),name=Memory.allocUtf8String(''),zero=Memory.alloc(0x400);\nkeep.push(gate,code,name,zero);Memory.protect(code,Process.pageSize,'rwx');\n{const w=new Arm64Writer(code,{pc:code});w.putPushRegReg('x29','lr');for(const[x,y]of[['x0','x1'],['x2','x3'],['x4','x5'],['x6','x7']])w.putPushRegReg(x,y);\nw.putLdrRegAddress('x16',gate);w.putLdrRegRegOffset('x17','x16',0);w.putCbzRegLabel('x17','skip');w.putStrRegRegOffset('xzr','x16',0);\nfor(let i=0;i<4;i++)w.putLdrRegRegOffset('x'+i,'x16',0x20+i*8);w.putLdrRegRegOffset('x16','x16',0x18);w.putBlrReg('x16');w.putLdrRegAddress('x16',gate);w.putStrRegRegOffset('x0','x16',8);w.putLabel('skip');for(const[x,y]of[['x6','x7'],['x4','x5'],['x2','x3'],['x0','x1']])w.putPopRegReg(x,y);w.putPopRegReg('x29','lr');w.putLdrRegAddress('x16',prior);w.putBrReg('x16');w.flush();}\nMemory.patchCode(v.add(8),8,p=>p.writePointer(code));\nfunction restore(){Memory.patchCode(v.add(8),8,p=>p.writePointer(prior));}\nfunction slots(){const n=at(0x54cafa8).readPointer().readS32(),a=at(0x54cafb0).readPointer(),o=[];for(let i=0;i<Math.min(n,20);i++){const c=a.add(i*8).readPointer();if(c.isNull()||!c.add(8).readU8())continue;const ai=c.add(0x6c0).readPointer();o.push({slot:i,client:c.toString(),state:c.add(8).readU8(),flag:c.add(0xb668).readU32(),ai:ai.toString()});}return o;}\nlet armed=false,stage=0,waitAt=0,client=null,slot=-1,pending=null,lastScan=0,reported=false;const applied=[],miss={};const before=new Set(slots().map(x=>x.client));\nfunction queue(fn,args){gate.add(0x18).writePointer(at(fn));for(let i=0;i<4;i++)gate.add(0x20+i*8).writePointer(args[i]||ptr(0));gate.writeU64(1);waitAt=Date.now();}\nglobalThis.wzmBotArm=()=>{armed=true;send({s:'nativeAiDifficultyArmed',pid:Process.id,before:slots()});};\nInterceptor.attach(at(0x3cf10e0),{onEnter(){if(!armed||stage===9)return;try{\n if(gate.readU64().equals(1)||Date.now()-waitAt<250)return;\n if(stage===2){if(Date.now()-lastScan<1000)return;lastScan=Date.now();pending=slots().filter(r=>r.flag===2 && ptr(r.ai).add(0xb258).readU8()!==BOT_DIFF && (miss[r.slot]||0)<5);if(!pending.length)return;stage=0;}\n if(stage===0){if(pending===null)pending=slots().filter(r=>r.flag===2);if(!pending.length){stage=9;restore();if(!reported){reported=true;send({s:'botInjectFinal',experiment:'all_native_ai_veteran_guard',applied,rows:slots()});}return;}const row=pending.shift();client=ptr(row.client);slot=row.slot;const ai=client.add(0x6c0).readPointer();if(ai.isNull()||!Process.findRangeByAddress(ai))throw Error('AI data absent');send({s:'nativeAiDifficultyBefore',slot,ai:ai.toString(),difficulty:ai.add(0xb258).readU8()});stage=1;queue(0x265ea3c,[ai,ptr(BOT_DIFF)]);return;}\n if(stage===1){const ai=client.add(0x6c0).readPointer(),value=ai.add(0xb258).readU8();if(value!==BOT_DIFF){miss[slot]=(miss[slot]||0)+1;send({s:'veteranRetry',slot,value,n:miss[slot]});stage=0;return;}const g=at(0x54bfb78).readPointer().readPointer().add(slot*0x31270);const result={slot,team:g.add(0x7f20).readU8(),difficulty:value,label:'Veteran'};applied.push(result);send({s:'veteranEnforced',...result});stage=0;}\n\n\n }catch(e){stage=9;restore();send({s:'botInjectError',experiment:'all_native_ai_veteran',error:String(e),rows:slots()});}}});\nsend({s:'nativeAiDifficultyLoaded',pid:Process.id,code:code.toString(),gate:gate.toString()});\n}\n";
  var PREVIEW_GUARD = `// Memory-only guard for the main-menu weapon picker crash (7 Nov 2026).
// 0x355ca54(x0, clientIdx, weaponName) updates the frontend preview client's weapon.
// Offline there is no frontend local client: the client table (GOT 0x54bcd30 count,
// 0x54bcd38 active flag, 0x54bcd40 array) is empty, x21 stays 0 and the function reads
// 0x147f64+0x2394+0x10 = 0x14a308 -> SIGSEGV (seen on selecting AK-74).
// When the client slot is missing, return 0, which is the function's own "nothing done" exit.
const b = Process.getModuleByName('libgame.so').base;
const got = o => b.add(o).readPointer();
const f = b.add(0x355ca54);
let skipped = 0, passed = 0;
if (f.readU32() !== 0xd10703ff) {
  send({ s: 'previewGuardBadOpcode', op: f.readU32().toString(16) });
} else {
  const orig = new NativeFunction(f, 'int', ['pointer', 'int', 'pointer']);
  Interceptor.replace(f, new NativeCallback(function (a, c, name) {
    let ok = false;
    try {
      const cnt = got(0x54bcd30).readS32(), flag = got(0x54bcd38).readS32();
      ok = flag !== 0 && cnt > 0 && !got(0x54bcd40).readPointer().isNull();
    } catch (e) { ok = false; }
    if (!ok) {
      skipped++;
      if (skipped <= 5) { let n = ''; try { n = name.readCString(64); } catch (e) {} send({ s: 'previewGuardSkip', n, skipped }); }
      return 0;
    }
    passed++;
    if (passed === 1 || skipped > 0 && passed === 2) send({ s: 'previewGuardPass', passed, skippedBefore: skipped });
    return orig(a, c, name);
  }, 'int', ['pointer', 'int', 'pointer']));
  send({ s: 'previewGuardInstalled' });
}
`;
  var WEAPON_CATALOG = "\nconst b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x),p=at(0x635b940+60*0xd0);\nconst base=p.readPointer(),stride=p.add(20).readU32(),capacity=p.add(16).readU32(),bits=p.add(0xb0).readPointer();\nif(stride!==0x530||capacity>2048)throw Error('pool layout mismatch');\nconst refs=[];for(let i=0;i<capacity;i++){if(!(bits.add((i>>>5)*4).readU32()&(0x80000000>>>(i&31))))continue;\n const asset=base.add(i*stride);try{const name=asset.add(8).readPointer().readUtf8String();if(name&&/^[a-zA-Z0-9_]{1,120}$/.test(name))refs.push({index:i,name,asset:asset.toString()});}catch(e){send({kind:'bad_asset',index:i,error:String(e)});}}\nsend({kind:'catalog',capacity,stride,refs,countBefore:at(0x6cb1ab0).readU32()});\nif(true){\n if(at(0x28fe554).readU32()!==0xd101c3ff)throw Error('callback opcode mismatch');\n const register=new NativeFunction(at(0x28fe554),'void',['int','pointer']);let pos=0,ended=false;\n const strings=refs.map(r=>Memory.allocUtf8String(r.name));\n Interceptor.attach(at(0x337c1c0),{onEnter(){if(ended)return;\n  try{\n   const st=at(0x54bb7e8).readPointer().add(8).readU32();\n   if(st>=5||at(0x6cb1abc).readU8()!==0)throw Error('frontend guard rejected');\n   const t0=Date.now();let k=0;while(pos<refs.length&&(k<4||Date.now()-t0<30)){register(pos+1,strings[pos]);pos++;k++;}\n   if(pos===refs.length){ended=true;send({kind:'done',processed:pos,count:at(0x6cb1ab0).readU32(),busy:at(0x6cb1abc).readU8()});}\n  }catch(e){ended=true;send({kind:'done',error:String(e),processed:pos});}\n }});\n}\n";
  var HUB_RESTORE = `'use strict';
// Runs one Lua source chunk on the game's own thread, at entry of the native
// LUI frame (0x337c1c0), where no Lua is executing. Never call from an RPC thread.
const b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);
const lVar=at(0x54bcd08).readPointer();
const load=new NativeFunction(at(0x4490778),'int',['pointer','pointer','size_t','pointer','pointer']);
const pcall=new NativeFunction(at(0x4486bc4),'int',['pointer','int','int','int']);
const tostr=new NativeFunction(at(0x4483720),'pointer',['pointer','int','pointer']);
const name=Memory.allocUtf8String('=wzm_bridge');const rdStr=p=>{try{return p.readUtf8String();}catch(e){let n=0;while(n<4194304&&p.add(n).readU8()!==0)n++;const u=new Uint8Array(p.readByteArray(n));let o='',i=0;while(i<n){const c=u[i];let cp=0xfffd,l=1;if(c<0x80)cp=c;else if(c>=0xc2&&c<0xe0&&i+1<n&&(u[i+1]&0xc0)===0x80){cp=((c&31)<<6)|(u[i+1]&63);l=2;}else if(c>=0xe0&&c<0xf0&&i+2<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80){cp=((c&15)<<12)|((u[i+1]&63)<<6)|(u[i+2]&63);l=3;}else if(c>=0xf0&&c<0xf5&&i+3<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80&&(u[i+3]&0xc0)===0x80){cp=((c&7)<<18)|((u[i+1]&63)<<12)|((u[i+2]&63)<<6)|(u[i+3]&63);l=4;}o+=String.fromCodePoint(cp);i+=l;}return o;}};
let pending=null;
Interceptor.attach(at(0x337c1c0),{onEnter(){
 if(pending===null)return;
 const L=lVar.readPointer();
 if(L.isNull())return;
 const src=pending;pending=null;
 const top=L.add(0x28).readPointer(),stk0=L.add(0x38).readPointer(),topOff=(top.compare(stk0)>=0&&top.compare(L.add(0x30).readPointer())<=0)?top.sub(stk0):null;
 let out={tid:Process.getCurrentThreadId(),L:L.toString()};
 try{
  const bytes=[27, 76, 74, 132, 24, 192, 5, 0, 2, 7, 0, 25, 0, 82, 82, 38, 12, 55, 2, 0, 0, 40, 3, 1, 0, 59, 2, 3, 2, 18, 4, 1, 0, 69, 2, 2, 1, 55, 2, 2, 0, 40, 3, 3, 0, 59, 2, 3, 2, 18, 4, 1, 0, 55, 5, 4, 0, 40, 6, 5, 0, 59, 5, 6, 5, 40, 6, 6, 0, 59, 5, 6, 5, 40, 6, 7, 0, 59, 5, 6, 5, 40, 6, 8, 0, 59, 5, 6, 5, 69, 2, 3, 1, 55, 2, 0, 0, 40, 3, 9, 0, 59, 2, 3, 2, 40, 4, 10, 0, 59, 4, 4, 0, 18, 5, 1, 0, 69, 2, 3, 1, 55, 2, 11, 0, 40, 3, 12, 0, 59, 2, 3, 2, 69, 2, 1, 2, 15, 0, 2, 0, 91, 3, 6, 128, 55, 2, 13, 0, 40, 3, 14, 0, 59, 2, 3, 2, 69, 2, 1, 2, 14, 0, 2, 0, 91, 3, 6, 128, 55, 2, 11, 0, 40, 3, 15, 0, 59, 2, 3, 2, 69, 2, 1, 2, 15, 0, 2, 0, 91, 3, 12, 128, 55, 2, 16, 0, 60, 2, 17, 2, 18, 4, 0, 0, 40, 5, 18, 0, 69, 2, 3, 1, 55, 2, 16, 0, 60, 2, 17, 2, 40, 4, 19, 0, 59, 4, 4, 0, 40, 5, 18, 0, 69, 2, 3, 1, 91, 2, 25, 128, 55, 2, 20, 0, 40, 3, 21, 0, 59, 2, 3, 2, 18, 4, 1, 0, 55, 5, 4, 0, 40, 6, 5, 0, 59, 5, 6, 5, 40, 6, 6, 0, 59, 5, 6, 5, 40, 6, 22, 0, 59, 5, 6, 5, 40, 6, 23, 0, 59, 5, 6, 5, 69, 2, 3, 1, 55, 2, 16, 0, 60, 2, 17, 2, 18, 4, 0, 0, 40, 5, 24, 0, 69, 2, 3, 1, 55, 2, 16, 0, 60, 2, 17, 2, 40, 4, 19, 0, 59, 4, 4, 0, 40, 5, 24, 0, 69, 2, 3, 1, 78, 0, 1, 0, 4, 135, 148, 165, 69, 248, 217, 192, 170, 11, 0, 4, 152, 188, 157, 217, 1, 161, 211, 180, 192, 13, 0, 4, 147, 193, 128, 143, 8, 224, 166, 179, 235, 2, 0, 4, 222, 246, 236, 221, 11, 237, 142, 238, 221, 8, 0, 12, 83, 84, 82, 69, 65, 75, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 4, 135, 140, 153, 69, 213, 224, 183, 170, 11, 0, 21, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 13, 65, 67, 84, 73, 79, 78, 83, 4, 237, 189, 188, 214, 1, 229, 156, 147, 221, 2, 0, 4, 165, 217, 137, 194, 5, 214, 183, 129, 156, 11, 0, 20, 71, 97, 109, 101, 77, 111, 100, 101, 115, 85, 116, 105, 108, 115, 4, 163, 141, 150, 137, 1, 142, 146, 237, 167, 15, 0, 16, 67, 79, 78, 68, 73, 84, 73, 79, 78, 83, 4, 201, 234, 253, 156, 5, 145, 254, 249, 176, 5, 0, 4, 150, 231, 214, 200, 12, 183, 195, 146, 144, 8, 0, 4, 227, 241, 200, 245, 2, 239, 209, 174, 22, 0, 4, 132, 235, 155, 216, 4, 202, 202, 219, 132, 7, 0, 4, 179, 195, 190, 202, 2, 240, 224, 215, 135, 15, 0, 4, 177, 146, 245, 173, 6, 246, 149, 172, 180, 5, 0, 18, 95, 68, 97, 116, 97, 83, 111, 117, 114, 99, 101, 115, 4, 158, 245, 151, 198, 8, 228, 223, 236, 217, 11, 0, 10, 80, 69, 82, 75, 4, 140, 141, 137, 204, 15, 165, 137, 240, 144, 13, 0, 13, 76, 79, 65, 68, 79, 85, 84, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 12, 85, 0, 2, 6, 1, 2, 1, 9, 9, 55, 5, 60, 2, 0, 1, 9, 2, 0, 0, 91, 2, 5, 128, 46, 2, 0, 0, 18, 4, 0, 0, 60, 5, 1, 1, 69, 2, 3, 1, 78, 0, 1, 0, 78, 0, 1, 0, 0, 0, 21, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 73, 110, 100, 101, 120, 16, 102, 101, 110, 99, 101, 83, 116, 97, 116, 101, 8, 1, 1, 1, 2, 2, 2, 2, 3, 5, 181, 1, 1, 3, 11, 1, 9, 0, 17, 17, 53, 9, 55, 3, 0, 0, 60, 3, 1, 3, 60, 3, 2, 3, 18, 5, 0, 0, 18, 6, 1, 0, 39, 7, 3, 0, 55, 8, 0, 0, 60, 8, 1, 8, 60, 8, 4, 8, 60, 8, 5, 8, 55, 9, 0, 0, 60, 9, 1, 9, 60, 9, 6, 9, 60, 9, 7, 9, 52, 10, 8, 0, 69, 3, 7, 1, 78, 0, 1, 0, 0, 192, 0, 16, 76, 69, 65, 86, 69, 95, 77, 69, 78, 85, 19, 66, 97, 99, 107, 79, 117, 116, 77, 101, 116, 104, 111, 100, 11, 86, 73, 84, 65, 76, 17, 67, 114, 105, 116, 105, 99, 97, 108, 105, 116, 121, 20, 67, 76, 73, 69, 78, 84, 95, 67, 79, 78, 78, 69, 67, 84, 12, 65, 116, 116, 97, 99, 104, 19, 68, 101, 102, 101, 114, 114, 101, 100, 70, 101, 110, 99, 101, 9, 76, 85, 73, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 7, 1, 9, 119, 0, 1, 4, 0, 4, 0, 12, 12, 65, 4, 55, 1, 0, 0, 40, 2, 1, 0, 59, 1, 2, 1, 69, 1, 1, 2, 15, 0, 1, 0, 91, 2, 5, 128, 55, 1, 2, 0, 40, 2, 3, 0, 59, 1, 2, 1, 18, 3, 0, 0, 69, 1, 2, 1, 78, 0, 1, 0, 4, 228, 140, 247, 237, 15, 159, 158, 182, 167, 10, 0, 19, 80, 76, 65, 89, 69, 82, 80, 82, 79, 70, 73, 76, 69, 4, 163, 141, 150, 137, 1, 142, 146, 237, 167, 15, 0, 16, 67, 79, 78, 68, 73, 84, 73, 79, 78, 83, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 4, 85, 0, 3, 7, 1, 2, 0, 11, 11, 72, 3, 46, 3, 0, 0, 18, 5, 0, 0, 18, 6, 1, 0, 69, 3, 3, 1, 55, 3, 0, 0, 40, 4, 1, 0, 59, 3, 4, 3, 18, 5, 0, 0, 18, 6, 1, 0, 69, 3, 3, 1, 78, 0, 1, 0, 0, 192, 4, 216, 165, 243, 234, 1, 206, 192, 145, 70, 0, 12, 83, 84, 82, 69, 65, 75, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 15, 0, 2, 2, 0, 0, 0, 1, 1, 84, 1, 78, 0, 1, 0, 1, 231, 2, 0, 2, 8, 0, 8, 0, 49, 49, 89, 31, 40, 2, 0, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 0, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 3, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 1, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 4, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 2, 0, 42, 7, 7, 0, 69, 2, 5, 1, 40, 2, 5, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 9, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 6, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 10, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 7, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 11, 0, 42, 7, 1, 0, 69, 2, 5, 1, 78, 0, 1, 0, 4, 213, 156, 154, 203, 2, 180, 163, 155, 210, 11, 0, 4, 143, 133, 255, 216, 4, 132, 198, 163, 184, 14, 0, 4, 178, 241, 150, 136, 7, 222, 205, 249, 121, 0, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 4, 165, 190, 151, 157, 4, 135, 194, 163, 201, 6, 0, 4, 188, 130, 164, 189, 4, 133, 240, 245, 255, 1, 3, 27, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 66, 105, 110, 97, 114, 121, 4, 153, 252, 149, 236, 15, 220, 250, 210, 22, 0, 1, 1, 1, 1, 2, 3, 5, 1, 6, 6, 6, 6, 7, 8, 10, 6, 11, 11, 11, 11, 12, 13, 15, 11, 16, 16, 16, 16, 17, 18, 20, 16, 21, 21, 21, 21, 22, 23, 25, 21, 26, 26, 26, 26, 27, 28, 30, 26, 31, 231, 2, 0, 2, 8, 0, 8, 0, 49, 49, 124, 31, 40, 2, 0, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 12, 0, 42, 7, 8, 0, 69, 2, 5, 1, 40, 2, 3, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 20, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 4, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 21, 0, 42, 7, 7, 0, 69, 2, 5, 1, 40, 2, 5, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 28, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 6, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 29, 0, 42, 7, 1, 0, 69, 2, 5, 1, 40, 2, 7, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 30, 0, 42, 7, 1, 0, 69, 2, 5, 1, 78, 0, 1, 0, 4, 213, 156, 154, 203, 2, 180, 163, 155, 210, 11, 0, 4, 143, 133, 255, 216, 4, 132, 198, 163, 184, 14, 0, 4, 178, 241, 150, 136, 7, 222, 205, 249, 121, 0, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 4, 165, 190, 151, 157, 4, 135, 194, 163, 201, 6, 0, 4, 188, 130, 164, 189, 4, 133, 240, 245, 255, 1, 3, 27, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 66, 105, 110, 97, 114, 121, 4, 153, 252, 149, 236, 15, 220, 250, 210, 22, 0, 1, 1, 1, 1, 2, 3, 5, 1, 6, 6, 6, 6, 7, 8, 10, 6, 11, 11, 11, 11, 12, 13, 15, 11, 16, 16, 16, 16, 17, 18, 20, 16, 21, 21, 21, 21, 22, 23, 25, 21, 26, 26, 26, 26, 27, 28, 30, 26, 31, 102, 0, 2, 8, 0, 3, 0, 9, 9, 159, 1, 6, 40, 2, 0, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 31, 0, 42, 7, 6, 0, 69, 2, 5, 1, 78, 0, 1, 0, 4, 188, 130, 164, 189, 4, 133, 240, 245, 255, 1, 3, 27, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 66, 105, 110, 97, 114, 121, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 1, 1, 1, 1, 2, 3, 5, 1, 6, 135, 6, 0, 2, 8, 0, 16, 0, 113, 113, 169, 1, 71, 40, 2, 0, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 37, 0, 42, 7, 3, 0, 69, 2, 5, 1, 40, 2, 3, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 40, 0, 42, 7, 6, 0, 69, 2, 5, 1, 40, 2, 4, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 46, 0, 42, 7, 6, 0, 69, 2, 5, 1, 40, 2, 5, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 52, 0, 42, 7, 6, 0, 69, 2, 5, 1, 40, 2, 6, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 58, 0, 42, 7, 6, 0, 69, 2, 5, 1, 40, 2, 7, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 64, 0, 42, 7, 6, 0, 69, 2, 5, 1, 40, 2, 8, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 70, 0, 42, 7, 7, 0, 69, 2, 5, 1, 40, 2, 9, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 77, 0, 42, 7, 7, 0, 69, 2, 5, 1, 40, 2, 10, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 84, 0, 42, 7, 2, 0, 69, 2, 5, 1, 40, 2, 11, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 86, 0, 42, 7, 2, 0, 69, 2, 5, 1, 40, 2, 12, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 88, 0, 42, 7, 3, 0, 69, 2, 5, 1, 40, 2, 13, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 91, 0, 42, 7, 3, 0, 69, 2, 5, 1, 40, 2, 14, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 94, 0, 42, 7, 3, 0, 69, 2, 5, 1, 40, 2, 15, 0, 59, 2, 2, 0, 18, 4, 2, 0, 60, 2, 1, 2, 40, 5, 2, 0, 42, 6, 97, 0, 42, 7, 6, 0, 69, 2, 5, 1, 78, 0, 1, 0, 4, 153, 171, 199, 196, 9, 206, 243, 231, 99, 0, 4, 213, 156, 154, 203, 2, 180, 163, 155, 210, 11, 0, 4, 143, 133, 255, 216, 4, 132, 198, 163, 184, 14, 0, 4, 178, 241, 150, 136, 7, 222, 205, 249, 121, 0, 4, 253, 221, 249, 223, 6, 251, 235, 202, 196, 13, 0, 4, 201, 234, 253, 156, 5, 145, 254, 249, 176, 5, 0, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 4, 165, 190, 151, 157, 4, 135, 194, 163, 201, 6, 0, 4, 153, 252, 149, 236, 15, 220, 250, 210, 22, 0, 4, 215, 178, 150, 173, 14, 177, 169, 234, 194, 2, 0, 4, 129, 148, 174, 205, 9, 251, 166, 199, 179, 5, 0, 4, 192, 146, 225, 207, 15, 253, 150, 248, 139, 15, 0, 4, 242, 207, 153, 170, 5, 221, 216, 255, 178, 1, 0, 4, 188, 130, 164, 189, 4, 133, 240, 245, 255, 1, 3, 27, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 66, 105, 110, 97, 114, 121, 4, 178, 205, 236, 219, 3, 135, 192, 165, 166, 8, 0, 1, 1, 1, 1, 2, 3, 5, 1, 6, 6, 6, 6, 7, 8, 10, 6, 11, 11, 11, 11, 12, 13, 15, 11, 16, 16, 16, 16, 17, 18, 20, 16, 21, 21, 21, 21, 22, 23, 25, 21, 26, 26, 26, 26, 27, 28, 30, 26, 31, 31, 31, 31, 32, 33, 35, 31, 36, 36, 36, 36, 37, 38, 40, 36, 41, 41, 41, 41, 42, 43, 45, 41, 46, 46, 46, 46, 47, 48, 50, 46, 51, 51, 51, 51, 52, 53, 55, 51, 56, 56, 56, 56, 57, 58, 60, 56, 61, 61, 61, 61, 62, 63, 65, 61, 66, 66, 66, 66, 67, 68, 70, 66, 71, 155, 2, 1, 2, 10, 0, 13, 0, 22, 22, 81, 176, 1, 52, 2, 0, 0, 52, 3, 1, 0, 52, 4, 2, 0, 52, 5, 3, 0, 52, 6, 4, 0, 40, 7, 5, 0, 53, 8, 0, 24, 40, 9, 6, 0, 63, 2, 9, 8, 40, 9, 7, 0, 63, 3, 9, 8, 40, 9, 8, 0, 63, 4, 9, 8, 40, 9, 9, 0, 63, 5, 9, 8, 40, 9, 10, 0, 63, 6, 9, 8, 63, 8, 7, 0, 40, 7, 11, 0, 54, 8, 12, 0, 63, 8, 7, 0, 78, 0, 1, 0, 1, 0, 5, 5, 143, 231, 223, 213, 15, 241, 244, 158, 154, 4, 0, 3, 232, 7, 5, 135, 148, 165, 69, 248, 217, 192, 170, 11, 0, 3, 232, 7, 5, 156, 128, 215, 154, 15, 172, 151, 243, 188, 7, 0, 3, 160, 6, 5, 135, 140, 153, 69, 213, 224, 183, 170, 11, 0, 3, 232, 7, 5, 171, 135, 219, 247, 13, 239, 247, 129, 174, 5, 0, 3, 0, 4, 154, 203, 223, 236, 1, 212, 148, 185, 131, 2, 0, 4, 143, 231, 223, 213, 15, 241, 244, 158, 154, 4, 0, 4, 156, 128, 215, 154, 15, 172, 151, 243, 188, 7, 0, 4, 135, 148, 165, 69, 248, 217, 192, 170, 11, 0, 4, 135, 140, 153, 69, 213, 224, 183, 170, 11, 0, 4, 171, 135, 219, 247, 13, 239, 247, 129, 174, 5, 0, 4, 240, 139, 246, 164, 9, 132, 217, 243, 248, 14, 0, 0, 0, 0, 0, 0, 4, 39, 74, 84, 159, 161, 161, 162, 162, 163, 163, 164, 164, 165, 165, 166, 166, 167, 169, 169, 175, 176, 138, 1, 0, 2, 7, 1, 4, 0, 12, 12, 199, 3, 4, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 54, 5, 3, 0, 18, 6, 2, 0, 69, 3, 3, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 181, 210, 248, 188, 2, 175, 194, 203, 254, 8, 0, 4, 198, 237, 134, 226, 1, 155, 174, 143, 159, 2, 0, 19, 77, 101, 110, 117, 78, 97, 118, 105, 103, 97, 116, 111, 114, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 138, 1, 0, 2, 7, 1, 4, 0, 12, 12, 205, 3, 4, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 54, 5, 3, 0, 18, 6, 2, 0, 69, 3, 3, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 160, 179, 226, 192, 12, 177, 171, 206, 220, 10, 0, 4, 198, 237, 134, 226, 1, 155, 174, 143, 159, 2, 0, 19, 77, 101, 110, 117, 78, 97, 118, 105, 103, 97, 116, 111, 114, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 138, 1, 0, 2, 7, 1, 4, 0, 12, 12, 211, 3, 4, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 54, 5, 3, 0, 18, 6, 2, 0, 69, 3, 3, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 237, 185, 144, 172, 12, 163, 173, 230, 174, 9, 0, 4, 198, 237, 134, 226, 1, 155, 174, 143, 159, 2, 0, 19, 77, 101, 110, 117, 78, 97, 118, 105, 103, 97, 116, 111, 114, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 138, 1, 0, 2, 7, 1, 4, 0, 12, 12, 217, 3, 4, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 54, 5, 3, 0, 18, 6, 2, 0, 69, 3, 3, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 226, 148, 218, 241, 13, 185, 241, 212, 189, 3, 0, 4, 198, 237, 134, 226, 1, 155, 174, 143, 159, 2, 0, 19, 77, 101, 110, 117, 78, 97, 118, 105, 103, 97, 116, 111, 114, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 140, 1, 0, 2, 7, 2, 5, 0, 13, 13, 223, 3, 3, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 46, 5, 1, 0, 40, 6, 3, 0, 59, 5, 6, 5, 40, 6, 4, 0, 69, 3, 3, 1, 78, 0, 1, 0, 7, 128, 6, 192, 4, 175, 160, 164, 20, 183, 184, 128, 154, 14, 0, 4, 150, 249, 128, 128, 8, 178, 146, 175, 122, 0, 4, 230, 158, 207, 223, 4, 254, 185, 223, 216, 7, 0, 20, 70, 84, 85, 69, 76, 85, 73, 65, 99, 116, 105, 111, 110, 115, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 212, 1, 0, 2, 9, 2, 8, 0, 21, 21, 233, 3, 4, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 18, 5, 2, 0, 55, 6, 3, 0, 40, 7, 4, 0, 59, 6, 7, 6, 40, 7, 5, 0, 59, 6, 7, 6, 40, 7, 6, 0, 59, 6, 7, 6, 46, 7, 1, 0, 40, 8, 7, 0, 59, 7, 8, 7, 69, 3, 4, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 6, 192, 4, 201, 234, 253, 156, 5, 145, 254, 249, 176, 5, 0, 4, 131, 206, 131, 244, 2, 182, 232, 232, 141, 13, 0, 4, 179, 195, 190, 202, 2, 240, 224, 215, 135, 15, 0, 4, 177, 146, 245, 173, 6, 246, 149, 172, 180, 5, 0, 18, 95, 68, 97, 116, 97, 83, 111, 117, 114, 99, 101, 115, 4, 203, 210, 175, 129, 1, 145, 237, 145, 155, 9, 0, 13, 76, 79, 65, 68, 79, 85, 84, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 134, 3, 0, 2, 8, 1, 11, 0, 44, 44, 239, 3, 11, 60, 2, 0, 1, 14, 0, 2, 0, 91, 3, 1, 128, 46, 2, 0, 0, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 69, 3, 1, 2, 15, 0, 3, 0, 91, 4, 13, 128, 55, 3, 3, 0, 40, 4, 4, 0, 59, 3, 4, 3, 54, 5, 5, 0, 18, 6, 2, 0, 69, 3, 3, 1, 55, 3, 6, 0, 40, 4, 7, 0, 59, 3, 4, 3, 18, 5, 2, 0, 39, 6, 8, 0, 39, 7, 9, 0, 69, 3, 4, 1, 55, 3, 1, 0, 40, 4, 2, 0, 59, 3, 4, 3, 69, 3, 1, 2, 14, 0, 3, 0, 91, 3, 13, 128, 55, 3, 3, 0, 40, 4, 4, 0, 59, 3, 4, 3, 54, 5, 10, 0, 18, 6, 2, 0, 69, 3, 3, 1, 55, 3, 6, 0, 40, 4, 7, 0, 59, 3, 4, 3, 18, 5, 2, 0, 39, 6, 8, 0, 39, 7, 9, 0, 69, 3, 4, 1, 44, 3, 2, 0, 79, 3, 2, 0, 7, 128, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 203, 152, 171, 201, 2, 247, 180, 186, 129, 10, 0, 11, 99, 108, 105, 99, 107, 19, 103, 101, 97, 114, 95, 117, 112, 95, 115, 116, 111, 114, 101, 4, 196, 173, 162, 151, 12, 185, 211, 204, 205, 14, 0, 19, 70, 82, 79, 78, 84, 69, 78, 68, 95, 68, 76, 79, 71, 1, 3, 0, 0, 5, 204, 198, 142, 251, 10, 177, 151, 134, 176, 8, 0, 5, 142, 129, 162, 148, 6, 193, 229, 178, 160, 4, 0, 4, 198, 237, 134, 226, 1, 155, 174, 143, 159, 2, 0, 19, 77, 101, 110, 117, 78, 97, 118, 105, 103, 97, 116, 111, 114, 4, 244, 150, 243, 174, 6, 233, 186, 206, 174, 5, 0, 11, 83, 84, 79, 82, 69, 16, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 10, 10, 155, 3, 0, 0, 9, 3, 16, 0, 41, 41, 253, 3, 5, 46, 0, 0, 0, 60, 0, 0, 0, 46, 2, 1, 0, 40, 3, 1, 0, 69, 0, 3, 1, 55, 0, 2, 0, 40, 1, 3, 0, 59, 0, 1, 0, 46, 2, 1, 0, 40, 3, 4, 0, 59, 2, 3, 2, 46, 3, 2, 0, 44, 4, 1, 0, 39, 5, 5, 0, 55, 6, 6, 0, 40, 7, 7, 0, 59, 6, 7, 6, 46, 8, 2, 0, 69, 6, 2, 0, 68, 0, 4, 1, 55, 0, 8, 0, 40, 1, 9, 0, 59, 0, 1, 0, 46, 2, 2, 0, 55, 3, 10, 0, 40, 4, 11, 0, 59, 3, 4, 3, 40, 4, 12, 0, 59, 3, 4, 3, 40, 4, 13, 0, 59, 3, 4, 3, 40, 4, 14, 0, 59, 3, 4, 3, 69, 0, 3, 1, 46, 0, 0, 0, 40, 1, 15, 0, 59, 0, 1, 0, 46, 2, 1, 0, 46, 3, 2, 0, 69, 0, 3, 1, 78, 0, 1, 0, 2, 192, 6, 192, 7, 128, 4, 236, 168, 154, 157, 14, 151, 167, 165, 223, 15, 0, 4, 227, 241, 200, 245, 2, 239, 209, 174, 22, 0, 4, 132, 235, 155, 216, 4, 202, 202, 219, 132, 7, 0, 4, 179, 195, 190, 202, 2, 240, 224, 215, 135, 15, 0, 4, 177, 146, 245, 173, 6, 246, 149, 172, 180, 5, 0, 18, 95, 68, 97, 116, 97, 83, 111, 117, 114, 99, 101, 115, 4, 158, 245, 151, 198, 8, 228, 223, 236, 217, 11, 0, 10, 80, 69, 82, 75, 4, 149, 244, 172, 132, 4, 132, 189, 215, 230, 5, 0, 13, 76, 79, 65, 68, 79, 85, 84, 13, 103, 101, 97, 114, 95, 117, 112, 4, 172, 138, 140, 166, 5, 138, 230, 192, 185, 4, 0, 4, 209, 139, 203, 176, 11, 142, 239, 133, 226, 2, 0, 25, 77, 97, 105, 110, 77, 101, 110, 117, 77, 111, 98, 105, 108, 101, 85, 116, 105, 108, 115, 4, 156, 128, 215, 154, 15, 172, 151, 243, 188, 7, 0, 21, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 221, 50, 1, 2, 45, 2, 128, 1, 4, 173, 6, 218, 12, 132, 2, 137, 2, 55, 2, 0, 0, 55, 3, 1, 0, 55, 4, 2, 0, 55, 5, 3, 0, 60, 6, 4, 3, 60, 6, 5, 6, 69, 6, 1, 2, 40, 7, 7, 0, 64, 7, 6, 6, 40, 7, 8, 0, 55, 8, 9, 0, 63, 8, 7, 6, 13, 7, 1, 0, 91, 7, 1, 128, 60, 7, 10, 1, 60, 8, 11, 3, 18, 10, 6, 0, 18, 11, 7, 0, 69, 8, 3, 2, 18, 7, 8, 0, 46, 8, 0, 0, 18, 10, 6, 0, 18, 11, 7, 0, 18, 12, 1, 0, 69, 8, 4, 1, 13, 8, 1, 0, 91, 8, 1, 128, 60, 8, 12, 1, 18, 9, 6, 0, 60, 10, 13, 4, 40, 12, 14, 0, 53, 13, 0, 8, 64, 7, 10, 13, 69, 10, 3, 2, 40, 11, 15, 0, 40, 12, 14, 0, 63, 12, 11, 10, 18, 13, 10, 0, 60, 11, 16, 10, 42, 14, 0, 0, 42, 15, 1, 0, 42, 16, 0, 0, 42, 17, 1, 0, 42, 18, 0, 0, 42, 19, 128, 7, 42, 20, 0, 0, 42, 21, 80, 0, 69, 11, 10, 1, 18, 13, 10, 0, 60, 11, 17, 10, 42, 14, 100, 0, 69, 11, 3, 1, 18, 13, 9, 0, 60, 11, 18, 9, 18, 14, 10, 0, 69, 11, 3, 1, 40, 11, 14, 0, 63, 10, 11, 9, 18, 13, 9, 0, 60, 11, 19, 9, 55, 14, 20, 0, 40, 15, 21, 0, 59, 14, 15, 14, 40, 16, 22, 0, 69, 14, 2, 0, 68, 11, 1, 1, 18, 13, 9, 0, 60, 11, 23, 9, 39, 14, 24, 0, 69, 11, 3, 1, 18, 11, 6, 0, 55, 12, 25, 0, 40, 13, 26, 0, 59, 12, 13, 12, 18, 14, 7, 0, 55, 15, 25, 0, 40, 16, 27, 0, 59, 15, 16, 15, 18, 17, 7, 0, 69, 15, 2, 0, 68, 12, 1, 1, 55, 12, 28, 0, 40, 13, 29, 0, 59, 12, 13, 12, 18, 14, 7, 0, 55, 15, 30, 0, 40, 16, 31, 0, 59, 15, 16, 15, 40, 16, 32, 0, 59, 15, 16, 15, 40, 16, 33, 0, 59, 15, 16, 15, 40, 16, 34, 0, 59, 15, 16, 15, 69, 12, 3, 1, 55, 12, 35, 0, 40, 13, 36, 0, 59, 12, 13, 12, 18, 14, 7, 0, 55, 15, 30, 0, 40, 16, 31, 0, 59, 15, 16, 15, 40, 16, 32, 0, 59, 15, 16, 15, 40, 16, 37, 0, 59, 15, 16, 15, 40, 16, 38, 0, 59, 15, 16, 15, 69, 12, 3, 1, 55, 12, 39, 0, 40, 13, 40, 0, 59, 12, 13, 12, 18, 14, 7, 0, 40, 15, 41, 0, 44, 16, 2, 0, 69, 12, 4, 1, 44, 12, 0, 0, 60, 13, 13, 4, 40, 15, 42, 0, 53, 16, 0, 8, 64, 7, 10, 16, 69, 13, 3, 2, 18, 12, 13, 0, 40, 13, 15, 0, 40, 14, 43, 0, 63, 14, 13, 12, 40, 13, 44, 0, 59, 13, 13, 12, 18, 15, 13, 0, 60, 13, 45, 13, 44, 16, 2, 0, 69, 13, 3, 1, 18, 15, 12, 0, 60, 13, 16, 12, 42, 16, 0, 0, 42, 17, 0, 0, 42, 18, 0, 0, 42, 19, 0, 0, 42, 20, 0, 0, 42, 21, 0, 0, 42, 22, 0, 0, 42, 23, 0, 0, 69, 13, 10, 1, 18, 15, 6, 0, 60, 13, 18, 6, 18, 16, 12, 0, 69, 13, 3, 1, 40, 13, 43, 0, 63, 12, 13, 6, 44, 13, 0, 0, 60, 14, 13, 4, 40, 16, 46, 0, 53, 17, 0, 8, 64, 7, 10, 17, 69, 14, 3, 2, 18, 13, 14, 0, 40, 14, 15, 0, 40, 15, 47, 0, 63, 15, 14, 13, 40, 14, 48, 0, 59, 14, 14, 13, 18, 16, 14, 0, 60, 14, 45, 14, 44, 17, 1, 0, 69, 14, 3, 1, 18, 16, 13, 0, 60, 14, 16, 13, 42, 17, 0, 0, 42, 18, 0, 0, 42, 19, 0, 0, 42, 20, 0, 0, 42, 21, 0, 0, 42, 22, 0, 0, 42, 23, 0, 0, 42, 24, 0, 0, 69, 14, 10, 1, 18, 16, 6, 0, 60, 14, 18, 6, 18, 17, 13, 0, 69, 14, 3, 1, 40, 14, 47, 0, 63, 13, 14, 6, 44, 14, 0, 0, 53, 15, 0, 8, 64, 7, 10, 15, 55, 16, 30, 0, 40, 17, 31, 0, 59, 16, 17, 16, 40, 17, 49, 0, 59, 16, 17, 16, 40, 17, 50, 0, 59, 16, 17, 16, 40, 17, 51, 0, 59, 16, 17, 16, 64, 16, 12, 15, 60, 16, 13, 4, 40, 18, 52, 0, 18, 19, 15, 0, 69, 16, 3, 2, 18, 14, 16, 0, 18, 18, 14, 0, 60, 16, 16, 14, 42, 19, 0, 0, 42, 20, 1, 0, 43, 21, 0, 0, 43, 22, 0, 0, 42, 23, 40, 0, 42, 24, 248, 1, 42, 25, 84, 254, 42, 26, 116, 255, 69, 16, 10, 1, 18, 18, 6, 0, 60, 16, 18, 6, 18, 19, 14, 0, 69, 16, 3, 1, 40, 16, 53, 0, 63, 14, 16, 6, 44, 16, 0, 0, 53, 17, 0, 8, 64, 7, 10, 17, 55, 18, 30, 0, 40, 19, 31, 0, 59, 18, 19, 18, 40, 19, 49, 0, 59, 18, 19, 18, 40, 19, 54, 0, 59, 18, 19, 18, 40, 19, 55, 0, 59, 18, 19, 18, 64, 18, 12, 17, 60, 18, 13, 4, 40, 20, 52, 0, 18, 21, 17, 0, 69, 18, 3, 2, 18, 16, 18, 0, 18, 20, 16, 0, 60, 18, 16, 16, 42, 21, 0, 0, 42, 22, 1, 0, 43, 23, 0, 0, 43, 24, 0, 0, 42, 25, 40, 0, 42, 26, 8, 1, 42, 27, 132, 255, 42, 28, 100, 0, 69, 18, 10, 1, 18, 20, 6, 0, 60, 18, 18, 6, 18, 21, 16, 0, 69, 18, 3, 1, 40, 18, 56, 0, 63, 16, 18, 6, 44, 18, 0, 0, 53, 19, 0, 8, 64, 7, 10, 19, 55, 20, 30, 0, 40, 21, 31, 0, 59, 20, 21, 20, 40, 21, 57, 0, 59, 20, 21, 20, 40, 21, 58, 0, 59, 20, 21, 20, 64, 20, 12, 19, 60, 20, 13, 4, 40, 22, 52, 0, 18, 23, 19, 0, 69, 20, 3, 2, 18, 18, 20, 0, 18, 22, 18, 0, 60, 20, 16, 18, 42, 23, 0, 0, 42, 24, 1, 0, 43, 25, 0, 0, 43, 26, 0, 0, 42, 27, 24, 1, 42, 28, 248, 1, 42, 29, 132, 255, 42, 30, 100, 0, 69, 20, 10, 1, 18, 22, 6, 0, 60, 20, 18, 6, 18, 23, 18, 0, 69, 20, 3, 1, 40, 20, 59, 0, 63, 18, 20, 6, 44, 20, 0, 0, 53, 21, 0, 8, 64, 7, 10, 21, 55, 22, 30, 0, 40, 23, 31, 0, 59, 22, 23, 22, 40, 23, 60, 0, 59, 22, 23, 22, 40, 23, 61, 0, 59, 22, 23, 22, 64, 22, 12, 21, 60, 22, 13, 4, 40, 24, 52, 0, 18, 25, 21, 0, 69, 22, 3, 2, 18, 20, 22, 0, 18, 24, 20, 0, 60, 22, 16, 20, 42, 25, 0, 0, 42, 26, 1, 0, 43, 27, 0, 0, 43, 28, 0, 0, 42, 29, 40, 0, 42, 30, 248, 1, 42, 31, 114, 0, 42, 32, 26, 1, 69, 22, 10, 1, 18, 24, 6, 0, 60, 22, 18, 6, 18, 25, 20, 0, 69, 22, 3, 1, 40, 22, 62, 0, 63, 20, 22, 6, 44, 22, 0, 0, 53, 23, 0, 8, 64, 7, 10, 23, 60, 24, 13, 4, 40, 26, 63, 0, 18, 27, 23, 0, 69, 24, 3, 2, 18, 22, 24, 0, 40, 24, 64, 0, 59, 24, 24, 22, 40, 25, 65, 0, 59, 24, 25, 24, 40, 25, 66, 0, 59, 24, 25, 24, 18, 26, 24, 0, 60, 24, 67, 24, 55, 27, 20, 0, 40, 28, 21, 0, 59, 27, 28, 27, 40, 29, 68, 0, 69, 27, 2, 2, 42, 28, 0, 0, 69, 24, 4, 1, 18, 26, 22, 0, 60, 24, 16, 22, 42, 27, 0, 0, 42, 28, 1, 0, 43, 29, 0, 0, 43, 30, 0, 0, 42, 31, 40, 0, 42, 32, 248, 1, 42, 33, 68, 1, 42, 34, 236, 1, 69, 24, 10, 1, 18, 26, 6, 0, 60, 24, 18, 6, 18, 27, 22, 0, 69, 24, 3, 1, 40, 24, 69, 0, 63, 22, 24, 6, 44, 24, 0, 0, 60, 25, 70, 3, 60, 25, 5, 25, 69, 25, 1, 2, 18, 24, 25, 0, 40, 25, 15, 0, 40, 26, 71, 0, 63, 26, 25, 24, 18, 27, 24, 0, 60, 25, 45, 24, 44, 28, 1, 0, 69, 25, 3, 1, 18, 27, 24, 0, 60, 25, 72, 24, 43, 28, 1, 0, 42, 29, 0, 0, 69, 25, 4, 1, 18, 27, 24, 0, 60, 25, 73, 24, 55, 28, 74, 0, 40, 30, 75, 0, 69, 28, 2, 2, 42, 29, 0, 0, 69, 25, 4, 1, 18, 27, 24, 0, 60, 25, 16, 24, 42, 28, 0, 0, 42, 29, 1, 0, 43, 30, 0, 0, 43, 31, 0, 0, 42, 32, 40, 0, 42, 33, 248, 1, 42, 34, 43, 1, 42, 35, 235, 1, 69, 25, 10, 1, 18, 27, 6, 0, 60, 25, 18, 6, 18, 28, 24, 0, 69, 25, 3, 1, 40, 25, 71, 0, 63, 24, 25, 6, 44, 25, 0, 0, 60, 26, 13, 4, 40, 28, 76, 0, 53, 29, 0, 8, 64, 7, 10, 29, 69, 26, 3, 2, 18, 25, 26, 0, 40, 26, 15, 0, 40, 27, 77, 0, 63, 27, 26, 25, 18, 28, 25, 0, 60, 26, 78, 25, 42, 29, 2, 0, 69, 26, 3, 1, 18, 28, 25, 0, 60, 26, 16, 25, 42, 29, 1, 0, 42, 30, 0, 0, 43, 31, 0, 0, 43, 32, 0, 0, 42, 33, 40, 253, 42, 34, 184, 255, 42, 35, 4, 255, 42, 36, 236, 1, 69, 26, 10, 1, 18, 28, 6, 0, 60, 26, 18, 6, 18, 29, 25, 0, 69, 26, 3, 1, 40, 26, 77, 0, 63, 25, 26, 6, 44, 26, 0, 0, 60, 27, 79, 3, 60, 27, 5, 27, 69, 27, 1, 2, 18, 26, 27, 0, 40, 27, 15, 0, 40, 28, 80, 0, 63, 28, 27, 26, 18, 29, 26, 0, 60, 27, 16, 26, 42, 30, 1, 0, 42, 31, 0, 0, 43, 32, 0, 0, 43, 33, 0, 0, 42, 34, 39, 253, 42, 35, 184, 255, 42, 36, 72, 254, 42, 37, 152, 254, 69, 27, 10, 1, 18, 29, 6, 0, 60, 27, 18, 6, 18, 30, 26, 0, 69, 27, 3, 1, 40, 27, 80, 0, 63, 26, 27, 6, 44, 27, 0, 0, 60, 28, 13, 4, 40, 30, 81, 0, 53, 31, 0, 8, 64, 7, 10, 31, 69, 28, 3, 2, 18, 27, 28, 0, 40, 28, 15, 0, 40, 29, 82, 0, 63, 29, 28, 27, 18, 30, 27, 0, 60, 28, 16, 27, 42, 31, 1, 0, 42, 32, 0, 0, 43, 33, 0, 0, 43, 34, 0, 0, 42, 35, 40, 253, 42, 36, 89, 255, 42, 37, 164, 254, 42, 38, 244, 254, 69, 28, 10, 1, 18, 30, 6, 0, 60, 28, 18, 6, 18, 31, 27, 0, 69, 28, 3, 1, 40, 28, 82, 0, 63, 27, 28, 6, 44, 28, 0, 0, 60, 29, 13, 4, 40, 31, 83, 0, 53, 32, 0, 8, 64, 7, 10, 32, 69, 29, 3, 2, 18, 28, 29, 0, 40, 29, 15, 0, 40, 30, 84, 0, 63, 30, 29, 28, 40, 29, 85, 0, 59, 29, 29, 28, 18, 31, 29, 0, 60, 29, 45, 29, 44, 32, 2, 0, 69, 29, 3, 1, 40, 29, 86, 0, 59, 29, 29, 28, 18, 31, 29, 0, 60, 29, 87, 29, 43, 32, 2, 0, 42, 33, 0, 0, 69, 29, 4, 1, 40, 29, 86, 0, 59, 29, 29, 28, 18, 31, 29, 0, 60, 29, 73, 29, 55, 32, 74, 0, 40, 34, 88, 0, 69, 32, 2, 2, 42, 33, 0, 0, 69, 29, 4, 1, 18, 31, 28, 0, 60, 29, 16, 28, 42, 32, 1, 0, 42, 33, 0, 0, 43, 34, 0, 0, 43, 35, 0, 0, 42, 36, 104, 255, 42, 37, 184, 255, 42, 38, 164, 254, 42, 39, 244, 254, 69, 29, 10, 1, 18, 31, 6, 0, 60, 29, 18, 6, 18, 32, 28, 0, 69, 29, 3, 1, 40, 29, 84, 0, 63, 28, 29, 6, 44, 29, 0, 0, 60, 30, 70, 3, 60, 30, 5, 30, 69, 30, 1, 2, 18, 29, 30, 0, 40, 30, 15, 0, 40, 31, 89, 0, 63, 31, 30, 29, 18, 32, 29, 0, 60, 30, 72, 29, 43, 33, 3, 0, 42, 34, 0, 0, 69, 30, 4, 1, 18, 32, 29, 0, 60, 30, 16, 29, 42, 33, 0, 0, 42, 34, 1, 0, 43, 35, 0, 0, 43, 36, 0, 0, 42, 37, 40, 0, 42, 38, 6, 1, 42, 39, 47, 1, 42, 40, 49, 1, 69, 30, 10, 1, 18, 32, 6, 0, 60, 30, 18, 6, 18, 33, 29, 0, 69, 30, 3, 1, 40, 30, 89, 0, 63, 29, 30, 6, 44, 30, 0, 0, 60, 31, 70, 3, 60, 31, 5, 31, 69, 31, 1, 2, 18, 30, 31, 0, 40, 31, 15, 0, 40, 32, 90, 0, 63, 32, 31, 30, 18, 33, 30, 0, 60, 31, 72, 30, 43, 34, 3, 0, 42, 35, 0, 0, 69, 31, 4, 1, 18, 33, 30, 0, 60, 31, 16, 30, 42, 34, 0, 0, 42, 35, 1, 0, 43, 36, 0, 0, 43, 37, 0, 0, 42, 38, 26, 1, 42, 39, 248, 1, 42, 40, 47, 1, 42, 41, 49, 1, 69, 31, 10, 1, 18, 33, 6, 0, 60, 31, 18, 6, 18, 34, 30, 0, 69, 31, 3, 1, 40, 31, 90, 0, 63, 30, 31, 6, 44, 31, 0, 0, 60, 32, 70, 3, 60, 32, 5, 32, 69, 32, 1, 2, 18, 31, 32, 0, 40, 32, 15, 0, 40, 33, 91, 0, 63, 33, 32, 31, 18, 34, 31, 0, 60, 32, 72, 31, 43, 35, 3, 0, 42, 36, 0, 0, 69, 32, 4, 1, 18, 34, 31, 0, 60, 32, 92, 31, 42, 35, 45, 0, 42, 36, 0, 0, 69, 32, 4, 1, 18, 34, 31, 0, 60, 32, 73, 31, 55, 35, 74, 0, 40, 37, 93, 0, 69, 35, 2, 2, 42, 36, 0, 0, 69, 32, 4, 1, 18, 34, 31, 0, 60, 32, 16, 31, 42, 35, 0, 0, 42, 36, 1, 0, 43, 37, 0, 0, 43, 38, 0, 0, 42, 39, 9, 1, 42, 40, 25, 1, 42, 41, 40, 1, 42, 42, 56, 1, 69, 32, 10, 1, 18, 34, 6, 0, 60, 32, 18, 6, 18, 35, 31, 0, 69, 32, 3, 1, 40, 32, 91, 0, 63, 31, 32, 6, 44, 32, 0, 0, 60, 33, 79, 3, 60, 33, 5, 33, 69, 33, 1, 2, 18, 32, 33, 0, 40, 33, 15, 0, 40, 34, 94, 0, 63, 34, 33, 32, 18, 35, 32, 0, 60, 33, 16, 32, 42, 36, 0, 0, 42, 37, 0, 0, 42, 38, 0, 0, 42, 39, 0, 0, 42, 40, 244, 1, 42, 41, 68, 253, 42, 42, 100, 0, 42, 43, 156, 255, 69, 33, 10, 1, 18, 35, 6, 0, 60, 33, 18, 6, 18, 36, 32, 0, 69, 33, 3, 1, 40, 33, 94, 0, 63, 32, 33, 6, 44, 33, 0, 0, 60, 34, 13, 4, 40, 36, 95, 0, 53, 37, 0, 8, 64, 7, 10, 37, 69, 34, 3, 2, 18, 33, 34, 0, 40, 34, 15, 0, 40, 35, 96, 0, 63, 35, 34, 33, 40, 34, 97, 0, 59, 34, 34, 33, 18, 36, 34, 0, 60, 34, 45, 34, 44, 37, 2, 0, 69, 34, 3, 1, 18, 36, 33, 0, 60, 34, 16, 33, 42, 37, 0, 0, 42, 38, 1, 0, 43, 39, 0, 0, 43, 40, 0, 0, 42, 41, 48, 2, 42, 42, 20, 3, 42, 43, 113, 1, 42, 44, 235, 1, 69, 34, 10, 1, 18, 36, 6, 0, 60, 34, 18, 6, 18, 37, 33, 0, 69, 34, 3, 1, 40, 34, 96, 0, 63, 33, 34, 6, 55, 34, 98, 0, 40, 35, 99, 0, 59, 34, 35, 34, 40, 36, 43, 0, 59, 36, 36, 6, 69, 34, 2, 1, 55, 34, 98, 0, 40, 35, 100, 0, 59, 34, 35, 34, 40, 36, 43, 0, 59, 36, 36, 6, 69, 34, 2, 1, 55, 34, 98, 0, 40, 35, 99, 0, 59, 34, 35, 34, 40, 36, 47, 0, 59, 36, 36, 6, 69, 34, 2, 1, 55, 34, 98, 0, 40, 35, 100, 0, 59, 34, 35, 34, 40, 36, 47, 0, 59, 36, 36, 6, 69, 34, 2, 1, 18, 36, 16, 0, 60, 34, 101, 16, 40, 37, 102, 0, 52, 38, 103, 0, 69, 34, 4, 1, 18, 36, 18, 0, 60, 34, 101, 18, 40, 37, 102, 0, 52, 38, 104, 0, 69, 34, 4, 1, 18, 36, 20, 0, 60, 34, 101, 20, 40, 37, 102, 0, 52, 38, 105, 0, 69, 34, 4, 1, 18, 36, 22, 0, 60, 34, 101, 22, 40, 37, 102, 0, 52, 38, 106, 0, 69, 34, 4, 1, 18, 36, 26, 0, 60, 34, 101, 26, 40, 37, 107, 0, 52, 38, 108, 0, 69, 34, 4, 1, 55, 34, 109, 0, 40, 35, 110, 0, 59, 34, 35, 34, 40, 36, 80, 0, 59, 36, 36, 6, 40, 37, 111, 0, 69, 34, 3, 1, 55, 34, 25, 0, 40, 35, 112, 0, 59, 34, 35, 34, 18, 36, 6, 0, 18, 37, 7, 0, 40, 38, 82, 0, 59, 38, 38, 6, 69, 34, 4, 1, 40, 34, 113, 0, 59, 34, 34, 2, 18, 36, 6, 0, 54, 37, 114, 0, 69, 34, 3, 1, 40, 34, 113, 0, 59, 34, 34, 2, 18, 36, 6, 0, 54, 37, 115, 0, 69, 34, 3, 1, 18, 36, 28, 0, 60, 34, 101, 28, 40, 37, 102, 0, 52, 38, 116, 0, 69, 34, 4, 1, 18, 36, 33, 0, 60, 34, 101, 33, 40, 37, 102, 0, 52, 38, 117, 0, 69, 34, 4, 1, 52, 34, 118, 0, 55, 35, 30, 0, 40, 36, 31, 0, 59, 35, 36, 35, 40, 36, 32, 0, 59, 35, 36, 35, 40, 36, 119, 0, 59, 35, 36, 35, 18, 38, 35, 0, 60, 36, 120, 35, 18, 39, 6, 0, 18, 40, 7, 0, 18, 41, 34, 0, 69, 36, 5, 1, 46, 36, 1, 0, 18, 38, 6, 0, 18, 39, 7, 0, 18, 40, 1, 0, 69, 36, 4, 1, 60, 36, 121, 2, 18, 38, 6, 0, 40, 39, 122, 0, 69, 36, 3, 1, 55, 36, 25, 0, 40, 37, 123, 0, 59, 36, 37, 36, 18, 38, 6, 0, 18, 39, 7, 0, 69, 36, 3, 1, 55, 36, 124, 0, 40, 37, 125, 0, 59, 36, 37, 36, 18, 38, 7, 0, 39, 39, 126, 0, 39, 40, 127, 0, 69, 36, 4, 1, 51, 0, 0, 128, 79, 6, 2, 0, 1, 192, 3, 192, 12, 114, 101, 110, 100, 101, 114, 21, 103, 101, 97, 114, 95, 117, 112, 95, 101, 110, 116, 101, 114, 101, 100, 4, 196, 173, 162, 151, 12, 185, 211, 204, 205, 14, 0, 19, 70, 82, 79, 78, 84, 69, 78, 68, 95, 68, 76, 79, 71, 4, 202, 191, 253, 156, 2, 223, 237, 167, 154, 5, 0, 4, 143, 231, 223, 213, 15, 241, 244, 158, 154, 4, 0, 21, 65, 110, 105, 109, 97, 116, 101, 83, 101, 113, 117, 101, 110, 99, 101, 19, 65, 100, 100, 83, 117, 98, 115, 99, 114, 105, 98, 101, 114, 4, 131, 206, 131, 244, 2, 182, 232, 232, 141, 13, 0, 0, 0, 0, 1, 0, 3, 17, 101, 108, 101, 109, 101, 110, 116, 80, 97, 116, 104, 37, 68, 114, 111, 112, 100, 111, 119, 110, 76, 111, 97, 100, 111, 117, 116, 115, 46, 68, 114, 111, 112, 100, 111, 119, 110, 66, 117, 116, 116, 111, 110, 18, 115, 101, 113, 117, 101, 110, 99, 101, 78, 97, 109, 101, 16, 66, 117, 116, 116, 111, 110, 79, 110, 108, 121, 17, 101, 108, 101, 109, 101, 110, 116, 78, 97, 109, 101, 20, 68, 114, 111, 112, 100, 111, 119, 110, 66, 117, 116, 116, 111, 110, 1, 0, 3, 17, 101, 108, 101, 109, 101, 110, 116, 80, 97, 116, 104, 22, 68, 114, 111, 112, 100, 111, 119, 110, 76, 111, 97, 100, 111, 117, 116, 115, 18, 115, 101, 113, 117, 101, 110, 99, 101, 78, 97, 109, 101, 16, 66, 117, 116, 116, 111, 110, 79, 110, 108, 121, 17, 101, 108, 101, 109, 101, 110, 116, 78, 97, 109, 101, 22, 68, 114, 111, 112, 100, 111, 119, 110, 76, 111, 97, 100, 111, 117, 116, 115, 4, 206, 156, 246, 170, 7, 212, 213, 152, 238, 5, 0, 4, 230, 220, 141, 232, 11, 202, 248, 139, 158, 5, 0, 4, 175, 160, 164, 20, 183, 184, 128, 154, 14, 0, 4, 247, 138, 187, 150, 1, 172, 212, 246, 38, 0, 20, 70, 84, 85, 69, 76, 85, 73, 65, 99, 116, 105, 111, 110, 115, 0, 4, 250, 247, 160, 134, 4, 171, 188, 195, 245, 5, 0, 0, 0, 0, 0, 4, 153, 253, 187, 191, 14, 136, 217, 139, 169, 8, 0, 21, 97, 100, 100, 69, 118, 101, 110, 116, 72, 97, 110, 100, 108, 101, 114, 4, 174, 192, 200, 89, 173, 229, 244, 243, 9, 0, 4, 175, 232, 184, 146, 5, 132, 239, 194, 215, 3, 0, 12, 76, 65, 89, 79, 85, 84, 4, 239, 150, 225, 205, 13, 233, 239, 253, 137, 6, 0, 4, 153, 171, 199, 196, 9, 206, 243, 231, 99, 0, 4, 223, 233, 210, 238, 15, 224, 247, 223, 183, 8, 0, 4, 172, 138, 140, 166, 5, 138, 230, 192, 185, 4, 0, 4, 237, 208, 179, 51, 147, 169, 169, 143, 6, 3, 18, 83, 101, 116, 90, 82, 111, 116, 97, 116, 105, 111, 110, 4, 213, 156, 154, 203, 2, 180, 163, 155, 210, 11, 0, 4, 143, 133, 255, 216, 4, 132, 198, 163, 184, 14, 0, 4, 178, 241, 150, 136, 7, 222, 205, 249, 121, 0, 4, 138, 225, 219, 175, 7, 252, 212, 229, 201, 8, 3, 14, 83, 101, 116, 83, 99, 97, 108, 101, 4, 197, 153, 253, 223, 13, 240, 165, 130, 225, 6, 0, 4, 215, 146, 160, 216, 10, 247, 138, 216, 129, 2, 0, 4, 253, 221, 249, 223, 6, 251, 235, 202, 196, 13, 0, 4, 152, 146, 188, 186, 4, 238, 135, 195, 185, 1, 0, 4, 201, 234, 253, 156, 5, 145, 254, 249, 176, 5, 0, 4, 209, 161, 204, 234, 2, 213, 218, 187, 238, 10, 0, 4, 150, 249, 128, 128, 8, 178, 146, 175, 122, 0, 15, 85, 73, 69, 108, 101, 109, 101, 110, 116, 22, 83, 101, 116, 86, 101, 114, 116, 105, 99, 97, 108, 80, 105, 118, 111, 116, 4, 227, 185, 160, 255, 2, 152, 136, 186, 237, 10, 0, 4, 129, 153, 199, 151, 13, 206, 226, 140, 157, 7, 0, 4, 247, 209, 156, 253, 6, 245, 201, 232, 199, 2, 3, 22, 82, 101, 103, 105, 115, 116, 101, 114, 77, 97, 116, 101, 114, 105, 97, 108, 14, 115, 101, 116, 73, 109, 97, 103, 101, 14, 83, 101, 116, 65, 108, 112, 104, 97, 4, 165, 190, 151, 157, 4, 135, 194, 163, 201, 6, 0, 13, 85, 73, 73, 109, 97, 103, 101, 4, 153, 252, 149, 236, 15, 220, 250, 210, 22, 0, 4, 217, 250, 186, 31, 206, 220, 180, 240, 5, 3, 13, 115, 101, 116, 84, 101, 120, 116, 4, 191, 195, 175, 221, 6, 253, 147, 208, 169, 6, 0, 4, 143, 144, 227, 146, 2, 175, 189, 140, 166, 13, 0, 4, 183, 167, 189, 129, 9, 172, 205, 171, 14, 0, 4, 204, 137, 238, 197, 13, 242, 174, 129, 138, 8, 0, 4, 215, 178, 150, 173, 14, 177, 169, 234, 194, 2, 0, 4, 152, 169, 149, 215, 7, 254, 144, 129, 192, 4, 0, 4, 225, 143, 136, 250, 13, 255, 171, 201, 114, 0, 4, 129, 148, 174, 205, 9, 251, 166, 199, 179, 5, 0, 4, 223, 251, 230, 235, 9, 227, 255, 235, 156, 3, 0, 4, 197, 144, 186, 130, 9, 152, 173, 166, 155, 14, 0, 4, 192, 146, 225, 207, 15, 253, 150, 248, 139, 15, 0, 4, 153, 246, 133, 229, 9, 148, 202, 238, 136, 13, 0, 4, 179, 211, 195, 185, 8, 210, 162, 245, 134, 10, 0, 4, 242, 207, 153, 170, 5, 221, 216, 255, 178, 1, 0, 4, 153, 143, 132, 127, 185, 140, 158, 216, 6, 0, 4, 254, 158, 178, 19, 235, 151, 238, 239, 15, 0, 4, 193, 216, 175, 162, 10, 241, 196, 134, 252, 14, 0, 4, 220, 156, 187, 180, 4, 170, 164, 249, 39, 0, 4, 239, 181, 159, 185, 8, 202, 242, 189, 163, 14, 0, 4, 242, 213, 190, 165, 8, 219, 150, 172, 183, 1, 0, 4, 253, 216, 229, 172, 15, 185, 208, 225, 254, 12, 0, 16, 83, 101, 116, 86, 105, 115, 105, 98, 108, 101, 4, 221, 140, 201, 225, 13, 206, 216, 231, 144, 13, 0, 4, 178, 205, 236, 219, 3, 135, 192, 165, 166, 8, 0, 4, 231, 189, 201, 248, 14, 173, 173, 165, 174, 15, 0, 4, 162, 198, 204, 106, 254, 181, 160, 220, 15, 3, 4, 238, 237, 189, 204, 8, 164, 191, 184, 201, 2, 0, 15, 77, 101, 110, 117, 85, 116, 105, 108, 115, 4, 227, 241, 200, 245, 2, 239, 209, 174, 22, 0, 4, 132, 235, 155, 216, 4, 202, 202, 219, 132, 7, 0, 4, 158, 245, 151, 198, 8, 228, 223, 236, 217, 11, 0, 10, 80, 69, 82, 75, 4, 152, 188, 157, 217, 1, 161, 211, 180, 192, 13, 0, 4, 147, 193, 128, 143, 8, 224, 166, 179, 235, 2, 0, 4, 179, 195, 190, 202, 2, 240, 224, 215, 135, 15, 0, 4, 177, 146, 245, 173, 6, 246, 149, 172, 180, 5, 0, 18, 95, 68, 97, 116, 97, 83, 111, 117, 114, 99, 101, 115, 4, 222, 246, 236, 221, 11, 237, 142, 238, 221, 8, 0, 12, 83, 84, 82, 69, 65, 75, 4, 149, 244, 172, 132, 4, 132, 189, 215, 230, 5, 0, 4, 140, 141, 137, 204, 15, 165, 137, 240, 144, 13, 0, 13, 76, 79, 65, 68, 79, 85, 84, 6, 18, 83, 101, 116, 77, 111, 100, 101, 84, 105, 116, 108, 101, 4, 201, 201, 181, 174, 2, 153, 184, 186, 255, 4, 3, 4, 179, 152, 225, 246, 10, 234, 131, 252, 226, 14, 0, 12, 69, 110, 103, 105, 110, 101, 18, 83, 101, 116, 77, 101, 110, 117, 84, 105, 116, 108, 101, 16, 97, 100, 100, 69, 108, 101, 109, 101, 110, 116, 17, 115, 101, 116, 80, 114, 105, 111, 114, 105, 116, 121, 27, 83, 101, 116, 65, 110, 99, 104, 111, 114, 115, 65, 110, 100, 80, 111, 115, 105, 116, 105, 111, 110, 4, 135, 220, 220, 69, 192, 245, 240, 170, 11, 0, 4, 233, 137, 243, 201, 11, 140, 162, 227, 217, 1, 0, 25, 66, 117, 105, 108, 100, 82, 101, 103, 105, 115, 116, 101, 114, 101, 100, 84, 121, 112, 101, 17, 100, 97, 116, 97, 67, 111, 110, 116, 101, 120, 116, 29, 86, 97, 108, 105, 100, 97, 116, 101, 67, 111, 110, 116, 114, 111, 108, 108, 101, 114, 73, 110, 100, 101, 120, 21, 99, 111, 110, 116, 114, 111, 108, 108, 101, 114, 73, 110, 100, 101, 120, 12, 83, 116, 97, 116, 101, 115, 4, 180, 178, 215, 222, 6, 229, 163, 182, 158, 13, 0, 4, 158, 184, 233, 213, 14, 203, 169, 139, 222, 13, 0, 8, 105, 100, 9, 110, 101, 119, 12, 85, 73, 77, 101, 110, 117, 24, 87, 105, 114, 101, 102, 114, 97, 109, 101, 67, 111, 109, 112, 111, 110, 101, 110, 116, 17, 77, 101, 110, 117, 66, 117, 105, 108, 100, 101, 114, 9, 76, 85, 73, 13, 65, 67, 84, 73, 79, 78, 83, 1, 128, 128, 128, 255, 3, 231, 204, 153, 179, 6, 179, 230, 140, 254, 3, 181, 230, 204, 153, 19, 153, 179, 230, 254, 11, 231, 204, 153, 179, 6, 179, 230, 140, 255, 3, 2, 0, 3, 0, 4, 0, 5, 0, 8, 0, 8, 0, 8, 0, 9, 0, 9, 0, 11, 0, 11, 0, 11, 0, 13, 0, 13, 0, 13, 0, 14, 0, 14, 0, 14, 0, 14, 0, 14, 0, 17, 0, 17, 0, 17, 0, 17, 0, 17, 0, 18, 0, 18, 0, 18, 0, 19, 0, 20, 0, 20, 0, 20, 0, 20, 0, 20, 0, 21, 0, 21, 0, 21, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 22, 0, 23, 0, 23, 0, 23, 0, 23, 0, 24, 0, 24, 0, 24, 0, 24, 0, 25, 0, 25, 0, 26, 0, 26, 0, 26, 0, 26, 0, 26, 0, 26, 0, 26, 0, 26, 0, 27, 0, 27, 0, 27, 0, 27, 0, 28, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 29, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 30, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 31, 0, 32, 0, 32, 0, 32, 0, 32, 0, 32, 0, 32, 0, 32, 0, 35, 0, 36, 0, 36, 0, 36, 0, 36, 0, 36, 0, 36, 0, 37, 0, 37, 0, 37, 0, 38, 0, 38, 0, 38, 0, 38, 0, 38, 0, 38, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 39, 0, 40, 0, 40, 0, 40, 0, 40, 0, 41, 0, 41, 0, 43, 0, 44, 0, 44, 0, 44, 0, 44, 0, 44, 0, 44, 0, 45, 0, 45, 0, 45, 0, 46, 0, 46, 0, 46, 0, 46, 0, 46, 0, 46, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 47, 0, 48, 0, 48, 0, 48, 0, 48, 0, 49, 0, 49, 0, 51, 0, 53, 0, 54, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 57, 0, 57, 0, 57, 0, 57, 0, 57, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 58, 0, 59, 0, 59, 0, 59, 0, 59, 0, 60, 0, 60, 0, 62, 0, 64, 0, 65, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 66, 0, 68, 0, 68, 0, 68, 0, 68, 0, 68, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 69, 0, 70, 0, 70, 0, 70, 0, 70, 0, 71, 0, 71, 0, 73, 0, 75, 0, 76, 0, 77, 0, 77, 0, 77, 0, 77, 0, 77, 0, 77, 0, 77, 0, 77, 0, 79, 0, 79, 0, 79, 0, 79, 0, 79, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 80, 0, 81, 0, 81, 0, 81, 0, 81, 0, 82, 0, 82, 0, 84, 0, 86, 0, 87, 0, 88, 0, 88, 0, 88, 0, 88, 0, 88, 0, 88, 0, 88, 0, 88, 0, 90, 0, 90, 0, 90, 0, 90, 0, 90, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 91, 0, 92, 0, 92, 0, 92, 0, 92, 0, 93, 0, 93, 0, 95, 0, 97, 0, 98, 0, 100, 0, 100, 0, 100, 0, 100, 0, 100, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 101, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 102, 0, 103, 0, 103, 0, 103, 0, 103, 0, 104, 0, 104, 0, 106, 0, 107, 0, 107, 0, 107, 0, 107, 0, 108, 0, 108, 0, 108, 0, 109, 0, 109, 0, 109, 0, 109, 0, 110, 0, 110, 0, 110, 0, 110, 0, 110, 0, 111, 0, 111, 0, 111, 0, 111, 0, 111, 0, 111, 0, 111, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 112, 0, 113, 0, 113, 0, 113, 0, 113, 0, 114, 0, 114, 0, 116, 0, 117, 0, 117, 0, 117, 0, 117, 0, 117, 0, 117, 0, 118, 0, 118, 0, 118, 0, 119, 0, 119, 0, 119, 0, 119, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 120, 0, 121, 0, 121, 0, 121, 0, 121, 0, 122, 0, 122, 0, 124, 0, 125, 0, 125, 0, 125, 0, 125, 0, 126, 0, 126, 0, 126, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 127, 0, 128, 0, 128, 0, 128, 0, 128, 0, 129, 0, 129, 0, 131, 0, 132, 0, 132, 0, 132, 0, 132, 0, 132, 0, 132, 0, 133, 0, 133, 0, 133, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 134, 0, 135, 0, 135, 0, 135, 0, 135, 0, 136, 0, 136, 0, 138, 0, 139, 0, 139, 0, 139, 0, 139, 0, 139, 0, 139, 0, 140, 0, 140, 0, 140, 0, 141, 0, 141, 0, 141, 0, 141, 0, 141, 0, 141, 0, 142, 0, 142, 0, 142, 0, 142, 0, 142, 0, 142, 0, 142, 0, 143, 0, 143, 0, 143, 0, 143, 0, 143, 0, 143, 0, 143, 0, 143, 0, 143, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 144, 0, 145, 0, 145, 0, 145, 0, 145, 0, 146, 0, 146, 0, 148, 0, 149, 0, 149, 0, 149, 0, 149, 0, 150, 0, 150, 0, 150, 0, 151, 0, 151, 0, 151, 0, 151, 0, 151, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 152, 0, 153, 0, 153, 0, 153, 0, 153, 0, 154, 0, 154, 0, 156, 0, 157, 0, 157, 0, 157, 0, 157, 0, 158, 0, 158, 0, 158, 0, 159, 0, 159, 0, 159, 0, 159, 0, 159, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 160, 0, 161, 0, 161, 0, 161, 0, 161, 0, 162, 0, 162, 0, 164, 0, 165, 0, 165, 0, 165, 0, 165, 0, 166, 0, 166, 0, 166, 0, 167, 0, 167, 0, 167, 0, 167, 0, 167, 0, 168, 0, 168, 0, 168, 0, 168, 0, 168, 0, 169, 0, 169, 0, 169, 0, 169, 0, 169, 0, 169, 0, 169, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 170, 0, 171, 0, 171, 0, 171, 0, 171, 0, 172, 0, 172, 0, 174, 0, 175, 0, 175, 0, 175, 0, 175, 0, 176, 0, 176, 0, 176, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 177, 0, 178, 0, 178, 0, 178, 0, 178, 0, 179, 0, 179, 0, 181, 0, 182, 0, 182, 0, 182, 0, 182, 0, 182, 0, 182, 0, 183, 0, 183, 0, 183, 0, 184, 0, 184, 0, 184, 0, 184, 0, 184, 0, 184, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 185, 0, 186, 0, 186, 0, 186, 0, 186, 0, 187, 0, 187, 0, 189, 0, 189, 0, 189, 0, 189, 0, 189, 0, 189, 0, 190, 0, 190, 0, 190, 0, 190, 0, 190, 0, 190, 0, 192, 0, 192, 0, 192, 0, 192, 0, 192, 0, 192, 0, 193, 0, 193, 0, 193, 0, 193, 0, 193, 0, 193, 0, 195, 0, 195, 0, 195, 0, 199, 0, 195, 0, 201, 0, 201, 0, 201, 0, 205, 0, 201, 0, 207, 0, 207, 0, 207, 0, 211, 0, 207, 0, 213, 0, 213, 0, 213, 0, 217, 0, 213, 0, 219, 0, 219, 0, 219, 0, 222, 0, 219, 0, 223, 0, 223, 0, 223, 0, 223, 0, 223, 0, 223, 0, 223, 0, 225, 0, 225, 0, 225, 0, 225, 0, 225, 0, 225, 0, 225, 0, 225, 0, 226, 0, 226, 0, 226, 0, 226, 0, 226, 0, 227, 0, 227, 0, 227, 0, 227, 0, 227, 0, 229, 0, 229, 0, 229, 0, 233, 0, 229, 0, 235, 0, 235, 0, 235, 0, 246, 0, 235, 0, 254, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 4, 1, 4, 1, 4, 1, 4, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 8, 1, 8, 1, 134, 6, 3, 0, 8, 0, 37, 0, 64, 128, 1, 0, 172, 5, 55, 0, 0, 0, 74, 2, 0, 2, 55, 3, 1, 0, 60, 3, 2, 3, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 4, 0, 40, 3, 5, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 6, 0, 40, 3, 7, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 8, 0, 40, 3, 9, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 10, 0, 40, 3, 11, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 12, 0, 40, 3, 13, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 14, 0, 40, 3, 15, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 16, 0, 40, 3, 17, 0, 69, 0, 3, 1, 55, 0, 3, 0, 40, 2, 18, 0, 40, 3, 19, 0, 69, 0, 3, 1, 52, 0, 20, 0, 52, 1, 21, 0, 52, 2, 22, 0, 52, 3, 23, 0, 53, 4, 0, 8, 52, 5, 24, 0, 40, 6, 25, 0, 63, 5, 6, 4, 56, 4, 26, 0, 52, 4, 27, 0, 56, 4, 28, 0, 55, 4, 29, 0, 60, 4, 30, 4, 40, 6, 31, 0, 55, 7, 28, 0, 69, 4, 3, 1, 55, 4, 32, 0, 60, 4, 33, 4, 60, 4, 34, 4, 40, 6, 31, 0, 18, 7, 2, 0, 69, 4, 3, 1, 55, 4, 35, 0, 55, 6, 36, 0, 69, 4, 2, 1, 51, 0, 0, 128, 78, 0, 1, 0, 8, 95, 77, 15, 76, 111, 99, 107, 84, 97, 98, 108, 101, 31, 82, 101, 103, 105, 115, 116, 101, 114, 83, 116, 97, 99, 107, 80, 111, 112, 66, 101, 104, 97, 118, 105, 111, 117, 114, 17, 70, 108, 111, 119, 77, 97, 110, 97, 103, 101, 114, 9, 76, 85, 73, 4, 158, 184, 233, 213, 14, 203, 169, 139, 222, 13, 0, 18, 114, 101, 103, 105, 115, 116, 101, 114, 84, 121, 112, 101, 17, 77, 101, 110, 117, 66, 117, 105, 108, 100, 101, 114, 28, 77, 111, 98, 105, 108, 101, 67, 117, 115, 116, 111, 109, 105, 122, 97, 116, 105, 111, 110, 72, 117, 98, 0, 12, 83, 116, 97, 116, 101, 115, 4, 238, 152, 197, 214, 7, 163, 242, 218, 138, 7, 0, 0, 0, 0, 0, 0, 4, 223, 233, 210, 238, 15, 224, 247, 223, 183, 8, 0, 4, 168, 130, 145, 174, 4, 199, 208, 210, 152, 10, 3, 4, 152, 146, 188, 186, 4, 238, 135, 195, 185, 1, 0, 4, 221, 234, 131, 210, 7, 135, 157, 226, 172, 15, 3, 4, 209, 161, 204, 234, 2, 213, 218, 187, 238, 10, 0, 4, 241, 232, 183, 180, 5, 172, 152, 171, 145, 1, 3, 4, 129, 153, 199, 151, 13, 206, 226, 140, 157, 7, 0, 4, 197, 252, 129, 139, 7, 150, 154, 159, 20, 3, 4, 204, 137, 238, 197, 13, 242, 174, 129, 138, 8, 0, 4, 162, 238, 206, 226, 4, 171, 162, 211, 164, 7, 3, 4, 153, 143, 132, 127, 185, 140, 158, 216, 6, 0, 4, 165, 246, 229, 149, 6, 164, 139, 225, 195, 14, 3, 4, 253, 216, 229, 172, 15, 185, 208, 225, 254, 12, 0, 4, 221, 243, 179, 141, 2, 242, 229, 211, 193, 14, 3, 4, 231, 189, 201, 248, 14, 173, 173, 165, 174, 15, 0, 4, 192, 196, 237, 227, 3, 186, 150, 184, 254, 11, 3, 26, 114, 101, 113, 117, 105, 114, 101, 85, 110, 108, 101, 115, 115, 72, 111, 116, 108, 111, 97, 100, 12, 115, 101, 101, 97, 108, 108, 13, 112, 97, 99, 107, 97, 103, 101, 17, 109, 111, 100, 117, 108, 101, 120, 104, 97, 115, 104, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 3, 0, 3, 0, 3, 0, 3, 0, 4, 0, 4, 0, 4, 0, 4, 0, 5, 0, 5, 0, 5, 0, 5, 0, 6, 0, 6, 0, 6, 0, 6, 0, 7, 0, 7, 0, 7, 0, 7, 0, 8, 0, 8, 0, 8, 0, 8, 0, 9, 0, 9, 0, 9, 0, 9, 0, 10, 0, 10, 0, 10, 0, 10, 0, 50, 0, 62, 0, 69, 0, 75, 0, 79, 0, 1, 1, 1, 1, 1, 1, 2, 1, 13, 2, 13, 2, 14, 2, 14, 2, 14, 2, 14, 2, 14, 2, 15, 2, 15, 2, 15, 2, 15, 2, 15, 2, 15, 2, 16, 2, 16, 2, 16, 2, 16, 2, 16, 2, 0];
  const buf=Memory.alloc(bytes.length);buf.writeByteArray(bytes);
  out.load=load(L,buf,bytes.length,name,ptr(0));
  if(out.load===0){
    const arg="for k,v in pairs(MobileMainMenuButtons) do if tostring(k):find('2b8a71f2b33a70b3',1,true) then return v.menuName end end error('missing gear key')";
    const ab=Memory.allocUtf8String(arg);
    out.argLoad=load(L,ab,arg.length,name,ptr(0));
    if(out.argLoad===0)out.argCall=pcall(L,0,1,0);
    if(out.argCall===0)out.pcall=pcall(L,1,1,0);
  }
  const s=tostr(L,-1,ptr(0));
  out.result=s.isNull()?null:rdStr(s);
 }catch(e){out.exception=String(e);}
 L.add(0x28).writePointer(topOff===null?top:L.add(0x38).readPointer().add(topOff));
 send({kind:'lua_result',out});
}});
rpc.exports={run(src){pending=src;return true;}};
send({kind:'ready',base:b.toString(),L:lVar.readPointer().toString()});
`;
  var LUA_OFFLINE_UNLOCKS = "-- Session-only offline ownership override for cosmetic/weapon items.\n-- Wraps the game's own PROGRESSION unlock query; the original function remains\n-- restorable through _G.WZM_UNLOCK.restore(). Nothing on disk is patched.\nlocal S=rawget(_G,'WZM_UNLOCK')\nif not S then S={enabled=true,queries=0,byType={},originals={},last=''};rawset(_G,'WZM_UNLOCK',S) end\nlocal P=rawget(_G,'PROGRESSION')\nlocal L=rawget(_G,'LOOT')\nif type(P)~='table' or type(L)~='table' or type(L.itemTypes)~='table' then return 'not ready: progression/loot missing' end\nlocal key,orig\nfor k,v in pairs(P) do if tostring(k):find('13d8bd2b211db6cc',1,true) then key,orig=k,v end end\nif type(orig)~='function' then return 'unlock query not found' end\nlocal T=L.itemTypes\nlocal allow={}\nlocal names={'WEAPON','ATTACHMENT','CAMO','OPERATOR','OPERATOR_SKIN','OPERATOR_EXECUTION','OPERATOR_TAUNT',\n 'RETICLE','CHARM','STICKER','GUN_SCREEN','EMBLEM','PLAYERCARD','SPRAYS','WATCH','GESTURES','EMOTE','QUIP',\n 'PARACHUTE','CONTRAIL','VEHICLE_CAMO','VEHICLE_HORN','VEHICLE_TRACK','LOAD_SCREEN','LEVEL_ICON','PLEA','ROLE',\n 'SPECIAL','UPGRADE','PERK','STREAK','LETHAL','TACTICAL','EQUIPMENT'}\nfor _,n in ipairs(names) do local v=T[n]; if v~=nil then allow[v]=n end end\nfor n,v in pairs(T) do if allow[v]==nil and type(n)=='string' then allow[v]=n end end\nif not S.originals[key] then\n  S.originals[key]=orig\n  P[key]=function(c,itemType,ref,...)\n    local B=rawget(_G,'WZM_BAD') if B and ref~=nil and B[tostring(ref)] then return false end\n    if S.enabled and ref~=nil and ref~='' and ref~='none' and allow[itemType] then\n      local n=allow[itemType]\n      S.queries=S.queries+1\n      S.byType[n]=(S.byType[n] or 0)+1\n      if S.queries<=6 then S.last=S.last..n..'='..tostring(ref)..'; ' end\n      return true\n    end\n    return orig(c,itemType,ref,...)\n  end\nend\nS.restore=function()\n  for k,f in pairs(S.originals) do P[k]=f end\n  S.originals={}; S.enabled=false\nend\nlocal r={} for _,n in pairs(allow) do r[#r+1]=n end table.sort(r)\nreturn 'installed on '..tostring(key)..' types='..table.concat(r,',')\n";
  var LUA_CLIENT_FENCE = "-- Session-only: report the CLIENT_CONNECT native fence as complete (4) for the offline frontend.\n-- Gear Up / loadouts wait on it; offline the frontend local client never reaches it (stays 2/8).\nlocal function fn(t,h) for k,v in pairs(t or {}) do if tostring(k):find(h,1,true) then return k,v end end end\nlocal S=rawget(_G,'WZM_CLIENT_FENCE')\nif not S then S={};rawset(_G,'WZM_CLIENT_FENCE',S) end\nif not S.orig then\n local k,q=fn(Fences,'b06c6d08978b8c65')\n if not q then return 'fence query missing' end\n S.key=k;S.orig=q\n Fences[k]=function(c,name,...) if name=='CLIENT_CONNECT' then return 4 end return S.orig(c,name,...) end\nend\nreturn 'CLIENT_CONNECT now '..tostring(Fences[S.key](0,'CLIENT_CONNECT'))..' (orig '..tostring(S.orig(0,'CLIENT_CONNECT'))..')'\n";
  var LUA_SEED_LOADOUTS = "-- Re-seed every private/ranked loadout class in the running process, then report.\n-- Ids come from the local WEAPON.*LootID constants (no server catalog needed).\n-- Session-only: the DDL nodes are the game's own, written through :set().\nlocal out={}\nlocal function add(k,v) out[#out+1]=k..'='..tostring(v) end\nlocal PD=rawget(_G,'PLAYER_DATA')\nlocal pdo\nfor k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then pdo=v end end\nif type(pdo)~='function' then return 'no pdo' end\nlocal W=rawget(_G,'WEAPON')\n-- loadout kit: primary, secondary, melee-ish tertiary slots 0/1/2\nlocal kits={\n  {'WZM-1', W.M4LootID, W.DaemonPistolLootID, W.KnifeLootID},\n  {'WZM-2', W.M4LootID, W.MXGuardianLootID, W.PickaxeLootID},\n  {'WZM-3', W.M4LootID, W.DaemonPistolLootID, W.ChainsawLootID},\n  {'WZM-4', W.M4LootID, W.LachmannShrouadLootID, W.KnifeLootID},\n  {'WZM-5', W.M4LootID, W.DaemonPistolLootID, W.SpearBaseLootID},\n}\nlocal function gv(n)\n  local a,b=pcall(function() return n:get() end)\n  if not a then return 'ERR' end\n  return b\nend\nlocal function setn(n,val)\n  local a,b=pcall(function() return n:set(val) end)\n  return tostring(a)..':'..tostring(b):sub(1,30)\nend\nlocal groups={3,4,6}\nlocal report={}\nfor _,g in ipairs(groups) do\n  local ok,root=pcall(pdo,0,g)\n  if ok and root~=nil then\n    local o,lo=pcall(function() return root.loadouts end)\n    if o and lo~=nil then\n      local done=0\n      for i=0,4 do\n        local o2,l=pcall(function() return lo[i] end)\n        if o2 and l~=nil then\n          local kit=kits[i+1]\n          if kit then\n            local r1=setn(l.name,kit[1])\n            local r2=setn(l.weaponSetups[0].weaponLootID,kit[2])\n            local r3=setn(l.weaponSetups[1].weaponLootID,kit[3])\n            local r4=setn(l.weaponSetups[2].weaponLootID,kit[4])\n            -- perks (7 Nov): empty perk slots render as magenta squares. Fill empty ones only.\n            -- loot IDs read back after equipping in the UI: Survivor, Quartermaster, Ghost\n            local perks={30626,30605,30637}\n            for j=0,2 do\n              local cur=gv(l.perkLootIDs[j])\n              if cur==0 or cur=='ERR' then setn(l.perkLootIDs[j],perks[j+1]) end\n            end\n            local chk=gv(l.weaponSetups[0].weaponLootID)\n            report[#report+1]='g'..g..'i'..i..' name='..tostring(gv(l.name))..' p='..tostring(chk)..' s='..tostring(gv(l.weaponSetups[1].weaponLootID))..' t='..tostring(gv(l.weaponSetups[2].weaponLootID))..' w='..r2..' perks='..tostring(gv(l.perkLootIDs[0]))..'/'..tostring(gv(l.perkLootIDs[1]))..'/'..tostring(gv(l.perkLootIDs[2]))\n            done=done+1\n          end\n        end\n      end\n      add('g'..g..'_classes',done)\n    end\n  end\nend\nadd('report',table.concat(report,' | '):sub(1,900))\nreturn table.concat(out,'\\n'):sub(1,1300)\n";
  var LUA_UNLOCKS_EXT = `-- Session-only: the "is unlocked" query (xhash 13d8bd2b211db6cc) exists not only in
-- PROGRESSION (offline_unlocks.lua) but in OPERATOR, OPERATOR_SKIN, LOOT and other
-- per-item tables. Offline each answered false, so the Operators screen showed
-- "No items available" and skins were padlocked. Make every copy answer true.
-- Idempotent; restore with _G.WZM_UNLOCK_EXT.restore().
local T=rawget(_G,'WZM_OPT') if T and T.restore then T.restore() rawset(_G,'WZM_OPT',nil) end
local S=rawget(_G,'WZM_UNLOCK_EXT')
if not S then S={q=0,orig={},done={},byTable={}} rawset(_G,'WZM_UNLOCK_EXT',S) end
S.done=S.done or {}
S.byTable=S.byTable or {}
local added={}
for g,tb in pairs(_G) do
  if type(g)=='string' and g~='PROGRESSION' and g:match('^[A-Z][A-Z_]+$') and type(tb)=='table' and not S.done[g] then
    for k,f in pairs(tb) do
      if type(f)=='function' and tostring(k):find('13d8bd2b211db6cc',1,true) then
        S.orig[#S.orig+1]={tb,k,f}; S.done[g]=true; added[#added+1]=g
        tb[k]=function(...)
          local B=rawget(_G,'WZM_BAD')
          if B and next(B) then for i=1,select('#',...) do local v=select(i,...) if v~=nil and B[tostring(v)] then return false end end end
          S.q=S.q+1; S.byTable[g]=(S.byTable[g] or 0)+1
          return true
        end
      end
    end
  end
end
S.restore=function() for _,x in ipairs(S.orig) do x[1][x[2]]=x[3] end S.orig={} S.done={} end
local all={} for g in pairs(S.done) do all[#all+1]=g end table.sort(all)
return 'added '..table.concat(added,',')..' | all '..table.concat(all,',')
`;
  var LUA_UNLOCKS_LEVEL = "-- Session-only: level-gated items (equipment, perks, streaks, field upgrades) ask\n-- PROGRESSION.33568d3533d63f69(controller, itemID) -> false offline (profile level 1).\n-- Answer true for every real item id. Restore with _G.WZM_UNLOCK_LVL.restore().\nlocal P=rawget(_G,'PROGRESSION')\nlocal S=rawget(_G,'WZM_UNLOCK_LVL')\nif S and S.restore then S.restore() end\nS={orig={},q=0};rawset(_G,'WZM_UNLOCK_LVL',S)\nfor k,f in pairs(P) do\n  if type(f)=='function' and tostring(k):find('33568d3533d63f69',1,true) then\n    S.orig[#S.orig+1]={k,f}\n    P[k]=function(c,id,...) local B=rawget(_G,'WZM_BAD') if B and id~=nil and B[tostring(id)] then return false end if id~=nil then S.q=S.q+1; return true end return f(c,id,...) end\n  end\nend\nS.restore=function() for _,x in ipairs(S.orig) do P[x[1]]=x[2] end S.orig={} end\nreturn 'level unlock wrapped: '..#S.orig\n";
  var LUA_OPEN_GEAR_UP = "local o={}\nlocal M=rawget(_G,'MobileMainMenuButtons');local gear\nfor k,v in pairs(M or {}) do if tostring(k):find('2b8a71f2b33a70b3',1,true) then gear=v end end\nfor k,v in pairs(gear or {}) do o[#o+1]='gear.'..tostring(k)..'='..tostring(v) end\nlocal FM=LUI.FlowManager;local fns={}\nfor k,v in pairs(FM) do if type(v)=='function' then fns[#fns+1]=tostring(k) end end\ntable.sort(fns);o[#o+1]='FlowManager: '..table.concat(fns,','):sub(1,1500)\nlocal ok,r=xpcall(function() return FM.RequestAddMenu(gear.menuName,true,0,false,{},true) end,function(e) return tostring(e)..'\\n'..debug.traceback('',2) end)\no[#o+1]='RequestAddMenu -> '..tostring(ok)..' '..tostring(r):sub(1,1500)\nreturn table.concat(o,'\\n')\n";
  var LUA_CHECK_UNLOCK = "return 'unlock='..tostring(rawget(_G,'WZM_UNLOCK')~=nil)..' ext='..tostring(rawget(_G,'WZM_UNLOCK_EXT')~=nil)..' level='..tostring(rawget(_G,'WZM_UNLOCK_LVL')~=nil)\n";
  var LUA_SKIP_ONLINE_FENCES = `-- Session-only: treat fences that depend on the shut-down servers as passed.
-- Re-run periodically: LUI rebuilds wipe it, and the marker shows when that happened.
-- Play button status model: 0/4 Finalizing Install, 1 Play, 3 Cancel, 5 party-size warning.
-- Nothing sets it correctly offline, so select Play once the hub exists.
local function play_button()
 local function find(e,id,d)
  if d>12 then return end
  if tostring(e.id)==id then return e end
  local c=e:getFirstChild()
  while c do local r=find(c,id,d+1); if r then return r end; c=c:getNextSibling() end
 end
 local b=find(LUI.primaryRoot,"xhash: #x0d6362796dd5f31d1",0)
 if not b then return false end
 local _,src=next((b:GetDataSource()))
 local status=src._inputDataSources[1]
 -- Something republishes the status every few seconds, so hold it from the navigator frame.
 local W0=rawget(_G,"_WZM")
 local frame=MenuNavigator.Frame
 MenuNavigator.Frame=function(...)
  if status:GetValue(0)~=1 then status:SetValue(0,1); W0.held=(W0.held or 0)+1 end
  return frame(...)
 end
 return true
end
do local W0=rawget(_G,"_WZM")
 if W0 then
  if W0.play then return "" end
  local ok,done=pcall(play_button)
  if ok and done then W0.play=true; return "play button ready" end
  if not ok and W0.playerr~=tostring(done) then W0.playerr=tostring(done); return "play button error: "..W0.playerr end
  return ""
 end
end
local W={n=0}; rawset(_G,"_WZM",W)
local SKIP={onlineServices=1,gamerProfile=1,patch=1,ffotd=1,onlinePlayerstats=1,mainOnlineData=1,platformServices=1,
 playlists=1,exchange=1,churnReward=1,onlineServiceSubscription=1,mpOnlineData=1,fnf=1,fenceSpinner=1,ftue=1,motd=1,dailyLineup=1,uxpcloudsyncinit=1}
local pass=function() return 0 end
local nop=function() end
-- No account offline: these report passed while their own work keeps running.
local LOGIN={multiLogin=1,networking=1,preLogin=1,signIn=1}
local function login(f)
 f.State=pass
 local u=f.UpdateState
 if type(u)=="function" then f.UpdateState=function(self,...) local r=u(self,...) self._state=0 return r end end
 f._state=0
end
local C=LUI.FenceGroup
local function apply(self)
 if self._wzm then return end
 self._wzm=true
 local late=rawget(_G,"WZM_REARM")
 for _,f in ipairs(self._fences or {}) do if SKIP[f._name] then if late and f._state~=0 and type(f.Stop)=="function" then local ok=pcall(f.Stop,f); W.stopped=(W.stopped or "")..tostring(f._name)..(ok and "" or "!")..":"..tostring(f._state).." " end f.State=pass; f.Start=nop; f.UpdateState=nop; f.Stop=nop; f._state=0 elseif LOGIN[f._name] then login(f) else W.keep=W.keep or setmetatable({},{__mode="k"}); W.keep[f]=true end end
 W.n=W.n+1
end
local frame,passes=C.Frame,C.Passes
C.Frame=function(self,...) apply(self) return frame(self,...) end
C.Passes=function(self,...) apply(self) return passes(self,...) end
-- The FTUE (tutorial) layer never exists once the ftue fence is skipped, so give its
-- getter a null object that absorbs chained calls. Applied at first widget build
-- because the FTUE module can load after this chunk runs.
local NULL; NULL=setmetatable({},{__index=function() return function() return NULL end end})
W.null=NULL
-- Stand-in for player data that normally comes from the servers: any field is another
-- node, get() is empty, set() and other calls do nothing.
local NODE; NODE=setmetatable({},{__index=function(_,k)
 if k=="get" then return function() return 0 end end
 if k=="set" then return function() end end
 if k=="GetValue" then return function() return 0 end end
 if k=="GetModel" then return function(_,c) return DataSources.alwaysLoaded.cdni.pauseStatusCode:GetModel(c or 0) end end
 return NODE end,__call=function() return NODE end})
W.node=NODE
-- Lobby getters that return nil with no party. Add a hash here when a menu needs another one.
local LOBBY_NIL={["xhash: #x04dae59e12a383b92"]=1}
-- Helpers the shipped scripts call but no longer define.
local MISSING={["xhash: #x05b161c0d5f530c0d"]=1}
local function missing_helpers()
 local G=rawget(_G,"GRID_AND_LIST")
 if W.grid or type(G)~="table" then return end
 W.grid=true
 local mt=getmetatable(G) or {}
 local old=mt.__index
 mt.__index=function(t,k)
  if MISSING[tostring(k)] then return function() end end
  if type(old)=="function" then return old(t,k) elseif old then return old[k] end
 end
 setmetatable(G,mt)
end
local function fix()
 missing_helpers()
 local L=rawget(_G,"Lobby")
 if type(L)=="table" then
  W.lobby=W.lobby or {}
  local keys={} for k,v in pairs(L) do if LOBBY_NIL[tostring(k)] and not W.lobby[tostring(k)] and type(v)=="function" then keys[#keys+1]=k end end
  for _,k in ipairs(keys) do
   local get=L[k]; W.lobby[tostring(k)]=true
   rawset(L,k,function(...) local r=get(...); if r==nil then return NODE end return r end)
  end
 end
 local P=rawget(_G,"PLAYER_DATA")
 if not W.pd and type(P)=="table" then
  local keys={} for k,v in pairs(P) do if type(v)=="function" then keys[#keys+1]=k end end
  for _,k in ipairs(keys) do
   local get=P[k]
   W.pdo=W.pdo or {}; W.pdo[k]=get
   rawset(P,k,function(...) local r=get(...); if r==nil then W.pdnil=true; return NODE end return r end)
  end
  W.pd=#keys
 end
 local F=rawget(_G,"FTUE")
 if not W.layer and type(F)=="table" and type(F.GetFTUELayer)=="function" then
  F.GetFTUELayer=function() return NULL end
  W.layer=true
 end
 -- CONDITIONS[46a3bc59faa7e280] gates FTUE setup; false takes the game's own early return.
 local C2=rawget(_G,"CONDITIONS")
 if not W.cond and type(C2)=="table" then
  for k in pairs(C2) do if tostring(k)=="xhash: #x046a3bc59faa7e280" then W.condk=k end end
  if W.condk~=nil then rawset(C2,W.condk,function() return false end); W.cond=true end
 end
end
fix()
local B=MenuBuilder
local build=B.BuildRegisteredType
B.BuildRegisteredType=function(...) fix() return build(...) end
return "installed layer="..tostring(W.layer).." cond="..tostring(W.cond).." pd="..tostring(W.pd)
`;
  var LUA_LOADOUT_SLOTS = "-- \u80cc\u5305\u4e0b\u62c9\u680f\uff1a\u628a 5 \u4e2a\u80cc\u5305\u6807\u4e3a\u542f\u7528\uff08inUse=1\uff09\uff0c\u53ea\u6539\u4e3a 0 \u7684\uff0c\u4e0d\u52a8\u6b66\u5668\u548c\u540d\u5b57\nlocal PD=rawget(_G,'PLAYER_DATA');local core\nfor k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then core=v end end\nif type(core)~='function' then return 'no core' end\nlocal out={}\nfor _,gn in ipairs({'RankedLoadouts','WZRankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}) do\n  local ok,r=pcall(core,0,CoD.StatsGroup[gn])\n  if ok and r then\n    local before,changed={},0\n    for i=0,4 do\n      local a,v=pcall(function() return r.loadouts[i].inUse:get() end)\n      before[#before+1]=a and tostring(v) or 'ERR'\n      if a and (v==0 or v==false) then\n        local okset=pcall(function() r.loadouts[i].inUse:set(type(v)=='boolean' and true or 1) end)\n        if okset then changed=changed+1 end\n      end\n    end\n    local keys={}\n    pcall(function() local seen={} for k,_ in pairs(r) do if seen[k] then break end seen[k]=true keys[#keys+1]=tostring(k) if #keys>24 then break end end end)\n    out[#out+1]=gn..' inUse='..table.concat(before,'/')..' set='..changed..' keys='..table.concat(keys,',')\n  else out[#out+1]=gn..' none' end\nend\nreturn table.concat(out,' | ')\n";
  var LUA_DUMP_LOADOUTS = `-- Read the player's edited loadouts (5 slots) as "path<TAB>type<TAB>value" lines for saving to disk.
-- Source: WZM_SYNC_SRC or the first set that differs from the seeded starters. Read-only.
local PD=rawget(_G,'PLAYER_DATA');local core
for k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then core=v end end
local L=rawget(_G,'LOOT');local refOf
for k,f in pairs(L) do if tostring(k):find('c82265f889a5eb28',1,true) then refOf=f end end
local groups={'RankedLoadouts','WZRankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}
local function primary(r,i) local ok,v=pcall(function() return refOf(r.loadouts[i].weaponSetups[0].weaponLootID:get()) end); return ok and tostring(v) or '' end
local src=rawget(_G,'WZM_SYNC_SRC');local root
for _,gn in ipairs(groups) do
  local ok,r=pcall(core,0,CoD.StatsGroup[gn])
  if ok and r and (src==gn or (not src and (function() for i=0,4 do local p=primary(r,i); if p~='' and p~='nil' and p~='iw9_ar_mike4' then return true end end end)())) then src=gn root=r break end
end
if not root then return 'NOTHING_EDITED' end
local out={'#source\\t'..src}
local function fieldsOf(n)
  local ks,seen={},{}
  pcall(function() for k,_ in pairs(n) do if seen[k] then break end; seen[k]=true; if k~='__pad' then ks[#ks+1]=k end; if #ks>64 then break end end end)
  return ks
end
local HIDDEN={'killstreakLootID','killstreakVariantID','lootID','lootItemID','variantID','blueprintIndex','killstreak','streakLootID','id'}
local function walk(s,path,depth)
  if depth>8 then return end
  local okget,v=pcall(function() return s:get() end)
  if okget then out[#out+1]=path..'\\t'..type(v)..'\\t'..tostring(v) return end
  local ks=fieldsOf(s)
  if #ks>0 then for _,k in ipairs(ks) do local a,c=pcall(function() return s[k] end); if a and c~=nil then walk(c,path..'.'..k,depth+1) end end
  else local okn,n=pcall(function() return #s end)
    if okn and type(n)=='number' and n>0 and n<=64 then for i=0,n-1 do local a,c=pcall(function() return s[i] end); if a and c~=nil then walk(c,path..'.'..i,depth+1) end end
    elseif depth>0 then
      local hit=false
      for i=0,15 do local a,c=pcall(function() return s[i] end); if not a or c==nil then break end; hit=true; walk(c,path..'.'..i,depth+1) end
      if not hit then for _,k in ipairs(HIDDEN) do local a,c=pcall(function() return s[k] end); if a and c~=nil then walk(c,path..'.'..k,depth+1) end end end
    end
  end
end
for i=0,4 do walk(root.loadouts[i],tostring(i),0); collectgarbage('collect') end
local rk=fieldsOf(root)
local walked={}
for _,k in ipairs(rk) do
  if type(k)=='string' and k:lower():find('streak') then local a,c=pcall(function() return root[k] end); if a and c~=nil then walked[k]=true walk(c,'@'..k,1) end end
end
for _,k in ipairs({'killstreakSetups','killstreaks','scorestreakSetups'}) do
  if not walked[k] then local a,c=pcall(function() return root[k] end); if a and c~=nil then walk(c,'@'..k,1) end end
end
local names={} for _,k in ipairs(rk) do names[#names+1]=tostring(k) end
out[#out+1]='#root\\t'..table.concat(names,',')
return table.concat(out,'\\n')
`;
  var LUA_TRACE_MENU = "local W=rawget(_G,[[_WZMM]]) if W then return [[already ]]..W.n end W={n=0,ev={},cnt={},names={}} rawset(_G,[[_WZMM]],W) local function d(v) local t=type(v) if t==[[table]] then local s,c={},0 for k,x in next,v do c=c+1 if c<=10 then s[#s+1]=tostring(k)..[[:]]..type(x) end end return [[T#]]..c..[[{]]..table.concat(s,[[,]])..[[}]] elseif t==[[string]] then return [[s:]]..string.sub(v,1,40) elseif t==[[userdata]] then local ok,r=pcall(tostring,v) return [[u:]]..(ok and string.sub(tostring(r),1,40) or [[?]]) else return t..[[:]]..tostring(v) end end local function wrap(h,k,label) if W.n>=400 then return end local f=rawget(h,k) if type(f)~=[[function]] then return end local nf=function(...) local c=(W.cnt[label] or 0)+1 W.cnt[label]=c if c<=4 and #W.ev<80 then local a={} for i=1,math.min(select([[#]],...),6) do a[#a+1]=d((select(i,...))) end W.ev[#W.ev+1]=label..[[#]]..c..[[(]]..table.concat(a,[[ ; ]])..[[)]] end return f(...) end if pcall(rawset,h,k,nf) then W.n=W.n+1 W.names[#W.names+1]=label end end local function hit(n) return n:find([[Popup]],1,true) or n:find([[Error]],1,true) or n:find([[Connect]],1,true) or n:find([[Loadout]],1,true) or n:find([[GearUp]],1,true) or n:find([[Retry]],1,true) end local list={} for k,v in next,_G do local n=tostring(k) if type(v)==[[function]] and hit(n) then list[#list+1]={_G,k,n} elseif type(v)==[[table]] and v~=_G then for k2,v2 in next,v do local n2=tostring(k2) if type(v2)==[[function]] and hit(n2) then list[#list+1]={v,k2,n..[[.]]..n2} end end end end for i=1,#list do wrap(list[i][1],list[i][2],list[i][3]) end local L2=rawget(_G,[[LUI]]) local F=type(L2)==[[table]] and rawget(L2,[[FlowManager]]) if type(F)==[[table]] then for k,v in next,F do if type(v)==[[function]] then wrap(F,k,[[FM.]]..tostring(k)) end end end local dk={} for k in next,(debug or {}) do dk[#dk+1]=tostring(k) end return [[wrapped ]]..W.n..[[ dbg=]]..table.concat(dk,[[,]])..[[ names=]]..string.sub(table.concat(W.names,[[,]]),1,2500)";
  var LUA_ERR_JS = "'use strict';\nconst b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);\nconst load=new NativeFunction(at(0x4490778),'int',['pointer','pointer','size_t','pointer','pointer']);\nconst pcall=new NativeFunction(at(0x4486bc4),'int',['pointer','int','int','int']);\nconst tostr=new NativeFunction(at(0x4483720),'pointer',['pointer','int','pointer']);\nconst name=Memory.allocUtf8String('=wzm_err');\nconst str=(L,i)=>{const p=tostr(L,i,ptr(0));return p.isNull()?null:p.readUtf8String();};\nconst seen={};let errs=0,inside=false,hooked=false;\nfunction hook(){\n const h=at(0xae8c6f0).readPointer();if(h.isNull())return false;\n Interceptor.attach(h,{onEnter(a){let m=null;try{m=str(a[0],1);}catch(e){m='exc '+e;}\n  errs++;const key=String(m).slice(0,200);if(seen[key]||inside)return;seen[key]=1;\n  let tb=null;inside=true;const L=a[0],top=L.add(0x28).readPointer();\n  try{const c='local o={debug.traceback([[]],2)} return table.concat(o,[[ | ]])';const cb=Memory.allocUtf8String(c);let r=load(L,cb,c.length,name,ptr(0));if(r===0)r=pcall(L,0,1,0);tb=str(L,-1);}catch(e){tb='exc '+e;}\n  let lc=null;\n  L.add(0x28).writePointer(top);inside=false;\n  send({k:'lua_error',n:errs,msg:m,trace:tb?tb.slice(0,3600):null});\n  if(lc)for(let i=0;i<lc.length&&i<14000;i+=3500)send({k:'lua_locals',part:i/3500,text:lc.slice(i,i+3500)});}});\n return true;\n}\nconst iv=setInterval(()=>{try{if(hooked||(hooked=hook()))clearInterval(iv);}catch(e){clearInterval(iv);send({k:'exc',e:String(e)});}},1000);\n";
  var WATCH_JS = `'use strict';
// Keeps skip_online_fences.lua installed and reports Lua errors from the engine's
// message handler, which runs before the Lua stack unwinds.
const b=Process.getModuleByName('libgame.so').base,at=x=>b.add(x);
const lVar=at(0x54bcd08).readPointer();
const load=new NativeFunction(at(0x4490778),'int',['pointer','pointer','size_t','pointer','pointer']);
const pcall=new NativeFunction(at(0x4486bc4),'int',['pointer','int','int','int']);
const tostr=new NativeFunction(at(0x4483720),'pointer',['pointer','int','pointer']);
const name=Memory.allocUtf8String('=wzm_bridge');const rdStr=p=>{try{return p.readUtf8String();}catch(e){let n=0;while(n<4194304&&p.add(n).readU8()!==0)n++;const u=new Uint8Array(p.readByteArray(n));let o='',i=0;while(i<n){const c=u[i];let cp=0xfffd,l=1;if(c<0x80)cp=c;else if(c>=0xc2&&c<0xe0&&i+1<n&&(u[i+1]&0xc0)===0x80){cp=((c&31)<<6)|(u[i+1]&63);l=2;}else if(c>=0xe0&&c<0xf0&&i+2<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80){cp=((c&15)<<12)|((u[i+1]&63)<<6)|(u[i+2]&63);l=3;}else if(c>=0xf0&&c<0xf5&&i+3<n&&(u[i+1]&0xc0)===0x80&&(u[i+2]&0xc0)===0x80&&(u[i+3]&0xc0)===0x80){cp=((c&7)<<18)|((u[i+1]&63)<<12)|((u[i+2]&63)<<6)|(u[i+3]&63);l=4;}o+=String.fromCodePoint(cp);i+=l;}return o;}};
let buf=null,len=0,tick=0,inside=false,installs=0;
const str=(L,i)=>{const p=tostr(L,i,ptr(0));return p.isNull()?null:p.readUtf8String();};
function run(){
 const L=lVar.readPointer();if(L.isNull())return;
 const top=L.add(0x28).readPointer();inside=true;
 try{let r=load(L,buf,len,name,ptr(0));if(r===0)r=pcall(L,0,1,0);
  const t=str(L,-1);if(r!==0||t)send({k:'chunk',r,msg:t,installs:++installs});
 }catch(e){send({k:'exc',e:String(e)});}
 L.add(0x28).writePointer(top);inside=false;
}
let hooked=false;
Interceptor.attach(at(0x337c1c0),{onEnter(){if(!hooked)hooked=hookHandler();if(buf&&(tick++%10===0))run();}});
const seen={};let errs=0;
function hookHandler(){
 const handler=at(0xae8c6f0).readPointer();if(handler.isNull())return false;
 send({k:'ready',handler:handler.sub(b).toString()});
 Interceptor.attach(handler,{onEnter(a){this.L=a[0];this.m=null;
  try{this.m=str(a[0],1);}catch(e){this.m='exc '+e;}
  const key=String(this.m).slice(0,200);
  if(!seen[key]&&!inside){inside=true;const L=a[0],top=L.add(0x28).readPointer();
   try{const c='local o={debug.traceback([[]],2)} return table.concat(o,[[ | ]])';const cb=Memory.allocUtf8String(c);
    let r=load(L,cb,c.length,name,ptr(0));if(r===0)r=pcall(L,0,1,0);this.tb=str(L,-1);}catch(e){this.tb='exc '+e;}
   L.add(0x28).writePointer(top);inside=false;}},
 onLeave(){let t=null;try{t=str(this.L,-1);}catch(e){}
  const key=String(this.m).slice(0,200);errs++;
  if(!seen[key]){seen[key]=1;send({k:'lua_error',n:errs,msg:this.m,trace:this.tb||t});}}});
 return true;
}
rpc.exports={start(s){buf=Memory.allocUtf8String(s);len=unescape(encodeURIComponent(s)).length;return true;}};
`;

