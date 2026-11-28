// Gate 4: the host script template must still compile after expansion (9066 broke here)
const fs = require('fs');
const s = fs.readFileSync(process.argv[2], 'utf8');
for (const name of ['HOST_PLAY']) {
  const i = s.indexOf('var ' + name + ' = `');
  const j = s.indexOf('`;', i + 10);
  const body = eval('`' + s.slice(i + name.length + 8, j) + '`');
  try { new Function('globalThis','send','recv','rpc','Interceptor','Process','Memory', body); console.log(name + ' COMPILE OK', body.length); }
  catch (e) { console.log(name + ' COMPILE FAIL: ' + e.message); process.exitCode = 1; }
}
