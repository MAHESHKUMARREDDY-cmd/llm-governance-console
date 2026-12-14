const base='http://127.0.0.1:8000';
const normal=await fetch(`${base}/api/health`);
const cors=await fetch(`${base}/api/health`,{method:'OPTIONS',headers:{Origin:'http://evil.example','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});
const allowed=await fetch(`${base}/api/health`,{method:'OPTIONS',headers:{Origin:'http://127.0.0.1:5173','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});
const names=['content-security-policy','strict-transport-security','x-content-type-options','x-frame-options','referrer-policy','permissions-policy','server','x-powered-by'];
const output={checkedAt:new Date().toISOString(),base,normalStatus:normal.status,headers:Object.fromEntries(names.map(n=>[n,normal.headers.get(n)])),cors:{untrustedStatus:cors.status,untrustedAllowOrigin:cors.headers.get('access-control-allow-origin'),trustedStatus:allowed.status,trustedAllowOrigin:allowed.headers.get('access-control-allow-origin')}};
await (await import('node:fs/promises')).writeFile('reports/raw/http-headers-cors.json',JSON.stringify(output,null,2)); console.log(JSON.stringify(output,null,2));
