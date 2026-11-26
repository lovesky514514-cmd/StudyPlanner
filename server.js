'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { createModelService } = require('./src/model-service.js');
const desktop = global.studyDesktopOptions || {};
const models = createModelService({ load: desktop.loadModel, save: desktop.saveModel });
const host = '127.0.0.1', port = Number(process.env.PORT || 4173), base = process.env.STUDY_DATA_DIR || path.join(__dirname, 'data'), current = path.join(base, 'latest.json'), history = path.join(base, 'history');
const files = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/mini.html', 'mini.html'], ['/mini.js', 'mini.js'], ...['core.js', 'course-import.js', 'modern-ui.js', 'app.js', 'legacy.css', 'modern.css', 'studio.css'].map(x => ['/src/' + x, 'src/' + x])]);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8' };
function json(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
function readBody(req, limit = 8192) { return new Promise((resolve, reject) => { let size = 0, chunks = [], oversize = false; req.on('data', c => { size += c.length; if (size > limit) {
    oversize = true;
    chunks = [];
}
else if (!oversize)
    chunks.push(c); }); req.on('end', () => { if (oversize)
    return reject(Error('输入过长')); try {
    resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}
catch {
    reject(Error('JSON 格式错误'));
} }); req.on('error', reject); }); }
const authorized = req => req.headers['content-type']?.split(';')[0] === 'application/json' && req.headers.origin === `http://${req.headers.host}`;
const validName = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,79}$/.test(s);
function readCurrent() { if (!fs.existsSync(current))
    return null; return JSON.parse(fs.readFileSync(current, 'utf8')); }
