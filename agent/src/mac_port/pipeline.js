  // mac_port/pipeline.js
  var MAPS = Object.freeze([
    { id: "nuketown", label: "Nuketown", native: "mp_mgl_nuketown" },
    { id: "crash", label: "Crash", native: "mp_mgl_crash2" },
    { id: "verdansk", label: "Verdansk", native: "mp_mgl_wz2_sierra" },
    { id: "hardhat", label: "Hardhat", native: "mp_mgl_hardhat" },
    { id: "slaughterhouse", label: "Slaughterhouse", native: "mp_mgl_slaughterhouse" },
    { id: "downtown", label: "Downtown", native: "mp_mgl_ftue_downtown" },
    { id: "rebirth", label: "Rebirth Island", native: "mp_mgl_escape4" }
  ]);
  var MODES = Object.freeze([
    { id: "br", label: "Battle Royale (Test)", native: "0x5a3ad5c06d772821", map: "mp_mgl_wz2_sierra", mapLabel: "Verdansk", noBots: true },
    { id: "tdm", label: "Team Deathmatch", native: "0x3f9bd6e4038d651d" },
    { id: "domination", label: "Domination", native: "0x6cec28f740df15db" },
    { id: "hardpoint", label: "Hardpoint", native: "0x7727d380d55d0e58" },
    { id: "kill_confirmed", label: "Kill Confirmed", native: "0x39e8297d7f7df31d" },
    { id: "frontline", label: "Frontline", native: "0x7aa5ae4c378e7c80" }
  ]);
  var BIG_MAPS = { mp_mgl_wz2_sierra: 1, mp_mgl_escape4: 1 };
  // Kill Confirmed off Nuketown was reported to close the game; KC_BLOCK keeps the pair unavailable.
  var KC_MAP = "mp_mgl_nuketown";
  var KC_MODE = "0x39e8297d7f7df31d";
  var KC_FALLBACK = MODES.find((m) => m.id === "tdm");
  var KC_BLOCK = true;
  var DIFFICULTIES = Object.freeze(["Recruit", "Regular", "Hardened", "Veteran"]);
  var LUA_CLIENT_FENCE_RESTORE = "local S=rawget(_G,'WZM_CLIENT_FENCE') if S and S.orig then Fences[S.key]=S.orig S.orig=nil return 'CLIENT_CONNECT restored' end return 'client fence not installed'";
  var LUA_UNLOCKS_OFF = "local n=0 for _,g in ipairs({'WZM_UNLOCK','WZM_UNLOCK_EXT','WZM_UNLOCK_LVL'}) do local S=rawget(_G,g) if S and S.restore then S.restore() n=n+1 end end return 'unlock overrides restored: '..n";
  var LUA_GEAR_WATCH = "local S=rawget(_G,'WZM_WDEF') if not S then S={n=0} rawset(_G,'WZM_WDEF',S) end if not S.installed then local k,q for kk,v in pairs(Fences) do if tostring(kk):find('b06c6d08978b8c65',1,true) then k,q=kk,v end end if not q then return 'no fence query' end S.installed=true Fences[k]=function(c,name,...) if name=='WEAPON_DEF' then S.n=S.n+1 end return q(c,name,...) end end return 'gear watch '..S.n";
  var LUA_GEAR_POLL = "local S=rawget(_G,'WZM_WDEF') if not S or not S.installed then return '-1' end return tostring(S.n)";
  var PARTY_ENV = "globalThis.WZM_BOT_ENV={partyMembers:true,teamFields:false,count:2,team:1,calls:0,friends:0};\n";
  var LUA_SKIP_REARM_HEAD = `rawset(_G, "WZM_REARM", true)
do
  local S = rawget(_G, 'SOCIAL')
  local key
  for k in pairs(S or {}) do if tostring(k) == 'xhash: #x0166b1673577a0458' then key = k end end
  local orig = key and rawget(S, key)
  if orig and rawget(_G, 'WZM_SOCIALFIX') ~= orig then
    local wrapped = function(...)
      local a, b = orig(...)
      if a ~= nil then
        local real = a
        a = setmetatable({}, {__index = function(_, k2)
          if k2 == 'GetValue' then return function(_, c) local v = real:GetValue(c); if v == nil then return 0 end return v end end
          local v = real[k2]
          if type(v) == 'function' then return function(_, ...) return v(real, ...) end end
          return v
        end})
      end
      return a, b
    end
    rawset(S, key, wrapped)
    rawset(_G, 'WZM_SOCIALFIX', wrapped)
  end
end
rawset(_G, '_WZM', nil)
`;
  var LUA_ACTIVE_LOADOUT = `local PD=rawget(_G,'PLAYER_DATA');local core
for k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then core=v end end
if type(core)~='function' then return 'no core' end
local L=rawget(_G,'LOOT');local refOf
for k,f in pairs(L or {}) do if tostring(k):find('c82265f889a5eb28',1,true) then refOf=f end end
local function nm(get)
  local ok,v=pcall(function() return get():get() end)
  if not ok then return '?' end
  if refOf then local a,r=pcall(refOf,v); if a and r~=nil then return tostring(r) end end
  return tostring(v)
end
local out={}
for _,gn in ipairs({'RankedLoadouts','WZRankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}) do
  local ok,r=pcall(core,0,CoD.StatsGroup[gn])
  if ok and r then
    local t={}
    for i=0,4 do
      local a,l=pcall(function() return r.loadouts[i] end)
      if a and l~=nil then t[#t+1]=(i+1)..':'..nm(function() return l.weaponSetups[0].weaponLootID end)..'/'..nm(function() return l.weaponSetups[1].weaponLootID end) end
    end
    out[#out+1]=gn..' '..table.concat(t,' ')
  end
end
return table.concat(out,' | ')
`;
  var LUA_UNLOCKS_CAMO = "-- Session-only: weapon level reads as max and LOOT.IsUnlockedWithID answers true for weapon cosmetics.\nlocal S=rawget(_G,'WZM_CAMO') if S and S.restore then S.restore() end\nS={orig={},n={}} rawset(_G,'WZM_CAMO',S)\nlocal P,L=rawget(_G,'PROGRESSION'),rawget(_G,'LOOT')\nlocal function fk(t,hs) if type(t)~='table' then return nil end local want={} for _,h in ipairs(hs) do want['xhash: #x'..h]=true end for k,v in pairs(t) do if want[tostring(k)] and type(v)=='function' then return k,v end end end\nlocal function wrap(t,hs,name,mk) local k,f=fk(t,hs) if not f then return end S.orig[#S.orig+1]={t,k,f} t[k]=mk(f) S.n[#S.n+1]=name end\nlocal _,maxLv=fk(P,{'048e9a911b1ac9e3f','04588a3c5512c995f','006d0404f5cbae30a','07baf96d9a480511d','01c247d2b6935817d','03da3f113520193bc','078efdf601f60bf6f','03fc0001eaf7dabcb','037a34771731d0574'}) local _,maxDisp=fk(P,{'02a9e585873521d77','000c3ad922f31b817','01960a1271f7f9897'}) local _,maxXP=fk(P,{'0241f4dedbe40010f','07ca8762eca20c30f','07135e1e86a25d9af','04d9f47aac545573a','0525fa1bac18c9fef'})\nlocal cache={}\nlocal function base(ref)\n  if type(ref)~='string' then return nil end\n  local c=cache[ref] if c~=nil then return c or nil end\n  local b=ref:gsub('_mp$','') local probe=maxLv or maxDisp local ok,m=false,nil\n  if probe then ok,m=pcall(probe,b) end\n  cache[ref]=(ok and type(m)=='number' and m>0) and b or false\n  return cache[ref] or nil\nend\nif maxLv then wrap(P,{'004963d5318247f67','0227e876d3079d9d5','0592b4890735a09e2','051b3ca920b5e05be','00a5a04c30b516b13'},'level',function(f) return function(c,ref,...) if c==0 then local b=base(ref) if b then local ok,v=pcall(maxLv,b) if ok and v~=nil then return v end end end return f(c,ref,...) end end) end\nif maxDisp then wrap(P,{'01ecc84a5fc79659f','0120b8cf6a795756f','005dedcd173f2617f'},'display',function(f) return function(c,ref,...) if c==0 then local b=base(ref) if b then local ok,v=pcall(maxDisp,b) if ok and v~=nil then return v end end end return f(c,ref,...) end end) end\nif maxXP then wrap(P,{'01f2d7c343cb8c066','07c26b089bf75a4d7','02bae7beb25316a60','003a5c63bbd5f1174','0771a3b0038cf2a87'},'xp',function(f) return function(c,ref,...) if c==0 then local b=base(ref) if b then local ok,v=pcall(maxXP,c,b) if ok and v~=nil then return v end end end return f(c,ref,...) end end) end\nlocal _,cat=fk(L,{'009f358aa3e42b7f7','079ce6de13c94e065','04afa73605be88a15','00e04d582a6747d88','04ca887ac48250918','015720eef72838979','060e3fe84bdad6a8d','04e34154c15f558ca','0704a5e37ebca354e','07b2e20a3635fb96a','07c5f2583a47f342f','07e74a984b78d3704','00840db399059b7d0','0329046bb475760df','03f616603ae1bb508'}) local _,avail=fk(L,{'00dd976cbc65dd0c1','00e754ad208096c06','002a744c49e4de07d','0332ae18efa2312b2'})\nlocal T=type(L)=='table' and L.itemTypes or {}\nlocal kinds={} for _,n in ipairs({'ATTACHMENT','CAMO','GUN_SCREEN','RETICLE','STICKER','CHARM','OPERATOR_EXECUTION','OPERATOR_TAUNT','EXECUTION','FINISHING_MOVE'}) do if T[n]~=nil then kinds[T[n]]=true end kinds[n:lower()]=true end kinds.weapon_charm=true\nlocal all=rawget(_G,'WZM_LOOT_ALL')\nif cat and not all then wrap(L,{'033568d3533d63f69','00274be914bf39326','06b9fc6b5a4257a0c'},'lootId',function(f) return function(c,id,...)\n  local B=rawget(_G,'WZM_BAD') if B and id~=nil and B[tostring(id)] then return false end\n  if c==0 and type(id)=='number' and id>0 then\n    local ok,k=pcall(cat,id)\n    if ok and kinds[k] then\n      if not avail then return true end\n      local a,v=pcall(avail,id) if a and v then return true end\n    end\n  end\n  return f(c,id,...)\nend end)\nelseif all then wrap(L,{'033568d3533d63f69','00274be914bf39326','06b9fc6b5a4257a0c'},'lootId(all)',function(f) return function(c,id,...)\n  local B=rawget(_G,'WZM_BAD') if B and id~=nil and B[tostring(id)] then return false end\n  if c==0 and type(id)=='number' and id>0 then return true end\n  return f(c,id,...)\nend end) end\nS.restore=function() for _,x in ipairs(S.orig) do x[1][x[2]]=x[3] end S.orig={} end\nreturn 'camo unlock: '..(#S.n>0 and table.concat(S.n,',') or 'none')..' (maxLv '..tostring(maxLv~=nil)..', cat '..tostring(cat~=nil)..')'\n";
  var LUA_LOOT_GROUPS = "local function fk(t,h) if type(t)~=[[table]] then return nil end local w=[[xhash: #x]]..h for k,v in next,t do if tostring(k)==w then return v end end end local function d(x,n) if type(x)~=[[table]] then return type(x)..[[:]]..string.sub(tostring(x),1,48) end local o,c={},0 for k,v in next,x do c=c+1 if c<=10 then o[#o+1]=string.sub(tostring(k),-18)..[[=]]..((type(v)==[[table]] and n<2) and d(v,n+1) or string.sub(tostring(v),1,48)) end end return [[{]]..c..[[:]]..table.concat(o,[[,]])..[[}]] end local I,S=rawget(_G,[[INVENTORY]]),rawget(_G,[[INVENTORY_SETUP]]) local G,GT,E=rawget(_G,[[Game]]),rawget(_G,[[GameType]]),rawget(_G,[[Engine]]) if type(I)~=[[table]] then return [[no INVENTORY]] end local cd,ab,gb,gl,f6=fk(I,[[0cd2fdf3e7daf3ea0]]),fk(S,[[0ab89d5b6d197a4a7]]),fk(G,[[02c70896f97c4d9fb]]),fk(GT,[[0b78932deea682a11]]),fk(E,[[0f06093d047200548]]) local o={[[fn ]]..tostring(cd~=nil)..tostring(ab~=nil)..tostring(gb~=nil)..tostring(gl~=nil)..tostring(f6~=nil)} local okb,B=pcall(gb) local okl,LL=pcall(gl) o[#o+1]=[[cur ]]..(okb and d(B,1) or tostring(B)) o[#o+1]=[[gt ]]..(okl and d(LL,0) or tostring(LL)) if okl and type(LL)==[[table]] and f6 then for i,e in ipairs(LL) do local r={} for k,v in next,e do local ok,x=pcall(f6,v) r[#r+1]=(ok and x~=nil) and d(x,1) or tostring(v) end o[#o+1]=[[gt]]..i..[[ ]]..table.concat(r,[[ ; ]]) end end local names={} for k,v in next,I do if type(k)==[[string]] and string.find(k,[[^GROUPING_LIST_]]) then names[#names+1]=k end end table.sort(names) for _,k in ipairs(names) do local v=I[k] local a1,r1=pcall(cd,v) local a2,r2=pcall(cd,v,okb and B or nil) o[#o+1]=k..[[=]]..tostring(v)..[[ gt:]]..(a1 and (r1==nil and [[none]] or [[found]]) or string.sub(tostring(r1),-40))..[[ cur:]]..(a2 and (r2==nil and [[none]] or [[found]]) or string.sub(tostring(r2),-40)) end local IG=rawget(I,[[InventoryGrouping]]) if ab and IG then for k=1,3 do local ok,e=pcall(ab,IG.Container,k) o[#o+1]=[[open ]]..k..[[ ]]..(ok and [[ok]] or string.sub(tostring(e),1,160)) end end local s=table.concat(o,[[ | ]]) return #s>3500 and string.sub(s,1,3500) or s";
  var LUA_FX_MENU = "local out={}\nlocal function put(s) if #out<120 then out[#out+1]=s end end\nlocal function rel(k) k=string.lower(tostring(k)) return k:find('hit',1,true) or k:find('marker',1,true) or k:find('sound',1,true) or k:find('kill',1,true) or k:find('sfx',1,true) end\nlocal O=rawget(_G,'OPTIONS')\nif type(O)=='table' then\n  for k,v in pairs(O) do\n    if rel(k) then\n      if type(v)=='table' then\n        local p={} for k2,v2 in pairs(v) do if #p<16 then p[#p+1]=tostring(k2)..'='..tostring(v2):sub(1,40) end end\n        put('OPTIONS.'..tostring(k)..'{'..table.concat(p,',')..'}')\n      else put('OPTIONS.'..tostring(k)..'='..tostring(v):sub(1,60)) end\n    end\n  end\nend\nlocal U=rawget(_G,'HitMarkerUtils')\nif type(U)=='table' then\n  for k,v in pairs(U) do\n    if type(v)=='function' and tostring(k):find('^Get') then\n      local ok,r=pcall(v,0)\n      put('HitMarkerUtils.'..tostring(k)..'(0)='..tostring(ok)..':'..tostring(r):sub(1,40))\n    else put('HitMarkerUtils.'..tostring(k)..':'..type(v)) end\n  end\nend\nlocal E=rawget(_G,'Engine')\nif type(E)=='table' then\n  local p={}\n  for k in pairs(E) do local s=tostring(k) if s:find('Profile') or s:find('Option') or s:find('Setting') then p[#p+1]=s end end\n  table.sort(p)\n  put('Engine: '..table.concat(p,','):sub(1,1500))\nend\nreturn table.concat(out,' ; ')";
  var LUA_LANG_FIX = "local want=...\nlocal E=rawget(_G,'Engine') local done={}\nlocal function fk(t,hs) if type(t)~='table' then return nil end local w={} for _,h in ipairs(hs) do w['xhash: #x'..h]=true end for k,v in pairs(t) do if w[tostring(k)] and type(v)=='function' then return v end end end\nlocal set=fk(E,{'07ea23caa4b132c55','0630534919ace7416','00215598f3980daa7','00c3d79641c52b955'}) if set and pcall(set,want) then done[#done+1]='setter' end\nlocal dv=fk(E,{'05b177d654ffb67be','01e3cb005036e0c0f','07280e4c1191cc53d'}) if dv and pcall(dv,'loc_language',tostring(want)) then done[#done+1]='dvar' end\nlocal sv=fk(E,{'07b8c787ad311084d','06b81a5136c5503e4','0516c9486c6451eee','002a5904e16011a20'}) if sv and pcall(sv,0) then done[#done+1]='save' end\nreturn #done>0 and table.concat(done,',') or 'none'\n";
  var LUA_LANG_PROBE = "local E=rawget(_G,'Engine') local out={}\nlocal function fk(t,h) if type(t)~='table' then return nil end local w='xhash: #x'..h for k,v in pairs(t) do if tostring(k)==w then return v end end end\nfor _,p in ipairs({{'lang','06f35d89342cf7712'},{'langName','021bb6d71389a3099'},{'locale','03c0561ed7e928329'}}) do\n  local f=fk(E,p[2]) if type(f)=='function' then local ok,v=pcall(f) if ok and v~=nil then out[#out+1]=p[1]..'='..tostring(v) end end\nend\nlocal gd=fk(E,'0254084d7ca2317bb') if type(gd)=='function' then local ok,v=pcall(gd,'loc_language') if ok and v~=nil then out[#out+1]='loc_language='..tostring(v) end end\nreturn #out>0 and table.concat(out,' ') or 'none'\n";
  var LUA_TIMEOUTS = { fence: 1e4, seed: 15e3, ext: 15e3, level: 15e3, open: 2e4, restore: 6e4 };
  function createMacSession({
    log: log2 = () => {
    },
    status = () => {
    },
    event = () => {
    },
    storage: storage2 = null,
    relaunch = null,
    exitGame = null,
    beforeMatch = () => {
    },
    onWorld = () => {
    }
  } = {}) {
    let phase = "IDLE";
    let busy = null;
    let host = null, party = null, creator = null, guard = null, previewGuard = null;
    let unlocked = false, seeded = false;
    let catalogCountBefore = null;
    let catalogRegistered = false;
    let frontendStarted = false, playButtonFixed = false, gearAfterRoom = false;
    // Chain mode: keep playing in the same process (no exit after a match or Gear Up).
    let hostUsedForMatch = false, chainWatch = null;
    // A chained match that crashed the game counts as a failure on the next launch.
    if (storage2 && storage2.read("wzm_chain_pending3") === "1") {
      storage2.write("wzm_chain_pending3", "0");
      const f0 = parseInt(storage2.read("wzm_chain_fail3") || "0", 10) + 1;
      storage2.write("wzm_chain_fail3", String(f0));
      log2("chain: last chained match crashed (fail " + f0 + ")");
    }
    // A match started while the Gear Up 3D room is loaded crashes inside the engine
    // (libgame+4d597a0, objects of the room already freed). Until that is fixed,
    // leaving the room still goes through a restart.
    const roomBlocksChain = () => frontendStarted && !hostUsedForMatch && !ROOM_INPLACE && !(storage2 && storage2.read("wzm_chain_room"));
    const chainOn = () => {
      if (!(storage2 && storage2.read("wzm_chain_on"))) return false;
      const f = parseInt(storage2 && storage2.read("wzm_chain_fail3") || "0", 10);
      return !(f >= 2);
    };
    const ROOM_INPLACE = !!(storage2 && storage2.read("wzm_room_inplace"));
    let aiRetries = 0, aiMade = 0;
    let profileReady = false;
    const retired = [];
    let wasInWorld = false, menuWatch = null, luaWatch = null, matchCount = 0, hostClass = 0;
    let req = null;
    let snapTimer = null, keeperTimer = null, keeperTicks = 0, saveTimer = null, loDirty = false;
    let lastSnap = null;
    let inWorld = false, joinWatch = null, dropSent = false;
    const queue = [];
    let draining = false;
    function menuHook() {
      try {
        if (globalThis.wzmMenuHook) return;
        let nMs = 0;
        const msSeen = {};
        globalThis.wzmMenuHook = Interceptor.attach(Process.getModuleByName("libgame.so").base.add(0x21cca38), { onEnter(a) {
          if (nMs >= 80) return;
          let nm = "?", raw = "";
          try {
            const u = new Uint8Array(a[1].readByteArray(64));
            let k = 0;
            while (k < u.length && u[k] >= 32 && u[k] < 127) k++;
            nm = String.fromCharCode.apply(null, Array.from(u.subarray(0, k)));
            raw = Array.from(u.subarray(0, 16)).map((v) => (v < 16 ? "0" : "") + v.toString(16)).join("");
          } catch (e) {}
          const seen = msSeen[nm] = (msSeen[nm] || 0) + 1;
          if (seen > 3) return;
          nMs++;
          if (seen === 3) nm += " (repeats not logged)";
          const sp = globalThis.wzmSpawnT ? ((Date.now() - globalThis.wzmSpawnT) / 1e3).toFixed(1) + "s after spawn" : "before spawn";
          log2("menu send " + nMs + ": a0=" + a[0] + " a1=" + a[1] + " " + JSON.stringify(nm) + " [" + raw + "] a2=" + a[2] + " a3=" + a[3] + " " + sp + " phase=" + phase);
        } });
        log2("menu send hook on");
      } catch (e) { log2("menu send hook: " + e); }
    }
    const flagHunt = { cm: null, regs: null, bm: null, tmp: null, A: null, F: null, n: 0 };
    function flagInit() {
      const fh = flagHunt;
      fh.cm = new CModule(`
typedef unsigned long uint64_t; typedef int int32_t; typedef unsigned char uint8_t;
struct iov { void *b; unsigned long l; };
extern long process_vm_readv(int, const struct iov *, unsigned long, const struct iov *, unsigned long, unsigned long);
extern int getpid(void);
static int rd(uint64_t src, void *dst, unsigned long len) {
  struct iov l = { dst, len }, r = { (void *) src, len };
  return process_vm_readv(getpid(), &l, 1, &r, 1, 0) == (long) len;
}
void snap0(uint64_t base, uint64_t len, uint8_t *bm, uint64_t bit, int32_t *tmp) {
  uint64_t off, i;
  for (off = 0; off < len; off += 1048576) {
    uint64_t c = len - off < 1048576 ? len - off : 1048576;
    if (!rd(base + off, tmp, c)) continue;
    for (i = 0; i < c / 4; i++) if (tmp[i] == 0) { uint64_t b = bit + off / 4 + i; bm[b >> 3] |= 1 << (b & 7); }
  }
}
int pick1(uint64_t base, uint64_t len, uint8_t *bm, uint64_t bit, int32_t *tmp, uint64_t *A, int32_t *F, int n, int max) {
  uint64_t off, i;
  for (off = 0; off < len && n < max; off += 1048576) {
    uint64_t c = len - off < 1048576 ? len - off : 1048576;
    if (!rd(base + off, tmp, c)) continue;
    for (i = 0; i < c / 4 && n < max; i++) { uint64_t b = bit + off / 4 + i; if (tmp[i] == 1 && (bm[b >> 3] >> (b & 7) & 1)) { F[n] = 0; A[n++] = base + off + i * 4; } }
  }
  return n;
}
void fpoll(uint64_t *A, int32_t *F, int n, int tick) {
  int i; int32_t v;
  for (i = 0; i < n; i++) {
    if (F[i] == -1) continue;
    if (!rd(A[i], &v, 4)) { F[i] = -1; continue; }
    if (v == 0) { if (F[i] == 0) F[i] = tick; }
    else if (v == 1) { if (F[i] > 0) F[i] = -1; }
    else F[i] = -1;
  }
}
void hold(uint64_t *A, int n) { int i; for (i = 0; i < n; i++) { int32_t v; if (rd(A[i], &v, 4) && v == 0) *(volatile int32_t *) A[i] = 1; } }
`, { process_vm_readv: Process.getModuleByName("libc.so").getExportByName("process_vm_readv"), getpid: Process.getModuleByName("libc.so").getExportByName("getpid") });
      fh.tmp = Memory.alloc(1048576);
      fh.A = Memory.alloc(400000 * 8);
      fh.F = Memory.alloc(400000 * 4);
      const mine = (r) => [fh.tmp, fh.A, fh.F].some((p) => p.compare(r.base) >= 0 && p.compare(r.base.add(r.size)) < 0);
      fh.regs = [];
      let bits = 0;
      for (const r of Process.enumerateRanges("rw-")) {
        if (r.size < 65536 || r.size > 320 * 1048576 || mine(r) || r.file && r.file.path && /\.so$|dalvik|\.art|\.oat|\.vdex|kgsl|dmabuf|gralloc/.test(r.file.path)) continue;
        if (bits * 4 > 1400 * 1048576) break;
        fh.regs.push({ base: r.base, size: r.size, bit: bits });
        bits += Math.ceil(r.size / 4);
      }
      fh.bm = Memory.alloc(Math.ceil(bits / 8) + 8);
      fh.snap0 = new NativeFunction(fh.cm.snap0, "void", ["uint64", "uint64", "pointer", "uint64", "pointer"]);
      fh.pick1 = new NativeFunction(fh.cm.pick1, "int", ["uint64", "uint64", "pointer", "uint64", "pointer", "pointer", "pointer", "int", "int"]);
      fh.poll = new NativeFunction(fh.cm.fpoll, "void", ["pointer", "pointer", "int", "int"]);
      fh.hold = new NativeFunction(fh.cm.hold, "void", ["pointer", "int"]);
      globalThis.wzmFlagHunt = fh;
    }
    async function flagHuntRun() {
      if (globalThis.wzmFlagRan) return;
      globalThis.wzmFlagRan = true;
      const fh = flagHunt, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      try {
        const t0 = Date.now();
        flagInit();
        for (const r of fh.regs) fh.snap0(uint64(r.base.toString()), uint64(r.size), fh.bm, uint64(r.bit), fh.tmp);
        log2("flag hunt: zeros noted in " + fh.regs.length + " regions, " + (Date.now() - t0) + " ms");
        while (!globalThis.wzmPlayT || Date.now() - globalThis.wzmPlayT < 5000) await sleep(250);
        const t1 = Date.now();
        let n = 0;
        for (const r of fh.regs) n = fh.pick1(uint64(r.base.toString()), uint64(r.size), fh.bm, uint64(r.bit), fh.tmp, fh.A, fh.F, n, 400000);
        fh.n = n;
        log2("flag hunt: " + n + " flags went 0 to 1 by match start (" + (Date.now() - t1) + " ms)");
        for (let tick = 1; tick <= 50; tick++) { await sleep(500); fh.poll(fh.A, fh.F, n, tick); }
        const tp = globalThis.wzmPlayT, hits = [], hist = {};
        for (let i = 0; i < n; i++) {
          const f = fh.F.add(i * 4).readS32();
          if (f <= 0) continue;
          const sec = ((t1 - tp) / 1000 + f / 2) | 0;
          hist[sec] = (hist[sec] || 0) + 1;
          if (sec >= 10 && sec <= 19) hits.push({ a: fh.A.add(i * 8).readU64(), sec });
        }
        log2("flag hunt: flips by second after match start " + JSON.stringify(hist));
        log2("flag hunt: " + hits.length + " flipped at 10-19 s: " + hits.slice(0, 40).map((h) => h.a.toString(16) + "@" + h.sec).join(" "));
        if (!hits.length || hits.length > 8 || storage2 && storage2.read("wzm_grace_off")) return;
        const H = Memory.alloc(hits.length * 8);
        hits.forEach((h, i) => H.add(i * 8).writeU64(h.a));
        globalThis.wzmFlagHold = H;
        fh.hold(H, hits.length);
        log2("flag hold: " + hits.length + " flags set back to 1");
        status("Loadout swap stays open this match.");
        for (let k = 0; k < 1200 && globalThis.wzmPlayT === tp; k++) { await sleep(500); fh.hold(H, hits.length); }
      } catch (e) { log2("flag hunt: " + e); }
    }
    async function graceHunt() {
      if (globalThis.wzmGraceDone) return;
      globalThis.wzmGraceDone = true;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      try {
        const regs = Process.enumerateRanges("rw-").filter((r) => r.size >= 65536 && r.size <= 320 * 1048576 && !(r.file && r.file.path && /\.so$|dalvik|\.art|\.oat|\.vdex|kgsl|dmabuf|gralloc/.test(r.file.path)));
        const cm = new CModule(`
int scan(unsigned long base, unsigned long len, unsigned long *A, signed char *V, int n, int max) {
  const int *p = (const int *) base; unsigned long cnt = len / 4, i;
  for (i = 0; i < cnt && n < max; i++) { int v = p[i]; if (v >= 4 && v <= 20) { A[n] = base + i * 4; V[n] = (signed char) v; n++; } }
  return n;
}
int filt(unsigned long *A, signed char *V, int n, int lo, int hi) {
  int m = 0, i;
  for (i = 0; i < n; i++) { int v = *(volatile int *) A[i]; int d = V[i] - v; if (d >= lo && d <= hi && v >= 0) { A[m] = A[i]; V[m] = (signed char) v; m++; } }
  return m;
}`);
        const scanF = new NativeFunction(cm.scan, "int", ["uint64", "uint64", "pointer", "pointer", "int", "int"]);
        const filtF = new NativeFunction(cm.filt, "int", ["pointer", "pointer", "int", "int", "int"]);
        const MAX = 6e6, Ab = Memory.alloc(MAX * 8), Vb = Memory.alloc(MAX);
        globalThis.wzmGraceMem = [cm, Ab, Vb];
        const mine = (r) => [Ab, Vb].some((p) => p.compare(r.base) >= 0 && p.compare(r.base.add(r.size)) < 0);
        let n = 0, total = 0;
        const t0 = Date.now();
        for (const r of regs) {
          if (total > 1400 * 1048576 || n >= MAX) break;
          if (mine(r)) continue;
          total += r.size;
          n = scanF(uint64(r.base.toString()), uint64(r.size), Ab, Vb, n, MAX);
        }
        log2("grace hunt: " + (total / 1048576 | 0) + " MB, " + n + " values in " + (Date.now() - t0) + " ms");
        await sleep(1200);
        n = filtF(Ab, Vb, n, 1, Math.ceil((Date.now() - t0) / 1000) + 1);
        log2("grace hunt: " + n + " went down");
        for (let k = 0; k < 3 && n > 20000; k++) { await sleep(1000); n = filtF(Ab, Vb, n, 0, 2); log2("grace hunt: " + n + " still falling"); }
        let cand = [];
        for (let i = 0; i < Math.min(n, 20000); i++) { const v = Vb.add(i).readS8(); cand.push({ a: Number(Ab.add(i * 8).readU64().toString()), v, h: [v] }); }
        for (let k = 0; k < 4; k++) {
          await sleep(1000);
          cand = cand.filter((c) => { let v; try { v = ptr("0x" + c.a.toString(16)).readS32(); } catch (e) { return false; } const d = c.v - v; if (d < 0 || d > 2 || v <= 0) return false; c.h.push(v); c.v = v; return true; });
        }
        cand = cand.filter((c) => { const d = c.h[0] - c.v; return d >= 3 && d <= 5; });
        log2("grace hunt: " + cand.length + " steady counters");
        const tp = globalThis.wzmPlayT || Date.now(), now = Date.now();
        const want = tp + 19300;
        cand = cand.filter((c) => Math.abs(now + c.v * 1000 - want) <= 1600);
        log2("grace hunt: " + cand.length + " match the grace timing " + cand.map((c) => "0x" + c.a.toString(16) + "=" + c.v).join(" ").slice(0, 400));
        if (storage2 && storage2.read("wzm_grace_off")) return;
        let rewrites = 0, told = false;
        for (let tick = 0; tick < 2400 && cand.length; tick++) {
          await sleep(500);
          const keep = [];
          for (const c of cand) {
            let v; try { v = ptr("0x" + c.a.toString(16)).readS32(); } catch (e) { continue; }
            if (v < 0 || v > 20) { log2("grace hold: drop 0x" + c.a.toString(16) + " v=" + v); continue; }
            if (v < c.v) c.last = tick;
            if (tick > 12 && tick - (c.last || 0) > 8 && v !== c.v) { continue; }
            c.v = v; keep.push(c);
          }
          cand = keep;
          if (tick === 8 && cand.length > 6) { log2("grace hold: " + cand.length + " candidates, too many, not touching"); return; }
          for (const c of cand) {
            if (c.v > 0 && c.v <= 3) {
              try { ptr("0x" + c.a.toString(16)).writeS32(10); c.v = 10; rewrites++; } catch (e) {}
              if (!told) { told = true; log2("grace hold: holding " + cand.map((x) => "0x" + x.a.toString(16)).join(" ")); status("Loadout swap stays open this match."); }
            }
          }
          if (tick % 60 === 59) log2("grace hold: " + cand.length + " held, " + rewrites + " rewrites, values " + cand.map((x) => x.v).join(","));
        }
      } catch (e) { log2("grace hunt: " + e); }
    }
    // killstreak camera swaps rebuild the HUD and unregister popup types; unregistered queued messages hit a null on cleanup
    var LUA_SPLASH_FIX = "-- Keep every queued splash message backed by a registered splash type.\nlocal L=rawget(_G,'LUI')\nlocal S=type(L)=='table' and rawget(L,'SplashManager')\nif type(S)~='table' then return 'no splash manager' end\nlocal R=rawget(_G,'_WZM_SPLASH')\nif not R then\n R={drop={},purge=0}\n R.report=function()\n  local o={}\n  for k,n in pairs(R.drop) do o[#o+1]=k..'='..n end\n  table.sort(o)\n  if #o==0 and R.purge==0 then return 'splash ok' end\n  return 'splash drop '..(#o>0 and table.concat(o,' ') or '-')..', purge '..R.purge\n end\n rawset(_G,'_WZM_SPLASH',R)\nend\nif rawget(S,'_wzm') then return 'kept' end\nlocal add,unreg,rem=rawget(S,'AddMessageToQueue'),rawget(S,'UnRegisterSplashWidget'),rawget(S,'RemoveMessageAtIndex')\nif type(add)~='function' or type(unreg)~='function' or type(rem)~='function' then return 'splash methods missing' end\nlocal function key(m)\n if type(m)~='table' then return end\n local t=m.messageType\n if type(t)~='table' and type(m.msg)=='table' then t=m.msg.messageType end\n if type(t)=='table' then return t.key end\nend\n-- true when the message names a type this manager has no widget for\nlocal function orphan(self,m)\n local k=key(m)\n local w=self.widgetMap\n return k~=nil and type(w)=='table' and w[k]==nil,k\nend\nlocal function purge(self)\n local q=self.messageQueue\n if type(q)~='table' then return end\n for i=#q,1,-1 do\n  if orphan(self,q[i]) then table.remove(q,i) R.purge=R.purge+1 end\n end\nend\nS.AddMessageToQueue=function(self,...)\n for i=1,select('#',...) do\n  local a=select(i,...)\n  if key(a)~=nil then\n   local o,k=orphan(self,a)\n   if o then k=tostring(k) R.drop[k]=(R.drop[k] or 0)+1 return end\n   break\n  end\n end\n return add(self,...)\nend\nS.UnRegisterSplashWidget=function(self,...)\n local a,b=unreg(self,...)\n purge(self)\n return a,b\nend\n-- a purge can shorten the queue under a caller still holding an index\nS.RemoveMessageAtIndex=function(self,i,...)\n local q=self.messageQueue\n if type(q)=='table' and type(i)=='number' and q[i]==nil then return end\n if type(q)=='table' and type(i)=='number' and orphan(self,q[i]) then\n  table.remove(q,i)\n  R.purge=R.purge+1\n  return\n end\n return rem(self,i,...)\nend\nrawset(S,'_wzm',true)\nreturn 'installed'";
    let splashFix = { timer: null, misses: 0, last: "" };
    async function splashFixTick() {
      if (!["PARTY", "AI", "PLAYING"].includes(phase)) {
        clearInterval(splashFix.timer);
        splashFix.timer = null;
        return;
      }
      if (busy) return;
      try {
        const out = await lua("splash_fix", LUA_SPLASH_FIX, 8e3, true);
        const r = String(out.result ?? out.exception ?? "?");
        if (r !== "kept" && r !== splashFix.last) log2("splash fix: " + r.slice(0, 300));
        splashFix.last = r;
        if (r === "no splash manager" && ++splashFix.misses >= 10) {
          clearInterval(splashFix.timer);
          splashFix.timer = null;
        }
      } catch (e) {
        log2("splash fix: " + e);
      }
    }
    // read-only: log network dvars once per match, for disconnect tuning
    const NET_DVARS = ["ai_navVolume_showEdgeConnections", "all_players_are_connected", "bot_SnapshotDebug", "bow_launcher_charge_snap_percent", "cg_connectionIconSize", "cg_connectionInterruptedTime", "cg_drawConnectionInterrupted", "cg_drawDisconnect", "cg_drawLagometer", "cg_drawSnapshot", "cg_drawlagometer", "cg_lagometer", "cg_lagometer_pos", "cg_packetAnalysisClient", "cg_packetAnalysisEntTextScale", "cg_packetAnalysisEntTextY", "cg_packetAnalysisEntityIndex", "cg_packetAnalysisEntitySelectionDepth", "cg_packetAnalysisEntityTypeIndex", "cg_packetAnalysisPaused", "cg_packetAnalysisServerMode", "cg_packetAnalysisTextScale", "cg_packetAnalysisTextY", "cg_usercmdBursting", "cl_connectTimeout", "cl_connectionAttempts", "cl_connectionInterrupted", "cl_connectionInterruptedTime", "cl_disconnectTimeout", "cl_freezeTime", "cl_interruptedTime", "cl_lagTimeout", "cl_lostConnectionTime", "cl_maxLocalClients", "cl_maxPing", "cl_maxpackets", "cl_noSnapshotTime", "cl_packetdup", "cl_paused", "cl_reconnectTime", "cl_serverTimeout", "cl_showTimeDelta", "cl_smoothSnapInterval", "cl_snapshotTimeout", "cl_timeNudge", "cl_timeout", "cl_timeoutMs", "cl_timeoutTime", "com_saveSnapshotProfile", "connect", "demo_packetsPerSecondMax", "demo_packetsPerSecondMin", "demo_pauseOnNextSnapshot", "demo_skipBuildingDemoSnapshotDuringCinematicPlayback", "demo_svBandwidthLimitThrottleTimeout", "disconnect", "disconnected_ctrls", "drawLagometer", "dwConsideredConnectedTime", "dw_defaultDTLSAssociationTimeout", "dynsnaps_debugspew", "fshRenderWriteTimeout", "g_entsInSnapshot", "g_erroronpathsnotconnected", "g_maxEntsInSnapshot", "juke_snap_angle_backward", "juke_snap_angle_forward", "juke_snap_angle_side", "lagometer_pos", "liveSessionTaskTimeoutCreate", "liveSessionTaskTimeoutDelete", "liveSessionTaskTimeoutSearch", "liveSessionTaskTimeoutUpdate", "live_allowDisconnectOnSignOut", "live_connect_mode", "live_connectionStatusChange_timeout", "live_disconnected_timeout", "livestorage_waitOnContentTimeout", "lobbyLaunch_fadeToBlackDelayOnConnect", "lobbyLaunch_gameLaunchDelayOnConnect", "lobby_clientContentTimeout", "lobby_clientTimeout", "lobby_clientWarnTimeout", "lobby_hostContentTimeout", "lobby_hostTimeout", "lobby_ptptimeout", "lobbymigrate_MaxBWPackets", "lobbymigrate_MaxPacketWaitTime", "lui_connectionInterruptedTime", "maxVoicePacketsPerFrame", "migration_msgtimeout", "net_connectionTimeout", "net_emu_packet_loss", "net_logSnapshotTiming", "net_timeout", "netchan_ackInterval", "netchan_debugSpew", "netchan_debugSpewChan", "netchan_doSwap", "netchan_drawGraph", "netchan_dropFragChance", "netchan_emergencyFreePercent", "netchan_fakeLoad", "netchan_firstAckWait", "netchan_jqprofEnabled", "netchan_jqprofThreshold", "netchan_logToFile", "netchan_mainThreadWaitMs", "netchan_msgLifeTime", "netchan_nackWaitMs", "netchan_statsResetInterval", "orbislive_reduceCheckNetConnection", "packetDebug", "partyMigrate_maxBWPackets", "party_reliableMigrate", "platformSessionOrbisCreateTimeout", "platformSessionOrbisGetInviteInfoTimeout", "platformSessionOrbisGetSessionInfoTimeout", "platformSessionOrbisInviteTimeout", "platformSessionOrbisJoinTimeout", "platformSessionOrbisLeaveTimeout", "platformSessionOrbisSearchTimeout", "platformSessionOrbisUpdateTimeout", "player_meleeInterruptFrac", "probation_league_timeoutScalar", "probation_public_timeoutScalar", "qos_packetLossPercent", "r_emulateSlowOrHitchyPresent", "rate", "reconnect", "reliableResendTime", "reliableTimeoutTime", "scr_firefly_pod_timeout", "scr_tdm_score_uninterrupted_obit_feed_kills", "searchSessionDedicatedMaxPing", "showpackets", "slam_time_in_air_timeout_ms", "snaps", "snd_solo_snapshot_group", "sv_SnapshotPeek", "sv_clientTimeout", "sv_connectTimeout", "sv_connectionLogProbability", "sv_connectionLogSamplesPerSecond", "sv_connecttimeout", "sv_debugPacketContents", "sv_debugPacketContentsForClientThisFrame", "sv_debugPacketContentsQuick", "sv_debugReliableCmds", "sv_dynsnaps", "sv_earlyEndSnapshots", "sv_fps", "sv_maxping", "sv_onlineHostSnapshotRateThrottled", "sv_packet_info", "sv_padPackets", "sv_paused", "sv_rateBoostingSuspendBadFramesCPUTimeout", "sv_reconnectlimit", "sv_snapshotRate", "sv_snapshot_skip_count", "sv_timeout", "sv_timeoutMs", "sv_userCmdLimiter", "sv_wwwDlDisconnected", "sv_zombietime", "sys_threadWatchdogTimeoutLive", "tu2_forceConnectionStateTransitionSpinnerOn", "tu7_zmInAirDisabledTimeoutTime", "tu8_ai_enableBTInterruptPriority", "ui_connectionInterruptedTime", "ui_enableConnectionMetricGraphs", "ui_keepLoadingScreenUntilAllPlayersConnected", "ui_snapToNearestPixel", "ui_tu11_splitscreen_scoreboard_snap_check", "unifiedLens_transTimeOut", "vc_SNAP", "waitOnStatsTimeout", "xenon_maxVoicePacketsPerSec", "xenon_maxVoicePacketsPerSecForServer"];
    let netDvarsLogged = false;
    function netDvarHash(s) {
      let h = 0x7238A5E2001AEB8En;
      for (const ch of s.toLowerCase()) h = ((h ^ BigInt(ch.charCodeAt(0))) * 0x10000000233n) & 0xFFFFFFFFFFFFFFFFn;
      return h.toString(16);
    }
    function logNetDvars() {
      try {
        const want = {};
        for (const n of NET_DVARS) want[netDvarHash(n)] = n;
        const d1 = Process.getModuleByName("libgame.so").base.add(0x54bd7b8).readPointer().readPointer();
        const ok = (p) => { try { const h = p.readU64(); return !h.equals(0) && p.add(8).readU64().equals(0) && p.add(0x15).readU8() < 16 && p.add(0x14).readU8() <= 1; } catch (_) { return false; } };
        const out = [];
        let n = 0;
        for (const dir of [-1, 1]) {
          let p = dir > 0 ? d1.add(0x58) : d1, miss = 0;
          while (miss < 400) {
            if (ok(p)) {
              miss = 0;
              n++;
              const name = want[p.readU64().toString(16)];
              if (name) {
                const t = p.add(0x15).readU8();
                if (t === 1) out.push(name + "=f" + p.add(0x28).readFloat().toFixed(2) + "/" + p.add(0x48).readFloat().toFixed(2));
                else if (t !== 10) out.push(name + "=i" + p.add(0x28).readS32() + "/" + p.add(0x48).readS32() + "[" + p.add(0x18).readS32() + "," + p.add(0x1c).readS32() + "]");
                else out.push(name + "=s");
              }
            } else miss++;
            p = p.add(dir * 0x58);
          }
        }
        log2("net dvars (" + n + "): " + (out.join(", ") || "none"));
      } catch (e) {
        log2("net dvars: " + String(e).slice(0, 80));
      }
    }
    function setPhase(p, text2) {
      if (p === "PLAYING" && !netDvarsLogged) {
        netDvarsLogged = true;
        setTimeout(logNetDvars, 5e3);
      }
      if (p === "PLAYING") globalThis.wzmPlayT = Date.now();
      if ((p === "PARTY" || p === "PLAYING") && splashFix.timer === null) {
        splashFix.misses = 0;
        splashFix.timer = setInterval(splashFixTick, 1e4);
        setTimeout(splashFixTick, 3e3);
      }

      if (p === "HOSTING") { globalThis.wzmSpawnT = 0; menuHook(); loadoutChecked = false; }
      if ((p === "PARTY" || p === "PLAYING") && !loadoutChecked) {
        loadoutChecked = true;
        setTimeout(() => checkActiveLoadout(), 6e3);
      }
      if (p === "PARTY") globalThis.wzmSpawnT = Date.now();
      if (p === "PLAYING") log2("match running (" + (globalThis.wzmSpawnT ? ((Date.now() - globalThis.wzmSpawnT) / 1e3).toFixed(1) + "s after spawn" : "?") + ")");
      phase = p;
      log2("phase " + p + (text2 ? ": " + text2 : ""));
      if (text2) status(text2);
    }
    function sink(stage) {
      return (payload) => {
        queue.push([stage, payload]);
        if (!draining) {
          draining = true;
          setImmediate(drain);
        }
      };
    }
    function drain() {
      draining = false;
      while (queue.length) {
        const [stage, p] = queue.shift();
        try {
          event(stage, p);
        } catch (_) {
        }
        try {
          handle(stage, p);
        } catch (e) {
          log2("handler " + stage + ": " + e);
        }
      }
    }
    function oneShot(name, source, isDone, timeoutMs, start, quiet = false) {
      return new Promise((resolve, reject) => {
        let stage = null, settled = false;
        const timer = setTimeout(() => settle(false, new Error(name + " timed out")), timeoutMs);
        function settle(ok, value) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          setImmediate(() => {
            if (stage !== null) stage.unload();
            ok ? resolve(value) : reject(value);
          });
        }
        try {
          stage = runStage(name, source, { onMessage(p) {
            if (!quiet) sink(name)(p);
            if (isDone(p)) settle(true, p);
          } });
          if (start) start(stage);
        } catch (e) {
          settle(false, e);
        }
      });
    }
    async function lua(name, source, timeoutMs = 15e3, quiet = false) {
      const r = await oneShot(
        "lua_" + name,
        LUA_EXEC,
        (p) => p && p.kind === "lua_result",
        timeoutMs,
        (st) => st.exports.run(source),
        quiet
      );
      const out = r.out || {};
      if (!quiet) log2("lua " + name + ": load=" + out.load + " pcall=" + out.pcall + " " + String(out.result ?? out.exception ?? "").replace(/\s*\n\s*/g, " | ").slice(0, 160));
      return out;
    }
    // generated Lua is ASCII only: non-ASCII becomes escaped UTF-8 bytes, so byte counts stay right
    function luaStr(v) {
      const s = String(v), esc = (b) => "\\" + String(b).padStart(3, "0");
      let out = '"';
      for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
          const d = s.charCodeAt(i + 1);
          if (d >= 0xdc00 && d <= 0xdfff) {
            c = 0x10000 + (c - 0xd800 << 10) + (d - 0xdc00);
            i++;
          }
        }
        if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
        if (c >= 0x20 && c < 0x7f) out += c === 34 || c === 92 ? esc(c) : String.fromCharCode(c);
        else if (c < 0x80) out += esc(c);
        else if (c < 0x800) out += esc(0xc0 | c >> 6) + esc(0x80 | c & 63);
        else if (c < 0x10000) out += esc(0xe0 | c >> 12) + esc(0x80 | c >> 6 & 63) + esc(0x80 | c & 63);
        else out += esc(0xf0 | c >> 18) + esc(0x80 | c >> 12 & 63) + esc(0x80 | c >> 6 & 63) + esc(0x80 | c & 63);
      }
      return out + '"';
    }
    // check the save line by line, skip bad lines instead of dropping the whole file
    function loadoutRows(tsv) {
      const rows = [], bad = [];
      for (const raw of String(tsv || "").split("\n")) {
        const l = raw.replace(/\r$/, "");
        if (!l || l.startsWith("#")) continue;
        const i = l.indexOf("\t"), j = i < 0 ? -1 : l.indexOf("\t", i + 1);
        const p = i < 0 ? l : l.slice(0, i), t = j < 0 ? "" : l.slice(i + 1, j);
        if (j < 0 || !/^(\d+|@[A-Za-z_]\w*)(\.(\d+|[A-Za-z_]\w*))*$/.test(p) || !/^[a-z]+$/.test(t)) {
          bad.push(p.slice(0, 48));
          continue;
        }
        rows.push([p, t, l.slice(j + 1)]);
      }
      return { rows, bad };
    }
    function hasSavedLoadouts() {
      if (!storage2) return false;
      return ["wzm_loadouts.tsv", "wzm_loadouts.tsv.bak"].some((f) => loadoutRows(storage2.read(f)).rows.length > 0);
    }
    function restoreLoadoutsLua(rows, file) {
      const num = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
      const val = (t, v) => t === "number" && num.test(v) || t === "boolean" && /^(true|false)$/.test(v) ? v : luaStr(v);
      const items = rows.map(([p, t, v]) => "{" + luaStr(p) + "," + val(t, v) + "}").join(",\n");
      return `local V={
${items}
}
local PD=rawget(_G,'PLAYER_DATA');local core
for k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then core=v end end
if type(core)~='function' then return 'no core' end
local ok_n,bad_n,groups=0,0,0
local kinds,order={},{}
local pool
local function plain(v) local t=type(v) return t=='number' or t=='string' or t=='boolean' end
local function fill(s,depth)
  if depth>8 then return end
  local a,v=pcall(function() return s:get() end)
  if a then if v~=nil and not plain(v) then pool[tostring(v)]=v end return end
  local ks,seen={},{}
  pcall(function() for k,_ in pairs(s) do if seen[k] then break end; seen[k]=true; if k~='__pad' then ks[#ks+1]=k end; if #ks>64 then break end end end)
  if #ks>0 then for _,k in ipairs(ks) do local b,c=pcall(function() return s[k] end); if b and c~=nil then fill(c,depth+1) end end
  else local b,n=pcall(function() return #s end)
    if b and type(n)=='number' and n>0 and n<=64 then for i=0,n-1 do local d,c=pcall(function() return s[i] end); if d and c~=nil then fill(c,depth+1) end end end
  end
end
local function trySet(root,n,v)
  local ok,err=pcall(function() n:set(v) end)
  if ok then return true end
  if type(v)=='string' then
    local h=v:gsub('^xhash: ','')
    if h~=v and pcall(function() n:set(h) end) then return true end
    local x=tonumber(h)
    if x and pcall(function() n:set(x) end) then return true end
    -- field rejects text: reuse a live value with the same name
    if not pool then pool={} for i=0,4 do local b,l=pcall(function() return root.loadouts[i] end); if b and l~=nil then fill(l,0) end end end
    local same=pool[v]
    if same~=nil and pcall(function() n:set(same) end) then return true end
  end
  return false,err
end
local function fail(path,v,err)
  bad_n=bad_n+1
  local key=path:gsub('^%d+','#'):gsub('%.%d+','.#')
  local k=kinds[key]
  if not k then
    k={n=0,ex=tostring(v):sub(1,40)..' ['..tostring(err or '?'):gsub('[\\r\\n]',' '):sub(1,80)..']'}
    kinds[key]=k;order[#order+1]=key
  end
  k.n=k.n+1
end
for _,gn in ipairs({'WZRankedLoadouts','RankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}) do
  local ok,root=pcall(core,0,CoD.StatsGroup[gn])
  if ok and root then
    groups=groups+1
    pool=nil
    for _,e in ipairs(V) do
      local n,p=root.loadouts,e[1]
      if p:sub(1,1)=='@' then n,p=root,p:sub(2) end
      local good,err=pcall(function()
        for part in string.gmatch(p,'[^%.]+') do local i=tonumber(part); n=n[i~=nil and i or part] end end)
      if good then good,err=trySet(root,n,e[2]) end
      if good then ok_n=ok_n+1 else fail(e[1],e[2],err) end
    end
    collectgarbage('collect')
  end
end
if groups==0 then return 'no loadout groups' end
local f={}
for i,key in ipairs(order) do if i>12 then break end local k=kinds[key] f[#f+1]=key..' x'..k.n..' = '..k.ex end
return 'restored '..ok_n..' fields ('..bad_n..' skipped) from ${file}'..(#f>0 and '; failed: '..table.concat(f,'; ') or '')
`;
    }
    const OP_GROUPS = "{'WZRankedLoadouts','RankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}";
    const OP_CORE = "local PD=rawget(_G,'PLAYER_DATA');local core\nfor k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then core=v end end\n";
    const LUA_DUMP_OPERATOR = OP_CORE + `local out={}
for _,gn in ipairs(${OP_GROUPS}) do
  local ok,r=pcall(core,0,CoD.StatsGroup[gn])
  if ok and r then local good,err=pcall(function()
    local cs=r.customizationSetup
    out[#out+1]=gn..'\\tsel\\t'..tostring(cs.selectedOperatorIndex:get())
    for i=0,1 do out[#out+1]=gn..'\\top'..i..'\\t'..tostring(cs.operators[i]:get()) end
    local done={}
    for i=0,1 do
      local op=tostring(cs.operators[i]:get())
      if not done[op] and op~='xhash: #x40' then done[op]=true
        local e=cs.operatorCustomization[(op:gsub('^xhash: ',''))]
        out[#out+1]=gn..'\\tcust\\t'..op..'\\t'..tostring(e.skin:get())..'\\t'..tostring(e.chroma:get())..'\\t'..
          tostring(e.execution:get())..'\\t'..tostring(e.taunt:get())..'\\t'..tostring(e.intro:get())
      end
    end
    for i=2,5 do local s,v=pcall(function() return tostring(cs.operators[i]:get()) end) if s then out[#out+1]=gn..'\\tinfo\\top'..i..'='..v end end
  end) if not good then out[#out+1]=gn..'\\terr\\t'..tostring(err):gsub('[\\t\\n]',' '):sub(1,160) end end
end
return table.concat(out,'\\n')`;
    function restoreOperatorLua(tsv) {
      const safe = (v) => /^[\w:# .-]+$/.test(v);
      const rows = tsv.split("\n").map((l) => l.split("	")).filter((r) => /^[A-Za-z]+$/.test(r[0] || "") && r.slice(2).every(safe) && (r.length === 3 && /^(sel|op[01])$/.test(r[1]) || r.length === 8 && r[1] === "cust"));
      if (!rows.length) return null;
      const items = rows.map((r) => "{" + r.map((v) => `'${v}'`).join(",") + "}").join(",");
      return OP_CORE + `local V={${items}}
local function fk(t,h) if type(t)~='table' then return nil end for k,v in pairs(t) do if tostring(k)=='xhash: #x'..h then return v end end end
local opData=fk(OPERATOR,'072145c734039267f')
local okn,bad,why=0,0,{}
for _,e in ipairs(V) do
  local good,err=pcall(function()
    local cs=core(0,CoD.StatsGroup[e[1]]).customizationSetup
    if e[2]=='sel' then cs.selectedOperatorIndex:set(tonumber(e[3])); return end
    if e[2]=='cust' then
      local c=cs.operatorCustomization[(e[3]:gsub('^xhash: ',''))]
      c.execution:set(tonumber(e[6])); c.taunt:set(tonumber(e[7])); c.intro:set(tonumber(e[8]))
      if e[4]~='xhash: #x40' and tostring(c.skin:get())~=e[4] then
        -- skin slots reject '#x' text: take the real skin value from the operator's own skin list
        local slot=cs.operators[1]; local keep=slot:get()
        slot:set((e[3]:gsub('^xhash: ',''))); local opX=slot:get(); slot:set(keep)
        local T=opData(opX); local list=fk(T,'0a44bec41ef81a271'); local skinX
        for _,it in pairs(list or {}) do local v=type(it)=='table' and fk(it,'03f1a2d18de6ad138'); if v and tostring(v)==e[4] then skinX=v end end
        if not skinX then error('skin not in list') end
        c.skin:set(skinX)
      end
      if tostring(c.skin:get())~=e[4] then error('skin mismatch') end
      return
    end
    -- the DDL setter parses '#x<hex>' into the xhash itself
    local h=e[3]:gsub('^xhash: ','')
    local n=cs.operators[tonumber(e[2]:sub(3))]
    n:set(h)
    if tostring(n:get())~=e[3] then error('mismatch') end
  end)
  if good then okn=okn+1 else bad=bad+1 if #why<3 then why[#why+1]=e[1]..'/'..e[2]..'/'..tostring(e[3]):sub(1,40)..': '..tostring(err):sub(-80) end end
end
return 'operator restored '..okn..' ('..bad..' skipped)'..(#why>0 and '; why: '..table.concat(why,'; ') or '')`;
    }
    let opRestored = false, opBaseline = null;
    async function restoreOperator() {
      const tsv = storage2 ? storage2.read("wzm_operator.tsv") : null;
      if (!tsv) {
        opRestored = true;
        return;
      }
      const src = restoreOperatorLua(tsv);
      if (!src) {
        opRestored = true;
        return;
      }
      const out = await lua("restore_operator", src, LUA_TIMEOUTS.restore);
      if (/; why: /.test(String(out.result || ""))) log2("restore operator: " + String(out.result).slice(0, 500));
      if (/\(0 skipped\)/.test(String(out.result || ""))) {
        opRestored = true;
        return;
      }
      try {
        opBaseline = (await lua("dump_operator", LUA_DUMP_OPERATOR, 2e4, true)).result;
      } catch (_) {
      }
    }
    let opDiag = "", opPrev = null, loPrev = null;
    async function saveOperator() {
      const out = await lua("dump_operator", LUA_DUMP_OPERATOR, 2e4, true);
      const raw = typeof out.result === "string" ? out.result : "";
      const isDiag = (l) => /^\w+\t(err|info)\t/.test(l);
      const diag = (out.pcall !== 0 ? "pcall " + String(out.exception ?? out.result ?? "?").slice(0, 200) + " | " : "") + raw.split("\n").filter(isDiag).join(" | ");
      if (diag !== opDiag) {
        opDiag = diag;
        if (diag) log2("operator dump: " + diag.slice(0, 700));
      }
      const res = typeof out.result === "string" ? raw.split("\n").filter((l) => !isDiag(l)).join("\n") : out.result;
      if (typeof res !== "string" || out.pcall !== 0 || !res.includes("	op0	")) return;
      if (/\top0\t(xhash: #x40|nil)?$/m.test(res)) return;
      if (!opRestored) {
        if (opBaseline === null || res === opBaseline) return;
        opRestored = true;
      }
      const old = storage2.read("wzm_operator.tsv") || "";
      opPrev = { at: Date.now(), tsv: old };
      const key = (l) => l.split("	").slice(0, 3).join("	");
      const have = new Set(res.split("\n").filter((l) => l.split("	")[1] === "cust").map(key));
      const keep = old.split("\n").filter((l) => {
        const f = l.split("	");
        return f[1] === "cust" && f.length === 8 && !have.has(key(l));
      });
      const merged = keep.length ? res + "\n" + keep.join("\n") : res;
      if (old === merged) return;
      storage2.write("wzm_operator.tsv", merged);
      log2("saved operator: " + res.split("\n").filter((l) => /\t(op0|op1|cust)\t/.test(l)).join(" | ").slice(0, 700));
    }
    let loadoutsRestored = false;
    var loadoutsRestoreOk = null, loadoutChecked = false, starterWritten = false;
    let gearOpened = false;
    async function restoreLoadouts() {
      // Once per game process. Running it again would overwrite edits made in Gear Up
      // since the last save with the older copy on disk.
      if (loadoutsRestored) return;
      loadoutsRestored = true;
      try {
        await restoreOperator();
      } catch (e) {
        log2("restore operator: " + e);
      }
      if (!hasSavedLoadouts()) {
        log2("no saved loadouts");
        loadoutsRestoreOk = null;
        await enableLoadoutSlots();
        return;
      }
      let ok = await restoreFrom("restore_loadouts", "wzm_loadouts.tsv");
      if (!ok) {
        log2("restore: main save unusable, trying wzm_loadouts.tsv.bak");
        ok = await restoreFrom("restore_loadouts_bak", "wzm_loadouts.tsv.bak");
      }
      if (!ok) log2("restore: no usable save");
      loadoutsRestoreOk = ok;
      await enableLoadoutSlots();
    }
    async function restoreFrom(name, file) {
      const { rows, bad } = loadoutRows(storage2.read(file));
      if (bad.length) log2("restore " + file + ": skipped " + bad.length + " bad lines " + JSON.stringify(bad.slice(0, 5)));
      if (!rows.length) return false;
      let out;
      try {
        out = await lua(name, restoreLoadoutsLua(rows, file), LUA_TIMEOUTS.restore);
      } catch (e) {
        log2("restore " + file + ": " + e);
        return false;
      }
      const res = String(out.result ?? out.exception ?? "");
      const at = res.indexOf("; failed: ");
      if (at >= 0) log2("restore failed fields: " + res.slice(at + 10, at + 1210));
      return out.load === 0 && out.pcall === 0 && /^restored [1-9]/.test(res);
    }
    // after spawn read the 5 loadouts the game actually has (primary/secondary), to confirm the save applied
    async function checkActiveLoadout() {
      if (phase !== "PARTY" && phase !== "AI" && phase !== "PLAYING") return;
      try {
        const out = await lua("active_loadout", LUA_ACTIVE_LOADOUT, 1e4, true);
        const cls = req && Number.isInteger(req.classIndex) ? req.classIndex + 1 : 1;
        log2("loadout in match: class " + cls + " | " + String(out.result ?? out.exception ?? "").slice(0, 900));
      } catch (e) {
        log2("loadout in match: " + e);
      }
    }
    // enable the 5 packs after restoring the save, so the edit page dropdowns work
    async function enableLoadoutSlots() {
      try {
        await lua("loadout_slots", LUA_LOADOUT_SLOTS, 1e4);
      } catch (e) {
        log2("loadout slots: " + e);
      }
    }
    // cosmetics (operator, skin, blueprint, camo, charm, sticker, reticle) with no local assets make the game reset the whole UI.
    // after a reset diff against the saved base, new picks are suspects; 1-2 of them get marked unusable (unlock query says false, shows locked) and the save rolls back
    const COSMETIC_PATH = /\.(camoLootID|weaponVariantID|cosmeticAttachmentLootID|stickerLootIDs\.\d+|reticleLootID|paintJobID|attachmentBlueprintLootID)$/;
    const BAD_FILE = "wzm_bad_items";
    function badItems() {
      return String(storage2 && storage2.read(BAD_FILE) || "").split("\n").map((l) => l.split("	")[0]).filter((v) => v && /^[\w:# .-]+$/.test(v));
    }
    async function pushBadItems() {
      const ids = badItems();
      if (!ids.length) return;
      const src = "local B=rawget(_G,'WZM_BAD') if not B then B={};rawset(_G,'WZM_BAD',B) end\n" + ids.map((v) => "B['" + v + "']=true").join("\n") + "\nreturn 'unavailable items '..#{" + ids.map((v) => "'" + v + "'").join(",") + "}";
      try {
        await lua("bad_items", src, 1e4, true);
      } catch (e) {
        log2("unavailable items: " + e);
      }
    }
    function opKeys(tsv) {
      const m = /* @__PURE__ */ new Map();
      for (const l of String(tsv || "").split("\n")) {
        const f = l.split("	");
        if (/^op[01]$/.test(f[1]) && f.length === 3) m.set(f[0] + "	" + f[1], f[2]);
        else if (f[1] === "cust" && f.length === 8) m.set(f[0] + "	skin	" + f[2], f[3]);
      }
      return m;
    }
    async function quarantineOnReset() {
      if (!storage2 || !gearOpened) return false;
      const fresh = (p) => p !== null && Date.now() - p.at < 4e4;
      const opBase = fresh(opPrev) ? opPrev.tsv : storage2.read("wzm_operator.tsv") || "";
      const loBase = fresh(loPrev) ? loPrev.tsv : storage2.read("wzm_loadouts.tsv") || "";
      const found = /* @__PURE__ */ new Map();
      const add = (v, kind) => {
        if (v && v !== "nil" && v !== "0" && v !== "xhash: #x40" && String(v).length >= 4 && /^[\w:# .-]+$/.test(v)) found.set(v, kind);
      };
      if (opBase) {
        const op = await lua("dump_operator", LUA_DUMP_OPERATOR, 2e4, true);
        if (typeof op.result === "string" && op.pcall === 0) {
          const before = opKeys(opBase);
          for (const [k, v] of opKeys(op.result)) if (before.has(k) && before.get(k) !== v) add(v, k.includes("	skin	") ? "skin" : "operator");
        }
      }
      if (loBase) {
        const lo = await lua("dump_loadouts", LUA_DUMP_LOADOUTS, 6e4, true);
        if (typeof lo.result === "string" && lo.pcall === 0 && lo.result !== "NOTHING_EDITED") {
          const before = new Map(loadoutRows(loBase).rows.map((r) => [r[0], r[2]]));
          for (const [p, , v] of loadoutRows(lo.result).rows) if (COSMETIC_PATH.test(p) && before.has(p) && before.get(p) !== v) add(v, COSMETIC_PATH.exec(p)[1].replace(/\.\d+$/, ""));
        }
      }
      if (!found.size) return false;
      if (opBase) storage2.write("wzm_operator.tsv", opBase);
      if (loBase) storage2.write("wzm_loadouts.tsv", loBase);
      opPrev = loPrev = null;
      const list = [...found].map(([v, k]) => k + " " + v).join(", ");
      if (found.size > 2) {
        log2("UI reset after " + found.size + " look changes (" + list.slice(0, 300) + "): reverted, none marked");
        return true;
      }
      const have = new Set(badItems()), stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 16);
      const lines = [...found].filter(([v]) => !have.has(v)).map(([v, k]) => v + "	" + k + "	" + stamp);
      if (lines.length) {
        const old = storage2.read(BAD_FILE) || "";
        storage2.write(BAD_FILE, (old ? old.replace(/\n?$/, "\n") : "") + lines.join("\n") + "\n");
      }
      log2("UI reset right after equipping " + list + ": marked unavailable, save reverted");
      status("This item has no offline data and is now locked. Your previous choice is back.");
      return true;
    }
    let streakLogged = false;
    async function saveLoadouts() {
      if (!storage2) return;
      try {
        await saveOperator();
      } catch (e) {
        log2("save operator: " + e);
      }
      const out = await lua("dump_loadouts", LUA_DUMP_LOADOUTS, 6e4);
      const res = out.result;
      if (typeof res !== "string" || out.pcall !== 0) return;
      loDirty = false;
      if (res === "NOTHING_EDITED") return;
      const old = storage2.read("wzm_loadouts.tsv") || "";
      if (old.split("\n").slice(1).join("\n") === res.split("\n").slice(1).join("\n")) return;
      if (old) storage2.write("wzm_loadouts.tsv.bak", old);
      loPrev = { at: Date.now(), tsv: old };
      storage2.write("wzm_loadouts.tsv", res);
      log2("saved " + (res.split("\n").length - 1) + " loadout fields");
      if (!streakLogged) {
        streakLogged = true;
        const lines = res.split("\n");
        const root = (lines.find((l) => l.startsWith("#root\t")) || "").slice(6);
        log2("loadout extras: " + lines.filter((l) => l.startsWith("@")).length + " streak fields; root " + root.slice(0, 300));
      }
    }
    function weaponRegistry() {
      const b = Process.getModuleByName("libgame.so").base;
      const count = b.add(113973936).readU32();
      const table = b.add(113973952);
      const empty = [];
      for (let i = 0; i <= Math.min(count, 4096); i++)
        if (table.add(i * 8).readPointer().isNull()) empty.push(i);
      return { count, empty, countAddr: b.add(113973936) };
    }
    let fatalHook = null;
    function armFatalWitness() {
      if (fatalHook !== null) return;
      const b = Process.getModuleByName("libgame.so").base;
      fatalHook = attachAnywhere(b.add(19534580), function() {
        let msg = "?";
        try {
          msg = this.context.x3.readCString(600);
        } catch (_) {
        }
        log2("GAME FATAL ERROR: " + msg);
      });
    }
    function restoreWeaponRegistry() {
      if (catalogCountBefore === null) return;
      const r = weaponRegistry();
      log2("weapon registry before match: count=" + r.count + " empty=" + JSON.stringify(r.empty.slice(0, 20)) + " -> restoring count " + catalogCountBefore);
      r.countAddr.writeU32(catalogCountBefore);
      unlocked = false;
    }
    function ensureHost(o) {
      if (host !== null) return;
      const cls = o && Number.isInteger(o.classIndex) && o.classIndex >= 0 && o.classIndex < 10 ? o.classIndex : 0;
      const base = o && o.map === "mp_mgl_wz2_sierra" ? HOST_VERDANSK : HOST_PLAY;
      const FLOW_DECL = "let pending=null,flowOverride=false;";
      const src = base.split("__WZM_CLASS_INDEX__").join(String(cls)).split(FLOW_DECL).join(FLOW_DECL + "globalThis.wzmSetFlow=v=>{flowOverride=!!v;FASTMEM.writeS32(v?1:0);return flowOverride;};").split("if(UI_RETRY&&!UI_WAIT_ASSET)setTimeout(").join("if(UI_RETRY&&!UI_WAIT_ASSET&&!globalThis.wzmFrontend)setTimeout(").split("  if(conn!==8)return;").join("  if(conn!==8||globalThis.wzmFrontend)return;").split("if(BOTS&&!humanInWorld){humanInWorld=true;").join("if(BOTS&&!humanInWorld&&!globalThis.wzmFrontend){humanInWorld=true;").split("if(pending){const j=pending;pending=null;").join('if(pending){const j=pending;pending=null;if(globalThis.wzmFromRoom&&!globalThis.wzmRoomStopped){try{const wc=at(0xbeb07f4);globalThis.wzmWorldCount=wc.readS32();wc.writeS32(0);prep1(0);prep2();prep3();worldUnload(1);globalThis.wzmRoomStopped=true;send({s:"roomStopped",worlds:globalThis.wzmWorldCount});}catch(e){send({s:"roomStopErr",e:""+e});}}').split("prep1(0);prep2();prep3();worldUnload(1);send({s:").join("if(!globalThis.wzmRoomStopped){prep1(0);prep2();prep3();worldUnload(1);}send({s:").split("hostStart();send({s:'hostStartReturned'});").join("hostStart();send({s:'hostStartReturned',worlds:at(0xbeb07f4).readS32()});");
      host = runStage(
        "host_spawn",
        src,
        { onMessage: sink("host"), globals: { WZM_GFX_ENV: { off: true } } }
      );
      hostClass = cls;
      log2("host loaded (class " + (cls + 1) + ")");
      globalThis.wzmHost = host;
    }
    // binding the save needs one game frame; no frames in background, wait for foreground
    async function bindProfile() {
      const fg = () => typeof globalThis.wzmForeground !== "function" || globalThis.wzmForeground();
      for (let tries = 0; ; ) {
        if (!fg()) {
          setPhase("PREPARING", "Switch back to the game to finish setup\u2026");
          log2("fake player: game in background, waiting");
          while (!fg()) await new Promise((r) => setTimeout(r, 1e3));
          setPhase("PREPARING", "Preparing offline profile\u2026");
        }
        try {
          return await oneShot("fake_player", FAKE_PLAYER_JS, (p) => p && typeof p === "object" && "bound" in p, 1e4);
        } catch (e) {
          const back = !fg();
          if (!back && ++tries >= 3) throw e;
          log2("fake player: no frame in 10 s, " + (back ? "game in background" : "retry " + tries));
        }
      }
    }
    async function prepareMenu(defaults) {
      if (phase !== "IDLE" && !(phase === "FAILED" && !profileReady)) return;
      setPhase("PREPARING", "Preparing offline profile\u2026");
      try {
        if (!profileReady) {
          const fp = await bindProfile();
          log2("fake player data: " + JSON.stringify(fp));
          await lua("fake_player_data", FAKE_PLAYER_LUA, 1e4);
          if (TEST_FLOW && !globalThis.__wzmMenuTrace) {
            globalThis.__wzmMenuTrace = 1;
            lua("menu_trace", LUA_TRACE_MENU, 1e4, true).then((o) => log2("menu trace: " + String(o.result ?? o.exception ?? "?").slice(0, 300))).catch((e) => log2("menu trace: " + e));
          }
          profileReady = true;
        }
        await restoreLoadouts();
        let pending = null;
        try {
          pending = JSON.parse(storage2 && storage2.read("wzm_pending_match.json") || "null");
        } catch (_) {
        }
        if (pending) storage2.write("wzm_pending_match.json", "{}");
        // The user starts every match by hand now; never join one on launch.
        if (false) {
          setPhase("MENU", "Game restarted. Starting your match now \u2014 do not tap anything\u2026");
          setTimeout(() => play({ ...pending.req, fromRestart: true }).then(status), 1500);
          startKeeper();
          return;
        }
        ensureHost(defaults);
        if (storage2 && storage2.read("wzm_test_no_auto_unlock")) {
          setPhase("MENU", "Ready (auto-unlock off for this test).");
        } else {
          setPhase("MENU", "Ready. Unlocking everything\u2026");
          await unlockAll({ open: false, catalog: false });
          await installGearWatch();
        }
        startKeeper();
      } catch (e) {
        if (!profileReady) {
          log2("profile setup failed: " + (e && e.message || e));
          setPhase("FAILED", "Profile setup failed. Tap Start to try again.");
        } else setPhase("FAILED", "Offline setup failed: " + (e && e.message || e));
      }
    }
    let probed = false;
    function menuProbes() {
      if (probed) return;
      probed = true;
      setTimeout(async () => {
        try {
          const out = await lua("lang_probe", LUA_LANG_PROBE, 1e4, true);
          const now = String(out.result ?? out.exception ?? "?").slice(0, 160);
          let prev = null;
          try {
            prev = JSON.parse(storage2 && storage2.read("wzm_lang.json") || "null");
          } catch (_) {
          }
          const cur = (/^lang=(\d+)/.exec(now) || [])[1] || null;
          const keep = prev && prev.keep || (cur && cur !== "0" ? cur : null);
          if (prev && prev.v && prev.v !== now) log2("language: changed since last launch: " + prev.v + " -> " + now);
          else log2("language: " + now + (prev ? " (same as last launch)" : ""));
          if (keep && cur === "0") {
            const fix = await lua("lang_fix", "local function body(...)\n" + LUA_LANG_FIX + "\nend\nreturn body(" + keep + ")", 1e4, true);
            log2("language: put back to " + keep + " via " + String(fix.result ?? fix.exception ?? "?").slice(0, 80));
          }
          if (storage2) storage2.write("wzm_lang.json", JSON.stringify({ v: now, keep: cur && cur !== "0" ? cur : keep, at: Date.now() }));
        } catch (e) {
          log2("language: " + e);
        }
      }, 5e3);
      if (TEST_FLOW) setTimeout(fxMenuProbe, 25e3);
    }
    async function fxMenuProbe() {
      if (phase !== "MENU") return;
      try {
        const r = await lua("fx_menu", LUA_FX_MENU, 1e4, true);
        log2("fx menu: " + String(r.result ?? r.exception ?? "?").slice(0, 3000));
      } catch (e) {
        log2("fx menu: " + e);
      }
    }
    async function unlockAll({ open = false, catalog = true } = {}) {
      if (busy) return "Busy: " + busy;
      if (phase !== "MENU") return "Unlocks work in the main menu only";
      busy = "unlock";
      try {
        status("Unlocking guns, operators, skins and camos\u2026");
        if (previewGuard === null) {
          previewGuard = runStage("frontend_preview_guard", PREVIEW_GUARD, { onMessage: sink("preview_guard") });
        }
        if (frontendStarted) catalog = false;
        if (catalog && !catalogRegistered && unlocked) {
          catalogCountBefore = weaponRegistry().count;
          const cat = await oneShot("weapon_catalog", WEAPON_CATALOG, (p) => p && p.kind === "done", 45e3);
          log2("weapon catalog: " + JSON.stringify(cat).slice(0, 200));
          catalogRegistered = true;
        }
        if (!unlocked) {
          if (catalog && catalogCountBefore === null) catalogCountBefore = weaponRegistry().count;
          const skip = storage2 && storage2.read("wzm_test_skip") || "";
          if (catalog && !catalogRegistered && !skip.includes("catalog")) {
            const cat = await oneShot(
              "weapon_catalog",
              WEAPON_CATALOG,
              (p) => p && p.kind === "done",
              45e3
            );
            log2("weapon catalog: " + JSON.stringify(cat).slice(0, 200));
            catalogRegistered = true;
          } else log2("TEST: weapon catalog skipped");
          if (!profileReady) {
            const fp = await oneShot(
              "fake_player",
              FAKE_PLAYER_JS,
              (p) => p && typeof p === "object" && "bound" in p,
              1e4
            );
            log2("fake player data: " + JSON.stringify(fp));
            await lua("fake_player_data", FAKE_PLAYER_LUA, 1e4);
          if (TEST_FLOW && !globalThis.__wzmMenuTrace) {
            globalThis.__wzmMenuTrace = 1;
            lua("menu_trace", LUA_TRACE_MENU, 1e4, true).then((o) => log2("menu trace: " + String(o.result ?? o.exception ?? "?").slice(0, 300))).catch((e) => log2("menu trace: " + e));
          }
            profileReady = true;
          }
          const hub = await oneShot(
            "hub_restore",
            HUB_RESTORE,
            (p) => p && p.kind === "lua_result",
            15e3,
            (st) => st.exports.run("go")
          );
          log2("hub: " + JSON.stringify(hub.out || hub).slice(0, 200));
          await lua("offline_unlocks", LUA_OFFLINE_UNLOCKS, 1e4);
        }
        await lua("client_fence", LUA_CLIENT_FENCE, LUA_TIMEOUTS.fence);
        if (!seeded) {
          seeded = true;
          // preset loadouts are written only when there's no save
          if (!hasSavedLoadouts()) {
            await lua("seed_loadouts", LUA_SEED_LOADOUTS, LUA_TIMEOUTS.seed);
            starterWritten = true;
            loadoutsRestored = false;
          } else log2("starter loadouts skipped: saved loadouts found");
        }
        await restoreLoadouts();
        if (loadoutsRestoreOk === false && !starterWritten) {
          log2("saved loadouts unusable, writing starter loadouts");
          await lua("seed_loadouts", LUA_SEED_LOADOUTS, LUA_TIMEOUTS.seed);
          starterWritten = true;
        }
        const ext = await lua("unlocks_ext", LUA_UNLOCKS_EXT, LUA_TIMEOUTS.ext);
        await lua("unlocks_level", LUA_UNLOCKS_LEVEL, LUA_TIMEOUTS.level);
        try {
          await lua("unlocks_camo", "rawset(_G,'WZM_LOOT_ALL',true)\n" + LUA_UNLOCKS_CAMO, LUA_TIMEOUTS.level);
        } catch (e) {
          log2("unlocks camo: " + e);
        }
        await pushBadItems();
        menuProbes();
        if (open) {
          const og = await lua("open_gear_up", LUA_OPEN_GEAR_UP, LUA_TIMEOUTS.open, true);
          log2("gear open: " + (String(og.result ?? og.exception ?? "?").split("\n").find((l) => l.startsWith("RequestAddMenu")) || "no result").slice(0, 300));
          gearOpened = true;
        }
        unlocked = true;
        const msg = "Everything unlocked. " + (open ? "Gear Up opened." : (catalogRegistered || matchCount > 0) && !chainOn() ? "Ready. Close the game and reopen it before the next match." : "Ready. PLAY starts instantly.");
        status(msg);
        log2("unlocks_ext: " + String(ext.result || "").slice(0, 200));
        return msg;
      } catch (e) {
        const msg = "Unlock failed: " + (e && e.message || e);
        status(msg);
        return msg;
      } finally {
        busy = null;
      }
    }
    let feHooks = [];
    let svHold = null;
    function holdRoomServer() {
      if (svHold !== null) return;
      try {
        const B = Process.getModuleByName("libgame.so").base;
        const frame = B.add(63901920);
        svHold = { on: true, skipped: 0 };
        const orig = new NativeFunction(frame, "pointer", ["pointer", "pointer", "pointer", "pointer"]);
        const cb = new NativeCallback((a, b, c, d) => {
          if (svHold.on) {
            svHold.skipped++;
            return ptr(0);
          }
          return orig(a, b, c, d);
        }, "pointer", ["pointer", "pointer", "pointer", "pointer"]);
        svHold.cb = cb;
        Interceptor.replace(frame, cb);
        svHold.hs = Interceptor.attach(B.add(23206576), { onLeave() {
          if (!svHold.on) return;
          svHold.on = false;
          log2("room server hold released after " + svHold.skipped + " skipped frames");
          setTimeout(() => {
            try {
              Interceptor.revert(frame);
              svHold.hs.detach();
            } catch (e) {
              log2("hold revert: " + e);
            }
          }, 2e3);
        } });
        log2("room server held for the match switch");
      } catch (e) {
        log2("room hold: " + e);
        svHold = null;
      }
    }
    function startFrontendRoom() {
      if (feHooks.length || host === null || storage2 && storage2.read("wzm_no_frontend_room")) return;
      try {
        const B = Process.getModuleByName("libgame.so").base;
        const r1 = B.add(61530784), r2 = B.add(61530800);
        feHooks.push(Interceptor.attach(B.add(57336476), {
          onEnter() {
            this.fe = this.returnAddress.equals(r1) || this.returnAddress.equals(r2);
          },
          onLeave(r) {
            if (this.fe && !frontendStarted && (r.toInt32() & 1) === 0) r.replace(ptr(1));
          }
        }));
        feHooks.push(Interceptor.attach(B.add(63740172), { onEnter() {
          if (frontendStarted || host === null) return;
          frontendStarted = true;
          try {
            host.global.wzmFrontend = true;
            host.global.wzmSetFlow(true);
          } catch (e) {
            log2("frontend flow: " + e);
          }
          gw.quietUntil = Date.now() + 3e4;
          gw.armed = false;
          gw.last = null;
          gw.idle = 0;
          globalThis.wzmRoomAt = Date.now();
          log2("menu 3D room starting");
        } }));
        log2("menu 3D room armed");
      } catch (e) {
        log2("frontend room: " + e);
      }
    }
    const gw = { last: null, idle: 0, armed: false, noisy: 0, disabled: false, timer: null, quietUntil: 0 };
    async function installGearWatch() {
      if (catalogRegistered || gw.disabled) return;
      try {
        const r = await lua("gear_watch", LUA_GEAR_WATCH, 1e4);
        gw.last = null;
        gw.idle = 0;
        gw.armed = false;
        gw.noisy = 0;
        if (gw.timer === null) gw.timer = setInterval(gearPoll, 700);
        if (!String(r.result || "").startsWith("gear watch")) gw.disabled = true;
      } catch (e) {
        log2("gear watch: " + e);
      }
    }
    async function gearPoll() {
      if (phase !== "MENU" || busy || catalogRegistered || gw.disabled) return;
      if (Date.now() < gw.quietUntil) {
        gw.last = null;
        gw.idle = 0;
        gw.armed = false;
        return;
      }
      busy = "gearwatch";
      try {
        const n = parseInt((await lua("gear_poll", LUA_GEAR_POLL, 5e3, true)).result, 10);
        if (!Number.isFinite(n) || n < 0) {
          busy = null;
          gw.quietUntil = Date.now() + 25e3;
          await installGearWatch();
          return;
        }
        if (gw.last === null) {
          gw.last = n;
          return;
        }
        const d = n - gw.last;
        gw.last = n;
        if (d === 0) {
          if (++gw.idle >= 3) gw.armed = true;
          return;
        }
        if (!gw.armed) {
          if (++gw.noisy >= 6) {
            gw.disabled = true;
            log2("WEAPON_DEF is polled continuously; registering the weapon catalog now");
            busy = null;
            await unlockAll({ open: false, catalog: true });
          }
          return;
        }
        gw.armed = false;
        gw.idle = 0;
        if (gearOpened && unlocked) {
          // weapon/skin swaps read WEAPON_DEF too: mark dirty, save once after 6 s idle
          busy = null;
          loDirty = true;
          if (saveTimer !== null) clearTimeout(saveTimer);
          saveTimer = setTimeout(async () => {
            saveTimer = null;
            if (busy || phase !== "MENU") return;
            busy = "save";
            try {
              await saveLoadouts();
            } catch (e) {
              log2("save after edit: " + e);
            } finally {
              if (busy === "save") busy = null;
            }
          }, 6e3);
          return;
        }
        log2("GEAR UP tap detected (WEAPON_DEF asked " + d + "x)");
        busy = null;
        if (gearAfterRoom) {
          log2("3D room still loading, Gear Up opens when it is ready");
          return;
        }
        if (chainOn() && hostUsedForMatch && host !== null && !(storage2 && storage2.read("wzm_no_frontend_room"))) {
          log2("chain: fresh host for the 3D room after a match");
          try {
            host.unload({ keepScope: true });
          } catch (e) {
            log2("chain unload: " + e);
          }
          retired.push(host);
          host = null;
          if (snapTimer !== null) {
            clearInterval(snapTimer);
            snapTimer = null;
          }
          ensureHost(req);
          hostUsedForMatch = false;
          frontendStarted = false;
          playButtonFixed = false;
        }
        if (!frontendStarted && !hostUsedForMatch && host !== null && !(storage2 && storage2.read("wzm_no_frontend_room"))) {
          status("Loading 3D Gear Up (about 20 seconds; Gear Up opens by itself)\u2026");
          gearAfterRoom = true;
          startFrontendRoom();
          watchRoomFast();
          setTimeout(async () => {
            if (!gearAfterRoom) return;
            gearAfterRoom = false;
            log2("3D room did not finish; opening Gear Up without it");
            try {
              await unlockAll({ open: true, catalog: true });
            } catch (e) {
              log2("gear fallback: " + e);
            }
          }, 15e4);
          return;
        }
        status("Opening Gear Up\u2026");
        await unlockAll({ open: true, catalog: true });
      } catch (e) {
        log2("gear poll: " + e);
      } finally {
        if (busy === "gearwatch") busy = null;
      }
    }
    function startKeeper() {
      if (keeperTimer !== null) return;
      keeperTimer = setInterval(() => keeperRun(false), 1e4);
    }
    // poll every second while the 3D gear room loads
    let roomFast = null, resetting = false;
    function watchRoomFast() {
      if (roomFast !== null) return;
      const t0 = Date.now();
      roomFast = setInterval(() => {
        if (!gearAfterRoom || Date.now() - t0 > 15e4) {
          clearInterval(roomFast);
          roomFast = null;
          return;
        }
        keeperRun(true);
      }, 1e3);
    }
    // continue once the main menu is rebuilt (lobby start button shows), max 5 s
    async function waitPlayButton() {
      const t0 = Date.now();
      while (Date.now() - t0 < 5e3) {
        try {
          const pb = await lua("skip_play_button", LUA_SKIP_ONLINE_FENCES, 5e3, true);
          if (String(pb.result || "").includes("play button ready")) {
            playButtonFixed = true;
            log2("play button fixed after " + (Date.now() - t0) + " ms");
            return;
          }
        } catch (_) {
        }
        await new Promise((r2) => setTimeout(r2, 150));
      }
    }
    // opening Gear Up while the rebuilt lobby is still running its online check gets covered by the check spinner
    async function waitFrontendSettled() {
      const t0 = Date.now();
      let last = "";
      while (Date.now() - t0 < 8e3) {
        try {
          const r = await lua("fences_settled", LUA_FENCES_SETTLED, 5e3, true);
          last = String(r.result ?? r.exception ?? "?");
          if (last.startsWith("settled")) {
            log2("frontend ready after " + (Date.now() - t0) + " ms (" + last + ")");
            return true;
          }
        } catch (e) {
          last = String(e);
        }
        await new Promise((r2) => setTimeout(r2, 150));
      }
      log2("frontend not settled after 8 s: " + last.slice(0, 300));
      return false;
    }
    async function keeperRun(fast) {
        if (phase !== "MENU" || busy || resetting) return;
        busy = "keeper";
        try {
          const r = await lua("check_unlock_state", LUA_CHECK_UNLOCK, 1e4);
          if (String(r.result || "").includes("unlock=false")) {
            resetting = true;
            log2("UI was reset: restoring main menu and unlocks");
            let reverted = false;
            try {
              reverted = await quarantineOnReset();
            } catch (e) {
              log2("look check: " + e);
            }
            try {
              if (!reverted) await saveLoadouts();
            } catch (e) {
              log2("save before reset restore: " + e);
            }
            loadoutsRestored = false;
            gearOpened = false;
            gw.quietUntil = Date.now() + 15e3;
            gw.armed = false;
            gw.last = null;
            gw.idle = 0;
            await lua("skip_online_fences", LUA_SKIP_REARM_HEAD + LUA_SKIP_ONLINE_FENCES, 1e4);
            playButtonFixed = false;
            busy = null;
            await waitPlayButton();
            if (gearAfterRoom) await waitFrontendSettled();
            unlocked = false;
            const openNow = playButtonFixed && gearAfterRoom;
            if (openNow) gearAfterRoom = false;
            await unlockAll({ open: openNow, catalog: openNow || catalogRegistered || matchCount > 0 });
            await installGearWatch();
          }
          if (frontendStarted && !playButtonFixed) {
            const pb = await lua("skip_play_button", LUA_SKIP_ONLINE_FENCES, 1e4, true);
            if (String(pb.result || "").includes("play button ready")) {
              playButtonFixed = true;
              log2("play button fixed");
              if (gearAfterRoom) {
                gearAfterRoom = false;
                busy = null;
                await unlockAll({ open: true, catalog: true });
              }
            }
          }
          if (fast) return;
          keeperTicks++;
          if (keeperTicks % 3 === 0 && (loDirty || gw.disabled)) await saveLoadouts();
          else if (keeperTicks % 3 === 0) await saveOperator();
        } catch (e) {
          log2("keeper: " + e);
        } finally {
          resetting = false;
          if (busy === "keeper") busy = null;
        }
    }
    function stopKeeper() {
      if (keeperTimer !== null) {
        clearInterval(keeperTimer);
        keeperTimer = null;
      }
    }
    // Verdansk needs the pack files marked "installed" before the match; plain hosts skip it, so it runs separately
    var packStage = null;
    async function waitPackMarked() {
      if (!globalThis.wzmPackMark && packStage === null) {
        const end = "tick();setInterval(tick,2000);\n}";
        const a = HOST_VERDANSK.indexOf("globalThis.WZM_PACK_FILES="), b = HOST_VERDANSK.indexOf(end, a);
        if (a < 0 || b < 0) {
          log2("pack mark: source not found");
          return true;
        }
        packStage = runStage("pack_mark", HOST_VERDANSK.slice(a, b + end.length), { onMessage: sink("host") });
        log2("pack mark: started for this host");
      }
      const t0 = Date.now();
      let last = -1, same = 0;
      while (Date.now() - t0 < 3e4) {
        const m = globalThis.wzmPackMark;
        if (m && m.at) {
          if (m.matched === 0) {
            log2("pack mark: no Verdansk files in the registry");
            return false;
          }
          same = m.matched === last ? same + 1 : 0;
          last = m.matched;
          if (Date.now() - m.at >= 2e3 || same >= 2) {
            log2("pack mark ready: " + m.matched + " files in " + ((Date.now() - t0) / 1e3).toFixed(1) + " s");
            return true;
          }
        }
        const sec = Math.round((Date.now() - t0) / 1e3);
        if (sec >= 1) status("Preparing Verdansk files\u2026 " + sec + " s");
        await new Promise((r) => setTimeout(r, 1e3));
      }
      log2("pack mark not ready after 30 s: " + JSON.stringify(globalThis.wzmPackMark || null));
      return false;
    }
    const VERDANSK_INCOMPLETE = "Verdansk files are incomplete. Import or download the data pack again.";
    async function play(o) {
      if (phase === "PREPARING") return "Still preparing the menu, try again in a moment";
      if (phase !== "MENU") return "A match is already running (" + phase + ")";
      for (let i = 0; i < 40 && busy; i++) await new Promise((r) => setTimeout(r, 250));
      if (busy) return "Busy: " + busy;
      if (o.gametype === KC_MODE) {
        if (KC_BLOCK && o.map !== KC_MAP) {
          log2("kc: blocked " + o.map + ", using " + KC_FALLBACK.label);
          o = { ...o, gametype: KC_FALLBACK.native, modeLabel: KC_FALLBACK.label };
        } else log2("kc: start " + o.map);
      }
      if (o.map === "mp_mgl_wz2_sierra") {
        busy = "pack";
        let packOk = false;
        try {
          packOk = await waitPackMarked();
        } finally {
          busy = null;
        }
        if (!packOk) {
          status(VERDANSK_INCOMPLETE);
          return VERDANSK_INCOMPLETE;
        }
      }
      const wantClass = Number.isInteger(o.classIndex) ? o.classIndex : 0;
      log2("play: catalogRegistered=" + catalogRegistered + " host=" + (host !== null) + " class " + wantClass + "/" + hostClass + " matches=" + matchCount + " chain=" + chainOn() + " room=" + frontendStarted + " used=" + hostUsedForMatch);
      if ((catalogRegistered || matchCount > 0 || frontendStarted && !ROOM_INPLACE) && relaunch && (!chainOn() || roomBlocksChain())) {
        busy = "play";
        stopKeeper();
        status("Saving loadouts before exit\u2026");
        try {
          await lua("random_restore", RANDOM_RESTORE_LUA, 1e4);
        } catch (_) {
        }
        try {
          await saveLoadouts();
        } catch (e) {
          log2("save before restart: " + e);
        }
        setPhase("RESTARTING", "Loadouts saved. Restarting the game\u2026");
        setTimeout(exitGame, 1500);
        return "Loadouts saved. Restarting the game\u2026";
      }
      busy = "play";
      req = o;
      stopKeeper();
      try {
        setPhase("HOSTING", "Saving loadouts\u2026");
        try {
          await lua("random_restore", RANDOM_RESTORE_LUA, 1e4);
        } catch (_) {
        }
        if (!o.fromRestart) {
          try {
            await saveLoadouts();
          } catch (e) {
            log2("save before match: " + e);
          }
        }
        const fromRoom = frontendStarted && !hostUsedForMatch;
        if (!fromRoom) {
          await lua("client_fence_restore", LUA_CLIENT_FENCE_RESTORE, 1e4);
          if (storage2 && storage2.read("wzm_unlocks_off_before_match")) await lua("unlocks_off", LUA_UNLOCKS_OFF, 1e4);
          else {
            try {
              await lua("offline_unlocks", LUA_OFFLINE_UNLOCKS, 1e4);
              await lua("unlocks_ext", LUA_UNLOCKS_EXT, LUA_TIMEOUTS.ext);
              await lua("unlocks_level", LUA_UNLOCKS_LEVEL, LUA_TIMEOUTS.level);
              await lua("unlocks_camo", "rawset(_G,'WZM_LOOT_ALL',true)\n" + LUA_UNLOCKS_CAMO, LUA_TIMEOUTS.level);
            } catch (e) {
              log2("keep unlocks for match: " + e);
            }
          }
        }
        restoreWeaponRegistry();
        try {
          armFatalWitness();
        } catch (e) {
          log2("fatal witness: " + e + " (libgame " + Process.getModuleByName("libgame.so").base + ")");
        }
        if (!fromRoom) {
          try {
            await restoreLoadouts();
          } catch (e) {
            log2("restore before match: " + e);
          }
        }
        if (o.randomLoadout) {
          try {
            await lua("random_loadout", randomLoadoutLua(Number.isInteger(o.classIndex) ? o.classIndex : 0, Number.isInteger(o.seed) ? o.seed : Date.now() % 2147483647), 1e4);
          } catch (e) {
            log2("random loadout: " + e);
          }
        }
        if (menuWatch !== null) {
          menuWatch.unload();
          menuWatch = null;
        }
        if (luaWatch !== null) {
          luaWatch.unload();
          luaWatch = null;
        }
        for (const st of [party, creator, guard]) if (st !== null) retired.push(st);
        party = creator = guard = null;
        inWorld = false;
        wasInWorld = false;
        aiRetries = 0;
        aiMade = 0;
        lastSnap = null;
        const cls = Number.isInteger(o.classIndex) && o.classIndex >= 0 && o.classIndex < 10 ? o.classIndex : 0;
        if (host !== null && hostUsedForMatch) {
          log2("fresh host for match " + (matchCount + 1));
          // The last match's party, bot and guard stages still hold hooks on the
          // client channel and the spawn path; drop them before the next match.
          let dropped = 0;
          for (const st of retired.splice(0)) {
            if (st === host) continue;
            try {
              st.unload({ keepScope: true });
              dropped++;
            } catch (e) {
              log2("chain: stage unload: " + e);
            }
          }
          log2("chain: unloaded " + dropped + " stages from the last match");
          const sites = [0x337c1c0, 0x3a564bc, 0x3a5666c, 0x3cd7b58, 0x1384ee4, 0x138456c, 0x13d1c28, 0x33790e8, 0x3364384, 0x33837bc, 0x1621ab0];
          const dump = (tag) => {
            try {
              const b0 = Process.getModuleByName("libgame.so").base;
              log2("chain bytes " + tag + ": " + sites.map((x) => x.toString(16) + "=" + Array.from(new Uint8Array(b0.add(x).readByteArray(8))).map((v) => (v < 16 ? "0" : "") + v.toString(16)).join("")).join(" "));
            } catch (e) {
              log2("chain bytes: " + e);
            }
          };
          dump("before");
          try {
            const gb = Process.getModuleByName("libgame.so"), lo = gb.base, hi = gb.base.add(gb.size);
            const fmt = (p) => { try { return p.compare(lo) >= 0 && p.compare(hi) < 0 ? "g+" + p.sub(lo).toString(16) : DebugSymbol.fromAddress(p).toString().slice(0, 40); } catch (e) { return p.toString(); } };
            const rd = (p) => { try { return File.readAllText(p).trim(); } catch (e) { return "x"; } };
            const sample = (k) => {
              const tid = globalThis.wzmMainTid;
              if (k > 30 || !tid) return;
              try {
                const T = "/proc/self/task/" + tid + "/";
                const stt = rd(T + "stat"), sys = rd(T + "syscall");
                const st = stt === "x" ? "gone" : stt.split(") ")[1].slice(0, 1);
                let fr = [], pcs = "";
                const parts = sys.split(" ");
                if (parts.length >= 9) {
                  const sp = ptr(parts[parts.length - 2]), pc = ptr(parts[parts.length - 1]);
                  pcs = "nr=" + parts[0] + " pc=" + fmt(pc);
                  for (let i = 0; i < 0x1400 && fr.length < 20; i++) {
                    let v; try { v = sp.add(i * 8).readPointer().and(ptr("0xffffffffffff")); } catch (e) { break; }
                    if (v.compare(lo) > 0 && v.compare(hi) < 0) { const o = v.sub(lo).toString(16); if (fr.indexOf(o) < 0) fr.push(o); }
                  }
                } else pcs = "sys=" + sys.slice(0, 20);
                log2("stall stack " + k + " tid=" + tid + " st=" + st + " wchan=" + rd(T + "wchan") + " " + pcs + " | g+" + fr.join(" "));
                if (st === "gone") return;
              } catch (e) { log2("stall stack: " + e); }
              setTimeout(() => sample(k + 1), 1e3);
            };
            if (!globalThis.wzmExitHooks) {
              globalThis.wzmExitHooks = true;
              for (const n of ["exit", "_exit", "abort", "raise", "kill", "tgkill"]) {
                const p = Module.findExportByName("libc.so", n);
                if (p) Interceptor.attach(p, { onEnter(args) { if (!globalThis.wzmChainLive) return; let bt = ""; try { bt = Thread.backtrace(this.context, Backtracer.FUZZY).slice(0, 10).map(fmt).join(" "); } catch (e) {} log2("exitcall " + n + "(" + args[0] + "," + args[1] + ") th=" + Process.getCurrentThreadId() + " " + bt); } });
              }
            }
            globalThis.wzmChainLive = true;
            if (!globalThis.wzmTidHook) {
              globalThis.wzmTidHook = Interceptor.attach(lo.add(0x138456c), { onEnter() { globalThis.wzmMainTid = Process.getCurrentThreadId(); if (globalThis.wzmChainLive && !globalThis.wzmSampled) { globalThis.wzmSampled = true; setTimeout(() => sample(0), 800); } } });
            }
            globalThis.wzmSampled = false;
          } catch (e) { log2("stall stack setup: " + e); }
          setTimeout(() => dump("after+5s"), 5e3);
          setTimeout(() => dump("after+40s"), 4e4);
          host.unload({ keepScope: true });
          dump("unloaded");
          retired.push(host);
          host = null;
          if (snapTimer !== null) {
            clearInterval(snapTimer);
            snapTimer = null;
          }
        }
        if (host !== null && frontendStarted) {
          try {
            host.global.wzmFrontend = false;
            host.global.wzmFromRoom = true;
          } catch (e) {
            log2("frontend flag: " + e);
          }
        }
        try {
          beforeMatch(o);
        } catch (e) {
          log2("beforeMatch: " + e);
        }
        if (host === null) ensureHost(o);
        try {
          host.global.luiSendReset(isBr(o) ? 0 : cls);
        } catch (e) {
          log2("lui reset: " + e);
        }
        matchCount++;
        hostUsedForMatch = true;
        armChainWatch(fromRoom);
        const r = host.exports.go(o.map, o.gametype, o.enemies);
        log2("go(" + o.map + "," + o.gametype + "," + o.enemies + ") class " + (cls + 1) + " -> " + r);
        status("Loading " + o.mapLabel + " (" + o.modeLabel + ")\u2026");
        snapTimer = setInterval(pollSnap, 500);
        return "Starting " + o.mapLabel + "\u2026";
      } catch (e) {
        setPhase("FAILED", "Start failed: " + (e && e.message || e));
        return "Start failed";
      } finally {
        busy = null;
      }
    }
    function armChainWatch(fromRoom) {
      if (chainWatch !== null) clearTimeout(chainWatch);
      chainWatch = null;
      const chained = matchCount > 1 || fromRoom;
      if (!chained) return;
      log2("chain: match " + matchCount + (fromRoom ? " from 3D room" : " after a match") + ", in-process");
      if (storage2) storage2.write("wzm_chain_pending3", "1");
      chainWatch = setTimeout(async () => {
        chainWatch = null;
        if (inWorld || phase !== "HOSTING") return;
        if (storage2) storage2.write("wzm_chain_pending3", "0");
        const f = parseInt(storage2 && storage2.read("wzm_chain_fail3") || "0", 10) + 1;
        if (storage2) storage2.write("wzm_chain_fail3", String(f));
        log2("chain: match did not load in 150 s (fail " + f + "), saving and closing");
        try {
          if (typeof uploadLogs === "function") setTimeout(() => uploadLogs("chain", "", true, true), 500);
        } catch (_) {
        }
        try {
          await saveLoadouts();
        } catch (_) {
        }
        setPhase("RESTARTING", "Match did not load. Restarting the game\u2026");
        setTimeout(exitGame, 4e3);
      }, 15e4);
    }
    function pollSnap() {
      if (host === null) return;
      try {
        const snap = host.exports.snap();
        if (Number.isInteger(snap.clc0)) {
          if (snap.clc0 >= 7) wasInWorld = true;
          else if (wasInWorld && snap.clc0 < 5 && ["HOSTING", "PARTY", "AI", "PLAYING"].includes(phase)) {
            wasInWorld = false;
            setImmediate(onMatchLeft);
          }
        }
        const key = JSON.stringify(snap);
        if (key !== lastSnap) {
          lastSnap = key;
          sink("host")({ s: "state", ...snap });
        }
      } catch (e) {
        log2("snap: " + e);
      }
    }
    async function onMatchLeft() {
      log2("match left (client state dropped below 5)");
      if (req && req.gametype === KC_MODE) log2("kc: match left " + req.map + (req.kcWorldAt ? " after " + Math.round((Date.now() - req.kcWorldAt) / 1e3) + " s in world" : " before spawn"));
      if (snapTimer !== null) {
        clearInterval(snapTimer);
        snapTimer = null;
      }
      for (const st of [party, creator, guard]) if (st !== null) retired.push(st);
      party = creator = guard = null;
      setPhase("RETURNING", "Returning to the main menu\u2026");
      lua("random_restore", RANDOM_RESTORE_LUA, 1e4).catch(() => {
      });
      if (luaWatch !== null) {
        try {
          luaWatch.unload();
        } catch (_) {
        }
        luaWatch = null;
      }
      try {
        menuWatch = runStage("menu_return_watch", WATCH_JS, { onMessage: sink("menu_watch") });
        menuWatch.exports.start(LUA_SKIP_ONLINE_FENCES);
      } catch (e) {
        log2("menu watch: " + e);
      }
      await new Promise((r) => setTimeout(r, 12e3));
      setPhase("MENU", "Back in the main menu. Restoring unlocks\u2026");
      unlocked = false;
      if (chainOn() && !catalogRegistered) {
        // Leave the catalog unregistered so the Gear Up tap can rebuild the 3D room.
        gearOpened = false;
        await unlockAll({ open: false, catalog: false });
        gw.disabled = false;
        gw.quietUntil = Date.now() + 8e3;
        await installGearWatch();
      } else await unlockAll({ open: false, catalog: true });
      startKeeper();
    }
    // BR as in 9044-9065: class_select 0, add 2 bots after load, then the game runs the intro and the plane drop
    function isBr(o) {
      return !!o && o.gametype === "0x5a3ad5c06d772821";
    }
    function startParty() {
      setPhase("PARTY", "You spawned. Adding bots\u2026");
      party = runStage(
        "party_bot_inject",
        (isBr(req) ? PARTY_ENV.replace("calls:0,", "calls:2,") : PARTY_ENV) + PARTY_INJECT + "\nglobalThis.wzmBotArm();",
        { onMessage: sink("party") }
      );
    }
    function startBothSides() {
      if (req.enemies + req.friends === 0) {
        setPhase("PLAYING", "Match running with no AI.");
        matchExtras();
        return;
      }
      const want = req.enemies + req.friends - aiMade;
      if (want <= 0) {
        setImmediate(startGuard);
        return;
      }
      setPhase("AI", "Creating " + want + " AI soldiers\u2026");
      const prefix = "globalThis.WZM_BOTH_SIDES_AI=" + JSON.stringify({ count: want }) + ";\n";
      creator = runStage(
        "native_ai_both_sides",
        prefix + BOTH_SIDES_AI + "\nglobalThis.wzmBotArm();\n",
        { onMessage: sink("both_sides") }
      );
      setTimeout(() => {
        if (phase === "AI") {
          if (creator !== null) {
            retired.push(creator);
            creator = null;
          }
          setPhase("PLAYING", "Bots did not report back in time; the match keeps running.");
        }
      }, BIG_MAPS[req.map] ? 24e4 : 15e4);
    }
    function startGuard() {
      if (creator !== null) {
        creator.unload();
        creator = null;
      }
      guard = runStage(
        "native_ai_veteran_guard",
        (globalThis.__wzmWantDiff = req.difficulty, "globalThis.WZM_BOT_DIFF=" + req.difficulty + ";\n" + VETERAN_GUARD) + "\nglobalThis.wzmBotArm();\n",
        { onMessage: sink("guard") }
      );
      setPhase("PLAYING", "Match running: " + req.enemies + " enemy, " + req.friends + " friendly, " + DIFFICULTIES[req.difficulty] + " AI.");
      matchExtras();
    }
    function matchExtras() {
      if (luaWatch === null) {
        try {
          const luaSink = sink("lua_watch");
          luaWatch = runStage("lua_error_watch", LUA_ERR_JS, { onMessage: (p) => { if (p && p.k === "lua_error") globalThis.__wzmLuaErrAt = Date.now(); luaSink(p); } });
        } catch (e) {
          log2("lua watch: " + e);
        }
      }
      if (TEST_FLOW) setTimeout(() => {
        if (phase === "PLAYING") lua("loot_groups", LUA_LOOT_GROUPS, 15e3, true).then((o) => { const s = String(o.result ?? o.exception ?? "?"); for (let i = 0; i < s.length; i += 900) log2("loot groups " + (i / 900 + 1) + ": " + s.slice(i, i + 900)); }).catch((e) => log2("loot groups: " + e));
      }, 3e4);
    }
    // One-time probe for the next fix (instant class change): find where the match
    // scripts sit in memory and log their header bytes. Runs once per process.
    let gscProbed = false;
    async function probeGsc() {
      if (gscProbed || phase !== "PLAYING") return;
      gscProbed = true;
      const hits = [], keys = [];

      const hex = (p, n) => {
        try {
          return Array.from(new Uint8Array(p.readByteArray(n))).map((b) => (b < 16 ? "0" : "") + b.toString(16)).join("");
        } catch (_) {
          return "?";
        }
      };
      const t0 = Date.now();
      let scanned = 0;
      for (const r of Process.enumerateRanges("r--")) {
        if (r.size > 64 * 1048576 || r.file && r.file.path && !/\.(ff|fd|xpak)|ashmem|anon/i.test(r.file.path)) continue;
        if (Date.now() - t0 > 25e3) break;
        scanned += r.size;
        try {
          for (const m of Memory.scanSync(r.base, r.size, "47 53 43 0d 0a")) {
            if (hits.length < 40) hits.push(m.address.sub(1) + " " + hex(m.address.sub(1), 48));
          }
          for (const m of Memory.scanSync(r.base, r.size, "63 6c 61 73 73 5f 73 65 6c 65 63 74")) {
            if (keys.length < 20) keys.push("cs " + m.address + " " + hex(m.address.sub(32), 96));
          }
          for (const m of Memory.scanSync(r.base, r.size, "43 48 41 4e 47 45 5f 43 4c 41 53 53")) {
            if (keys.length < 20) keys.push(m.address + " " + JSON.stringify((m.address.sub(24).readUtf8String(80) || "").replace(/[^\x20-\x7e]/g, ".")));
          }
        } catch (_) {
        }
        await new Promise((r2) => setTimeout(r2, 5));
      }
      log2("gsc probe: " + (scanned / 1048576 | 0) + " MB in " + (Date.now() - t0) + " ms, " + hits.length + " script headers, " + keys.length + " class keys");
      for (const h of hits) log2("gsc hdr " + h);
      for (const k of keys) log2("gsc key " + k);
    }
    function handle(stage, p) {
      if (!p || typeof p !== "object") return;
      const s = p.s || p.k || p.kind;
      if (stage === "guard" && s === "botInjectFinal" && Array.isArray(p.rows)) {
        const joined = p.rows.filter((r) => r && r.flag === 2).length;
        const want = req.enemies + req.friends;
        log2("AI joined: " + joined + " of " + want);

        if (TEST_FLOW) setTimeout(() => {
          try {
            const lb = Process.getModuleByName("libgame.so").base;
            const d1 = lb.add(0x54bd7b8).readPointer().readPointer();
            const ui = {"115ee3899b7ab6a": 1, "134baaa9310a4bf3": 1, "1c836ee3a1f70150": 1, "1d2176756bb69fb6": 1, "1d5cd5d836ff45d6": 1, "204230735ed9ee5d": 1, "2075f103e4f9fa44": 1, "239eac0e565abca4": 1, "250e336e6fb99e84": 1, "254fa32be3a90c02": 1, "27069d5874424ee0": 1, "272c95c93da464bb": 1, "28c0ef39aee4dbaa": 1, "29d9eebd6a2296bd": 1, "2a7259bc4db62523": 1, "2bb0db5e2a5a5687": 1, "2fba87a13d2a72f2": 1, "31d1d342d5aed6a2": 1, "341c430becc95d2b": 1, "3743c5bbb37e3ab0": 1, "385370cea181bd2c": 1, "389b7258e4f016e": 1, "3d64f7c90039c06": 1, "4254ddc4c900401c": 1, "4489457facd70c28": 1, "44ad443b14e0ca5e": 1, "452c649fe0924b1d": 1, "473373603708095d": 1, "485ef1ed1d39d3a3": 1, "4d7862eaa83b3b27": 1, "4f6750c34be606ee": 1, "5349a2955e1f843a": 1, "57a488d47e833153": 1, "59f92600ca0508bc": 1, "5aff96e7fafff96": 1, "5fc78eff561ebe50": 1, "602387beede673af": 1, "6037589ac3376ef3": 1, "61bc58d849869a53": 1, "63d44b84727de7c": 1, "6e927c76175a9cb": 1, "6f19b697144fa743": 1, "72b7da075887f96f": 1, "73bbc2266066632b": 1, "7453401bbd201b1f": 1, "74ccc98ec379089e": 1, "75ee328744735d6a": 1, "775bb12ff422ca37": 1, "782f295793568cae": 1, "7c55e049121bb8b3": 1, "7cea9b3d9728e34e": 1, "7d35fe1f5538728a": 1, "7eb1c0cb98b5015a": 1, "80aab1a52fcee51b": 1, "82260d33b0adebc2": 1, "8259293955d98f9b": 1, "85b384c07850936b": 1, "874b6560063795d5": 1, "875b8ce07c1e8d64": 1, "8bc86617552f42f3": 1, "8edf3104b302225": 1, "91081b6614bdb73d": 1, "926582e93ba62cd2": 1, "948547839150936": 1, "962400405f9f3c0b": 1, "971e2dcbd1bcba9b": 1, "985098d8826e6a3": 1, "9e1fb41d989ff8d": 1, "a3ddb961100b5f47": 1, "a46a05fa2ac24a58": 1, "a81dbdedfb8b4ae4": 1, "ab36162dd5729fa0": 1, "ab58db0c185e9ab0": 1, "ad79979492447566": 1, "ad9372134046db72": 1, "af0a8f824a64d8b1": 1, "b09bd793796a4d2d": 1, "b1727c2035b46249": 1, "b271b3bc70f4fd07": 1, "b34680d13f92784e": 1, "b80a9da1e130e598": 1, "b89b84cbfd0b1b81": 1, "bbc976cb9aab0ec2": 1, "bd360034020a5d7a": 1, "c3944ce1d5686771": 1, "c46136d9db78c0b3": 1, "c7ee6eeb2252781a": 1, "ca277c79362ae2c0": 1, "ca2c1a2e9968df81": 1, "cb14e4a83383afad": 1, "cbeb542ba38011f": 1, "d46a88a0d792a1ef": 1, "d6414817ec2bae": 1, "d65bf2f3ca428a8d": 1, "d9768a9fa33cf369": 1, "dac88c27f50f8a69": 1, "dba7bbf79cb1c35c": 1, "dbe6e707455fad3d": 1, "dd5e9f6bbbbce18b": 1, "df159c8222703edd": 1, "e10547ab83301318": 1, "e2932e7ac03db901": 1, "e732a96cdf0e06a0": 1, "e93f02b1246f8e16": 1, "e98d8f7c25d7cb52": 1, "eadfe5730c8d28d7": 1, "ecf244782a735726": 1, "ef237da69bb64ef6": 1, "ef2935226e3158f4": 1, "f42557815fba0954": 1, "f561c5391834acfd": 1, "f885d6881b516865": 1, "fcbd693dcc8b847e": 1, "fff11040b7f7e335": 1};
            const ok = (p) => { try { const h = p.readU64(); return !h.equals(0) && p.add(8).readU64().equals(0) && p.add(0x15).readU8() < 16 && p.add(0x14).readU8() <= 1; } catch (_) { return false; } };
            const ints = { 5: 1, 7: 1, 10: 1, 15: 1, 20: 1, 30: 1, 50: 1, 75: 1, 100: 1, 150: 1, 200: 1, 600: 1, 7500: 1 };
            let a = 0, b = 0, c = 0;
            for (const dir of [-1, 1]) {
              let p = dir > 0 ? d1.add(0x58) : d1, miss = 0;
              while (miss < 400) {
                if (ok(p)) {
                  miss = 0;
                  const h = p.readU64().toString(16), t = p.add(0x15).readU8();
                  const cur = t === 1 ? p.add(0x28).readFloat() : p.add(0x28).readS32(), def = t === 1 ? p.add(0x48).readFloat() : p.add(0x48).readS32();
                  const lo = p.add(0x18).readS32(), hi = p.add(0x1c).readS32();
                  if (ui[h] && a < 120) { a++; log2("dvar ui " + h + " t" + t + " " + (t === 10 ? "s" : cur + " def " + def)); }
                  else if (t !== 10 && t !== 0 && ints[Math.round(cur)] && Math.abs(cur - Math.round(cur)) < 1e-3 && b < 150) { b++; log2("dvar num " + h + " t" + t + " " + cur + " def " + def + " lo " + lo + " hi " + hi); }
                  c++;
                } else miss++;
                p = p.add(dir * 0x58);
              }
            }
            log2("dvar dump " + c + " entries, ui " + a + ", num " + b);
          } catch (e) { log2("dvar dump err " + String(e).slice(0, 80)); }
        }, 25e3);

        if (TEST_FLOW) setTimeout(() => {
          try {
            const lb = Process.getModuleByName("libgame.so").base;
            const d1 = lb.add(0x54bd7b8).readPointer().readPointer();
            const want = {"468c48627220775c": "scr_war_timelimit", "9ec6fd934c2295a5": "scr_war_scorelimit", "a833a4d1ec8e5a1f": "scr_war_numlives", "c36ca769e3c7a4ff": "scr_war_roundlimit", "d04a75ed79ebc531": "scr_war_winlimit", "222abaee7b72ab54": "scr_war_halftime", "80b2e958cdc3f0aa": "scr_war_playerrespawndelay", "44e30496a7b0366e": "scr_war_waverespawndelay", "1e5d57bf7dda3411": "scr_tdm_timelimit", "6e9ba491f1875432": "scr_tdm_scorelimit", "f2f6e487803a8b08": "scr_tdm_numlives", "260c3d59a953ce10": "scr_tdm_roundlimit", "28f83f6e2cdca346": "scr_tdm_winlimit", "8b125ee4b71f6cc7": "scr_tdm_halftime", "42e58995a9fb5805": "scr_tdm_playerrespawndelay", "252bee1a86f03945": "scr_tdm_waverespawndelay", "caa5369dad23e502": "scr_dom_timelimit", "9018f9f6596495df": "scr_dom_scorelimit", "13ec1967f5e275e5": "scr_dom_numlives", "e83924eba8fede15": "scr_dom_roundlimit", "997cfd1b4b9ec4fb": "scr_dom_winlimit", "d2ecaaabc48612": "scr_dom_halftime", "5f88008c0a92b370": "scr_dom_playerrespawndelay", "2c6973aef3937450": "scr_dom_waverespawndelay", "1a7716bc2138cd0a": "scr_koth_timelimit", "42c388f2fc15dd27": "scr_koth_scorelimit", "302cee073a19e8dd": "scr_koth_numlives", "e97514c9ea7a1aed": "scr_koth_roundlimit", "b1034e0deecb7233": "scr_koth_winlimit", "6193511aab58c98a": "scr_koth_halftime", "37aa78da3eed7ab8": "scr_koth_playerrespawndelay", "315ac7613e311458": "scr_koth_waverespawndelay", "ad0cf5bd63975b28": "scr_hp_timelimit", "5ce53db8bb935271": "scr_hp_scorelimit", "b5999d144d778263": "scr_hp_numlives", "d640d8cd95b0186b": "scr_hp_roundlimit", "da472d91c63e691d": "scr_hp_winlimit", "fcf5d582af96840": "scr_hp_halftime", "649ae0451daecdce": "scr_hp_playerrespawndelay", "7e027bea57ab4f5a": "scr_hp_waverespawndelay", "549d7e3b11da0b4b": "scr_dm_timelimit", "4ef42e7fbc1c93f8": "scr_dm_scorelimit", "213ca3139d98a932": "scr_dm_numlives", "fcfe4805313ac9a": "scr_dm_roundlimit", "85e2a79506e84f0c": "scr_dm_winlimit", "d9397d96302cee9": "scr_dm_halftime", "e09ef075b9bc8dcf": "scr_dm_playerrespawndelay", "23406b38ae13290b": "scr_dm_waverespawndelay", "f98e8da4842b91c5": "scr_ffa_timelimit", "b916c5b7554ac96": "scr_ffa_scorelimit", "8d591c6b039f13b4": "scr_ffa_numlives", "cefd26ffcaed62b4": "scr_ffa_roundlimit", "9970a921fd13944a": "scr_ffa_winlimit", "65cdbf62a21766bb": "scr_ffa_halftime", "a4662ed74aa86ac1": "scr_ffa_playerrespawndelay", "6954be1f66633da9": "scr_ffa_waverespawndelay", "687e3ff59caeb006": "scr_conf_timelimit", "cdadc39c3974af43": "scr_conf_scorelimit", "ada192744d7afb51": "scr_conf_numlives", "135861a1e9234ed9": "scr_conf_roundlimit", "1cb950577207775f": "scr_conf_winlimit", "5797d032e71b9816": "scr_conf_halftime", "bdd29d1ddfc3896c": "scr_conf_playerrespawndelay", "ba49d275e4a37c4": "scr_conf_waverespawndelay", "626dd4a86dc842ef": "scr_sd_timelimit", "6825accf4718d8dc": "scr_sd_scorelimit", "fa68ab31e501002e": "scr_sd_numlives", "537cbdf0855072e": "scr_sd_roundlimit", "827a2ff9e07f070": "scr_sd_winlimit", "a7bfb952798f322d": "scr_sd_halftime", "c76badffcfcbfa2b": "scr_sd_playerrespawndelay", "d1da0d945eca125f": "scr_sd_waverespawndelay", "217833a74a194d75": "scr_sr_timelimit", "23fc940115b85146": "scr_sr_scorelimit", "5c7f598e73a02464": "scr_sr_numlives", "440498411fa4ef64": "scr_sr_roundlimit", "89f46f18a44486da": "scr_sr_winlimit", "de86d98d6b082b": "scr_sr_halftime", "98d5cc45703dd611": "scr_sr_playerrespawndelay", "4e5cf107c3f01f19": "scr_sr_waverespawndelay", "ca32b37fc032c23c": "scr_gun_timelimit", "1a05ebe26a074705": "scr_gun_scorelimit", "2479460b01b6747f": "scr_gun_numlives", "5cb558dc9602dc5f": "scr_gun_roundlimit", "7a053d615dc3a891": "scr_gun_winlimit", "f4dd2e217e385ab4": "scr_gun_halftime", "c51006967974e80a": "scr_gun_playerrespawndelay", "f6a8f9bbb0e9f9ce": "scr_gun_waverespawndelay", "428e778491702cf9": "scr_arena_timelimit", "80aa14bf7379bf9a": "scr_arena_scorelimit", "96454f3416d05720": "scr_arena_numlives", "158da6747b44a648": "scr_arena_roundlimit", "90fc3aaad8abd29e": "scr_arena_winlimit", "e2f6544e8da5f8df": "scr_arena_halftime", "d3682b6e96880a0d": "scr_arena_playerrespawndelay", "ba6ff569e6072d": "scr_arena_waverespawndelay", "7cc4d84c9080c709": "scr_infect_timelimit", "404266a4a8ed25aa": "scr_infect_scorelimit", "ed90d1b89dde88b0": "scr_infect_numlives", "4afb8facca5653d8": "scr_infect_roundlimit", "22bf67ec04ffd00e": "scr_infect_winlimit", "1e2ecb8cd2fc646f": "scr_infect_halftime", "83f870cbdf472afd": "scr_infect_playerrespawndelay", "45f2b37f15035c3d": "scr_infect_waverespawndelay", "90804361415d9d4b": "scr_cyber_timelimit", "863dc17a3a76a9f8": "scr_cyber_scorelimit", "3f5340c161a8cf32": "scr_cyber_numlives", "4719777ad16dc29a": "scr_cyber_roundlimit", "a3f94542caf8750c": "scr_cyber_winlimit", "2baa35872712f4e9": "scr_cyber_halftime", "56322e0b54fd63cf": "scr_cyber_playerrespawndelay", "e5c7330c452c0f0b": "scr_cyber_waverespawndelay", "5b49c2fd301f5c65": "scr_ctf_timelimit", "38df403407c886b6": "scr_ctf_scorelimit", "2afe36ea19d963d4": "scr_ctf_numlives", "6b0b12476c179cd4": "scr_ctf_roundlimit", "d70b86ba09809b6a": "scr_ctf_winlimit", "372d9e1b851b6db": "scr_ctf_halftime", "44e21eb93a3f8be1": "scr_ctf_playerrespawndelay", "bad630e2be3e1bc9": "scr_ctf_waverespawndelay", "3d57c00264424278": "scr_grind_timelimit", "a3753b38cb023401": "scr_grind_scorelimit", "6cddb6c9c15ac933": "scr_grind_numlives", "44ad048de20ab7b": "scr_grind_roundlimit", "8c1f1d027166c58d": "scr_grind_winlimit", "e782ec1b9ecb0fd0": "scr_grind_halftime", "78cb211028fd8a7e": "scr_grind_playerrespawndelay", "445977434889512a": "scr_grind_waverespawndelay", "9ba4b202ba1f3e8d": "scr_blitz_timelimit", "2bb5a9f024b4c4be": "scr_blitz_scorelimit", "86e63da84cfc052c": "scr_blitz_numlives", "2fbb5ecf08a826ac": "scr_blitz_roundlimit", "ef098efc120aeda2": "scr_blitz_winlimit", "2de222fc5bce51d3": "scr_blitz_halftime", "23b6a9ddce83bf09": "scr_blitz_playerrespawndelay", "f7154b3b12baf151": "scr_blitz_waverespawndelay", "f2a8b741361600e3": "scr_hq_timelimit", "88673e59b8553070": "scr_hq_scorelimit", "a4b0692d853f423a": "scr_hq_numlives", "75e011f486d23262": "scr_hq_roundlimit", "ad34406dd2055c34": "scr_hq_winlimit", "207757ca58842291": "scr_hq_halftime", "8e2ce00f08b53c27": "scr_hq_playerrespawndelay", "8536d824aaf70da3": "scr_hq_waverespawndelay", "6cc5d846ba2e88d5": "scr_ball_timelimit", "9de70569bf627426": "scr_ball_scorelimit", "809be24ff0e52244": "scr_ball_numlives", "cad399b89f7c4944": "scr_ball_roundlimit", "359a32634096edba": "scr_ball_winlimit", "bbd832bfb92ade0b": "scr_ball_halftime", "6fbf82dcd5b8baf1": "scr_ball_playerrespawndelay", "97b5e2725327f4f9": "scr_ball_waverespawndelay", "5e49a7942e972e65": "scr_tjugg_timelimit", "4974f845a94b5cb6": "scr_tjugg_scorelimit", "9f2817f2196449d4": "scr_tjugg_numlives", "7ba0ca590d9a72d4": "scr_tjugg_roundlimit", "4b3567c2090b816a": "scr_tjugg_winlimit", "779cbae9b7dc9cdb": "scr_tjugg_halftime", "8fa325c8164121e1": "scr_tjugg_playerrespawndelay", "8deb488204a9c1c9": "scr_tjugg_waverespawndelay", "f2c7cfef8a7c2de5": "scr_siege_timelimit", "bfe73930c1e94336": "scr_siege_scorelimit", "dfed6dbac986cc54": "scr_siege_numlives", "f2130b4426385954": "scr_siege_roundlimit", "8bfabd8ab92e03ea": "scr_siege_winlimit", "b86210b267ff1f5b": "scr_siege_halftime", "97a6f3597efad861": "scr_siege_playerrespawndelay", "773a5852b8639449": "scr_siege_waverespawndelay", "31224defab710d3f": "scr_control_timelimit", "769c6ffb59e552ac": "scr_control_scorelimit", "99e448575b96d9fe": "scr_control_numlives", "546564acab6d4fe": "scr_control_roundlimit", "a08fe0b074999120": "scr_control_winlimit", "a4051309f5d74dfd": "scr_control_halftime", "9024fd1b34eb8cdb": "scr_control_playerrespawndelay", "d30252d14231bfef": "scr_control_waverespawndelay", "f4d0b490119e3e15": "scr_vip_timelimit", "6279b8c72c7a5366": "scr_vip_scorelimit", "3cf4e124887adc84": "scr_vip_numlives", "dfbddedeb3df1f84": "scr_vip_roundlimit", "746d31427b269ffa": "scr_vip_winlimit", "e1530e6fa2438d4b": "scr_vip_halftime", "d5726e159c41b131": "scr_vip_playerrespawndelay", "23a8edfa1b9c9a39": "scr_vip_waverespawndelay", "2750fc5ca10afe78": "scr_br_timelimit", "fb50f5ac7877a801": "scr_br_scorelimit", "b0b8444f250b1d33": "scr_br_numlives", "5c268abc8b961f7b": "scr_br_roundlimit", "cff9aa87d517198d": "scr_br_winlimit", "2b5d79a1027b63d0": "scr_br_halftime", "b63f694b19997e7e": "scr_br_playerrespawndelay", "cefee34e71fc252a": "scr_br_waverespawndelay", "470e5ab73f3296f1": "scr_brm_timelimit", "8fc634ce89ed6f92": "scr_brm_scorelimit", "8ec44ede1316dd68": "scr_brm_numlives", "594d88bef4548a70": "scr_brm_roundlimit", "6fa855794080bfa6": "scr_brm_winlimit", "d1c274efcac38927": "scr_brm_halftime", "82d2a7c380086165": "scr_brm_playerrespawndelay", "e63dcab734cba3a5": "scr_brm_waverespawndelay", "3706d2b8c7ff0bcb": "scr_sas_timelimit", "61997ef74f7cad78": "scr_sas_scorelimit", "239ba28b6d4426b2": "scr_sas_numlives", "227534f7e673c61a": "scr_sas_roundlimit", "8841a70cd693cc8c": "scr_sas_winlimit", "ff2975132ae4c69": "scr_sas_halftime", "e2d25d5110c0d74f": "scr_sas_playerrespawndelay", "bc7f852e7e7568b": "scr_sas_waverespawndelay", "43257306229dec5c": "scr_gunfight_timelimit", "a114c390700ae4a5": "scr_gunfight_scorelimit", "5ab52eac04f8111f": "scr_gunfight_numlives", "c5ba6d6707aff3ff": "scr_gunfight_roundlimit", "82cbffc792557c31": "scr_gunfight_winlimit", "d4ac44c893dc6254": "scr_gunfight_halftime", "babb0c2d9de01faa": "scr_gunfight_playerrespawndelay", "426dc0e5a46acd6e": "scr_gunfight_waverespawndelay", "a7dcc6bb30e22c46": "g_gametype", "3b9f3a216c4eb75f": "ui_gametype", "1529d26dea7ec6bd": "party_gametype", "93e78e1734a0f0ea": "ui_mapname", "9576716361eafcb": "mapname", "1c0b91f62b48e30a": "g_hardcore", "2446ed39808f394d": "scr_hardcore", "853bbc64e736b501": "bot_difficulty", "518baf76bae98552": "bot_difficultydefault", "39ebf4ace3cdbf5c": "bot_difficulty_allies", "924797e1093a8a5f": "bot_difficulty_axis", "c7255072601d856e": "bot_difficulty_enemies", "c3a2f8123f8bfa4c": "scr_bot_difficulty", "d5c5c4f7c7030552": "ui_bot_difficulty", "1fcd47e21950f4cc": "party_bot_difficulty", "e4412b8b32596efe": "bots_manage_fill", "a862dbe89abb8e9c": "bots_manage_fill_mode", "6aab262ff9903a65": "bots_manage_fill_spectators", "2ba26c6f5894b080": "bots_team", "32775897ae978a1c": "bot_autoconnectdefault", "fae29e215058f09f": "bot_enable", "eacfb4123c8c8712": "bot_pause", "7799e2d86286cdbb": "bot_freeze", "2cfcd98405b45e07": "bot_debug", "7cd1b112e0e46911": "bot_disablemovement", "ecb6e75d8d8f1198": "bot_disableattack", "48ca64472324dc56": "bot_nomove", "d26eb3b1758d09ce": "bot_sentient_debug", "cb9bfe2469729cc7": "ai_disable", "b44fe3786c3e0626": "ai_freeze", "7f42be3f220aa819": "ai_pause", "6c3cdb2c440dfc63": "player_sustainammo", "39e6d6ea6d4d6686": "player_infiniteammo", "ebe8a21a272ee144": "scr_game_infiniteammo", "4cfbdc8ea5e98a2a": "g_infiniteammo", "239d03b7ad400bff": "cg_infiniteammo", "f282cb48e757b3dd": "scr_player_maxhealth", "afe23a3c57f0e5bb": "scr_player_healthregentime", "9044400b95af6cb6": "scr_player_forcerespawn", "9af283260dcc015a": "scr_player_suicidepenalty", "4c4b627f7e6b6bc3": "scr_game_onlyheadshots", "d2a34a1315479e11": "g_godmode", "37b93850e63e8278": "god", "79ab5851b5c468fa": "scr_game_allowkillcam", "f855376ac977fd9c": "scr_game_matchstarttime", "24087412fb657c3f": "scr_game_graceperiod", "b63cc8ed2f34bad": "scr_game_spectatetype", "2a541973b3fe7283": "scr_game_perks", "3fcd77669e35eadc": "scr_game_hardpoints", "a3edac56ccc27113": "scr_team_fftype", "923de6dc8e2e1f1b": "g_knockback", "349d1218f2d30a64": "jump_height", "8d11293905a43f17": "g_speed", "df7cb0d5e72cdaca": "g_gravity", "5f5a33f337789cfb": "player_sprintunlimited", "7bf0885a899bc0c6": "perk_weapspreadmultiplier", "6d8e96a55c8aa607": "timescale", "f83a4f9ce7c0a00d": "com_timescale", "55009092957e700d": "scr_dvar_timelimit", "2ff1a04f970ea13e": "scr_dvar_scorelimit", "c97ab1ac130dace2": "timelimit", "2fc4dc76defd213f": "scorelimit", "bfa785dad93d1cb7": "ui_timelimit", "3426014351555784": "ui_scorelimit"};
            const diffs = { recruit: 1, regular: 1, hardened: 1, veteran: 1 };
            const ok = (p) => { try { const h = p.readU64(); return !h.equals(0) && p.add(8).readU64().equals(0) && p.add(0x15).readU8() < 16 && p.add(0x14).readU8() <= 1; } catch (_) { return false; } };
            const val = (p) => {
              const t = p.add(0x15).readU8();
              if (t === 1) return "f " + p.add(0x28).readFloat().toFixed(2);
              if (t === 10) { try { return "s " + JSON.stringify(p.add(0x28).readPointer().readCString(40)); } catch (_) { return "s ?"; } }
              return "i " + p.add(0x28).readS32() + " def " + p.add(0x48).readS32();
            };
            let n = 0, hit = 0, sd = 0;
            for (const dir of [-1, 1]) {
              let p = dir > 0 ? d1.add(0x58) : d1, miss = 0;
              while (miss < 400) {
                if (ok(p)) {
                  miss = 0; n++;
                  const h = p.readU64().toString(16), t = p.add(0x15).readU8();
                  if (want[h]) { hit++; log2("dvar " + want[h] + " t" + t + " " + val(p)); }
                  else if (t === 10 && sd < 20) {
                    try { const s = p.add(0x28).readPointer().readCString(16); if (s && diffs[s.toLowerCase()]) { sd++; log2("dvar ?" + h + " t10 s " + JSON.stringify(s)); } } catch (_) {}
                  }
                } else miss++;
                p = p.add(dir * 0x58);
              }
            }
            log2("dvar scan " + n + " entries, " + hit + " named, " + sd + " difficulty strings");
          } catch (e) { log2("dvar scan err " + String(e).slice(0, 80)); }
        }, 20e3);
        if (TEST_FLOW) setTimeout(() => {
          if (phase !== "PLAYING") return;
          lua("rules_probe", "local E=rawget(_G,'Engine') local o={}\nlocal function fk(t,h) if type(t)~='table' then return nil end local w='xhash: #x'..h for k,v in pairs(t) do if tostring(k)==w then return v end end end\nlocal D=rawget(_G,'Dvar') local gd=fk(D,'0254084d7ca2317bb') local ex=fk(D,'0e1fab6d9a30481f8')\nif type(gd)~='function' then local k={} if type(D)=='table' then for a in pairs(D) do k[#k+1]=tostring(a) if #k>=30 then break end end end return 'no getter '..type(D)..' '..table.concat(k,',') end\nlocal names={'g_gametype','ui_gametype','party_gametype','scr_koth_timelimit','scr_koth_scorelimit','scr_hp_timelimit','scr_hp_scorelimit','scr_war_timelimit','scr_war_scorelimit','scr_dom_timelimit','scr_dom_scorelimit','scr_dm_timelimit','scr_dm_scorelimit','scr_koth_numlives','scr_war_numlives','scr_player_maxhealth','scr_player_healthregentime','scr_game_infiniteammo','scr_infiniteammo','player_sustainAmmo','player_infiniteAmmo','g_godmode','scr_game_allowkillcam','scr_game_matchstarttime','bot_difficulty','bot_difficulty_allies','bot_difficulty_enemies','bot_DifficultyDefault','scr_default_bot_difficulty','party_bot_difficulty','bot_autoconnectdefault','bot_difficultyDefault','bot_diff','scr_bot_difficulty','ui_bot_difficulty','bots_difficulty','g_botDifficulty','scr_game_bot_difficulty','timelimit','scorelimit','scr_timelimit','scr_scorelimit','g_timelimit','g_scorelimit','ui_timelimit','ui_scorelimit'}\nfor _,n in ipairs(names) do local e=type(ex)=='function' and select(2,pcall(ex,n)) local ok,v=pcall(gd,n) o[#o+1]=n..' ex='..tostring(e)..' v='..(ok and tostring(v) or 'ERR '..tostring(v):sub(1,60)) end\nlocal MR=rawget(_G,'MatchRules') if type(MR)=='table' then local k={} for a in pairs(MR) do k[#k+1]=tostring(a) if #k>=40 then break end end o[#o+1]='MatchRules:'..table.concat(k,',') end\nreturn table.concat(o,'\\n')\n", 1e4, true).then((o) => {
            String(o.result ?? o.exception ?? "").split("\n").slice(0, 60).forEach((l) => log2("rules " + l.slice(0, 300)));
          }).catch((e) => log2("rules err " + String(e).slice(0, 80)));
        }, 15e3);
        if (phase === "PLAYING") status("Match running: " + joined + " of " + want + " AI joined, " + DIFFICULTIES[req.difficulty] + " AI.");
        return;
      }
      if (stage === "host") {
        if (s === "packInstalledApplied") {
          const m = globalThis.wzmPackMark || (globalThis.wzmPackMark = { matched: 0 });
          m.matched = p.matched || 0; m.lastSet = p.set || 0; m.at = Date.now();
        } else if (s === "gamestateTransmit" && p.n === 1 && !inWorld && joinWatch === null) {
          // join stall: server sent map data, client not in world after 12 s (normally about 2 s)
          joinWatch = setTimeout(async () => {
            joinWatch = null;
            if (inWorld || phase !== "HOSTING") return;
            log2("join stall: gamestate sent 12 s ago, client not in world (cl state " + globalThis.wzmClState + "), saving and restarting");
            try { if (typeof uploadLogs === "function") setTimeout(() => uploadLogs("join_stall", String(globalThis.wzmClState), true, true), 500); } catch (_) {}
            try { await saveLoadouts(); } catch (_) {}
            setPhase("RESTARTING", "Match did not load. Restarting the game\u2026");
            setTimeout(exitGame, 4e3);
          }, 12e3);
        } else if (s === "clState") {
          const prevCl = globalThis.wzmClState;
          globalThis.wzmClState = p.state;
          log2("cl state -> " + p.state + " (ch " + p.idx + ")");
          if (prevCl === 8 && p.state < 8 && (phase === "PLAYING" || phase === "AI" || phase === "PARTY"))
          { log2("cl drop in match: 8 -> " + p.state + " phase " + phase);
            if (!dropSent && typeof uploadLogs === "function") { dropSent = true; setTimeout(() => uploadLogs("match_drop", String(p.state), true, true), 3e3); } }
        } else if (s === "clientEnterWorld" && !inWorld) {
          inWorld = true;
          if (joinWatch !== null) { clearTimeout(joinWatch); joinWatch = null; }
          if (chainWatch !== null) {
            clearTimeout(chainWatch);
            chainWatch = null;
            if (storage2) {
              storage2.write("wzm_chain_fail3", "0");
              storage2.write("wzm_chain_pending3", "0");
            }
            log2("chain: match loaded in-process");
          }
          if (req && req.gametype === KC_MODE && !req.kcWorldAt) {
            req.kcWorldAt = Date.now();
            log2("kc: in world " + req.map);
          }
          try {
            onWorld(req);
          } catch (e) {
            log2("onWorld: " + e);
          }
          if (phase === "HOSTING") status("Map loaded. Spawning with class " + ((req.classIndex || 0) + 1) + "\u2026");
        }
        if (s === "mainTid") globalThis.__wzmMainTid = p.t;
        if (s === "uiDone" && p.name === "reinit33790e8" && phase === "MENU") {
          log2("lobby UI rebuilt, restoring now");
          let tries = 0;
          const kick = () => {
            if (phase !== "MENU" || tries++ >= 20) return;
            if (busy || resetting) setTimeout(kick, 500);
            else keeperRun(true);
          };
          setTimeout(kick, 0);
        }
        if (s === "matchProbe" && phase === "HOSTING" && String(p.text || "").includes("spec=false"))
          startParty();
        if (s === "FAULT") log2("host FAULT " + JSON.stringify(p).slice(0, 300));
        return;
      }
      if (stage === "party") {
        if (s === "botInjectError" && phase === "PARTY")
          setPhase("PLAYING", "Bot injection failed; the match keeps running without bots.");
        else if (s === "botInjectFinal" && phase === "PARTY") {
          const wait = BIG_MAPS[req.map] ? 8e3 : 0;
          if (wait) log2("big map: waiting " + wait / 1e3 + " s before creating AI");
          setTimeout(() => {
            if (phase === "PARTY") startBothSides();
          }, wait);
        }
        return;
      }
      if (stage === "both_sides" && phase === "AI") {
        if (s === "botInjectFinal") setImmediate(startGuard);
        else if (s === "botInjectError") {
          aiMade += Array.isArray(p.created) ? p.created.length : 0;
          if (creator !== null) {
            retired.push(creator);
            creator = null;
          }
          const big = !!BIG_MAPS[req.map];
          if (aiRetries < (big ? 8 : 5)) {
            aiRetries++;
            log2("AI creator retry " + aiRetries + ": " + (p.error || "") + " | " + JSON.stringify({ ...p, rows: void 0 }).slice(0, 240));
            setTimeout(() => {
              if (phase === "AI") startBothSides();
            }, big ? 5e3 + aiRetries * 2e3 : 2e3 + aiRetries * 1e3);
          } else setPhase("PLAYING", "AI creation failed; the match keeps running.");
        }
      }
    }
    // gun sharing: read pack weapons, apply, undo. Touches only the fields below, the old weapon goes to wzm_gun_undo.json before apply
    const GUN_LOOK = ["camoLootID", "cosmeticAttachmentLootID", "reticleLootID", "paintJobID", "stickerLootIDs.0", "stickerLootIDs.1", "stickerLootIDs.2", "stickerLootIDs.3", "stickerLootIDs.4"];
    const GUN_CORE = ["weaponLootID", "weaponVariantID", "hasModifiedBlueprint"];
    for (let a = 0; a <= 16; a++) for (const f of ["attachmentLootID", "attachmentVariantID", "attachmentBlueprintLootID", "attachmentOverrideChildIndex", "hasBPTune", "customTune.0", "customTune.1"]) GUN_CORE.push("attachmentSetup." + a + "." + f);
    const GUN_FIELDS = GUN_CORE.concat(GUN_LOOK);
    const GUN_FIELD_SET = new Set(GUN_FIELDS);
    const GUN_NAMED = /^(weaponLootID|camoLootID|cosmeticAttachmentLootID|reticleLootID|stickerLootIDs\.\d|attachmentSetup\.\d+\.attachmentLootID)$/;
    const GUN_HEAD = OP_CORE + `local L=rawget(_G,'LOOT') local refOf,nameOf
for k,f in pairs(L or {}) do local s=tostring(k) if s:find('c82265f889a5eb28',1,true) then refOf=f elseif s:find('72940d331ccabfd3',1,true) then nameOf=f end end
local src=rawget(_G,'WZM_SYNC_SRC') local root
for _,gn in ipairs({'RankedLoadouts','WZRankedLoadouts','PrivateLoadouts','WZPrivateLoadouts'}) do
  if not root and (not src or src==gn) then local ok,r=pcall(core,0,CoD.StatsGroup[gn]) if ok and r then root=r end end
end
if not root then return 'ERR' end
local function at(path) local ok,v=pcall(function() local n=root.loadouts for part in string.gmatch(path,'[^%.]+') do local i=tonumber(part) n=n[i~=nil and i or part] end return n:get() end) if ok then return v end end
local function int(v) return string.format('%d',math.floor(v+0.5)) end
local function nm(id) if not nameOf or type(id)~='number' or id<=0 then return '' end local ok,v=pcall(nameOf,id) return ok and type(v)=='string' and v or '' end
local function rf(id) if not refOf or type(id)~='number' or id<=0 then return '' end local ok,v=pcall(refOf,id) return ok and v~=nil and tostring(v) or '' end
local out={}
`;
    const GUN_LIST = GUN_HEAD + `for i=0,4 do for w=0,1 do
  local b=i..'.weaponSetups.'..w..'.'
  local wid=at(b..'weaponLootID')
  if type(wid)=='number' and wid>0 then
    local n=0 for a=0,16 do local v=at(b..'attachmentSetup.'..a..'.attachmentLootID') if type(v)=='number' and v>0 then n=n+1 end end
    out[#out+1]=table.concat({i,w,int(wid),nm(wid),tostring(at(b..'blueprintName') or ''),n,rf(wid)},'\\t')
  end
end end
return table.concat(out,'\\n')
`;
    function gunReadLua(i, w) {
      return GUN_HEAD + `local b='${i}.weaponSetups.${w}.'
local F={${GUN_FIELDS.map((f) => "'" + f + "'").join(",")}}
for _,f in ipairs(F) do local v=at(b..f) if type(v)=='number' then out[#out+1]='F\\t'..f..'\\t'..int(v)
  if v>0 and (f=='weaponLootID' or f=='camoLootID' or f=='cosmeticAttachmentLootID' or f=='reticleLootID' or f:find('^stickerLootIDs') or f:find('attachmentLootID$')) then out[#out+1]='N\\t'..f..'\\t'..nm(v)..'\\t'..rf(v) end
end end
out[#out+1]='B\\t'..tostring(at(b..'blueprintName') or '')
return table.concat(out,'\\n')
`;
    }
    const GUN_KIND = [[/mag|drum|clip/, "\u5f39\u5323"], [/barrel|_bar_|bar_/, "\u67aa\u7ba1"], [/stock/, "\u67aa\u6258"], [/pgrip|rgrip/, "\u540e\u63e1\u628a"], [/grip|ub_|underbarrel|foregrip/, "\u4e0b\u6302"],
      [/muzzle|comp|silencer|suppress|brake|flash/, "\u67aa\u53e3"], [/optic|scope|reflex|minidot|holo|sight|dot/, "\u7784\u5177"], [/laser|laslight|light/, "\u6fc0\u5149"],
      [/ammo|round/, "\u5f39\u836f"], [/rec_|receiver/, "\u673a\u5323"], [/trigger/, "\u6273\u673a"], [/bolt/, "\u67aa\u6813"], [/guard|rail/, "\u62a4\u6728"]];
    function gunKind(ref) {
      for (const [re, n] of GUN_KIND) if (re.test(ref)) return n;
      return "\u914d\u4ef6";
    }
    const clean = (s) => String(s || "").replace(/\uFFFD/g, "").trim().slice(0, 40);
    async function gunRead(i, w) {
      const r = await lua("gun_read", gunReadLua(i, w), 2e4, true);
      const text = String(r.result || "");
      if (r.pcall !== 0 || text === "ERR" || !text) throw new Error("read " + String(r.exception || text).slice(0, 80));
      const g = {}, names = {}, refs = {};
      let bp = "";
      for (const l of text.split("\n")) {
        const f = l.split("\t");
        if (f[0] === "F" && GUN_FIELD_SET.has(f[1])) g[f[1]] = parseInt(f[2], 10) || 0;
        else if (f[0] === "N") { names[f[1]] = clean(f[2]); refs[f[1]] = f[3] || ""; }
        else if (f[0] === "B") bp = clean(f.slice(1).join(" "));
      }
      return { g, names, refs, bp };
    }
    async function gunCmd(cmd) {
      if (cmd === "list") {
        const r = await lua("gun_list", GUN_LIST, 2e4, true);
        const text = String(r.result || "");
        if (r.pcall !== 0 || text === "ERR") return { err: "read" };
        const list = text ? text.split("\n").map((l) => {
          const f = l.split("\t");
          return { i: +f[0], w: +f[1], id: +f[2], name: clean(f[3]) || clean(f[4]) || gunKind(f[6] || ""), bp: clean(f[4]), n: +f[5] || 0 };
        }) : [];
        return { list };
      }
      let m = /^read:([0-4]):([01])$/.exec(cmd);
      if (m) {
        const i = +m[1], w = +m[2], r = await gunRead(i, w);
        if (!(r.g.weaponLootID > 0)) return { err: "empty" };
        const g = {}, names = {};
        for (const [k, v] of Object.entries(r.g)) if (v !== 0) g[k] = v;
        for (const [k, v] of Object.entries(r.names)) {
          if (!(g[k] > 0)) continue;
          names[k] = v || (k === "weaponLootID" ? r.bp || r.refs[k] : k.startsWith("attachmentSetup") ? gunKind(r.refs[k]) : "");
          if (!names[k]) delete names[k];
        }
        return { share: { g, names, ref: r.refs.weaponLootID || "", bp: r.bp, slot: w } };
      }
      if (phase !== "MENU") return { err: "lobby" };
      if (cmd === "undo") {
        let bk = null;
        try { bk = JSON.parse(storage2.read("wzm_gun_undo.json") || "null"); } catch (_) {}
        if (!bk || !Array.isArray(bk.rows) || !bk.rows.length) return { err: "nobackup" };
        const res = await lua("gun_undo", restoreLoadoutsLua(bk.rows, "gun undo"), 3e4, true);
        log2("gun undo: " + String(res.result ?? res.exception).slice(0, 200));
        storage2.write("wzm_gun_undo.json", "");
        await saveLoadouts();
        return { undone: { i: bk.i, w: bk.w } };
      }
      m = /^apply:([0-4]):(a|all):([\s\S]+)$/.exec(cmd);
      if (!m) return { err: "bad" };
      const i = +m[1], all = m[2] === "all";
      let d = null;
      try { d = JSON.parse(m[3]); } catch (_) {}
      const src = d && typeof d.g === "object" && d.g ? d.g : null;
      if (!src || !(parseInt(src.weaponLootID, 10) > 0)) return { err: "bad" };
      const w = d.slot === 1 ? 1 : 0, bad = new Set(badItems());
      const cur = await gunRead(i, w);
      const base = i + ".weaponSetups." + w + ".";
      const keep = GUN_FIELDS.map((f) => [base + f, "number", String(cur.g[f] || 0)]);
      if (cur.bp) keep.push([base + "blueprintName", "string", cur.bp]);
      storage2.write("wzm_gun_undo.json", JSON.stringify({ i, w, at: Date.now(), rows: keep }));
      const rows = [];
      let skipped = 0;
      for (const f of all ? GUN_FIELDS : GUN_CORE) {
        const v = Math.trunc(Number(src[f]) || 0);
        if (Math.abs(v) > 2147483647) continue;
        if (v !== 0 && bad.has(String(v))) { skipped++; continue; }
        rows.push([base + f, "number", String(v)]);
      }
      const bp = clean(d.bp);
      if (bp) rows.push([base + "blueprintName", "string", bp]);
      const res = await lua("gun_apply", restoreLoadoutsLua(rows, "gun"), 3e4, true);
      const out = String(res.result ?? res.exception ?? "");
      log2("gun apply " + i + "/" + w + (all ? " all" : "") + ": " + out.slice(0, 200));
      if (!/^restored \d+/.test(out)) return { err: "write" };
      await saveLoadouts();
      return { applied: { i, w, skipped } };
    }
    function snapshot() {
      return { phase, busy, unlocked, seeded, lastSnap, req };
    }
    return {
      prepareMenu,
      unlockAll,
      play,
      saveLoadouts,
      snapshot,
      runLua: (name, src, ms = 2e4) => lua(name, src, ms, true),
      gun: gunCmd,
      openGearUp: async () => {
        if (phase !== "MENU") return "Gear Up is only in the main menu";
        if (matchCount === 0 && !chainOn()) return "Play one match first, then come back to the main menu for Gear Up";
        const r = await unlockAll({ open: true, catalog: true });
        return r;
      },
      get phase() {
        return phase;
      },
      get profileReady() {
        return profileReady;
      },
      get frontendStarted() {
        return frontendStarted;
      },
      get nextPlayRestarts() {
        return (catalogRegistered || matchCount > 0 || frontendStarted && !ROOM_INPLACE) && (!chainOn() || roomBlocksChain());
      },
      get matchActive() {
        return ["HOSTING", "PARTY", "AI", "PLAYING", "RESTARTING"].includes(phase);
      }
    };
  }

