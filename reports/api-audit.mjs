const base = 'http://127.0.0.1:8000';
const openapiResponse = await fetch(`${base}/openapi.json`);
const spec = await openapiResponse.json();
const results = [];
for (const [route, methods] of Object.entries(spec.paths || {})) {
  if (!route.startsWith('/api/')) continue;
  const concrete = route.replace(/\{[^}]+\}/g, 'audit-nonexistent');
  for (const [method, operation] of Object.entries(methods)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
    if (method === 'get') {
      try {
        const response = await fetch(`${base}${concrete}`);
        const detail = await response.clone().text();
        const expectedDisabledLibvirt = response.status === 503 && detail.includes('Libvirt integration is disabled');
        results.push({ route, method, status: response.status, check: response.status < 500 || expectedDisabledLibvirt ? 'PASS' : 'FAIL', ...(expectedDisabledLibvirt ? { note: 'Expected disabled integration response' } : {}) });
      } catch (error) { results.push({ route, method, status: null, check: 'FAIL', error: error.message }); }
    } else if (operation.requestBody?.required) {
      try {
        const response = await fetch(`${base}${concrete}`, { method: method.toUpperCase(), headers: { 'content-type': 'application/json' }, body: '{invalid-json' });
        results.push({ route, method: `invalid-${method}`, status: response.status, check: response.status >= 400 && response.status < 500 ? 'PASS' : 'FAIL' });
      } catch (error) { results.push({ route, method: `invalid-${method}`, status: null, check: 'FAIL', error: error.message }); }
    } else {
      results.push({ route, method, status: null, check: 'NOT TESTED', reason: 'Mutation has no required request body; skipped to avoid side effects' });
    }
  }
}
const output = { checkedAt: new Date().toISOString(), base, openapiStatus: openapiResponse.status, operations: results };
await (await import('node:fs/promises')).writeFile('reports/raw/api-audit.json', JSON.stringify(output, null, 2));
const counts = Object.groupBy(results, item => item.check);
console.log(JSON.stringify({ operationCount: results.length, pass: counts.PASS?.length || 0, fail: counts.FAIL?.length || 0, notTested: counts['NOT TESTED']?.length || 0, failed: results.filter(item => item.check === 'FAIL') }, null, 2));