function atomic(file, body) { const tmp = file + '.' + crypto.randomBytes(5).toString('hex') + '.tmp'; try {
    fs.writeFileSync(tmp, body, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
}
finally {
    if (fs.existsSync(tmp))
        fs.unlinkSync(tmp);
} }
function validateBackup(d) { if (!d || typeof d !== 'object' || !Array.isArray(d.tasks) || !Array.isArray(d.classes) || !Array.isArray(d.vacations) || !Array.isArray(d.makeups) || !Array.isArray(d.sessions) || !d.profile || typeof d.profile !== 'object' || typeof d.termStart !== 'string')
    throw Error('备份格式不合法'); return d; }
function saveBackup(d) { validateBackup(d); fs.mkdirSync(history, { recursive: true, mode: 0o700 }); const old = readCurrent(); const fingerprint = crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex'); if (old?.fingerprint === fingerprint)
    return old.at; const at = new Date().toISOString(); if (old) {
    const id = old.at.replace(/[^0-9]/g, '') + '-' + String(old.fingerprint).slice(0, 12) + '.json';
    atomic(path.join(history, id), JSON.stringify(old));
} atomic(current, JSON.stringify({ at, fingerprint, data: d }, null, 2)); const names = fs.readdirSync(history).filter(x => /^\d{17}-[a-f0-9]{12}\.json$/.test(x)).sort().reverse(); for (const n of names.slice(20))
    fs.unlinkSync(path.join(history, n)); return at; }
let busy = false;
async function plan(req, res) { if (busy)
    return json(res, 429, { error: '模型正在生成' }); if (!authorized(req))
    return json(res, 403, { error: '只允许本地页面调用' }); busy = true; try {
    const d = await readBody(req);
    return json(res, 200, await models.plan(d));
}
catch (e) {
    return json(res, 503, { error: '模型未就绪或输出未通过校验，可使用规则建议。' });
}
finally {
    busy = false;
} }
// 本地识别：限制输入、输出和耗时。 / Bounded local recognition, no shell or remote upload.
let recognizing = false;
async function recognize(req, res) {
    if (recognizing)
        return json(res, 429, { error: '正在识别，请稍后重试' });
    if (req.headers.origin !== `http://${req.headers.host}` || req.headers['content-type'] !== 'application/octet-stream')
        return json(res, 403, { error: '只允许本地页面识别' });
    recognizing = true;
    let chunks = [], size = 0;
    try {
        for await (const c of req) {
            size += c.length;
            if (size > 20 * 1024 * 1024)
                return json(res, 413, { error: '文件超过20 MB' });
            chunks.push(c);
        }
        const data = await new Promise((resolve, reject) => { const exe = process.env.STUDY_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'); const child = spawn(exe, [path.join(__dirname, 'tools', 'course_recognize.py')], { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); let out = [], n = 0; const timer = setTimeout(() => { child.kill(); reject(Error('识别超时')); }, 165000); child.on('error', () => { clearTimeout(timer); reject(Error('未找到 Python，请先运行 setup-import.bat')); }); child.stdout.on('data', c => { n += c.length; if (n > 4 * 1024 * 1024) {
            child.kill();
            reject(Error('识别结果过大'));
        }
        else
            out.push(c); }); child.stderr.resume(); child.stdin.on('error', () => { }); child.on('close', code => { clearTimeout(timer); try {
            if (code !== 0)
                throw Error();
            resolve(JSON.parse(Buffer.concat(out).toString('utf8')));
        }
        catch {
            reject(Error('本地识别进程失败'));
        } }); child.stdin.end(Buffer.concat(chunks)); });
        return json(res, data.error ? 422 : 200, data);
    }
    catch (e) {
        return json(res, 503, { error: e.message });
    }
    finally {
        recognizing = false;
    }
}
const server = http.createServer(async (req, res) => {
    if (desktop.token && req.headers['x-study-session'] !== desktop.token)
        return json(res, 403, { error: '桌面会话未授权' });
    if (req.headers.host !== `${host}:${port}` && req.headers.host !== `localhost:${port}`)
        return json(res, 403, { error: '仅允许本机访问' });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'");
    const url = new URL(req.url, `http://${host}:${port}`);
    if (url.pathname === '/api/course-recognize' && req.method === 'POST')
        return recognize(req, res);
    if (url.pathname === '/api/plan' && req.method === 'POST')
        return plan(req, res);
    if (url.pathname.startsWith('/api/')) {
        if (req.headers['sec-fetch-site'] === 'cross-site' || req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)
            return json(res, 403, { error: '禁止跨站访问' });
        try {
            if (url.pathname === '/api/ai/config' && req.method === 'GET')
                return json(res, 200, models.view());
            if (url.pathname === '/api/ai/config' && req.method === 'POST') {
                if (!authorized(req))
                    return json(res, 403, { error: '只允许本地页面调用' });
                try {
                    return json(res, 200, models.configure(await readBody(req)));
                }
                catch (e) {
                    return json(res, 400, { error: e.message });
                }
            }
            if (url.pathname === '/api/ai/test' && req.method === 'POST') {
                if (!authorized(req))
                    return json(res, 403, { error: '只允许本地页面调用' });
                try {
                    return json(res, 200, await models.test());
                }
                catch (e) {
                    return json(res, 503, { error: /^模型请求失败|^模型未安装|^本地 Ollama/.test(e.message) ? e.message : '连接失败，请检查地址、模型和密钥' });
                }
            }
            if (url.pathname === '/api/backup' && req.method === 'POST') {
                if (!authorized(req))
                    return json(res, 403, { error: '只允许本地页面调用' });
                const d = await readBody(req, 8 * 1024 * 1024);
                return json(res, 200, { at: saveBackup(d) });
            }
            if (req.method === 'GET' && url.pathname === '/api/backup') {
                const d = readCurrent();
                return json(res, 200, d ? { at: d.at, data: d.data } : { at: null, data: null });
            }
            if (req.method === 'GET' && url.pathname === '/api/backups') {
                const items = fs.existsSync(history) ? fs.readdirSync(history).filter(x => /^\d{17}-[a-f0-9]{12}\.json$/.test(x)).sort().reverse().map(id => ({ id, at: JSON.parse(fs.readFileSync(path.join(history, id), 'utf8')).at })) : [];
                return json(res, 200, { items });
            }
            if (req.method === 'GET' && /^\/api\/backups\/\d{17}-[a-f0-9]{12}\.json$/.test(url.pathname)) {
                const id = url.pathname.split('/').pop();
                if (!fs.existsSync(path.join(history, id)))
                    return json(res, 404, { error: '备份不存在' });
                return json(res, 200, JSON.parse(fs.readFileSync(path.join(history, id), 'utf8')).data);
            }
            if (req.method === 'GET' && url.pathname === '/api/model') {
                const name = url.searchParams.get('name');
                if (!validName(name))
                    return json(res, 400, { error: '模型名称无效' });
                try {
                    const r = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(3500) });
                    if (!r.ok)
                        throw Error();
                    const d = await r.json();
                    return json(res, 200, { installed: (d.models || []).some(m => m.name === name || m.model === name) });
                }
                catch {
                    return json(res, 503, { error: '本地 Ollama 不可用' });
                }
            }
            return json(res, 404, { error: 'not found' });
        }
        catch (e) {
            return json(res, 500, { error: '本地数据操作失败' });
        }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD')
        return json(res, 405, { error: 'method' });
    const f = files.get(url.pathname);
    if (!f)
        return json(res, 404, { error: 'not found' });
    try {
        const b = fs.readFileSync(path.join(__dirname, f));
        res.writeHead(200, { 'Content-Type': mime[path.extname(f)], 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : b);
    }
    catch (e) {
        json(res, 500, { error: '文件读取失败' });
    }
});
server.listen(port, host, () => console.log(`学习计划: http://${host}:${port}/`));
module.exports = server;
