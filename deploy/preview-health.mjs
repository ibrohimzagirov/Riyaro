import { request } from 'node:http';
const headers = { host: new URL(process.env.PREVIEW_ORIGIN).host, authorization: 'Basic ' + Buffer.from(process.env.PREVIEW_USER + ':' + process.env.PREVIEW_PASSWORD).toString('base64') };
const req = request('http://127.0.0.1:3000/api/health/deep', { headers, timeout: 5000 }, response => {
  let data = ''; response.on('data', chunk => { data += chunk; if (data.length > 4096) req.destroy(); });
  response.on('end', () => {
    try { if (response.statusCode !== 200 || !JSON.parse(data).db) process.exit(1); console.log('db=true; private demo healthy'); }
    catch { process.exit(1); }
  });
});
req.on('timeout', () => req.destroy());
req.on('error', () => process.exit(1));
req.end();
