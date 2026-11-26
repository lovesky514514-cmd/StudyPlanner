/* 课表解析与校验 / Parse and validate courses before import. */
(function (root) {
    'use strict';
    const aliases = { day: ['星期', '周几', '星期几', 'day', 'weekday'], p1: ['开始节', '起始节', '起节', '开始节次', 'p1', 'startperiod'], p2: ['结束节', '终止节', '止节', '结束节次', 'p2', 'endperiod'], name: ['课程', '课程名', '课程名称', '科目', 'name', 'course'], room: ['教室', '地点', '上课地点', 'room', 'location'], w1: ['起周', '开始周', '起始周', 'w1', 'startweek'], w2: ['止周', '结束周', '终止周', 'w2', 'endweek'], period: ['节次', '上课节次', 'period'], weeks: ['周次', '教学周', 'weeks'], start: ['上课时间', '开始时间', 'start', 'starttime'], end: ['下课时间', '结束时间', 'end', 'endtime'] };
    const norm = s => String(s ?? '').trim().toLowerCase().replace(/[\s_]/g, '');
    function table(text) { let delimiter = text.includes('\t') ? '\t' : ','; let rows = [], row = [], v = '', q = false; for (let i = 0; i < text.length; i++) {
        let c = text[i];
        if (c === '"') {
            if (q && text[i + 1] === '"') {
                v += '"';
                i++;
            }
            else
                q = !q;
        }
        else if (!q && (c === delimiter || c === '\n' || c === '\r')) {
            row.push(v);
            v = '';
            if (c !== delimiter) {
                if (c === '\r' && text[i + 1] === '\n')
                    i++;
                if (row.some(x => x.trim()))
                    rows.push(row);
                row = [];
            }
        }
        else
            v += c;
    } if (q)
        throw Error('表格引号未闭合'); row.push(v); if (row.some(x => x.trim()))
        rows.push(row); return rows; }
    function dayNum(x) { const s = String(x ?? '').trim().replace(/^(星期|周|礼拜)/, ''); return ({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 })[s.toLowerCase()] ?? Number(s); }
    function pair(s) { const m = String(s ?? '').trim().match(/^第?\s*(\d+)\s*(?:[-–—~至到]\s*(\d+))?\s*[节周]?$/); return m ? [+m[1], +(m[2] || m[1])] : []; }
    function validate(c, i) { const name = String(c.name ?? '').trim(), room = String(c.room ?? '').trim(), day = dayNum(c.day), p1 = Number(c.p1), p2 = Number(c.p2 ?? c.p1), w1 = Number(c.w1 ?? 1), w2 = Number(c.w2 ?? 16); if (!name || name.length > 100 || room.length > 100 || ![day, p1, p2, w1, w2].every(Number.isInteger) || day < 1 || day > 7 || p1 < 1 || p2 < p1 || p2 > 13 || w1 < 1 || w2 < w1 || w2 > 52)
        throw Error(`第 ${i + 1} 条：课程名称、星期、节次或周次不合法`); const start = String(c.start || ''), end = String(c.end || ''); if ((start || end) && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || start >= end))
        throw Error(`第 ${i + 1} 条：实际时间不合法`); return { name, room, day, p1, p2, w1, w2, ...(start ? { start, end } : {}) }; }
    function fromDetail(rows) { if (rows.length < 2)
        throw Error('需要表头和至少一门课'); const head = rows[0].map(norm), idx = Object.fromEntries(Object.entries(aliases).map(([k, v]) => [k, head.findIndex(h => v.map(norm).includes(h))])); if (idx.day < 0 || idx.name < 0 || (idx.p1 < 0 && idx.period < 0))
        throw Error('未识别到明细表字段。'); const out = [], errors = []; const parseClock = v => { if (v == null || String(v).trim() === '')
        return ''; const t = String(v).trim(); if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(t))
        return t.split(':').slice(0, 2).join(':').padStart(5, '0'); if (/^0?\.\d+$/.test(t)) {
        const m = Math.round(Number(t) * 1440);
        if (m >= 0 && m < 1440)
            return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    } return t; }; rows.slice(1).forEach((r, i) => { if (!r.some(x => String(x ?? '').trim()))
        return; try {
        const get = k => idx[k] < 0 ? undefined : r[idx[k]], p = pair(get('period')), raw = String(get('weeks') || '').trim();
        let ranges = raw ? weekRanges(raw) : [[get('w1') || 1, get('w2') || 16]];
        if (!ranges.length)
            throw Error(`第 ${i + 1} 条：无法识别周次 ${raw}`);
        for (const [w1, w2] of ranges)
            out.push(validate({ name: get('name'), room: get('room'), day: get('day'), p1: get('p1') ?? p[0], p2: get('p2') || p[1] || get('p1'), w1, w2, start: parseClock(get('start')), end: parseClock(get('end')) }, i));
    }
    catch (e) {
        errors.push(e.message);
    } }); const times = {}, conflicted = new Set(); for (const c of out) {
        if (!c.start)
            continue;
        for (let n = c.p1; n <= c.p2; n++) {
            const v = [c.start, c.end];
            if (times[n] && times[n].join() !== v.join())
                conflicted.add(n);
            else
                times[n] = v;
        }
    } for (const n of conflicted)
        delete times[n]; const sorted = Object.entries(times).sort((a, b) => +a[0] - +b[0]); for (let i = 1; i < sorted.length; i++) {
        const [k, v] = sorted[i], [prev, u] = sorted[i - 1];
        if (v[0] < u[1] && v.join() !== u.join()) {
            delete times[k];
            delete times[prev];
        }
    } return { rows: out, errors, times }; }
    function fromText(text) { text = text.replace(/^\uFEFF/, '').trim(); if (!text)
        throw Error('没有可导入的数据'); if (/<table[\s>]/i.test(text))
        return htmlRows(text); if (text[0] === '[' || text[0] === '{') {
        const d = JSON.parse(text), list = Array.isArray(d) ? d : d.classes;
        if (!Array.isArray(list))
            throw Error('JSON 需要课程数组或 classes 字段');
        let rows = [], errors = [];
        list.forEach((c, i) => { try {
            rows.push(validate(c, i));
        }
        catch (e) {
            errors.push(e.message);
        } });
        return { rows, errors };
    } return fromRows(table(text)); }
    /* Minimal XLSX reader: read first worksheet, shared and inline strings. No formulas/macros execute. */
    async function xlsx(buffer) {
        const b = new Uint8Array(buffer), v = new DataView(buffer);
        if (b.length > 8 * 1024 * 1024)
            throw Error('文件超过 8 MB');
        let end = -1;
        for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--)
            if (v.getUint32(i, true) === 0x06054b50) {
                end = i;
                break;
            }
        if (end < 0)
            throw Error('不是有效的 XLSX');
        const n = v.getUint16(end + 10, true);
        let pos = v.getUint32(end + 16, true);
        if (n > 2000)
            throw Error('文件内容过多');
        const entries = new Map(), dec = new TextDecoder();
        for (let i = 0; i < n; i++) {
            if (pos + 46 > b.length || v.getUint32(pos, true) !== 0x02014b50)
                throw Error('XLSX 目录损坏');
            const method = v.getUint16(pos + 10, true), size = v.getUint32(pos + 20, true), raw = v.getUint32(pos + 24, true), nl = v.getUint16(pos + 28, true), xl = v.getUint16(pos + 30, true), cl = v.getUint16(pos + 32, true), off = v.getUint32(pos + 42, true), name = dec.decode(b.slice(pos + 46, pos + 46 + nl));
            entries.set(name, { method, size, raw, off });
            pos += 46 + nl + xl + cl;
        }
        async function read(name) { const e = entries.get(name); if (!e)
            return null; if (e.raw > 12 * 1024 * 1024 || e.off + 30 > b.length || v.getUint32(e.off, true) !== 0x04034b50)
            throw Error('工作表过大或损坏'); const start = e.off + 30 + v.getUint16(e.off + 26, true) + v.getUint16(e.off + 28, true); if (start + e.size > b.length)
            throw Error('文件截断'); const data = b.slice(start, start + e.size); if (e.method === 0)
            return dec.decode(data); if (e.method !== 8)
            throw Error('不支持该压缩格式'); const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); let chunks = [], total = 0; while (true) {
            const x = await reader.read();
            if (x.done)
                break;
            total += x.value.length;
            if (total > 12 * 1024 * 1024) {
                await reader.cancel();
                throw Error('工作表解压过大');
            }
            chunks.push(x.value);
        } return new TextDecoder().decode(await new Blob(chunks).arrayBuffer()); }
        const parse = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.querySelector('parsererror'))
            throw Error('工作表 XML 无效'); return d; };
        let ss = [];
        const shared = await read('xl/sharedStrings.xml');
        if (shared)
            ss = [...parse(shared).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
        const sheet = [...entries.keys()].filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
        if (!sheet)
            throw Error('没有工作表');
        const d = parse(await read(sheet)), rows = [];
        for (const r of d.getElementsByTagName('row')) {
            const out = [];
            for (const c of r.getElementsByTagName('c')) {
                const letters = (c.getAttribute('r') || 'A').match(/^[A-Z]+/)?.[0] || 'A';
                let j = 0;
                for (const l of letters)
                    j = j * 26 + l.charCodeAt(0) - 64;
                if (j > 128)
                    continue;
                const t = c.getAttribute('t'), val = c.getElementsByTagName('v')[0]?.textContent ?? '';
                out[j - 1] = t === 's' ? ss[+val] ?? '' : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : val;
            }
            const rowIndex = Number(r.getAttribute('r') || rows.length + 1) - 1;
            if (rowIndex > 999)
                throw Error('工作表行号过大');
            rows[rowIndex] = Array.from({ length: out.length }, (_, i) => out[i] ?? '');
            if (rows.length > 1000)
                throw Error('最多导入 1000 行');
        }
        for (const m of d.getElementsByTagName('mergeCell')) {
            const ref = m.getAttribute('ref')?.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
            if (!ref)
                continue;
            const col = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
            let a = +ref[2] - 1, b = +ref[4] - 1, x = col(ref[1]), y = col(ref[3]);
            if (b > 999 || y > 127 || a < 0 || x < 0)
                continue;
            const val = rows[a]?.[x] ?? '';
            for (let i = a; i <= b; i++) {
                rows[i] ??= [];
                for (let j = x; j <= y; j++)
                    rows[i][j] = val;
            }
        }
        return fromRows(Array.from(rows, r => r || []));
    }
    const weekdays = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
    function weekRanges(value) { let s = String(value || '').replace(/第|周|\s/g, '').replace(/[～—–至到]/g, '-'); let odd = /单/.test(s), even = /双/.test(s); s = s.replace(/[()（）单双]/g, ''); let ns = []; for (const part of s.split(/[,，、;；]/)) {
        let m = part.match(/^(\d+)(?:-(\d+))?$/);
        if (!m)
            continue;
        let a = +m[1], b = +(m[2] || m[1]);
        if (a < 1 || b > 52 || a > b)
            continue;
        for (let i = a; i <= b; i++)
            if (!(odd && i % 2 === 0) && !(even && i % 2 === 1))
                ns.push(i);
    } let ranges = []; for (const n of [...new Set(ns)].sort((a, b) => a - b)) {
        let last = ranges.at(-1);
        if (last && last[1] + 1 === n)
            last[1] = n;
        else
            ranges.push([n, n]);
    } return ranges; }
    function normalizeText(s) { return String(s ?? '').replace(/\r/g, '').replace(/[０-９]/g, x => String(x.charCodeAt(0) - 65248 - 48)).replace(/[－—–～]/g, '-').replace(/：/g, ':').replace(/[【〔]/g, '[').replace(/[】〕]/g, ']'); }
    function gridDay(s) { const m = normalizeText(s).trim().match(/^(?:星期|周|礼拜)\s*([一二三四五六日天1-7])$/); return m ? dayNum(m[1]) : 0; }
    function periodInfo(s) { const t = normalizeText(s); let p = t.match(/第?\s*(\d{1,2})\s*(?:[-~至]\s*(\d{1,2}))?\s*节/); if (!p)
        return null; let a = +p[1], b = +(p[2] || p[1]); if (a < 1 || b > 13 || b < a)
        return null; const clock = t.match(/(\d{1,2}:\d{2})\s*[-~至]\s*(\d{1,2}:\d{2})/); return { p1: a, p2: b, ...(clock ? { start: clock[1].padStart(5, '0'), end: clock[2].padStart(5, '0') } : {}) }; }
    // A cell may contain several week-specific courses. Preserve source fragments for review.
    function cellCourses(text, day, period) { const t = normalizeText(text), lines = t.split(/\n+/).map(x => x.trim()).filter(Boolean), out = [], errors = []; let matched = 0; for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        let m = line.match(/(?:第\s*)?((?:\d{1,2}(?:\s*[-~至]\s*\d{1,2})?\s*[,，、]?\s*)+)周\s*(?:[（(]?(单|双)周?[）)]?)?/);
        if (!m)
            continue;
        matched++;
        let name = line.slice(0, m.index).trim() || lines[i - 1] || '';
        name = name.replace(/^[\[（(]?(?:理论|实践|实验)[\]）)]?$/, '').trim();
        const p = periodInfo(line.slice(m.index + m[0].length)) || period;
        let room = '';
        for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
            if (/\d+.*周/.test(lines[j]) || /课程设计|科研训练/.test(lines[j]) || j + 1 < lines.length && /\d+.*周/.test(lines[j + 1]))
                break;
            if (/教室|教学楼|楼|校区|^[A-Za-z]\d{2,}/.test(lines[j])) {
                room = lines[j].replace(/\[.*?\]/g, '').trim();
                break;
            }
        }
        const ranges = weekRanges(m[1] + (m[2] || ''));
        if (!name || !ranges.length || !p) {
            errors.push(`周${day}：未能完整识别「${line}」`);
            continue;
        }
        const timing = p.p1 === period?.p1 && p.p2 === period?.p2 ? { start: period.start, end: period.end } : {};
        for (const [w1, w2] of ranges)
            out.push({ name, day, p1: p.p1, p2: p.p2, w1, w2, room, ...timing });
    } if (!matched && t.trim() && !/^(?:无|空|—|-)$/.test(t.trim()))
        errors.push(`周${day}：无法提取周次「${t.slice(0, 90)}」`); return { rows: out, errors }; }
    function uniqueRows(rows) { let map = new Map(); for (const c of rows) {
        let k = JSON.stringify([c.name, c.day, c.p1, c.p2, c.w1, c.w2, c.room || '']);
        let old = map.get(k);
        if (!old || (!old.start && c.start))
            map.set(k, c);
    } return [...map.values()]; }
    function fromGrid(rows) { let head = -1, cols = []; for (let i = 0; i < Math.min(rows.length, 25); i++) {
        let a = rows[i].map((x, j) => [j, gridDay(x)]).filter(x => x[1]);
        if (a.length >= 2) {
            head = i;
            cols = a;
            break;
        }
    } if (head < 0)
        throw Error('未找到星期表头或课程明细字段'); let out = [], errors = [], times = {}; for (let i = head + 1; i < rows.length; i++) {
        let r = rows[i], period = null;
        for (let j = 0; j < cols[0][0]; j++) {
            period = periodInfo(r[j]);
            if (period)
                break;
        }
        if (!period)
            continue;
        if (period.start) {
            for (let n = period.p1; n <= period.p2; n++)
                times[n] = [period.start, period.end];
        }
        for (const [j, d] of cols) {
            if (!String(r[j] ?? '').trim())
                continue;
            let a = cellCourses(r[j], d, period);
            out.push(...a.rows);
            errors.push(...a.errors);
        }
    } if (cols.length < 7)
        errors.push('部分星期未出现在原始课表中，请检查是否缺页。'); out = uniqueRows(out); for (const c of out) {
        if (!c.start && times[c.p1] && times[c.p2]) {
            c.start = times[c.p1][0];
            c.end = times[c.p2][1];
        }
    } return { rows: out, errors, format: '周视图课表', times }; }
    function fromRows(rows) { for (let i = 0; i < Math.min(rows.length, 25); i++) {
        try {
            return fromDetail(rows.slice(i));
        }
        catch { }
    } return fromGrid(rows); }
    function htmlRows(html) { if (typeof document === 'undefined')
        throw Error('HTML 解析需要浏览器'); const t = document.createElement('template'); t.innerHTML = html; const tables = [...t.content.querySelectorAll('table')]; let best = null; for (const tbl of tables) {
        const grid = [];
        let ri = 0;
        for (const tr of tbl.rows) {
            if (!grid[ri])
                grid[ri] = [];
            let col = 0;
            for (const td of tr.cells) {
                while (grid[ri][col] !== undefined)
                    col++;
                const clone = td.cloneNode(true);
                clone.querySelectorAll('script,style,iframe,object,svg,img').forEach(e => e.remove());
                clone.querySelectorAll('br').forEach(e => e.replaceWith('\n'));
                clone.querySelectorAll('div,p,li').forEach(e => e.append('\n'));
                const value = clone.textContent.trim();
                let rs = Math.min(100, Math.max(1, td.rowSpan)), cs = Math.min(128, Math.max(1, td.colSpan));
                for (let a = 0; a < rs; a++) {
                    grid[ri + a] ??= [];
                    for (let b = 0; b < cs; b++)
                        grid[ri + a][col + b] = value;
                }
                col += cs;
            }
            ri++;
            if (ri > 1000)
                break;
        }
        try {
            const r = fromRows(grid.map(x => Array.from(x, y => y ?? '')));
            if (!best || r.rows.length > best.rows.length)
                best = r;
        }
        catch { }
    } if (!best)
        throw Error('HTML 中没有识别到课表。请在已登录的教务课表页面保存完整网页后重试。'); return { ...best, format: 'HTML 网页表格' }; }
    function spreadsheetXML(text) { const doc = new DOMParser().parseFromString(text, 'application/xml'); if (doc.querySelector('parsererror'))
        throw Error('XML 工作簿损坏'); const attr = (el, n) => [...el.attributes].find(a => a.localName === n)?.value; let best = null; for (const tab of [...doc.getElementsByTagNameNS('*', 'Table')].slice(0, 12)) {
        const rows = [];
        let i = 0;
        for (const tr of [...tab.children].filter(x => x.localName === 'Row')) {
            i = Number(attr(tr, 'Index') || i + 1);
            if (i > 1000)
                break;
            rows[i - 1] ??= [];
            let j = 0;
            for (const td of [...tr.children].filter(x => x.localName === 'Cell')) {
                j = Number(attr(td, 'Index') || j + 1);
                if (j > 128)
                    break;
                const val = [...td.children].find(x => x.localName === 'Data')?.textContent || '';
                let a = Math.min(100, Number(attr(td, 'MergeDown') || 0)), b = Math.min(127, Number(attr(td, 'MergeAcross') || 0));
                for (let r = i - 1; r <= Math.min(999, i - 1 + a); r++) {
                    rows[r] ??= [];
                    for (let c = j - 1; c <= Math.min(127, j - 1 + b); c++)
                        rows[r][c] = val;
                }
                j += b;
            }
        }
        try {
            const x = fromRows(Array.from(rows, r => r || []));
            if (!best || x.rows.length > best.rows.length)
                best = x;
        }
        catch { }
    } if (!best)
        throw Error('未识别到 XML 课表'); return { ...best, format: 'Excel XML 工作簿' }; }
    function decodeText(buffer) { const a = new Uint8Array(buffer); if (a[0] === 255 && a[1] === 254)
        return new TextDecoder('utf-16le').decode(buffer); if (a[0] === 254 && a[1] === 255)
        return new TextDecoder('utf-16be').decode(buffer); try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    }
    catch {
        return new TextDecoder('gb18030').decode(buffer);
    } }
    async function readFile(file) { if (file.size > 20 * 1024 * 1024)
        throw Error('文件超过 20 MB'); const b = await file.arrayBuffer(), a = new Uint8Array(b); const sig = (...x) => x.every((n, i) => a[i] === n); const text = () => decodeText(b); const local = async () => { const r = await fetch('/api/course-recognize', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: b, signal: AbortSignal.timeout(180000) }); const d = await r.json(); if (!r.ok)
        throw Error(d.error || '本地解析失败'); if (d.grids) {
        let best = null;
        for (const g of d.grids) {
            try {
                let x = fromRows(g);
                if (!best || x.rows.length > best.rows.length)
                    best = x;
            }
            catch { }
        }
        if (!best)
            throw Error('工作簿中未找到可识别课表');
        return { ...best, format: d.format };
    } return d; }; if (sig(0xD0, 0xCF, 0x11, 0xE0) || sig(0xFF, 0xD8) || sig(0x89, 0x50, 0x4E, 0x47) || sig(0x25, 0x50, 0x44, 0x46) || sig(0x42, 0x4D) || sig(0x52, 0x49, 0x46, 0x46))
        return local(); if (sig(0x50, 0x4B, 0x03, 0x04)) {
        try {
            return { ...await xlsx(b), format: 'Excel 工作簿' };
        }
        catch {
            return local();
        }
    } const t = text().replace(/^\uFEFF/, '').trim(); if (/<table[\s>]/i.test(t))
        return htmlRows(t); if (/<Workbook[\s>]/i.test(t))
        return spreadsheetXML(t); return { ...fromText(t), format: '文本表格' }; }
    const api = { fromText, fromRows, validate, xlsx, htmlRows, readFile, weekRanges, cellCourses, periodInfo, uniqueRows, template: '课程名称,星期,开始节,结束节,教室,起周,止周\n高等数学,周一,1,2,A101,1,16\n大学英语,周三,6,7,B203,1,16\n' };
    if (typeof module !== 'undefined' && module.exports)
        module.exports = api;
    else
        root.CourseImport = api;
})(globalThis);
