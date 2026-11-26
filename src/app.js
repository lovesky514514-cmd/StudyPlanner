(function () {
    "use strict";
    const KEY = "study-planner-test-v1";
    const $ = s => document.querySelector(s);
    const $$ = s => Array.from(document.querySelectorAll(s));
    /* 初始任务为空 / No seeded tasks */
    const MAIN_TASKS = [];
    const DAILY_SEED = [];
    const EMERGENCY_SUBJECTS = ["竞赛", "考试"];
    const SESSION_NAME = { morning: "上午", afternoon: "下午", evening: "晚上", any: "不限" };
    /* 初始课表为空 / No seeded courses */
    const TERM_KEY = "sp-test-term-start";
    function loadTermStart() {
        try {
            return localStorage.getItem(TERM_KEY) || "";
        }
        catch (e) {
            return "";
        }
    }
    function saveTermStart(v) {
        try {
            if (v)
                localStorage.setItem(TERM_KEY, v);
            else
                localStorage.removeItem(TERM_KEY);
        }
        catch (e) { }
    }
    let TERM_START = loadTermStart();
    const DEFAULT_PERIOD_TIMES = { 1: ["08:00", "08:45"], 2: ["08:55", "09:40"], 3: ["10:00", "10:45"], 4: ["10:55", "11:40"], 5: ["11:45", "12:30"], 6: ["14:30", "15:15"], 7: ["15:25", "16:10"], 8: ["16:20", "17:05"], 9: ["17:15", "18:00"], 10: ["18:20", "19:05"], 11: ["19:10", "19:55"], 12: ["20:05", "20:50"], 13: ["20:55", "21:40"] };
    // Keep school-specific period windows separately from the legacy defaults.
    function cleanPeriodTimes(value) { const out = {}; for (const [key, v] of Object.entries(value || {})) {
        const n = Number(key);
        if (Number.isInteger(n) && n >= 1 && n <= 13 && Array.isArray(v) && v.length === 2 && v.every(t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) && v[0] < v[1])
            out[n] = v.slice();
    } return out; }
    let schoolTimes = {};
    try {
        schoolTimes = cleanPeriodTimes(JSON.parse(localStorage.getItem('sp-school-period-times') || '{}'));
    }
    catch { }
    let PERIOD_TIMES = { ...DEFAULT_PERIOD_TIMES, ...schoolTimes };
    function setSchoolTimes(value) { schoolTimes = cleanPeriodTimes(value); PERIOD_TIMES = { ...DEFAULT_PERIOD_TIMES, ...schoolTimes }; try {
        localStorage.setItem('sp-school-period-times', JSON.stringify(schoolTimes));
    }
    catch { } }
    function defaultClasses() { return []; } /* 测试版：课程表默认空，由用户自己填 */
    const CLS_KEY = "sp-test-classes";
    const VAC_KEY = "sp-test-vacations";
    const MK_KEY = "sp-test-makeups";
    const PRESET_KEY = "sp-test-presets-v1";
    const ONBOARD_KEY = "sp-test-onboard-v1";
    const WELCOME_KEY = "sp-test-welcome-v1";
    function isWelcomeFirst() {
        try {
            return !localStorage.getItem(WELCOME_KEY);
        }
        catch (e) {
            return false;
        }
    }
    function markWelcomed() {
        try {
            localStorage.setItem(WELCOME_KEY, "1");
        }
        catch (e) { }
    }
    function isFirstRun() {
        try {
            return !localStorage.getItem(ONBOARD_KEY);
        }
        catch (e) {
            return false;
        }
    }
    function markOnboarded() {
        try {
            localStorage.setItem(ONBOARD_KEY, "1");
        }
        catch (e) { }
    }
    /* 校验课程节次，防止无效数据中断渲染。 / Validate periods before rendering. */
    function sanitizeClasses(arr) {
        if (!Array.isArray(arr))
            return [];
        const cl = (v, lo, hi, dflt) => { const n = Math.round(+v); return isNaN(n) ? dflt : Math.min(hi, Math.max(lo, n)); };
        /* 周次留空/填 0 = 没写，按默认（1 ~ 16 周）算，而不是当成第 1 周 */
        const wk = (v, dflt) => { const n = Math.round(+v); return (!n || isNaN(n)) ? dflt : Math.min(52, Math.max(1, n)); };
        return arr.filter(c => c && typeof c === "object").map(c => {
            const p1 = cl(c.p1, 1, 13, 1);
            return {
                day: cl(c.day, 1, 7, 1), p1: p1, p2: Math.max(p1, cl(c.p2, 1, 13, p1)),
                name: String(c.name == null ? "" : c.name), room: String(c.room == null ? "" : c.room),
                w1: wk(c.w1, 1), w2: wk(c.w2, 16), ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(c.start || '') && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.end || '') && c.start < c.end ? { start: c.start, end: c.end } : {})
            };
        }).filter(c => c.name);
    }
    let CLASSES = (function () {
        try {
            const a = JSON.parse(localStorage.getItem(CLS_KEY) || "null");
            if (Array.isArray(a))
                return sanitizeClasses(a);
        }
        catch (e) { }
        return defaultClasses();
    })();
    /* 假期：kind="holiday" 法定节假日（不上课，任务照排）；kind="leave" 放假模式（不上课也不排任务）
       老数据没有 kind 字段，按 leave 处理，行为与改动前一致 */
    let vacations = (function () {
        try {
            const a = JSON.parse(localStorage.getItem(VAC_KEY) || "[]");
            if (Array.isArray(a))
                return a;
        }
        catch (e) { }
        return [];
    })();
    /* 调课/补课：某一天改上周几的课（调休上班日常见），如 2026-10-10（周六）补周三的课 */
    let makeups = (function () {
        try {
            const a = JSON.parse(localStorage.getItem(MK_KEY) || "[]");
            if (Array.isArray(a))
                return a;
        }
        catch (e) { }
        return [];
    })();
    function saveClasses() { try {
        localStorage.setItem(CLS_KEY, JSON.stringify(CLASSES));
    }
    catch (e) { } }
    function saveVacations() { try {
        localStorage.setItem(VAC_KEY, JSON.stringify(vacations));
    }
    catch (e) { } }
    function saveMakeups() { try {
        localStorage.setItem(MK_KEY, JSON.stringify(makeups));
    }
    catch (e) { } }
    /* 内置预设：依据《国务院办公厅关于2026年部分节假日安排的通知》
       中秋 9/25(五)-9/27(日)、国庆 10/1(四)-10/7(三)、元旦 2027/1/1(五)-1/3(日)
       调休上班：9/20(周日)、10/10(周六) —— 校区按周三课表补课 */
    function presetHolidays() {
        return [
            { from: "2026-09-25", to: "2026-09-27", name: "中秋节", kind: "holiday", preset: true },
            { from: "2026-10-01", to: "2026-10-07", name: "国庆节", kind: "holiday", preset: true },
            { from: "2027-01-01", to: "2027-01-03", name: "元旦", kind: "holiday", preset: true }
        ];
    }
    function presetMakeups() {
        return [
            { date: "2026-10-10", day: 3, name: "调休上班，补周三的课", preset: true }
        ];
    }
    /* 只注入一次；用户删掉后不再自动复活（可在弹窗里点「恢复内置」重新加回） */
    function applyPresets() {
        return; /* 测试版：完全禁用内置预设 */
        let done = null;
        try {
            done = localStorage.getItem(PRESET_KEY);
        }
        catch (e) { }
        if (done)
            return;
        presetHolidays().forEach(h => {
            if (!vacations.some(v => v.from === h.from && v.to === h.to))
                vacations.push(h);
        });
        presetMakeups().forEach(m => {
            if (!makeups.some(x => x.date === m.date))
                makeups.push(m);
        });
        saveVacations();
        saveMakeups();
        try {
            localStorage.setItem(PRESET_KEY, "1");
        }
        catch (e) { }
    }
    function dropPresets() {
        vacations = vacations.filter(v => !v.preset);
        makeups = makeups.filter(m => !m.preset);
        saveVacations();
        saveMakeups();
    }
    function restorePresets() {
        toast("未内置节假日预设");
        return;
        applyPresets();
        presetHolidays().forEach(h => {
            if (!vacations.some(v => v.from === h.from && v.to === h.to))
                vacations.push(h);
        });
        presetMakeups().forEach(m => {
            if (!makeups.some(x => x.date === m.date))
                makeups.push(m);
        });
        saveVacations();
        saveMakeups();
    }
    function vacAt(key) {
        return vacations.find(x => x.from && x.to && key >= x.from && key <= x.to) || null;
    }
    function vacationName(key) {
        const v = vacAt(key);
        return v ? (v.name || "假期") : null;
    }
    /* 是否停课：落在任何假期区间内都停课 */
    function skipsClass(key) { return !!vacAt(key); }
    /* 是否连循环/冲刺任务也不排：仅「放假模式」，法定节假日仍照常排 */
    function skipsPlanning(key) {
        const v = vacAt(key);
        return !!v && (v.kind || "leave") !== "holiday";
    }
    function makeupOn(key) {
        return makeups.filter(m => m.date === key).sort((a, b) => a.day - b.day)[0] || null;
    }
    function makeupLabel(m) { return m && m.day ? ("补周" + "一二三四五六日".charAt(m.day - 1) + "的课") : ""; }
    /* 自动备份 / Automatic backups */
    const SNAP_KEY = "sp-test-snaps";
    const LAST_EXPORT_KEY = "sp-test-lastExport";
    const IDB_NAME = "sp-test-fs";
    const MAX_SNAPS = 10;
    const SUPPORT_FS = typeof window.showSaveFilePicker === "function";
    /* 桌面壳（exe）会注入 window.desktopAPI，此时数据直接读写本地文件 */
    const IS_DESKTOP = !!(window.desktopAPI && window.desktopAPI.isDesktop);
    let desktopInfo = null;
    let dtTimer = null;
    let fileHandle = null;
    let pendingHandle = null;
    let writeTimer = null;
    let lastSnapAt = 0;
    let bootMsg = "";
    function idb() {
        return new Promise((res, rej) => {
            try {
                const r = indexedDB.open(IDB_NAME, 1);
                r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("kv"))
                    r.result.createObjectStore("kv"); };
                r.onsuccess = () => res(r.result);
                r.onerror = () => rej(r.error);
            }
            catch (e) {
                rej(e);
            }
        });
    }
    function idbSet(k, v) {
        return idb().then(db => new Promise((res, rej) => {
            const tx = db.transaction("kv", "readwrite");
            tx.objectStore("kv").put(v, k);
            tx.oncomplete = () => res(true);
            tx.onerror = () => rej(tx.error);
        })).catch(() => false);
    }
    function idbGet(k) {
        return idb().then(db => new Promise((res, rej) => {
            const tx = db.transaction("kv", "readonly");
            const rq = tx.objectStore("kv").get(k);
            rq.onsuccess = () => res(rq.result);
            rq.onerror = () => rej(rq.error);
        })).catch(() => null);
    }
    /* 快照存的是「改动前」那一份，所以恢复 = 撤销上一步 */
    function pushSnap() {
        const now = Date.now();
        if (now - lastSnapAt < 40000)
            return;
        lastSnapAt = now;
        let prev = null;
        try {
            prev = localStorage.getItem(KEY);
        }
        catch (e) {
            return;
        }
        if (!prev)
            return;
        let list = null;
        try {
            const d = JSON.parse(prev);
            list = Array.isArray(d) ? d : (d && d.tasks);
        }
        catch (e) {
            return;
        }
        if (!Array.isArray(list) || !list.length)
            return;
        let snaps = [];
        try {
            snaps = JSON.parse(localStorage.getItem(SNAP_KEY) || "[]");
        }
        catch (e) {
            snaps = [];
        }
        if (!Array.isArray(snaps))
            snaps = [];
        snaps.unshift({ at: new Date().toISOString(), n: list.length, tasks: list });
        while (snaps.length > MAX_SNAPS)
            snaps.pop();
        while (snaps.length) {
            try {
                localStorage.setItem(SNAP_KEY, JSON.stringify(snaps));
                return;
            }
            catch (e) {
                snaps.pop();
            }
        }
        try {
            localStorage.removeItem(SNAP_KEY);
        }
        catch (e) { }
    }
    function listSnaps() {
        try {
            const a = JSON.parse(localStorage.getItem(SNAP_KEY) || "[]");
            return Array.isArray(a) ? a : [];
        }
        catch (e) {
            return [];
        }
    }
    function fmtWhen(iso) {
        const d = new Date(iso);
        if (isNaN(d))
            return String(iso);
        const diff = Math.floor((Date.now() - d.getTime()) / 1000);
        if (diff < 60)
            return "刚刚";
        if (diff < 3600)
            return Math.floor(diff / 60) + " 分钟前";
        if (diff < 86400)
            return Math.floor(diff / 3600) + " 小时前";
        const p = n => String(n).padStart(2, "0");
        return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    }
    function daysSinceExport() {
        let last = 0;
        try {
            last = parseInt(localStorage.getItem(LAST_EXPORT_KEY) || "0", 10);
        }
        catch (e) { }
        if (!last)
            return -1;
        return Math.floor((Date.now() - last) / 86400000);
    }
    function markExported() {
        try {
            localStorage.setItem(LAST_EXPORT_KEY, String(Date.now()));
        }
        catch (e) { }
    }
    function snapshotJSON() {
        return JSON.stringify({ version: 5, exportedAt: new Date().toISOString(), tasks: tasks, classes: CLASSES, vacations: vacations, makeups: makeups, termStart: TERM_START, periodTimes: schoolTimes, profile: modernProfile, sessions: modernSessions }, null, 2);
    }
    async function permOK(h, ask) {
        try {
            const q = await h.queryPermission({ mode: "readwrite" });
            if (q === "granted")
                return true;
            if (ask && q === "prompt")
                return (await h.requestPermission({ mode: "readwrite" })) === "granted";
            return false;
        }
        catch (e) {
            return false;
        }
    }
    async function writeFile() {
        if (!fileHandle)
            return false;
        if (!(await permOK(fileHandle, false))) {
            fileHandle = null;
            renderBackup();
            return false;
        }
        try {
            const w = await fileHandle.createWritable();
            await w.write(snapshotJSON());
            await w.close();
            markExported();
            return true;
        }
        catch (e) {
            return false;
        }
    }
    function scheduleWrite() {
        if (!fileHandle)
            return;
        clearTimeout(writeTimer);
        writeTimer = setTimeout(async () => {
            const ok = await writeFile();
            renderBackup();
            if (ok)
                toast("已自动写入备份文件");
        }, 1500);
    }
    async function bindBackupFile() {
        if (!SUPPORT_FS) {
            toast("这个浏览器不支持自动写入，请用「导出备份」手动保存");
            return;
        }
        let h = null;
        try {
            h = await window.showSaveFilePicker({
                suggestedName: "学习计划备份.json",
                types: [{ description: "JSON 备份文件", accept: { "application/json": [".json"] } }]
            });
        }
        catch (e) {
            return;
        }
        fileHandle = h;
        await idbSet("handle", h);
        try {
            const f = await h.getFile();
            const txt = await f.text();
            const d = JSON.parse(txt);
            const list = Array.isArray(d) ? d : (d && d.tasks);
            if (Array.isArray(list) && (list.length || d.profile)) {
                if (confirm("这个备份文件里已有 " + list.length + " 条任务。\n点「确定」用它恢复（覆盖当前的 " + tasks.length + " 条），点「取消」保留当前数据。")) {
                    tasks = normalize(list);
                    restoreModern(d);
                    render();
                    toast("已从备份文件恢复");
                }
            }
        }
        catch (e) { }
        const ok = await writeFile();
        renderBackup();
        toast(ok ? "已绑定备份文件，之后每次改动会自动写入" : "已绑定，但写入失败 —— 看看文件是不是被占用了");
    }
    async function resumeBinding() {
        if (!SUPPORT_FS)
            return;
        try {
            const h = await idbGet("handle");
            if (!h)
                return;
            if (await permOK(h, false))
                fileHandle = h;
            else
                pendingHandle = h;
        }
        catch (e) { }
    }
    async function reconnect() {
        const h = pendingHandle || await idbGet("handle");
        if (!h) {
            toast("没找到之前的备份文件，请重新选择");
            return;
        }
        if (await permOK(h, true)) {
            fileHandle = h;
            pendingHandle = null;
            await idbSet("handle", h);
            const ok = await writeFile();
            renderBackup();
            toast(ok ? "已恢复自动备份" : "已连接，但写入失败");
        }
        else
            toast("授权没通过，再试一次");
    }
    // Save complete state to the local service; only report success on acknowledgement.
    let backupTimer, backupInFlight = false, backupQueued = null, backupFingerprint = '', backupReady = false, backupLast = '';
    function backupStatus(text, kind = '') { const el = $('#autoBackupStatus'); if (el) {
        el.className = 'backup-status ' + kind;
        el.querySelector('span').textContent = text;
    } }
    function renderBackup() { const bar = $('#backupBar'); if (bar)
        bar.innerHTML = ''; }
    function queueBackup() { if (!backupReady)
        return; const data = JSON.parse(snapshotJSON()); delete data.exportedAt; const fingerprint = JSON.stringify(data); if (fingerprint === backupFingerprint && !backupQueued)
        return; backupQueued = { data, fingerprint }; clearTimeout(backupTimer); backupTimer = setTimeout(flushBackup, 450); }
    async function flushBackup() { clearTimeout(backupTimer); if (backupInFlight || !backupQueued)
        return; const item = backupQueued; backupQueued = null; backupInFlight = true; backupStatus('正在自动备份'); try {
        const r = await fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000), body: JSON.stringify(item.data) });
        const d = await r.json();
        if (!r.ok || !d.at)
            throw Error('备份失败');
        backupFingerprint = item.fingerprint;
        backupLast = d.at;
        backupStatus('已自动备份 · ' + fmtWhen(d.at), 'ok');
    }
    catch (e) {
        backupQueued = backupQueued || item;
        backupStatus('本地已保存 · 备份待重试', 'error');
    }
    finally {
        backupInFlight = false;
        if (backupQueued && backupQueued !== item)
            backupTimer = setTimeout(flushBackup, 450);
    } }
    async function initializeBackup() { try {
        const r = await fetch('/api/backup', { cache: 'no-store', signal: AbortSignal.timeout(3500) });
        if (r.ok) {
            const d = await r.json();
            if (d.data && Array.isArray(d.data.tasks)) {
                const local = localStorage.getItem(KEY);
                if (!local) {
                    tasks = normalize(d.data.tasks);
                    restoreModern(d.data);
                    CLASSES = sanitizeClasses(d.data.classes || []);
                    vacations = d.data.vacations || [];
                    makeups = d.data.makeups || [];
                    saveClasses();
                    saveVacations();
                    saveMakeups();
                }
                backupLast = d.at || '';
            }
        }
    }
    catch (e) { }
    finally {
        backupReady = true;
        render();
        queueBackup();
        $('.wrap')?.removeAttribute('inert');
        if (!modernProfile.configured && !localStorage.getItem('sp-v32-profile-skipped'))
            modern.profileStart(true);
        else if (!localStorage.getItem('sp-studio-guide-v3'))
            startCoach(false);
    } }
    function openBackupPanel() {
        const snaps = listSnaps();
        const rows = snaps.length
            ? snaps.map((sn, i) => '<div class="snap' + (i === 0 ? " snapnow" : "") + '">'
                + '<div class="meta"><div>' + fmtWhen(sn.at) + (i === 0 ? " · 最近一次" : "") + '</div>'
                + '<div class="sb">' + sn.n + ' 条任务</div></div>'
                + '<button class="btn sm" data-restore="' + i + '">恢复到这个点</button></div>').join("")
            : '<div class="hint">还没有自动快照。改动几次任务后，这里会列出最近 10 个可回退的时间点。</div>';
        let fsBlock = SUPPORT_FS
            ? '<div class="bkrow"><div class="t">' + (fileHandle ? "自动备份：已开启" : "自动备份：未开启") + '</div>'
                + '<div class="d">' + (fileHandle
                ? ('改动会静默写入 <b>' + esc(fileHandle.name || "备份文件") + '</b>。这个才是真正的保险 —— 即使清了浏览器缓存、换了电脑，只要文件还在就能恢复。')
                : ('选一个 JSON 文件绑定（放桌面或网盘里都行），之后所有改动会自动写进去，不用再手动导出。' + (pendingHandle ? "（上次绑定的文件还在，点「重新连接」即可）" : ""))) + '</div>'
                + '<div class="acts">' + (fileHandle
                ? '<button class="btn sm" data-bkact="write">立即写入一次</button><button class="btn sm" data-bkact="rebind">换一个文件</button><button class="btn sm danger" data-bkact="unbind">断开</button>'
                : ('<button class="btn sm primary" data-bkact="bind">选择备份文件</button>' + (pendingHandle ? '<button class="btn sm" data-bkact="reconnect">重新连接</button>' : ""))) + '</div></div>'
            : '<div class="bkrow"><div class="t">自动备份：当前浏览器不支持</div>'
                + '<div class="d">自动写入文件需要 Chrome / Edge 这类支持 File System Access 的浏览器。现在可以先用「导出备份」手动存一份 JSON。</div>'
                + '<div class="acts"><button class="btn sm" data-bkact="export">导出备份文件</button></div></div>';
        if (IS_DESKTOP) {
            fsBlock = '<div class="bkrow"><div class="t">数据文件：' + esc((desktopInfo && desktopInfo.path) || "学习计划数据.json") + '</div>'
                + '<div class="d">所有改动会自动写进这个文件，和 exe 放在同一个文件夹里。把它复制一份到网盘或 U 盘就是完整备份；换电脑时把这个文件拷到新电脑的 exe 旁边即可。</div>'
                + '<div class="acts"><button class="btn sm" data-bkact="folder">打开所在文件夹</button>'
                + '<button class="btn sm" data-bkact="saveas">另存一份备份</button></div></div>';
        }
        $("#bkBody").innerHTML = fsBlock
            + '<div class="bkrow"><div class="t">自动快照</div>'
            + '<div class="d">每次改动前会自动留一份快照（最多 10 个）。误删任务或改错了，可以一键回到之前的任何一个时间点。</div>'
            + '<div style="margin-top:10px">' + rows + '</div></div>'
            + '<div class="bkrow"><div class="t">从别处恢复</div>'
            + '<div class="d">别的设备导出的备份文件，用「导入文件」读回来即可覆盖当前数据。</div>'
            + '<div class="acts"><button class="btn sm" data-bkact="import">导入备份文件</button></div></div>';
        Array.from($("#bkBody").querySelectorAll("[data-restore]")).forEach(b => {
            b.addEventListener("click", () => {
                const i = parseInt(b.dataset.restore, 10);
                const sn = listSnaps()[i];
                if (!sn)
                    return;
                if (!confirm("回到 " + fmtWhen(sn.at) + " 的状态（" + sn.n + " 条任务）？当前数据会被替换。"))
                    return;
                pushSnap();
                tasks = normalize(sn.tasks);
                closeMask("backupMask");
                render();
                toast("已恢复");
            });
        });
        Array.from($("#bkBody").querySelectorAll("[data-bkact]")).forEach(b => {
            b.addEventListener("click", async () => {
                const a = b.dataset.bkact;
                if (a === "bind" || a === "rebind") {
                    closeMask("backupMask");
                    await bindBackupFile();
                }
                else if (a === "reconnect") {
                    await reconnect();
                    openBackupPanel();
                }
                else if (a === "write") {
                    const ok = await writeFile();
                    toast(ok ? "已写入备份文件" : "写入失败");
                    openBackupPanel();
                }
                else if (a === "unbind") {
                    if (confirm("断开后改动就不再自动写入文件了，确定？")) {
                        fileHandle = null;
                        pendingHandle = null;
                        clearTimeout(writeTimer);
                        await idbSet("handle", null);
                        renderBackup();
                        openBackupPanel();
                        toast("已断开");
                    }
                }
                else if (a === "export") {
                    doExport();
                }
                else if (a === "saveas") {
                    desktopSaveAs();
                }
                else if (a === "folder") {
                    if (window.desktopAPI)
                        window.desktopAPI.openFolder();
                }
                else if (a === "import") {
                    closeMask("backupMask");
                    $("#fileInput").click();
                }
            });
        });
        $("#backupMask").classList.add("on");
    }
    /* 桌面版：数据直接落到 exe 旁边的 JSON 文件 */
    function desktopPull() {
        if (!IS_DESKTOP)
            return;
        try {
            const p = window.desktopAPI.dataPath();
            if (p && p.then)
                p.then(info => { desktopInfo = info; renderBackup(); }).catch(() => { });
        }
        catch (e) { }
        try {
            const p = window.desktopAPI.loadData();
            if (p && p.then)
                p.then(txt => {
                    try {
                        const d = JSON.parse(txt || "");
                        const list = Array.isArray(d) ? d : (d && d.tasks);
                        /* 数据文件是全量快照：课程表 / 节假日 / 调课一并恢复，否则换了机器会丢设定 */
                        if (d && !Array.isArray(d)) {
                            if (Array.isArray(d.classes)) {
                                CLASSES = sanitizeClasses(d.classes);
                                saveClasses();
                            }
                            if (Array.isArray(d.vacations)) {
                                vacations = d.vacations;
                                saveVacations();
                            }
                            if (Array.isArray(d.makeups)) {
                                makeups = d.makeups;
                                saveMakeups();
                            }
                        }
                        if (Array.isArray(list)) {
                            restoreModern(d);
                            tasks = normalize(list);
                            render();
                            toast("已从本地数据文件载入");
                        }
                    }
                    catch (e) { }
                }).catch(() => { });
        }
        catch (e) { }
    }
    function desktopPush() {
        if (!IS_DESKTOP)
            return;
        clearTimeout(dtTimer);
        dtTimer = setTimeout(() => {
            try {
                const p = window.desktopAPI.saveData(snapshotJSON());
                if (p && p.then)
                    p.then(r => {
                        if (r && r.ok) {
                            markExported();
                            renderBackup();
                        }
                    }).catch(() => { });
            }
            catch (e) { }
        }, 600);
    }
    function desktopSaveAs() {
        if (!IS_DESKTOP) {
            doExport();
            return;
        }
        try {
            const p = window.desktopAPI.pickExport(snapshotJSON());
            if (p && p.then)
                p.then(r => {
                    if (r && r.ok) {
                        markExported();
                        renderBackup();
                        toast("已保存到 " + (r.path || "指定位置"));
                    }
                }).catch(() => { });
        }
        catch (e) { }
    }
    function doExport() {
        if (IS_DESKTOP) {
            desktopSaveAs();
            return;
        }
        const blob = new Blob([snapshotJSON()], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "学习计划备份-" + toKey(today()) + ".json";
        a.click();
        URL.revokeObjectURL(a.href);
        markExported();
        renderBackup();
        toast("备份已下载");
    }
    let tasks = load();
    let scope = "today";
    let activeModule = "today";
    const savedModern = readModern();
    let modernProfile = cleanProfile(savedModern.profile), modernSessions = cleanSessions(savedModern.sessions);
    let dailyExpanded = false; /* 每日任务：默认只展示「今天」这一张日程卡，点展开才看未来 7 天 */
    let rightTab = "daily"; /* 右栏页签：daily=每日循环任务 / long=长期任务，默认显示循环 */
    let filter = { subject: "", status: "", priority: "", keyword: "" };
    let schedOffset = 0; /* 日程起始偏移（天），负数=回看过去的周 */
    let monthOffset = 0; /* 月度总结月偏移 */
    let editingId = null;
    let openSubs = new Set();
    let pickTarget = null;
    let draftSubs = [];
    let dragSpec = ""; /* 正在拖拽的任务块：kind|taskId|旧日期|旧开始时间 */
    let focus = null; /* 专注计时：{id, subId, title, parent, need, ms, running, lastAt, date, warned} */
    /* 数据存储 / Storage */
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function normalize(list) {
        list = list.filter(t => t && typeof t === "object" && typeof t.title === "string");
        list.forEach(t => {
            if (!t.kind)
                t.kind = "long";
            if (!t.id)
                t.id = uid();
            if (t.kind === "daily") {
                if (t.session == null)
                    t.session = "any";
                if (t.need == null)
                    t.need = 60;
                if (t.offset == null)
                    t.offset = 0;
                if (!Array.isArray(t.doneDates))
                    t.doneDates = [];
                if (!Array.isArray(t.pins))
                    t.pins = [];
                if (!Array.isArray(t.skipDates))
                    t.skipDates = [];
                if (!Array.isArray(t.logs))
                    t.logs = [];
            }
            else {
                if (!Array.isArray(t.subtasks))
                    t.subtasks = [];
                if (!Array.isArray(t.pins))
                    t.pins = [];
                if (!Array.isArray(t.skipDates))
                    t.skipDates = [];
            }
        });
        return list;
    }
    function buildFresh() {
        return normalize(MAIN_TASKS.map(t => Object.assign({ id: uid(), kind: "long" }, t))
            .concat(DAILY_SEED.map(t => Object.assign({ id: uid(), kind: "daily", doneDates: [], status: "todo", priority: "P1", subject: "每日循环" }, t))));
    }
    function load() {
        try {
            const raw = localStorage.getItem(KEY);
            if (raw) {
                const d = JSON.parse(raw);
                const list = Array.isArray(d) ? d : (d && d.tasks);
                if (Array.isArray(list))
                    return normalize(list);
            }
        }
        catch (e) {
            try {
                const sn = JSON.parse(localStorage.getItem(SNAP_KEY) || "[]");
                if (sn.length && Array.isArray(sn[0].tasks) && sn[0].tasks.length) {
                    bootMsg = "主数据读取失败，已自动从最近一次快照恢复";
                    return normalize(sn[0].tasks);
                }
            }
            catch (e2) { }
            bootMsg = "主数据读取失败，已回到初始状态";
        }
        /* 迁移旧版本：保留已完成/进行中的长期任务，以及每日打卡记录 */
        const kept = [];
        ["study-planner-v4", "study-planner-v3", "study-planner-v2"].forEach(k => {
            try {
                const raw = localStorage.getItem(k);
                if (!raw)
                    return;
                const d = JSON.parse(raw);
                const list = Array.isArray(d) ? d : (d && d.tasks);
                if (!list)
                    return;
                list.forEach(t => {
                    if (!t.kind)
                        t.kind = "long";
                    if (t.kind === "daily") {
                        const ref = DAILY_SEED.find(s => s.title === t.title);
                        if (ref) {
                            const exist = kept.find(x => x.kind === "daily" && x.title === t.title);
                            const merged = Object.assign({}, ref, t, { id: exist ? exist.id : (t.id || uid()), kind: "daily" });
                            if (exist)
                                Object.assign(exist, merged);
                            else
                                kept.push(merged);
                        }
                        return;
                    }
                    if (t.status === "done" || t.status === "doing" || (t.subtasks && t.subtasks.length)) {
                        t.preserved = true;
                        kept.push(t);
                    }
                });
            }
            catch (e) { }
        });
        return normalize(buildFresh().concat(kept));
    }
    function save() {
        if (!backupReady)
            return;
        pushSnap();
        try {
            localStorage.setItem(KEY, snapshotJSON());
        }
        catch (e) {
            toast("保存失败：浏览器存储不可用");
            return;
        }
        scheduleWrite();
        desktopPush();
        queueBackup();
    }
    /* 日期工具 / Dates */
    function pad(n) { return n < 10 ? "0" + n : "" + n; }
    function toKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
    function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
    function dayNum(d) { return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
    function startOfWeek(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
    function parseDate(str) {
        if (!str)
            return "";
        const s = String(str).trim();
        if (!s)
            return "";
        const now = today();
        let m;
        if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)))
            return m[1] + "-" + pad(+m[2]) + "-" + pad(+m[3]);
        if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})$/)))
            return now.getFullYear() + "-" + pad(+m[1]) + "-" + pad(+m[2]);
        if ((m = s.match(/^(\d{1,2})月(\d{1,2})[日号]?$/)))
            return now.getFullYear() + "-" + pad(+m[1]) + "-" + pad(+m[2]);
        if (s === "今天" || s === "今日")
            return toKey(now);
        if (s === "明天" || s === "明日")
            return toKey(addDays(now, 1));
        if (s === "后天")
            return toKey(addDays(now, 2));
        const d = new Date(s);
        if (!isNaN(d.getTime()))
            return toKey(d);
        return "";
    }
    function fmt(key) { if (!key)
        return ""; const p = key.split("-"); return (+p[1]) + "月" + (+p[2]) + "日"; }
    function daysUntil(key) { if (!key)
        return null; return Math.round((new Date(key + "T00:00:00") - today()) / 86400000); }
    function isOverdue(t) { return t.status !== "done" && t.due && daysUntil(t.due) < 0; }
    /* 课程与排程 / Scheduling */
    function termWeek(d) {
        if (!TERM_START)
            return null;
        const t = new Date(TERM_START + "T00:00:00");
        if (isNaN(t.getTime()))
            return null;
        return Math.floor((dayNum(d) - dayNum(t)) / 7) + 1;
    }
    function classesOn(key) {
        const d = new Date(key + "T00:00:00");
        const wk = termWeek(d);
        if (wk === null || wk < 1 || wk > 52)
            return [];
        /* 节假日/放假：这一天没课 */
        if (skipsClass(key))
            return [];
        /* 调课日：按被补的那一天的课表上课（如周六补周三） */
        const mk = makeupOn(key);
        const day = mk ? mk.day : (((d.getDay() + 6) % 7) + 1);
        return CLASSES.filter(c => c.day === day && wk >= c.w1 && wk <= c.w2)
            .map(c => {
            const t1 = PERIOD_TIMES[c.p1], t2 = PERIOD_TIMES[c.p2];
            if (!t1 || !t2)
                return null; /* 节次非法 → 跳过这门课，宁可少画一门也不能让渲染崩掉 */
            const start = c.start || t1[0], end = c.end || t2[1];
            const slots = Array.from({ length: c.p2 - c.p1 + 1 }, (_, i) => schoolTimes[c.p1 + i]);
            const blocks = slots.every(Boolean) && slots[0][0] === start && slots.at(-1)[1] === end ? [...new Map(slots.map(t => [t.join(), t])).values()] : [[start, end]];
            return { name: c.name, room: c.room, start, end, blocks, p1: c.p1, p2: c.p2, makeup: !!mk };
        })
            .filter(Boolean);
    }
    function mins(hm) { const p = hm.split(":"); return (+p[0]) * 60 + (+p[1]); }
    function addHM(hm, n) { const t = mins(hm) + n; return pad(Math.floor(t / 60) % 24) + ":" + pad(t % 60); }
    function sessionOf(hm) { return hm < "12:30" ? "morning" : (hm < "18:00" ? "afternoon" : "evening"); }
    function freeBlocks(key) {
        if (skipsPlanning(key))
            return [];
        const windows = [[480, 750], [870, 1080], [1140, 1300]];
        return StudyCore.subtract(windows, classesOn(key).flatMap(c => c.blocks.map(t => t.map(mins)))).map(([a, b]) => [StudyCore.hm(a), StudyCore.hm(b)]);
    }
    function hoursOf(b) { return b.reduce((s, x) => s + (mins(x[1]) - mins(x[0])) / 60, 0); }
    function pinNeed(t, p) { const sub = (t.subtasks || []).find(s => s.id === p.subId); return StudyCore.duration(p.planMin || p.min || sub?.min || (t.kind === 'daily' ? t.need : 60) || 60); }
    function availablePins(key, exclude) { let avail = freeBlocks(key).map(b => b.map(mins)); let used = 0; for (const t of tasks)
        for (const p of t.pins || []) {
            if (p.date !== key || p === exclude)
                continue;
            const n = pinNeed(t, p), st = StudyCore.minute(p.start);
            avail = StudyCore.subtract(avail, [[st, st + n]]);
            used += n;
        } return { avail, used }; }
    function canPin(key, start, need, exclude) { const p = availablePins(key, exclude); return StudyCore.fits(p.avail, StudyCore.minute(start), need) && p.used + need <= modernProfile.dailyBudgetMinutes; }
    function planDays(horizon, offset) {
        const tk = addDays(today(), offset || 0), realToday = toKey(today()), out = [], unplaced = [];
        for (let i = 0; i < horizon; i++) {
            const date = addDays(tk, i), key = toKey(date), v = vacAt(key), free = freeBlocks(key);
            out.push({ key, date, week: termWeek(date), cls: classesOn(key), vac: v ? (v.name || '假期') : null, vacKind: v ? (v.kind || 'leave') : null, skipPlan: skipsPlanning(key), mk: makeupOn(key), free: free.map(b => ({ start: b[0], end: b[1] })), avail: free.map(b => b.map(mins)), remaining: modernProfile.dailyBudgetMinutes, items: [], pins: [] });
        }
        const reject = (t, d, need, reason, pin) => unplaced.push({ t, key: d.key, need, reason, pin });
        function put(t, d, n, done, extra = {}) { n = StudyCore.duration(n); const session = t.session && t.session !== 'any' ? t.session : modernProfile.session; const start = StudyCore.choose(d.avail, n, session); if (start === null || (!done && d.remaining < n)) {
            reject(t, d, n, start === null ? '没有足够空闲时间' : '超出每日预算');
            return;
        } d.avail = StudyCore.reserve(d.avail, start, n); d.remaining -= n; d.items.push({ t, done, block: { start: StudyCore.hm(start), end: StudyCore.hm(start + n) }, key: d.key, ...extra }); }
        for (const t of tasks)
            for (const p of t.pins || []) {
                const d = out.find(x => x.key === p.date);
                if (!d)
                    continue;
                const n = pinNeed(t, p), st = StudyCore.minute(p.start), next = StudyCore.reserve(d.avail, st, n);
                if (!next) {
                    reject(t, d, n, '手动时段冲突或超出可用时间', p);
                    continue;
                }
                d.avail = next;
                d.remaining -= n;
                d.pins.push({ t, pin: p, start: p.start, end: StudyCore.hm(st + n) });
            }
        const sorted = tasks.slice().sort((a, b) => ({ P0: 0, P1: 1, P2: 2 }[a.priority] ?? 1) - ({ P0: 0, P1: 1, P2: 2 }[b.priority] ?? 1) || String(a.due || '9999').localeCompare(String(b.due || '9999')));
        for (const t of sorted) {
            for (const d of out) {
                if ((t.pins || []).some(p => p.date === d.key) || (t.skipDates || []).includes(d.key))
                    continue;
                let eligible = false, done = false, n = 60, extra = {};
                if (t.kind === 'daily') {
                    done = (t.doneDates || []).includes(d.key);
                    n = t.need || 60;
                    if (t.cycleDays === 0)
                        eligible = t.plannedDate === d.key || done;
                    else {
                        const cycle = Math.max(1, t.cycleDays || 3), hist = (t.doneDates || []).concat(t.skipDates || []).slice().sort(), anchor = t.createdDate || hist.at(-1) || toKey(addDays(today(), t.offset || 0));
                        const diff = Math.round((Date.parse(d.key) - Date.parse(anchor)) / 86400000);
                        eligible = done || (diff >= 0 && diff % cycle === 0);
                    }
                }
                else if (t.status !== 'done' && EMERGENCY_SUBJECTS.includes(t.subject) && t.due && daysUntil(t.due) <= 7 && d.key <= t.due && d.key >= (t.start || realToday)) {
                    eligible = true;
                    n = t.subject === '竞赛' ? 120 : 90;
                    done = (t.completedDays || []).includes(d.key);
                    extra = { emergency: true };
                }
                if (!eligible)
                    continue;
                if (d.skipPlan) {
                    if (!done)
                        reject(t, d, n, '假期模式');
                    continue;
                }
                put(t, d, n, done, { ...extra, overdue: !done && d.key < realToday });
            }
        }
        return { days: out, unplaced };
    }
    /* 界面渲染 / Rendering */
    function render() {
        if (scope === "home")
            renderAlerts();
        else {
            const ab = $("#alertBar");
            if (ab)
                ab.innerHTML = "";
        }
        syncBadges();
        renderFocus();
        if (scope === "today" || scope === "ledger") {
            modern.render();
            renderBackup();
            save();
            setHead(scope);
            return;
        }
        if (scope === "schedule") {
            renderCoursePage();
            setHead(scope);
            save();
            return;
        }
        if (scope === "month") {
            renderMonth();
            renderBackup();
            save();
            setHead("month");
            return;
        }
        /* 主页面 = 左长期任务 + 右完整每日任务 */
        renderStats();
        renderFilters();
        renderDaily(false);
        renderRight();
        renderBackup();
        save();
        setHead("home");
    }
    function setHead(m) {
        $("#studioContent").dataset.page = m;
        if (m === "home")
            $("#view").classList.add("plan-pane");
        else
            $("#view").classList.remove("plan-pane");
        const titles = { today: "今日", home: "学习计划", ledger: "时间账本", month: "月度报告", schedule: "课程表" };
        $("#modTitle").textContent = titles[m] || "主页面";
        $("#wb").classList.toggle("single", m !== "home");
        const showMain = (m === "home");
        $("#filters").classList.toggle("hidden", !showMain);
        $("#stats").classList.toggle("hidden", !showMain);
        updateSidebarActive(m);
    }
    function updateSidebarActive(m) {
        $$(".side-item").forEach(b => b.classList.toggle("on", b.dataset.module === m));
    }
    function setModule(m) {
        if (m === activeModule && m === scope)
            return;
        const previous = scope;
        if (m === "daily" || m === "long")
            m = "home"; /* 旧入口兼容：每日/长期都归到主页面 */
        activeModule = m;
        scope = ["today", "ledger", "month", "schedule"].includes(m) ? m : "home";
        if (m === "home")
            dailyExpanded = false; /* 每次回到主页面右栏先只看今天 */
        render();
        if (previous !== scope) {
            window.scrollTo(0, 0);
            studioTransition();
        }
    }
    let shadeTimer;
    function studioTransition() { if (matchMedia("(prefers-reduced-motion: reduce)").matches)
        return; const shade = $("#pageShade"); clearTimeout(shadeTimer); shade.classList.remove("active"); void shade.offsetWidth; shade.classList.add("active"); shadeTimer = setTimeout(() => shade.classList.remove("active"), 530); const items = $$("#studioContent .stat, #studioContent .filters:not(.hidden), #view > .v2-head, #view .v2-card, #view > .day-head, #view > .day-focus, #view > .sched, #wbRight > .wb-tabs, #wbRight > .panel, #view > .course-toolbar, #view > .course-shell").filter(e => e.getClientRects().length); items.forEach((el, i) => { el.style.setProperty("--reveal-delay", Math.min(i, 9) * 42 + "ms"); el.classList.add("studio-reveal"); el.addEventListener("animationend", () => el.classList.remove("studio-reveal"), { once: true }); }); }
    /* 本周 7 天的日期键（供统计卡与侧栏连续天数使用） */
    function currentWeekKeys() {
        const s = startOfWeek(today());
        return Array.from({ length: 7 }, (_, i) => toKey(addDays(s, i)));
    }
    function renderStats() {
        const T = tasks.filter(t => t.kind !== "daily");
        const total = T.length;
        const done = T.filter(t => t.status === "done").length;
        const doing = T.filter(t => t.status === "doing").length;
        const overdue = T.filter(isOverdue).length;
        const wk = currentWeekKeys();
        const weekTasks = T.filter(t => t.status !== "done" && t.due && wk.includes(t.due)).length;
        const subTotal = T.reduce((s, t) => s + (t.subtasks || []).length, 0);
        const subDone = T.reduce((s, t) => s + (t.subtasks || []).filter(x => x.done).length, 0);
        const pct = total ? Math.round(done / total * 100) : 0;
        $("#stats").innerHTML = `
      <div class="stat accent-wrap">
        <div><div class="label">总体进度</div><div class="value">${pct}%</div></div>
        ${ring(pct)}
      </div>
      <div class="stat"><div class="label">进行中</div><div class="value">${doing}</div></div>
      <div class="stat"><div class="label">已逾期</div><div class="value" style="color:${overdue ? 'var(--red)' : 'inherit'}">${overdue}</div></div>
      <div class="stat"><div class="label">本周到期</div><div class="value">${weekTasks}</div></div>
      <div class="stat"><div class="label">子任务</div><div class="value">${subDone} / ${subTotal}</div></div>`;
    }
    function ring(pct) {
        const r = 22, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
        return `<svg class="ring" width="56" height="56" viewBox="0 0 56 56">
      <circle class="ring-bg" cx="28" cy="28" r="${r}" fill="none" stroke-width="6"/>
      <circle class="ring-fg ${pct >= 100 ? "full" : ""}" cx="28" cy="28" r="${r}" fill="none" stroke-width="6"
        stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 28 28)"/>
      <text class="ring-txt" x="28" y="32" text-anchor="middle" font-size="13" font-weight="700">${pct}%</text></svg>`;
    }
    /* 「清除筛选」常驻但按需显隐：以前只有 re-render 时才生成，
       所以在搜索框里打字后它一直不出现（得再点一次分类才有） */
    function updateClearBtn() {
        const b = $("#fclear");
        if (!b)
            return;
        b.classList.toggle("hidden", !(filter.subject || filter.status || filter.priority || filter.keyword));
    }
    function renderFilters() {
        const subjects = Array.from(new Set(tasks.filter(t => t.kind !== "daily").map(t => t.subject).filter(Boolean))).sort();
        $("#subjectList").innerHTML = subjects.map(s => `<option value="${esc(s)}">`).join("");
        $("#filters").innerHTML = `
      <input id="q" placeholder="搜索任务…" value="${esc(filter.keyword)}" style="width:170px" />
      <select id="fs"><option value="">全部分类</option>${subjects.map(s => `<option value="${esc(s)}" ${filter.subject === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <select id="fp"><option value="">全部优先级</option>
        <option value="P0" ${filter.priority === "P0" ? "selected" : ""}>P0</option>
        <option value="P1" ${filter.priority === "P1" ? "selected" : ""}>P1</option>
        <option value="P2" ${filter.priority === "P2" ? "selected" : ""}>P2</option></select>
      <select id="ft"><option value="">全部状态</option>
        <option value="todo" ${filter.status === "todo" ? "selected" : ""}>未开始</option>
        <option value="doing" ${filter.status === "doing" ? "selected" : ""}>进行中</option>
        <option value="done" ${filter.status === "done" ? "selected" : ""}>已完成</option></select>
      <button class="btn sm hidden" id="fclear">清除筛选</button>`;
        updateClearBtn();
        $("#q").addEventListener("input", e => { filter.keyword = e.target.value.trim(); updateClearBtn(); renderRight(); });
        /* 分类变更不再走 render()：那会重建整个筛选行，正在输入的搜索框会失焦 */
        $("#fs").addEventListener("change", e => { filter.subject = e.target.value; renderFilters(); renderRight(); });
        $("#fp").addEventListener("change", e => { filter.priority = e.target.value; updateClearBtn(); renderRight(); });
        $("#ft").addEventListener("change", e => { filter.status = e.target.value; updateClearBtn(); renderRight(); });
        if ($("#fclear"))
            $("#fclear").addEventListener("click", () => { filter = { subject: "", status: "", priority: "", keyword: "" }; render(); });
    }
    /* 筛选口径：长期任务与每日任务共用
       （原来 visible() 第一行就把 daily 全部 return false，导致搜索/分类/优先级/状态
         四个筛选器完全覆盖不到循环任务 —— 搜「背单词」一条都搜不到） */
    function matchFilter(t, f) {
        f = f || filter;
        if (f.subject && t.subject !== f.subject)
            return false;
        if (f.priority && t.priority !== f.priority)
            return false;
        if (f.status) {
            if (t.kind === "daily") {
                /* 循环任务没有 todo/doing 状态，用「今天是否已打卡」映射过去 */
                const td = (t.doneDates || []).indexOf(toKey(today())) >= 0 ? "done" : "todo";
                if (td !== f.status)
                    return false;
            }
            else if (t.status !== f.status)
                return false;
        }
        if (f.keyword) {
            const k = f.keyword.toLowerCase();
            const hay = t.kind === "daily"
                ? (t.title + " " + (t.subject || "") + " " + (t.note || "") + " " + (t.slot || "")).toLowerCase()
                : (t.title + " " + (t.subject || "") + " " + (t.note || "") + " " + (t.subtasks || []).map(s => s.title).join(" ")).toLowerCase();
            if (!hay.includes(k))
                return false;
        }
        return true;
    }
    function hasFilter() { return !!(filter.subject || filter.status || filter.priority || filter.keyword); }
    /* 所有长期任务都进看板 —— 没填日期的也不再被藏起来（旧版「收件箱」已移除） */
    function visible() {
        return tasks.filter(t => t.kind !== "daily" && matchFilter(t));
    }
    /* onlyKeyword=true 时只按关键词过滤（每日任务板块里不该被长期任务板块的分类筛选牵连） */
    function dailyVisible(onlyKeyword) {
        const f = onlyKeyword ? { subject: "", status: "", priority: "", keyword: filter.keyword } : filter;
        return tasks.filter(t => t.kind === "daily" && !t.temp && matchFilter(t, f));
    }
    function syncBadges() {
        const tk = toKey(today());
        const pend = tasks.filter(t => t.kind === "daily" && !t.temp && !(t.doneDates || []).includes(tk)).length;
        setBadge("#dailyBadge", pend);
        const wk = currentWeekKeys();
        let wd = 0;
        tasks.filter(t => t.kind === "daily").forEach(t => (t.doneDates || []).forEach(d => { if (wk.includes(d))
            wd++; }));
        const sN = $("#streakN");
        if (sN)
            sN.textContent = globalStreak();
        const wN = $("#weekDoneN");
        if (wN)
            wN.textContent = wd;
    }
    function setBadge(sel, n) {
        const b = $(sel);
        if (!b)
            return;
        b.textContent = n ? String(n) : "";
        b.classList.toggle("hidden", !n);
    }
    function globalStreak() {
        let run = 0;
        for (let i = 0; i < 400; i++) {
            const k = toKey(addDays(today(), -i));
            const any = tasks.some(t => t.kind === "daily" && (t.doneDates || []).includes(k));
            if (any)
                run++;
            else if (i === 0)
                continue;
            else
                break;
        }
        return run;
    }
    function dailyState(t) {
        const tk = toKey(today());
        const doneDates = t.doneDates || [];
        const doneToday = doneDates.includes(tk);
        const last = doneDates.slice().sort().pop() || null;
        let daysLeft = 0;
        if (t.cycleDays === 0) {
            daysLeft = doneDates.length ? 999 : 0;
        }
        else if (last) {
            const d = addDays(new Date(last + "T00:00:00"), t.cycleDays || 3);
            daysLeft = Math.round((d - today()) / 86400000);
        }
        return { doneToday: doneToday, last: last, daysLeft: daysLeft };
    }
    function last14() { const out = []; for (let i = 13; i >= 0; i--)
        out.push(toKey(addDays(today(), -i))); return out; }
    function dayName(key) {
        const d = new Date(key + "T00:00:00");
        const diff = Math.round((d - today()) / 86400000);
        if (diff === 0)
            return "今天";
        if (diff === 1)
            return "明天";
        if (diff === 2)
            return "后天";
        return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
    }
    function renderDaily(inRight) {
        /* inRight=true 时把完整每日任务渲染进双栏右栏；false 时渲染进 #view（保留给内部跳转兼容） */
        const BOX = inRight ? "#wbRight" : "#view";
        /* 原来这里漏了 schedOffset，「上一周 / 下一周」只改标题不动内容 —— 补上 */
        const plan = planDays(7, schedOffset);
        const allDaily = tasks.filter(t => t.kind === "daily" && !t.temp);
        const dv = dailyVisible(true);
        const dnames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
        const total = plan.days.reduce((s, d) => s + d.items.length + d.pins.length, 0);
        const dFirst = plan.days[0], dLast = plan.days[plan.days.length - 1];
        const rangeLabel = schedOffset === 0
            ? "未来 7 天日程"
            : `${dFirst.key.slice(5).replace("-", "/")} – ${dLast.key.slice(5).replace("-", "/")} 日程${schedOffset < 0 ? "（回看，可补打卡）" : ""}`;
        const focusLabel = schedOffset === 0
            ? "今日安排"
            : `${dFirst.key.slice(5).replace("-", "/")} 安排${schedOffset < 0 ? "（回看，可补打卡）" : ""}`;
        const headTitle = dailyExpanded ? rangeLabel : focusLabel;
        if (inRight) {
            /* 右栏「循环任务」页签内容：由 renderRight 统一插入，这里只生成 HTML */
            return `
        <div class="panel" style="margin:0">
          <div class="panel-head"><h3>每日循环任务</h3><span class="panel-sub">${filter.keyword ? `匹配「${esc(filter.keyword)}」${dv.length} / ${allDaily.length} 条` : ""}</span></div>
          <div class="daily-grid-inner">${dv.length ? dv.map(dailyCard).join("") : '<div class="empty-col">没有匹配当前搜索的循环任务</div>'}</div>
          <button class="btn primary sm" id="btnAddDaily" style="margin-top:10px">+ 新建任务</button>
        </div>`;
        }
        else {
            /* 左栏：今日安排时间轴；首次且无任务时，顶部插入空态卡 */
            const onboard = (isFirstRun() && !tasks.length) ? `
        <div class="onboard" id="onboardCard">
          <h4>开始规划你的学习</h4>
          <p>先建一个主任务，再填上你的课程表<br/>日程会自动排出来</p>
          <div class="onboard-acts">
            <button class="btn primary sm" id="obTask">新建主任务</button>
            <button class="btn sm" id="obSchedule">设置课程表</button>
          </div>
        </div>` : "";
            $(BOX).innerHTML = onboard + `
        <div class="day-head">
          <div class="dh-left">
            <h3 class="dh-title">${headTitle}</h3>
            <div class="dh-nav">
              <button class="icon-btn" data-sched="-7" title="上一周">‹</button>
              <button class="btn sm ghost" data-sched="0">回到今天</button>
              <button class="icon-btn" data-sched="7" title="下一周">›</button>
            </div>
          </div>
          <div class="dh-right">
            <input id="dq" placeholder="搜索循环任务…" value="${esc(filter.keyword)}" />
            <button class="btn sm" id="btnVacation">假期模式</button>
            <button class="btn primary sm" id="btnAddDailyTop">+ 新建任务</button>
          </div>
        </div>
        ${dailyExpanded ? `
          <div class="legend-line">
            <span><i style="background:var(--accent-soft);border-color:var(--accent-line)"></i>上课</span>
            <span><i style="background:var(--green-soft);border-color:var(--green-line)"></i>循环任务</span>
            <span><i style="background:var(--blue-soft);border-color:var(--blue-line)"></i>自己安排</span>
            <span><i style="background:var(--red-soft);border-color:var(--red-line)"></i>冲刺任务</span>
            <span><i class="dashed"></i>空闲（可点 / 可拖进来）</span>
            <span>· 块高随时长${schedOffset === 0 ? " · 红线是现在" : ""} · 已排入 ${total} 个时段${plan.unplaced.length ? ` · <span class="chip emergency">${plan.unplaced.length} 项没排下</span>` : ""}</span>
          </div>
          <div class="sched">${plan.days.map((d, i) => dayColumn(d, i, dnames)).join("")}</div>
          <button class="expand-toggle" id="btnToggleDays">⌃ 收起，只看今天</button>
        ` : `
          <div class="day-focus">
            ${todayFocusCard(plan.days[0], dnames)}
            <button class="expand-toggle" id="btnToggleDays">展开未来 7 天 ⌄</button>
          </div>
        `}
        ${plan.unplaced.length ? `<div class="unscheduled">
          ${plan.unplaced.map(u => `<span class="chip date" style="margin-right:6px">${dayName(u.key)} · ${esc(u.t.title)}</span>`).join("")}
        </div>` : ""}`;
        }
        bindDaily(BOX);
    }
    function subStats(t) {
        const subs = t.subtasks || [];
        const d = subs.filter(x => x.done).length;
        return { total: subs.length, done: d, pct: subs.length ? Math.round(d / subs.length * 100) : 0 };
    }
    function cardHTML(t) {
        const dd = daysUntil(t.due);
        const over = isOverdue(t);
        let dateTxt = "";
        if (t.due) {
            dateTxt = over ? `逾期 ${Math.abs(dd)} 天` : dd === 0 ? "今天截止" : dd === 1 ? "明天截止" : `截止 ${fmt(t.due)}`;
        }
        const s = subStats(t);
        const open = openSubs.has(t.id);
        return `<div class="card ${t.status === "done" ? "done" : ""} ${(t.priority || "P1").toLowerCase()}" draggable="true" data-id="${t.id}">
      <div class="card-title">${esc(t.title)}</div>
      <div class="card-meta">
        ${t.subject ? `<span class="chip subject">${esc(t.subject)}</span>` : ""}
        <span class="chip ${(t.priority || "P1").toLowerCase()}">${t.priority || "P1"}</span>
        ${dateTxt ? `<span class="chip date ${over ? "over" : ""}">${dateTxt}</span>` : ""}
      </div>
      ${s.total ? `<div class="sub-progress">
        <div class="sub-bar ${s.pct >= 100 ? "full" : ""}"><i style="width:${s.pct}%"></i></div>
        <span class="sub-count">${s.done}/${s.total}</span>
      </div>` : ""}
      <div class="card-foot">
        <button class="caret" data-open="${t.id}">${s.total ? (open ? "▾ 收起子任务" : "▸ 子任务 " + s.done + "/" + s.total) : (open ? "▾ 收起" : "▸ 添加子任务")}</button>
        <span class="card-acts">
          <button class="icon-btn" data-focus="${t.id}" title="开始专注">${ICONS.clock}</button>
          <button class="icon-btn" data-edit="${t.id}" title="编辑">${ICONS.pencil}</button>
          <button class="icon-btn" data-del="${t.id}" title="删除">${ICONS.trash}</button>
        </span>
      </div>
      ${open ? subBlockHTML(t) : ""}
    </div>`;
    }
    function subBlockHTML(t) {
        const subs = t.subtasks || [];
        return `<div class="sub-wrap">
      ${subs.length ? subs.map(s => `<div class="sub-row ${s.done ? "done" : ""}">
        <input type="checkbox" data-sub="${t.id}|${s.id}" ${s.done ? "checked" : ""} />
        <span class="s-title">${esc(s.title)}${s.actualMin ? `<span style="color:var(--text-3);font-size:11.5px"> · 实测 ${s.actualMin} 分钟</span>` : ""}</span>
        <button class="icon-btn" data-focus="${t.id}|${s.id}" title="开始专注">${ICONS.clock}</button>
        <button class="icon-btn" data-subdel="${t.id}|${s.id}" title="删除">✕</button>
      </div>`).join("") : `<div class="sub-row" style="color:var(--text-3)">还没拆子任务</div>`}
      <div class="sub-add"><input data-subnew="${t.id}" placeholder="加一条子任务，回车确认" /></div>
    </div>`;
    }
    /* 右栏下半：长期任务（只留进行中 / 已完成两框）
       未开始（todo）归入进行中，避免任务从界面消失；两框样式与循环任务一致，
       卡片仍可展开子任务、编辑、删除、专注，并可在两框间拖拽改状态。 */
    function longPanelHTML() {
        const all = visible();
        const doing = all.filter(t => t.status !== "done");
        const done = all.filter(t => t.status === "done");
        const boxHTML = (k, name, list, color) => `
      <section class="long-box" data-col="${k}">
        <div class="lb-head"><span class="lb-title"><span class="dot" style="background:${color}"></span>${name}</span><span class="count">${list.length}</span></div>
        ${list.length ? list.map(cardHTML).join("") : `<div class="empty-col">拖动任务到这里</div>`}
      </section>`;
        return `
      <section class="panel long-panel" style="margin:0">
        <div class="panel-head"><h3>长期任务</h3><span class="wb-meta">${all.length} 条</span></div>
        <div class="long-boxes">
          ${boxHTML("doing", "进行中", doing, "var(--amber)")}
          ${boxHTML("done", "已完成", done, "var(--green)")}
        </div>
      </section>`;
    }
    function renderRight() {
        const el = $("#wbRight");
        if (!el)
            return;
        const dailyN = dailyVisible(true).length;
        const longN = visible().length;
        el.innerHTML = `
      <div class="wb-tabs">
        <button class="wb-tab ${rightTab === "daily" ? "on" : ""}" data-wbtab="daily">循环任务 <span>${dailyN}</span></button>
        <button class="wb-tab ${rightTab === "long" ? "on" : ""}" data-wbtab="long">长期任务 <span>${longN}</span></button>
      </div>
      ${rightTab === "daily" ? renderDaily(true) : longPanelHTML()}`;
        $$("#wbRight [data-wbtab]").forEach(b => b.addEventListener("click", () => {
            rightTab = b.dataset.wbtab;
            renderRight();
        }));
        if (rightTab === "daily")
            bindDaily("#wbRight");
        else
            bindLongPanel();
    }
    function bindLongPanel() {
        const R = "#wbRight ";
        $$(R + "[data-open]").forEach(b => b.addEventListener("click", () => {
            const id = b.dataset.open;
            if (openSubs.has(id))
                openSubs.delete(id);
            else
                openSubs.add(id);
            renderRight();
        }));
        $$(R + "[data-sub]").forEach(cb => cb.addEventListener("change", () => {
            const ids = cb.dataset.sub.split("|");
            const t = tasks.find(x => x.id === ids[0]);
            const sub = (t && t.subtasks || []).find(x => x.id === ids[1]);
            if (sub) {
                sub.done = cb.checked;
                sub.doneAt = cb.checked ? new Date().toISOString() : null;
                if (sub.min == null)
                    sub.min = 60;
                render();
            }
        }));
        $$(R + "[data-subdel]").forEach(b => b.addEventListener("click", () => {
            const ids = b.dataset.subdel.split("|");
            const t = tasks.find(x => x.id === ids[0]);
            t.subtasks = (t.subtasks || []).filter(x => x.id !== ids[1]);
            render();
        }));
        $$(R + "[data-subnew]").forEach(inp => inp.addEventListener("keydown", e => {
            if (e.key !== "Enter")
                return;
            addSubtask(inp.dataset.subnew, inp.value);
            inp.value = "";
        }));
        $$(R + "[data-edit]").forEach(b => b.addEventListener("click", () => openTask(b.dataset.edit)));
        $$(R + "[data-del]").forEach(b => b.addEventListener("click", () => {
            const t = tasks.find(x => x.id === b.dataset.del);
            if (confirm(`确定删除「${t.title}」及其子任务？`)) {
                tasks = tasks.filter(x => x.id !== b.dataset.del);
                render();
                toast("已删除");
            }
        }));
        $$(R + "[data-focus]").forEach(b => b.addEventListener("click", () => focusFrom(b.dataset.focus)));
        $$(R + ".card[draggable]").forEach(card => {
            card.addEventListener("dragstart", e => { card.classList.add("dragging"); e.dataTransfer.setData("text/plain", card.dataset.id); });
            card.addEventListener("dragend", () => card.classList.remove("dragging"));
        });
        $$(R + ".long-box").forEach(box => {
            box.addEventListener("dragover", e => { e.preventDefault(); box.classList.add("drag-over"); });
            box.addEventListener("dragleave", () => box.classList.remove("drag-over"));
            box.addEventListener("drop", e => {
                e.preventDefault();
                box.classList.remove("drag-over");
                const t = tasks.find(x => x.id === e.dataTransfer.getData("text/plain"));
                const st = box.dataset.col === "done" ? "done" : "doing";
                if (t && t.status !== st) {
                    t.status = st;
                    t.doneAt = st === "done" ? (t.doneAt || new Date().toISOString()) : null;
                    render();
                    toast("状态已更新");
                }
            });
        });
    }
    /* 每日任务：单轴时间轴
       把任务从「虚线大框」里提出来直接挂在轴上：块只有一层、块高 ∝ 时长、
       空档压成一行细字（既是加任务入口也是拖拽落点），今天还多一条「现在」线。
       7 列周视图（dayColumn）与「今日聚焦卡」（todayFocusCard）共用，避免两处走样。 */
    function hmOf(m) { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
    function nowMins() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
    function nowHM() { const m = nowMins(); return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
    function itStart(it) { return it.pin ? it.start : (it.block ? it.block.start : ""); }
    function itEnd(it) { return it.pin ? it.end : (it.block ? it.block.end : ""); }
    /* 块高按真实时长算：0.75px/分钟，下限 38px（免得 20 分钟的任务细成一条线），上限 120px */
    function blockH(a, b) { return Math.max(38, Math.min(120, Math.round(Math.max(15, mins(b) - mins(a)) * 0.75))); }
    /* 今天「正在做 / 接下来做」的任务 id —— 用来把「▶ 开始」摆到最显眼的位置 */
    function nextTaskId(day) {
        if (dayFlag(day) !== "today" || schedOffset !== 0)
            return null;
        const nm = nowMins(), list = [];
        day.items.forEach(it => { if (it.block && !it.done)
            list.push({ id: it.t.id, s: it.block.start, e: it.block.end }); });
        day.pins.forEach(it => { if (!it.pin.done)
            list.push({ id: it.t.id, s: it.start, e: it.end }); });
        list.sort((a, b) => mins(a.s) - mins(b.s));
        const cur = list.find(x => mins(x.s) <= nm && mins(x.e) > nm);
        if (cur)
            return cur.id;
        const nxt = list.find(x => mins(x.s) > nm);
        return nxt ? nxt.id : null;
    }
    /* 计时结束后提示下一项：今天还没打卡、且时间还没到的第一个任务 */
    function nextUp(day) {
        if (!day)
            return null;
        const nm = nowMins(), list = [];
        (day.items || []).forEach(it => { if (it.block && !it.done)
            list.push({ title: it.t.title, s: it.block.start }); });
        (day.pins || []).forEach(it => { if (!it.pin.done)
            list.push({ title: it.t.title, s: it.start }); });
        list.sort((a, b) => mins(a.s) - mins(b.s));
        return list.find(x => mins(x.s) >= nm) || list[0] || null;
    }
    function nowRow(freeLeft) {
        const txt = freeLeft >= 60
            ? `现在 · 还有 ${Math.floor(freeLeft / 60)}h${pad(freeLeft % 60)} 可用`
            : (freeLeft > 0 ? `现在 · 只剩 ${freeLeft} 分钟` : "现在 · 今天的时间都排满了");
        return `<div class="tl-row nowrow">
      <div class="tl-time now">${nowHM()}</div>
      <div class="tl-rail"><div class="tl-now"><span class="np"></span><span class="nl"></span><span class="nt">${txt}</span></div></div>
    </div>`;
    }
    function clsRow(c) {
        return `<div class="tl-row">
      <div class="tl-time">${c.start}</div>
      <div class="tl-rail"><div class="tl-block cls" style="min-height:${blockH(c.start, c.end)}px">
        <div class="tb-title">${esc(c.name)}</div>
        <div class="tb-meta">${c.start}–${c.end} · ${esc(c.room)}${c.makeup ? " · 调课" : ""}</div>
      </div></div>
    </div>`;
    }
    function gapRow(start, end, key) {
        const d = mins(end) - mins(start);
        return `<div class="tl-row">
      <div class="tl-time">${start}</div>
      <div class="tl-rail"><button class="tl-gap" data-slot="${start}|${end}|${key}"
        title="点这里往这个空档加任务；也可以把上面的任务块拖进来改时间">
        <span class="tg-txt">空闲 ${d} 分钟</span><span class="tg-add">+ 加任务</span></button></div>
    </div>`;
    }
    /* 任务块：一层。左边 3px 色条编码来源（绿=循环任务 / 蓝=自己安排 / 琥珀=临时 / 红=冲刺） */
    function taskRow(it, start, end, nextId) {
        const t = it.t, isPin = !!it.pin;
        const done = isPin ? !!it.pin.done : !!it.done;
        const isNext = !done && t.id === nextId;
        let cls = "tl-block task", drag = "", inner = "";
        if (isPin) {
            const sub = it.pin.subId ? (t.subtasks || []).find(x => x.id === it.pin.subId) : null;
            const shown = sub ? sub.title : t.title;
            const meta = `${start}–${end} · ${t.temp ? "临时安排" : (sub ? "子任务 · " + t.title : "自己安排")}`;
            drag = `pin|${t.id}|${it.pin.date}|${it.pin.start}`;
            if (t.temp)
                cls += " temp";
            inner = `<input type="checkbox" data-pin="${t.id}|${it.pin.date}|${it.pin.start}" ${done ? "checked" : ""} />
        <div class="tb-main"><div class="tb-title">${esc(shown)}</div><div class="tb-meta">${esc(meta)}</div></div>
        <div class="tb-acts">${done
                ? `<button class="tb-undo" data-undo-pin="${t.id}|${it.pin.date}|${it.pin.start}">撤销</button>`
                : `<button class="tb-start" data-focus="${t.id}">▶ 开始</button>`}<button class="tb-x" data-unpin="${t.id}|${it.pin.date}|${it.pin.start}" title="从这天移除">✕</button></div>`;
        }
        else {
            const occ = `${t.id}|${it.key}|${it.block ? it.block.start : ""}`;
            drag = `occ|${t.id}|${it.key}|${it.block ? it.block.start : ""}`;
            if (it.emergency) {
                const left = daysUntil(t.due);
                cls += " emg";
                inner = `<div class="tb-main"><div class="tb-title">${esc(t.title)}</div>
          <div class="tb-meta">${start}–${end} · 冲刺 · ${left !== null && left >= 0 ? "还剩 " + left + " 天" : "已逾期"}</div></div>
          <div class="tb-acts"><button class="tb-start" data-focus="${t.id}">▶ 开始</button>
          <button class="tb-x" data-edit="${t.id}" title="打开任务">↗</button>
          <button class="tb-x" data-skip="${t.id}|${it.key}" title="今天不做">✕</button></div>`;
            }
            else {
                inner = `<input type="checkbox" data-occ="${occ}" ${done ? "checked" : ""} />
          <div class="tb-main"><div class="tb-title">${esc(t.title)}</div>
          <div class="tb-meta">${start}–${end} · ${t.need || 60} 分钟${it.overdue ? " · 已到期" : ""}</div></div>
          <div class="tb-acts">${done
                    ? `<button class="tb-undo" data-undo-occ="${occ}">撤销</button>`
                    : `<button class="tb-start" data-focus="${t.id}">▶ 开始</button>`}<button class="tb-x" data-skip="${t.id}|${it.key}" title="今天不做">✕</button></div>`;
            }
        }
        return `<div class="tl-row"><div class="tl-time">${start}</div>
      <div class="tl-rail"><div class="${cls}${done ? " done" : ""}${isNext ? " focus-next" : ""}"
      draggable="true" data-drag="${drag}" style="min-height:${blockH(start, end)}px">${inner}</div></div></div>`;
    }
    function dayRows(day) {
        const isToday = dayFlag(day) === "today" && schedOffset === 0;
        const nm = nowMins(), nextId = nextTaskId(day);
        /* 1) 把「上课」与「各空闲时段里的任务 / 残留空档」拼成一条按时间排序的原子列表。
             原来先渲染所有课、再渲染所有空闲段，在周三这种「上午课 + 晚间课」的日子会错序。 */
        const atoms = [];
        day.cls.forEach(c => atoms.push({ k: "cls", start: c.start, end: c.end, c: c }));
        day.free.forEach(b => {
            const mine = day.items.filter(x => x.block && x.block.start >= b.start && x.block.start < b.end);
            const pins = day.pins.filter(p => p.start >= b.start && p.start < b.end);
            const its = mine.concat(pins).sort((x, y) => mins(itStart(x)) - mins(itStart(y)));
            let cur = mins(b.start);
            const bEnd = mins(b.end);
            its.forEach(it => {
                const st = mins(itStart(it)), en = Math.max(st, mins(itEnd(it)));
                if (st - cur >= 15)
                    atoms.push({ k: "gap", start: hmOf(cur), end: hmOf(st), key: day.key });
                atoms.push({ k: "task", start: hmOf(st), end: hmOf(en), it: it });
                cur = Math.max(cur, en);
            });
            if (bEnd - cur >= 15)
                atoms.push({ k: "gap", start: hmOf(cur), end: hmOf(bEnd), key: day.key });
        });
        atoms.sort((a, b) => mins(a.start) - mins(b.start));
        /* 2) 「现在」线插在第一个开始时间晚于现在的原子之前，顺带算出今天还剩多少可支配时间 */
        const freeLeft = atoms.reduce((s, a) => a.k === "gap"
            ? s + Math.max(0, mins(a.end) - Math.max(mins(a.start), nm)) : s, 0);
        const out = [];
        let placed = false;
        atoms.forEach(a => {
            if (isToday && !placed && mins(a.start) > nm) {
                out.push(nowRow(freeLeft));
                placed = true;
            }
            if (a.k === "cls")
                out.push(clsRow(a.c));
            else if (a.k === "gap")
                out.push(gapRow(a.start, a.end, a.key));
            else
                out.push(taskRow(a.it, a.start, a.end, nextId));
        });
        if (isToday && !placed && atoms.length)
            out.push(nowRow(freeLeft));
        return out.join("");
    }
    function dayFlag(day) { const t = toKey(today()); return day.key === t ? "today" : (day.key < t ? "past" : "future"); }
    function dayVacBadge(day) {
        return day.vac ? ` <span class="vac-badge">${esc(day.vac)}${day.vacKind === "holiday" ? " · 停课" : ""}</span>` : "";
    }
    function dayMkBadge(day) { return day.mk ? ` <span class="mk-badge">${esc(makeupLabel(day.mk))}</span>` : ""; }
    function dayEmptyTxt(day) {
        return day.vac
            ? (day.skipPlan ? "假期，不自动排任务" : "节假日停课（任务照排）")
            : "这一整天都有课";
    }
    function dayColumn(day, i, dnames) {
        return `<div class="day-col ${dayFlag(day)} ${day.vac ? "vac" : ""} ${day.mk ? "makeup" : ""}">
      <div class="dc-head">
        <div style="min-width:0">
          <div class="dc-date">${dayName(day.key)}${dayVacBadge(day)}${dayMkBadge(day)}</div>
          <div class="dc-sub">${day.key.slice(5).replace("-", "/")} · ${dnames[day.date.getDay()]}${day.week ? " · 第" + day.week + "周" : ""}</div>
        </div>
        <button class="icon-btn" data-newday="${day.key}" title="给这天新建一个任务">＋</button>
      </div>
      <div class="dc-list">${dayRows(day) || `<div class="day-empty">${dayEmptyTxt(day)}</div>`}</div>
    </div>`;
    }
    /* 今日聚焦卡：默认模式下替代 7 列周视图，只讲「今天该干什么」 */
    function todayFocusCard(day, dnames) {
        const freeH = hoursOf(day.free.map(b => [b.start, b.end])).toFixed(1);
        const placed = day.items.length + day.pins.length;
        const allN = day.items.length + day.pins.length;
        const doneN = day.items.filter(x => x.done).length + day.pins.filter(x => x.pin.done).length;
        const pct = allN ? Math.round(doneN / allN * 100) : 0;
        return `<section class="focus-day ${dayFlag(day)} ${day.vac ? "vac" : ""} ${day.mk ? "makeup" : ""}">
      <div class="fd-head">
        <div class="fd-left">
          <div class="fd-date">${dayName(day.key)}${dayVacBadge(day)}${dayMkBadge(day)}</div>
          <div class="fd-sub">${day.key.slice(5).replace("-", "/")} · ${dnames[day.date.getDay()]}${day.week ? " · 第" + day.week + "周" : ""}</div>
        </div>
        <div class="fd-prog" title="今天已排 ${allN} 项，已完成 ${doneN} 项">
          <div class="fp-top"><span>今日完成</span><b>${doneN} / ${allN}</b></div>
          <div class="fp-bar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="fd-stats">
          <span class="fd-stat"><b>${freeH}h</b> 空闲</span>
          <span class="fd-stat"><b>${placed}</b> 个时段</span>
          <span class="fd-stat"><b>${day.cls.length}</b> 节课</span>
        </div>
        <button class="icon-btn" data-newday="${day.key}" title="给这天新建一个任务">＋</button>
      </div>
      <div class="fd-list">${dayRows(day) || `<div class="day-empty">${dayEmptyTxt(day)}</div>`}</div>
    </section>`;
    }
    function dailyCard(t) {
        const st = dailyState(t);
        const sk = dailyStreak(t);
        const unit = t.cycleDays === 1 ? "天" : "次";
        const tk = toKey(today());
        const dots = last14().map(k => {
            const on = (t.doneDates || []).includes(k);
            return `<span class="dot14 ${on ? "on" : ""} ${k === tk ? "todaydot" : ""}" title="${k}"></span>`;
        }).join("");
        const once = t.cycleDays === 0;
        const p = (t.pins || [])[0];
        const onceDate = (p?.date || t.plannedDate || "").slice(5).replace("-", "/") || "未排期";
        const state = st.doneToday
            ? `<span class="chip" style="background:var(--green-soft);color:var(--green);border-color:var(--green-line)">${once ? "已完成 ✓" : "今天已打卡 ✓"}</span>`
            : (once ? `<span class="chip subject">安排在 ${onceDate}</span>` : (st.daysLeft <= 0 ? `<span class="chip p0">到期 · 该做了</span>` : `<span class="chip subject">还剩 ${st.daysLeft} 天</span>`));
        return `<div class="card" style="cursor:default">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start">
        <div style="min-width:0">
          <div class="card-title">${esc(t.title)}</div>
          <div class="card-meta">
            ${once ? `<span class="chip p2">一次性</span>` : `<span class="chip p1">${t.cycleDays || 3} 天一轮</span>`}
            <span class="chip subject">${t.need || 60} 分钟 · ${SESSION_NAME[t.session || "any"]}</span>
            ${state}
          </div>
          ${t.slot ? `<div class="daily-note">${esc(t.slot)}</div>` : ""}
        </div>
        <div style="display:flex;gap:4px;flex:0 0 auto">
          <button class="icon-btn" data-focus="${t.id}" title="开始专注">${ICONS.clock}</button>
          <button class="btn sm ${st.doneToday ? "" : "primary"}" data-daily-toggle="${t.id}">${st.doneToday ? "取消" : "打卡"}</button>
          <button class="icon-btn" data-daily-edit="${t.id}" title="编辑">${ICONS.pencil}</button>
          <button class="icon-btn" data-daily-del="${t.id}" title="删除">${ICONS.trash}</button>
        </div>
      </div>
      <div class="dot-row">${dots}<span style="font-size:11px;color:var(--text-3);margin-left:6px">近 14 天</span></div>
      <div class="streak-row">
        ${sk.cur ? `<span class="streak-badge">${ICONS.flame} 连续 ${sk.cur} ${unit}</span>` : `<span class="streak-badge zero">还没连续${unit}</span>`}
        <span>历史最长 ${sk.best} ${unit}</span>
      </div>
    </div>`;
    }
    function addSubtask(tid, title) {
        const v = String(title || "").trim();
        if (!v)
            return;
        const t = tasks.find(x => x.id === tid);
        if (!t)
            return;
        t.subtasks = t.subtasks || [];
        t.subtasks.push({ id: uid(), title: v, done: false, min: 60 });
        openSubs.add(tid);
        render();
    }
    /* 拖拽改时间
       把任务块拖到某个空档上即改期。
       · 自己安排的（pin）：直接改这条 pin 的日期与开始时间。
       · 自动排出来的（循环任务 / 冲刺任务）：在目标时段钉一条 pin，同时把原日期记为「跳过」，
         这样 planDays 不会在原处再排一次（循环任务的锚点按周期对齐，跳过一天不影响后续相位）。
       不碰排课算法本身。 */
    function moveBlock(spec, toDate, toStart) {
        const a = String(spec || "").split("|");
        const kind = a[0], id = a[1], fromDate = a[2], fromStart = a[3];
        const t = tasks.find(x => x.id === id);
        if (!t) {
            toast("找不到这个任务");
            return false;
        }
        if (fromDate === toDate && fromStart === toStart)
            return false;
        if ((t.pins || []).some(x => x.date === toDate && x.start === toStart)) {
            toast("这个时段已经有它了");
            return false;
        }
        const fit = freeBlocks(toDate).find(b => toStart >= b[0] && toStart < b[1]);
        if (!fit) {
            toast("只能放到当天的空闲时段里");
            return false;
        }
        const moving = kind === "pin" ? (t.pins || []).find(p => p.date === fromDate && p.start === fromStart) : null;
        if (!canPin(toDate, toStart, moving ? pinNeed(t, moving) : (t.kind === "daily" ? t.need || 60 : 60), moving)) {
            toast("时段冲突或超出预算");
            return false;
        }
        if (kind === "pin") {
            const pin = (t.pins || []).find(x => x.date === fromDate && x.start === fromStart);
            if (!pin) {
                toast("这条安排已经不在了");
                return false;
            }
            pin.date = toDate;
            pin.start = toStart;
            save();
            render();
            toast(`已移到 ${fmt(toDate)} ${toStart}`);
            return true;
        }
        t.pins = t.pins || [];
        t.pins.push({ date: toDate, start: toStart, done: false, min: t.kind === "daily" ? (t.need || 60) : 60 });
        t.skipDates = t.skipDates || [];
        const di = (t.doneDates || []).indexOf(fromDate);
        if (di >= 0)
            t.doneDates.splice(di, 1);
        if (t.skipDates.indexOf(fromDate) < 0)
            t.skipDates.push(fromDate);
        save();
        render();
        toast(`已移到 ${fmt(toDate)} ${toStart}，原时段不再重复`);
        return true;
    }
    function bindDaily(target) {
        const BOX = target || "#view";
        $$(BOX + " [data-daily-toggle]").forEach(b => b.addEventListener("click", () => toggleDailyDone(b.dataset.dailyToggle)));
        $$(BOX + " [data-daily-edit]").forEach(b => b.addEventListener("click", () => openDaily(b.dataset.dailyEdit)));
        $$(BOX + " [data-daily-del]").forEach(b => b.addEventListener("click", () => {
            const t = tasks.find(x => x.id === b.dataset.dailyDel);
            if (!t)
                return;
            if (!confirm(`确定删除「${t.title}」？`))
                return;
            tasks = tasks.filter(x => x.id !== t.id);
            render();
            toast("已删除");
        }));
        $$(BOX + " [data-newday]").forEach(b => b.addEventListener("click", () => openDaily(null, b.dataset.newday)));
        $$(BOX + " [data-occ]").forEach(cb => cb.addEventListener("change", () => toggleOccurrence(cb.dataset.occ)));
        $$(BOX + " [data-pin]").forEach(cb => cb.addEventListener("change", () => togglePinDone(cb.dataset.pin, cb.checked)));
        $$(BOX + " [data-unpin]").forEach(b => b.addEventListener("click", () => {
            const ids = b.dataset.unpin.split("|");
            const t = tasks.find(x => x.id === ids[0]);
            if (!t)
                return;
            t.pins = (t.pins || []).filter(x => !(x.date === ids[1] && x.start === ids[2]));
            if (t.temp && !(t.pins || []).length) {
                tasks = tasks.filter(x => x.id !== t.id);
                render();
                toast("已移除临时任务");
                return;
            }
            render();
            toast("已从这天移除");
        }));
        $$(BOX + " [data-skip]").forEach(b => b.addEventListener("click", () => {
            const ids = b.dataset.skip.split("|");
            const t = tasks.find(x => x.id === ids[0]);
            if (!t)
                return;
            t.skipDates = t.skipDates || [];
            const di = (t.doneDates || []).indexOf(ids[1]);
            if (di >= 0)
                t.doneDates.splice(di, 1);
            if (t.skipDates.indexOf(ids[1]) < 0)
                t.skipDates.push(ids[1]);
            render();
            toast("今天不做，下次按周期继续");
        }));
        $$(BOX + " [data-sched]").forEach(b => b.addEventListener("click", () => {
            const v = +b.dataset.sched;
            schedOffset = v === 0 ? 0 : schedOffset + v;
            if (BOX === "#wbRight")
                renderRight();
            else
                renderDaily(false);
        }));
        $$(BOX + " [data-slot]").forEach(b => b.addEventListener("click", () => {
            const parts = b.dataset.slot.split("|");
            openPicker(parts[2], parts[0], parts[1]);
        }));
        /* 拖拽改时间：任务块拖到空档上即改期 */
        $$(BOX + " [data-drag]").forEach(el => {
            el.addEventListener("dragstart", e => {
                dragSpec = el.dataset.drag;
                el.classList.add("dragging");
                try {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", dragSpec);
                }
                catch (err) { }
            });
            el.addEventListener("dragend", () => {
                el.classList.remove("dragging");
                dragSpec = "";
                $$(BOX + " .tl-gap.drop-on").forEach(z => z.classList.remove("drop-on"));
            });
        });
        $$(BOX + " .tl-gap").forEach(z => {
            z.addEventListener("dragover", e => {
                if (!dragSpec)
                    return;
                e.preventDefault();
                try {
                    e.dataTransfer.dropEffect = "move";
                }
                catch (err) { }
                z.classList.add("drop-on");
            });
            z.addEventListener("dragleave", () => z.classList.remove("drop-on"));
            z.addEventListener("drop", e => {
                e.preventDefault();
                z.classList.remove("drop-on");
                const spec = dragSpec;
                dragSpec = "";
                if (!spec)
                    return;
                const parts = z.dataset.slot.split("|");
                moveBlock(spec, parts[2], parts[0]);
            });
        });
        /* 已完成块的「撤销」：不用去点那个小 checkbox */
        $$(BOX + " [data-undo-occ]").forEach(b => b.addEventListener("click", () => toggleOccurrence(b.dataset.undoOcc)));
        $$(BOX + " [data-undo-pin]").forEach(b => b.addEventListener("click", () => togglePinDone(b.dataset.undoPin, false)));
        $$(BOX + " [data-edit]").forEach(b => b.addEventListener("click", () => openTask(b.dataset.edit)));
        const add = $(BOX + " #btnAddDaily");
        if (add)
            add.addEventListener("click", () => openDaily());
        const addTop = $(BOX + " #btnAddDailyTop");
        if (addTop)
            addTop.addEventListener("click", () => openDaily());
        const vb = $(BOX + " #btnVacation");
        if (vb)
            vb.addEventListener("click", openVacation);
        /* 展开 / 收起未来 7 天（默认只看今天） */
        const tgl = $(BOX + " #btnToggleDays");
        if (tgl)
            tgl.addEventListener("click", () => { dailyExpanded = !dailyExpanded; renderDaily(false); });
        /* 专注计时入口（每日任务卡片 / 日程里的循环任务） */
        $$(BOX + " [data-focus]").forEach(b => b.addEventListener("click", () => { focusFrom(b.dataset.focus); }));
        /* 每日任务板块自己的搜索框（只按关键词过滤，不继承长期任务板块的分类筛选） */
        const dq = $(BOX + " #dq");
        if (dq)
            dq.addEventListener("input", e => {
                filter.keyword = e.target.value.trim();
                renderDaily(false);
                renderRight();
                const n = $(BOX + " #dq");
                if (n) {
                    n.focus();
                    const L = n.value.length;
                    try {
                        n.setSelectionRange(L, L);
                    }
                    catch (err) { }
                }
            });
        /* 首次空态卡：点任一按钮即视为已完成引导 */
        const obTask = $("#obTask");
        if (obTask)
            obTask.addEventListener("click", () => { markOnboarded(); renderDaily(false); openTask(); });
        const obSched = $("#obSchedule");
        if (obSched)
            obSched.addEventListener("click", () => { markOnboarded(); renderDaily(false); openSchedule(); });
    }
    /* 弹窗 / Dialogs */
    function currentSubs() {
        const t = editingId ? tasks.find(x => x.id === editingId) : null;
        return t ? (t.subtasks = t.subtasks || []) : draftSubs;
    }
    function renderSubEditor() {
        const arr = currentSubs();
        $("#subEditorList").innerHTML = arr.length ? arr.map(s => `
      <div class="sub-row ${s.done ? "done" : ""}">
        <input type="checkbox" data-esub="${s.id}" ${s.done ? "checked" : ""} />
        <span class="s-title">${esc(s.title)}</span>
        <input type="number" class="s-min" data-esubmin="${s.id}" value="${s.min || 60}" min="5" max="600" step="5" title="预计时长（分钟）" />
        <button class="icon-btn" data-esubdel="${s.id}">✕</button>
      </div>`).join("") : `<div class="sub-row" style="color:var(--text-3)">还没有子任务</div>`;
        $$("#subEditorList [data-esub]").forEach(cb => cb.addEventListener("change", () => {
            const s = arr.find(x => x.id === cb.dataset.esub);
            if (s) {
                s.done = cb.checked;
                s.doneAt = cb.checked ? (s.doneAt || new Date().toISOString()) : null;
                if (s.min == null)
                    s.min = 60;
                renderSubEditor();
            }
        }));
        $$("#subEditorList [data-esubmin]").forEach(inp => inp.addEventListener("change", () => {
            const s2 = arr.find(x => x.id === inp.dataset.esubmin);
            if (s2)
                s2.min = Math.max(0, parseInt(inp.value, 10) || 60);
        }));
        $$("#subEditorList [data-esubdel]").forEach(b => b.addEventListener("click", () => {
            const i = arr.findIndex(x => x.id === b.dataset.esubdel);
            if (i >= 0)
                arr.splice(i, 1);
            renderSubEditor();
        }));
    }
    function pushSub() {
        const inp = $("#f_subnew");
        const v = inp.value.trim();
        if (!v)
            return;
        currentSubs().push({ id: uid(), title: v, done: false, min: 60 });
        inp.value = "";
        renderSubEditor();
        inp.focus();
    }
    $("#btnSubAdd").addEventListener("click", pushSub);
    $("#f_subnew").addEventListener("keydown", e => { if (e.key === "Enter") {
        e.preventDefault();
        pushSub();
    } });
    function openTask(id) {
        editingId = id || null;
        draftSubs = [];
        const t = id ? tasks.find(x => x.id === id) : null;
        $("#taskTitle").textContent = t ? "编辑主任务" : "新建主任务";
        $("#f_title").value = t ? t.title : "";
        $("#f_subject").value = t ? (t.subject || "") : (filter.subject || "");
        $("#f_priority").value = t ? (t.priority || "P1") : "P1";
        $("#f_start").value = t ? (t.start || "") : toKey(today()); /* 新建时默认今天，免得没日期看不出排在哪 */
        $("#f_due").value = t ? (t.due || "") : "";
        $("#f_status").value = t ? (t.status || "todo") : "todo";
        $("#f_hours").value = t ? (t.hours || "") : "";
        $("#f_note").value = t ? (t.note || "") : "";
        renderSubEditor();
        $("#btnDeleteTask").classList.toggle("hidden", !t);
        $("#taskMask").classList.add("on");
        setTimeout(() => $("#f_title").focus(), 30);
    }
    $("#btnSaveTask").addEventListener("click", () => {
        const title = $("#f_title").value.trim();
        if (!title) {
            toast("主任务名称不能为空");
            $("#f_title").focus();
            return;
        }
        const obj = {
            title: title,
            subject: $("#f_subject").value.trim(),
            priority: $("#f_priority").value,
            start: parseDate($("#f_start").value),
            due: parseDate($("#f_due").value),
            status: $("#f_status").value,
            hours: $("#f_hours").value ? parseFloat($("#f_hours").value) : "",
            note: $("#f_note").value.trim()
        };
        if (editingId) {
            Object.assign(tasks.find(x => x.id === editingId), obj, { adjustedAt: new Date().toISOString() });
            toast("已保存");
        }
        else {
            tasks.push(Object.assign({ id: uid(), kind: "long", subtasks: draftSubs, pins: [] }, obj));
            toast("主任务已添加");
        }
        draftSubs = [];
        closeMask("taskMask");
        render();
    });
    $("#btnDeleteTask").addEventListener("click", () => {
        if (!editingId)
            return;
        const t = tasks.find(x => x.id === editingId);
        if (!confirm(`确定删除「${t.title}」？`))
            return;
        tasks = tasks.filter(x => x.id !== editingId);
        closeMask("taskMask");
        render();
        toast("已删除");
    });
    let dailyPresetDate = null;
    function openDaily(id, presetDate) {
        editingId = id || null;
        dailyPresetDate = presetDate || null;
        const t = id ? tasks.find(x => x.id === id) : null;
        const onceDefault = (t && t.cycleDays === 0 && (t.pins?.[0]?.date || t.plannedDate)) || presetDate || toKey(today());
        $("#dailyTitle").textContent = t ? "编辑任务" : (presetDate ? `新建任务 · ${dayName(presetDate)}` : "新建任务");
        $("#f_d_title").value = t ? t.title : "";
        $("#f_d_cycle").value = t ? String(t.cycleDays ?? 3) : "3";
        $("#f_d_once").value = onceDefault;
        $("#f_d_need").value = t ? (t.need || 60) : 60;
        $("#f_d_session").value = t ? (t.session || "any") : "afternoon";
        $("#f_d_slot").value = t ? (t.slot || "") : "";
        $("#f_d_note").value = t ? (t.note || "") : "";
        $("#f_d_once_wrap").classList.toggle("hidden", $("#f_d_cycle").value !== "0");
        $("#btnDeleteDaily").classList.toggle("hidden", !t);
        $("#dailyMask").classList.add("on");
        setTimeout(() => $("#f_d_title").focus(), 30);
    }
    $("#f_d_cycle").addEventListener("change", () => {
        $("#f_d_once_wrap").classList.toggle("hidden", $("#f_d_cycle").value !== "0");
    });
    function firstFreeStart(dateKey, need) {
        const bs = freeBlocks(dateKey) || [];
        const a = availablePins(dateKey);
        const st = StudyCore.choose(a.avail, need);
        return st !== null && a.used + need <= modernProfile.dailyBudgetMinutes ? StudyCore.hm(st) : null;
    }
    $("#btnSaveDaily").addEventListener("click", () => {
        const title = $("#f_d_title").value.trim();
        if (!title) {
            toast("任务名称不能为空");
            $("#f_d_title").focus();
            return;
        }
        const cycle = parseInt($("#f_d_cycle").value, 10);
        const once = cycle === 0;
        const obj = {
            title: title,
            cycleDays: once ? 0 : (cycle || 3),
            need: StudyCore.clamp($("#f_d_need").value, 5, 240, 60),
            session: $("#f_d_session").value,
            slot: $("#f_d_slot").value.trim(),
            note: $("#f_d_note").value.trim()
        };
        const date = $("#f_d_once").value || toKey(today());
        if (editingId) {
            const t = tasks.find(x => x.id === editingId);
            const wasOnce = t.cycleDays === 0;
            Object.assign(t, obj, { adjustedAt: new Date().toISOString(), plannedDate: date });
            if (once) {
                t.pins = (t.pins || []).filter(p => p.done);
                if (!wasOnce)
                    t.doneDates = [];
            }
            else if (wasOnce) {
                t.pins = [];
            }
            toast("已保存，日程已重排");
        }
        else {
            const nt = Object.assign({ id: uid(), kind: "daily", doneDates: [], pins: [], status: "todo", priority: "P1", subject: "每日循环", offset: 0 }, obj);
            if (once) {
                const st = firstFreeStart(date, obj.need);
                nt.plannedDate = date;
                nt.pins = [];
                if (!st)
                    toast("那天没有足够的空闲时段，已建好但没排进去");
            }
            else if (dailyPresetDate) {
                nt.offset = Math.max(0, Math.round((new Date(dailyPresetDate + "T00:00:00") - today()) / 86400000));
            }
            tasks.push(nt);
            toast(once ? "已添加一次性任务" : "已添加循环任务");
        }
        dailyPresetDate = null;
        closeMask("dailyMask");
        render();
    });
    $("#btnDeleteDaily").addEventListener("click", () => {
        if (!editingId)
            return;
        const t = tasks.find(x => x.id === editingId);
        if (!confirm(`确定删除「${t.title}」？`))
            return;
        tasks = tasks.filter(x => x.id !== editingId);
        closeMask("dailyMask");
        render();
        toast("已删除");
    });
    function openPicker(date, start, end) {
        pickTarget = { date: date, start: start };
        $("#pickTitle").innerHTML = `安排到${esc(dayName(date))} <span class="pick-title-meta">${date.slice(5).replace("-", "/")} · ${start}–${end}</span>`;
        const dailies = tasks.filter(t => t.kind === "daily" && !t.temp);
        const longs = tasks.filter(t => t.kind !== "daily" && t.status !== "done");
        $("#pickDaily").innerHTML = dailies.length ? dailies.map(t => `
      <button class="pick-item" data-pick="${t.id}"><b>${esc(t.title)}</b>
        <div class="p-sub"><span class="pick-pill">${t.cycleDays === 0 ? "一次性" : t.cycleDays + " 天一轮"}</span><span class="pick-pill">${t.need || 60} 分钟</span>${(t.pins || []).some(p => p.date === date) ? '<span class="pick-pill warn">这天已排</span>' : ''}</div></button>`).join("")
            : `<div class="panel-sub">没有循环任务</div>`;
        $("#pickLong").innerHTML = longs.length ? longs.map(t => `
      <button class="pick-item" data-pick="${t.id}"><b>${esc(t.title)}</b>
        <div class="p-sub">${t.subject ? `<span class="pick-pill">${esc(t.subject)}</span>` : ''}${t.due ? `<span class="pick-pill">截止 ${esc(t.due)}</span>` : ''}</div></button>`).join("")
            : `<div class="panel-sub">没有进行中的长期任务</div>`;
        const subs = [];
        tasks.filter(t => t.kind !== "daily" && t.status !== "done").forEach(t => {
            (t.subtasks || []).filter(x => !x.done).forEach(x => subs.push({ t: t, s: x }));
        });
        $("#pickSub").innerHTML = subs.length ? subs.map(x => `
      <button class="pick-item sub" data-picksub="${x.t.id}|${x.s.id}"><b>${esc(x.s.title)}</b>
        <div class="p-sub"><span class="pick-pill">${esc(x.t.title)}</span>${(x.t.pins || []).some(p => p.date === date && p.subId === x.s.id) ? '<span class="pick-pill warn">这天已排</span>' : ''}</div></button>`).join("")
            : `<div class="panel-sub">没有未完成的子任务 —— 去长期任务卡片里拆几条</div>`;
        $$("#pickMask [data-picksub]").forEach(b => b.addEventListener("click", () => {
            const ids = b.dataset.picksub.split("|");
            const t = tasks.find(x => x.id === ids[0]);
            if (!t)
                return;
            t.pins = t.pins || [];
            if (t.pins.some(p => p.date === pickTarget.date && p.subId === ids[1])) {
                toast("这个子任务这天已经排过了");
                return;
            }
            const _sub = (t.subtasks || []).find(x => x.id === ids[1]);
            if (!canPin(pickTarget.date, pickTarget.start, (_sub && _sub.min) || 60)) {
                toast("时段冲突或超出预算");
                return;
            }
            t.pins.push({ date: pickTarget.date, start: pickTarget.start, done: false, subId: ids[1], min: (_sub && _sub.min) || 60 });
            closeMask("pickMask");
            render();
            toast("已安排到 " + dayName(pickTarget.date) + " " + pickTarget.start);
        }));
        $$("#pickMask [data-pick]").forEach(b => b.addEventListener("click", () => {
            const t = tasks.find(x => x.id === b.dataset.pick);
            t.pins = t.pins || [];
            if (t.pins.some(p => p.date === pickTarget.date && p.start === pickTarget.start)) {
                toast("这个时段已经有它了");
                return;
            }
            if (!canPin(pickTarget.date, pickTarget.start, t.kind === "daily" ? t.need || 60 : 60)) {
                toast("时段冲突或超出预算");
                return;
            }
            t.pins.push({ date: pickTarget.date, start: pickTarget.start, done: false, min: t.kind === "daily" ? (t.need || 60) : 60 });
            closeMask("pickMask");
            render();
            toast("已安排到 " + dayName(pickTarget.date) + " " + pickTarget.start);
        }));
        $("#pickMask").classList.add("on");
        setTimeout(() => { const el = $("#pickNew"); if (el)
            el.focus(); }, 30);
    }
    $("#btnPickNew").addEventListener("click", () => {
        const title = $("#pickNew").value.trim();
        if (!pickTarget)
            return;
        if (!title) {
            toast("先写个任务名");
            $("#pickNew").focus();
            return;
        }
        const need = StudyCore.clamp($("#pickNewNeed").value, 5, 240, 60);
        if (!canPin(pickTarget.date, pickTarget.start, need)) {
            toast("时段冲突或超出预算");
            return;
        }
        tasks.push({ id: uid(), kind: "daily", temp: true, title: title, cycleDays: 0, need: need, session: "any",
            slot: "", note: "", doneDates: [], skipDates: [], status: "todo", priority: "P1", subject: "临时",
            pins: [{ date: pickTarget.date, start: pickTarget.start, done: false, min: need }] });
        $("#pickNew").value = "";
        closeMask("pickMask");
        render();
        toast("已加到 " + dayName(pickTarget.date) + " " + pickTarget.start);
    });
    /* 导入导出 / Import and export */
    $("#btnBulkSave").addEventListener("click", () => {
        const lines = $("#bulkText").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        let n = 0, undated = 0;
        lines.forEach(line => {
            if (line.startsWith("#") || line.startsWith("//"))
                return;
            const parts = line.split(/\s*\|\s*|\t+/).map(s => s.trim()).filter(s => s !== "");
            if (!parts.length)
                return;
            const [title, subject, due, priority, hours] = parts;
            const dueKey = parseDate(due || "");
            if (!dueKey)
                undated++;
            tasks.push({
                id: uid(), kind: "long", subtasks: [], pins: [], title: title,
                subject: subject || "",
                due: dueKey,
                start: "",
                priority: /^p?0$/i.test(priority || "") ? "P0" : /^p?2$/i.test(priority || "") ? "P2" : "P1",
                status: "todo",
                hours: hours && !isNaN(parseFloat(hours)) ? parseFloat(hours) : "",
                note: ""
            });
            n++;
        });
        closeMask("bulkMask");
        $("#bulkText").value = "";
        render();
        toast(`已导入 ${n} 条主任务` + (undated ? `，其中 ${undated} 条没填日期，先放在看板「未开始」列` : ""));
    });
    $("#bkExport2").addEventListener("click", () => { doExport(); closeMask("backupMask"); });
    $("#fileInput").addEventListener("change", e => {
        const f = e.target.files[0];
        if (!f)
            return;
        const r = new FileReader();
        r.onload = () => {
            try {
                const d = JSON.parse(r.result);
                const list = Array.isArray(d) ? d : d.tasks;
                if (!Array.isArray(list))
                    throw new Error("bad");
                if (!confirm(`将用备份里的 ${list.length} 条任务替换当前的 ${tasks.length} 条，继续？`))
                    return;
                tasks = normalize(list);
                restoreModern(d);
                if (Array.isArray(d.classes)) {
                    CLASSES = sanitizeClasses(d.classes);
                    saveClasses();
                }
                if (Array.isArray(d.vacations)) {
                    vacations = d.vacations;
                    saveVacations();
                }
                if (Array.isArray(d.makeups)) {
                    makeups = d.makeups;
                    saveMakeups();
                }
                markExported();
                render();
                toast("导入成功");
            }
            catch (err) {
                toast("文件格式不正确");
            }
            e.target.value = "";
        };
        r.readAsText(f);
    });
    /* 顶部提醒条 + 桌面通知 */
    function renderAlerts() {
        const tk = toKey(today());
        const boxes = [];
        const cls = classesOn(tk);
        const vToday = vacAt(tk);
        if (vToday) {
            const isHol = (vToday.kind || "leave") === "holiday";
            boxes.push({ type: isHol ? "info" : "warn", icon: ICONS.off, html: "今天在假期内（<b>" + esc(vToday.name || "假期") + "</b>）：不上课" +
                    (isHol ? "，循环任务照常排" : "，也不自动排任务") });
        }
        const mkToday = makeupOn(tk);
        if (mkToday) {
            boxes.push({ type: "warn", icon: ICONS.repeat, html: "今天是调休上课日：按 <b>" + makeupLabel(mkToday) + "</b> 的课表上" +
                    (mkToday.name ? "（" + esc(mkToday.name) + "）" : "") });
        }
        if (false && cls.length) {
            boxes.push({ type: "info", icon: ICONS.calendar, html: "今天 <b>" + cls.length + "</b> 节课：" +
                    cls.map(c => c.start + " " + esc(c.name) + "（" + esc(c.room) + "）").join("、") });
        }
        const od = tasks.filter(t => t.kind !== "daily" && isOverdue(t));
        if (od.length) {
            boxes.push({ type: "danger", icon: ICONS.alert, html: "<b>" + od.length + "</b> 个主任务已经逾期：" +
                    od.map(t => esc(t.title) + (t.due ? "（" + t.due + "）" : "")).join("、") });
        }
        const soon = tasks.filter(t => {
            if (t.kind === "daily" || t.status === "done" || !t.due)
                return false;
            const d = daysUntil(t.due);
            return d !== null && d >= 0 && d <= 3;
        });
        if (soon.length) {
            boxes.push({ type: "warn", icon: ICONS.hourglass, html: "快要到期：" + soon.map(t => esc(t.title) + "（" + t.due + "）").join("、") });
        }
        const p1 = planDays(1, 0);
        const dueNow = p1.days[0].items.filter(x => !x.done && !x.emergency);
        if (false && dueNow.length) {
            boxes.push({ type: "info", icon: ICONS.check, html: "今天该做 <b>" + dueNow.length + "</b> 项循环任务：" +
                    dueNow.map(x => esc(x.t.title)).join("、") });
        }
        const past = planDays(7, -7);
        let missed = 0;
        past.days.forEach(d => d.items.forEach(x => { if (!x.done && !x.emergency && !d.skipPlan)
            missed++; }));
        if (missed) {
            boxes.push({ type: "warn", icon: ICONS.hourglass, html: "过去 7 天有 <b>" + missed + "</b> 次循环任务没打卡 —— 点日程的「上一周」可以补打卡" });
        }
        if (false) {
            boxes.push({ type: "info", icon: ICONS.bell, html: "想在上课 / 任务开始前收到系统提醒吗？", act: '<button class="btn sm" id="btnNotify">开启桌面提醒</button>' +
                    '<button class="btn sm" id="btnNotifyNo">不再提示</button>' });
        }
        const el = $("#alertBar");
        if (!el)
            return;
        el.innerHTML = boxes.length ? '<div class="alert-bar">' + boxes.map(b => '<div class="alert ' + b.type + '"><span class="a-icon">' + (b.icon || "•") + '</span>' +
            '<div class="a-body">' + b.html + '</div>' +
            (b.act ? '<div class="a-act">' + b.act + '</div>' : "") + '</div>').join("") + '</div>' : "";
        const bn = $("#btnNotify");
        if (bn)
            bn.addEventListener("click", requestNotify);
        const bn2 = $("#btnNotifyNo");
        if (bn2)
            bn2.addEventListener("click", () => {
                localStorage.setItem("sp-test-notify-dismiss", "1");
                renderAlerts();
                toast("好，不再提示了");
            });
        Array.from(el.querySelectorAll("[data-go]")).forEach(b => b.addEventListener("click", () => jumpTo(b.dataset.go)));
    }
    const NOTIFY_KEY = "sp-test-notify";
    const NOTIFIED_KEY = "sp-test-notified";
    function notifyEnabled() { return localStorage.getItem(NOTIFY_KEY) === "on"; }
    function notifiedList() { try {
        const a = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || "[]");
        return Array.isArray(a) ? a : [];
    }
    catch (e) {
        return [];
    } }
    function wasNotified(k) { return notifiedList().indexOf(k) >= 0; }
    function markNotified(k) {
        try {
            const a = notifiedList();
            if (a.indexOf(k) < 0)
                a.push(k);
            if (a.length > 300)
                a = a.slice(-300);
            localStorage.setItem(NOTIFIED_KEY, JSON.stringify(a));
        }
        catch (e) { }
    }
    function sendNotify(key, title, body) {
        if (wasNotified(key))
            return;
        markNotified(key);
        try {
            if (typeof Notification !== "undefined")
                new Notification(title, { body: body });
        }
        catch (e) { }
    }
    function requestNotify() {
        if (typeof Notification === "undefined") {
            toast("这个浏览器不支持桌面通知");
            return;
        }
        return Notification.requestPermission().then(p => {
            if (p === "granted") {
                localStorage.setItem(NOTIFY_KEY, "on");
                toast("已开启提醒");
                render();
                notifyTick();
            }
            else
                toast("没有拿到通知权限");
        });
    }
    function notifyTick() {
        if (!notifyEnabled() || typeof Notification === "undefined" || Notification.permission !== "granted")
            return;
        const now = new Date();
        const tk = toKey(now);
        const hm = pad(now.getHours()) + ":" + pad(now.getMinutes());
        if (now.getHours() >= 7) {
            const cls = classesOn(tk);
            const p1 = planDays(1, 0);
            const due = p1.days[0].items.filter(x => !x.done && !x.emergency);
            sendNotify("brief|" + tk, "今日安排", "课程 " + cls.length + " 节 · 循环任务 " + due.length + " 项 · 空闲 " +
                hoursOf(p1.days[0].free.map(b => [b.start, b.end])).toFixed(1) + " 小时");
        }
        const d0 = planDays(1, 0).days[0];
        const ups = [];
        d0.cls.forEach(c => ups.push({ start: c.start, title: "上课：" + c.name, room: c.room }));
        d0.items.forEach(x => ups.push({ start: x.block ? x.block.start : "", title: x.t ? x.t.title : "", room: "" }));
        d0.pins.forEach(x => ups.push({ start: x.start || "", title: x.t ? x.t.title : "", room: "" }));
        ups.forEach(u => {
            if (!u.start || !u.title)
                return;
            const diff = mins(u.start) - mins(hm);
            if (diff > 0 && diff <= 30) {
                sendNotify("ev|" + tk + "|" + u.start + "|" + u.title, "还有 " + diff + " 分钟", u.title + (u.room ? "（" + u.room + "）" : ""));
            }
        });
    }
    /* 习惯连续天数 */
    /* 周期感知：跳过的日期不算断，今天刚好是周期点但还没做也不算断
       —— 否则「每 3 天练一次」按日历天算，连续天数永远是 1 */
    function dailyStreak(t) {
        const done = new Set(t.doneDates || []);
        const skip = new Set(t.skipDates || []);
        const cycle = t.cycleDays === 0 ? 0 : (t.cycleDays || 3);
        if (cycle === 0) {
            const n = done.size ? 1 : 0;
            return { cur: n, best: n };
        }
        const tk = toKey(today());
        const all = Array.from(new Set([].concat(t.doneDates || [], t.skipDates || []))).sort();
        const anchor = all.length ? new Date(all[0] + "T00:00:00") : new Date(tk + "T00:00:00");
        const occ = [];
        let cur = new Date(anchor), guard = 0;
        while (toKey(cur) <= tk && guard < 3000) {
            occ.push(toKey(cur));
            cur = addDays(cur, cycle);
            guard++;
        }
        let best = 0, run = 0;
        occ.forEach(k => {
            if (skip.has(k))
                return;
            if (done.has(k)) {
                run++;
                if (run > best)
                    best = run;
            }
            else
                run = 0;
        });
        let i = occ.length - 1;
        if (i >= 0 && occ[i] === tk && !done.has(tk) && !skip.has(tk))
            i--;
        let curS = 0;
        while (i >= 0) {
            const k = occ[i];
            if (skip.has(k)) {
                i--;
                continue;
            }
            if (done.has(k)) {
                curS++;
                i--;
            }
            else
                break;
        }
        return { cur: curS, best: best };
    }
    /* 月历热图 */
    function dailyDoneOn(key) {
        let n = 0;
        tasks.forEach(t => { if (t.kind === "daily" && !t.temp && (t.doneDates || []).indexOf(key) >= 0)
            n++; });
        return n;
    }
    /* 打卡切换（长期视图与每日视图共用同一套逻辑） */
    function toggleDailyDone(id) {
        const t = tasks.find(x => x.id === id);
        if (!t)
            return;
        const tk = toKey(today());
        t.doneDates = t.doneDates || [];
        t.logs = t.logs || [];
        const i = t.doneDates.indexOf(tk);
        if (i >= 0) {
            t.doneDates.splice(i, 1);
            t.logs = t.logs.filter(l => l.d !== tk || l.measured);
            toast("已取消今天的打卡");
        }
        else {
            t.doneDates.push(tk);
            toast("打卡成功 ✓");
        }
        render();
    }
    function toggleOccurrence(v) {
        const ids = String(v || "").split("|");
        const t = tasks.find(x => x.id === ids[0]);
        if (!t)
            return;
        t.doneDates = t.doneDates || [];
        t.logs = t.logs || [];
        const i = t.doneDates.indexOf(ids[1]);
        if (i >= 0) {
            t.doneDates.splice(i, 1);
            t.logs = t.logs.filter(l => l.d !== ids[1] || l.measured);
        }
        else {
            t.doneDates.push(ids[1]);
        }
        render();
    }
    function togglePinDone(v, checked) {
        const ids = String(v || "").split("|");
        const t = tasks.find(x => x.id === ids[0]);
        if (!t)
            return;
        const p = (t.pins || []).find(x => x.date === ids[1] && x.start === ids[2]);
        if (!p)
            return;
        p.done = checked;
        p.doneAt = checked ? new Date().toISOString() : null;
        if (checked && !p.min)
            p.min = t.kind === "daily" ? (t.need || 60) : 60;
        if (p.subId) {
            const sp = (t.subtasks || []).find(x => x.id === p.subId);
            if (sp) {
                sp.done = checked;
                sp.doneAt = checked ? new Date().toISOString() : null;
            }
        }
        render();
    }
    /* 专注计时 / Focus timer */
    const FOCUS_KEY = "sp-test-focus";
    function focusLoad() {
        let d = null;
        try {
            d = JSON.parse(localStorage.getItem(FOCUS_KEY) || "null");
        }
        catch (e) { }
        if (!d || !d.id) {
            return;
        }
        if (d.mode === 'pomodoro') {
            d.config = StudyCore.pomodoroConfig(d.config);
            d.phase = ['work', 'short', 'long'].includes(d.phase) ? d.phase : 'work';
            d.completed = Math.max(0, Math.floor(Number(d.completed) || 0));
            d.runId = d.runId || uid();
            d.need = d.config[d.phase];
            d.ms = Math.min(d.need * 60000, Math.max(0, Number(d.ms) || 0));
            // Never infer study or rest during a closed application.
            d.pausedByReload = !!d.running;
            d.running = false;
            d.lastAt = null;
        }
        else if (d.running && d.lastAt) {
            const gap = Date.now() - d.lastAt;
            if (gap > 0 && gap < 5 * 60 * 1000)
                d.ms = (d.ms || 0) + gap;
            else {
                d.running = false;
                d.pausedByReload = true;
            }
            d.lastAt = d.running ? Date.now() : null;
        }
        focus = d;
    }
    function focusSave() {
        try {
            if (focus)
                localStorage.setItem(FOCUS_KEY, JSON.stringify(focus));
            else
                localStorage.removeItem(FOCUS_KEY);
        }
        catch (e) { }
    }
    function focusElapsedMs() {
        if (!focus)
            return 0;
        const ms = (focus.ms || 0) + (focus.running ? Math.max(0, Date.now() - (focus.lastAt || Date.now())) : 0);
        return ["countdown", "pomodoro"].includes(focus.mode) ? Math.min(ms, focus.need * 60000) : ms;
    }
    function fmtClock(ms) {
        const s = Math.max(0, Math.floor(ms / 1000));
        const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
        return (h ? h + ":" : "") + pad(m) + ":" + pad(ss);
    }
    function beep() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC)
                return;
            const ctx = new AC();
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = "sine";
            o.frequency.value = 880;
            g.gain.setValueAtTime(0.0001, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
            o.connect(g);
            g.connect(ctx.destination);
            o.start();
            o.stop(ctx.currentTime + 0.55);
            setTimeout(() => { try {
                ctx.close();
            }
            catch (e) { } }, 900);
        }
        catch (e) { }
    }
    const POMO_KEY = 'sp-pomodoro-config-v1';
    function getPomoConfig() { try {
        return StudyCore.pomodoroConfig(JSON.parse(localStorage.getItem(POMO_KEY) || '{}'));
    }
    catch {
        return StudyCore.pomodoroConfig();
    } }
    function pomoForm(c) { return `<div class="pomo-config-grid">${[['work', '专注'], ['short', '短休息'], ['long', '长休息'], ['rounds', '长休息间隔（轮）']].map(([k, l]) => `<label>${l}<input type="number" data-pomo="${k}" min="1" max="${{ work: 240, short: 60, long: 120, rounds: 12 }[k]}" value="${c[k]}"></label>`).join('')}</div><div class="pomo-config-options">${[['autoRest', '自动开始休息'], ['autoWork', '自动开始下一轮'], ['sound', '阶段提示音']].map(([k, l]) => `<label><input type="checkbox" data-pomo="${k}" ${c[k] ? 'checked' : ''}>${l}</label>`).join('')}</div>`; }
    function readPomoForm(root) { const c = {}; for (const el of root.querySelectorAll('[data-pomo]')) {
        if (el.type === 'checkbox')
            c[el.dataset.pomo] = el.checked;
        else {
            const n = Number(el.value);
            if (!Number.isInteger(n) || n < +el.min || n > +el.max) {
                toast('请检查番茄钟时长与轮数');
                return null;
            }
            c[el.dataset.pomo] = n;
        }
    } return StudyCore.pomodoroConfig(c); }
    function storePomo(c) { try {
        localStorage.setItem(POMO_KEY, JSON.stringify(c));
    }
    catch { } }
    function configurePomo(target, c) { Object.assign(target, { mode: 'pomodoro', config: c, phase: 'work', completed: 0, runId: uid(), need: c.work, ms: 0, running: true, lastAt: Date.now() }); }
    function chooseFocusMode() { const mode = $('#freeFocusMode').value; if (mode === 'pomodoro') {
        const c = readPomoForm($('#pomoFields'));
        if (!c)
            return null;
        storePomo(c);
        return { mode, c };
    } const need = Number($('#freeFocusMinutes').value); if (mode === 'countdown' && (!Number.isInteger(need) || need < 1 || need > 240)) {
        toast('请输入 1–240 分钟');
        return null;
    } return { mode, need }; }
    function startFocus(id, subId, choice) {
        if (focus) {
            toast("请先结束或放弃当前专注");
            return;
        }
        const t = tasks.find(x => x.id === id);
        if (!t)
            return;
        const sub = subId ? (t.subtasks || []).find(x => x.id === subId) : null;
        const hrs = parseFloat(t.hours);
        focus = {
            id: id, subId: subId || null,
            title: sub ? sub.title : t.title,
            parent: sub ? t.title : "",
            need: sub ? (sub.min || 60) : (t.kind === "daily" ? (t.need || 60) : (hrs > 0 ? Math.round(hrs * 60) : 60)),
            ms: 0, running: true, lastAt: Date.now(), date: toKey(today()), warned: false
        };
        if (choice?.mode === 'pomodoro')
            configurePomo(focus, choice.c);
        else if (choice?.mode === 'countdown') {
            focus.mode = 'countdown';
            focus.need = choice.need;
        }
        focusSave();
        renderFocus();
        toast("开始专注：" + focus.title);
    }
    let focusCompact = false, focusPip = null;
    function startFreeFocus() {
        if (focus) {
            toast("请先结束当前专注");
            return;
        }
        const name = $('#freeFocusName').value.trim().slice(0, 80) || '自由专注';
        const choice = chooseFocusMode();
        if (!choice)
            return;
        const need = Number($('#freeFocusMinutes').value) || 25;
        focus = { id: 'free-' + uid(), free: true, title: name, parent: '', need, mode: choice.mode, ms: 0, running: true, lastAt: Date.now(), date: toKey(today()), warned: false };
        if (choice.mode === 'pomodoro')
            configurePomo(focus, choice.c);
        closeMask('focusMask');
        focusSave();
        renderFocus();
    }
    function displayFocusTime() { return fmtClock(['countdown', 'pomodoro'].includes(focus?.mode) ? Math.ceil(Math.max(0, focus.need * 60000 - focusElapsedMs()) / 1000) * 1000 : focusElapsedMs()); }
    function focusPhaseLabel() { return focus?.mode === 'pomodoro' ? ({ work: '专注', short: '短休息', long: '长休息' }[focus.phase]) : focus?.mode === 'countdown' ? '单次倒计时' : '正计时'; }
    function pomoRound() { const n = focus.config.rounds; return focus.phase === 'work' ? focus.completed % n + 1 : (focus.completed - 1) % n + 1; }
    function pomoDots() { const n = focus.config.rounds; const done = focus.phase === 'work' ? focus.completed % n : ((focus.completed - 1) % n + 1); return Array.from({ length: n }, (_, i) => `<i class="${i < done ? 'done' : i === done && focus.phase === 'work' ? 'current' : ''}"></i>`).join(''); }
    function syncMiniWindow() {
        const state = focus ? { title: focus.title, time: displayFocusTime(), running: focus.running, mode: focus.mode || 'countup', phase: focus.phase || '', label: focusPhaseLabel(), round: focus.mode === 'pomodoro' ? pomoRound() : 0, rounds: focus.config?.rounds || 0, completed: focus.completed || 0, progress: Math.min(1, focusElapsedMs() / (focus.need * 60000)), expired: focus.mode === 'countdown' && focusElapsedMs() >= focus.need * 60000 } : null;
        if (window.studyDesktop)
            window.studyDesktop.syncFocus(state);
        if (!focusPip || focusPip.closed)
            return;
        if (!focus) {
            focusPip.close();
            return;
        }
        const d = focusPip.document;
        d.body.dataset.phase = state.phase;
        d.getElementById('miniName').textContent = focus.title;
        d.getElementById('miniTime').textContent = state.time;
        d.getElementById('miniPause').textContent = focus.running ? '暂停' : '继续';
        d.getElementById('miniPause').disabled = state.expired;
        d.getElementById('miniMode').textContent = state.label + (state.rounds ? ' · 第 ' + state.round + '/' + state.rounds + ' 轮' : '');
        d.getElementById('miniSkip').hidden = !(state.mode === 'pomodoro' && state.phase !== 'work');
    }
    async function openMiniWindow() {
        if (!focus)
            return;
        if (window.studyDesktop) {
            await window.studyDesktop.openMini();
            focusCompact = true;
            renderFocus();
            return;
        }
        if (!window.documentPictureInPicture) {
            focusCompact = true;
            renderFocus();
            toast('当前浏览器不支持独立浮窗，已切换为迷你模式');
            return;
        }
        try {
            if (focusPip && !focusPip.closed) {
                focusPip.focus();
                return;
            }
            const w = await window.documentPictureInPicture.requestWindow({ width: 320, height: 230 });
            if (!focus) {
                w.close();
                return;
            }
            focusPip = w;
            const d = w.document;
            d.title = '专注钟';
            d.body.innerHTML = `<style>body{margin:0;padding:14px 20px;background:#f5f6f8;color:#18181b;font:14px system-ui,sans-serif;text-align:center}#miniName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650}#miniTime{font-size:42px;font-variant-numeric:tabular-nums;line-height:1.4}#miniMode{font-size:12px;color:#646b78}button{border:1px solid #dce0e8;border-radius:10px;padding:8px 18px;background:white;color:#3d5bd9;font:inherit;cursor:pointer}button+button{margin-left:8px}@media(prefers-color-scheme:dark){body{background:#20232b;color:#f3f4f6}button{background:#30343d;color:#aabaff;border-color:#474c59}}</style><div id="miniMode"></div><div id="miniName"></div><div id="miniTime"></div><button id="miniPause"></button><button id="miniSkip" hidden>跳过休息</button><button id="miniFinish">结束记录</button>`;
            d.getElementById('miniPause').onclick = () => focus?.running ? focusPause() : focusResume();
            d.getElementById('miniFinish').onclick = focusFinish;
            d.getElementById('miniSkip').onclick = skipPomoRest;
            w.addEventListener('pagehide', () => { if (focusPip === w)
                focusPip = null; });
            focusCompact = true;
            renderFocus();
        }
        catch (e) {
            focusCompact = true;
            renderFocus();
            toast('独立浮窗不可用，已切换为迷你模式');
        }
    }
    window.studyDesktop?.onFocusAction(action => { if (action === 'toggle') {
        if (focus?.running)
            focusPause();
        else
            focusResume();
    }
    else if (action === 'finish')
        focusFinish();
    else if (action === 'skip')
        skipPomoRest(); });
    function focusFrom(v) {
        const p = String(v || "").split("|");
        startFocus(p[0], p[1] || null);
    }
    function focusPause() {
        if (!focus || !focus.running)
            return;
        focus.ms = focusElapsedMs();
        focus.running = false;
        focus.lastAt = null;
        focusSave();
        renderFocus();
    }
    function focusResume() {
        if (!focus || focus.running)
            return;
        if (focus.mode === 'countdown' && focusElapsedMs() >= focus.need * 60000)
            return;
        focus.running = true;
        focus.lastAt = Date.now();
        focusSave();
        renderFocus();
    }
    // Use the round identity as a deduplication key across reloads and retries.
    function recordPomoWork(ms) { const min = Math.round(ms / 60000); if (min < 1)
        return 0; const t = tasks.find(x => x.id === focus.id), id = 'pomo-' + focus.runId + '-' + focus.completed; if (!modernSessions.some(s => s.id === id)) {
        modernSessions.push({ id, taskId: t?.id || '', occurrence: focus.occurrence || '', title: focus.title, group: t?.subject || '自主学习', date: focus.date || toKey(today()), minutes: min, source: 'timer' });
        save();
    } return min; }
    function advancePomo() { if (focus?.mode !== 'pomodoro')
        return; const wasWork = focus.phase === 'work'; if (wasWork)
        recordPomoWork(focus.need * 60000); const next = StudyCore.pomodoroNext(focus.phase, focus.completed, focus.config); Object.assign(focus, next, { ms: 0, lastAt: next.running ? Date.now() : null, date: toKey(today()), warned: false }); focusSave(); if (focus.config.sound)
        beep(); const label = focusPhaseLabel(); try {
        if (Notification.permission === 'granted')
            new Notification(wasWork ? '专注完成' : '休息结束', { body: label + (next.running ? '已开始' : ' · 点击继续开始') });
    }
    catch { } render(); toast(wasWork ? '本轮专注已记录 · ' + label : label + ' · 第 ' + pomoRound() + ' 轮'); }
    function skipPomoRest() { if (focus?.mode === 'pomodoro' && focus.phase !== 'work')
        advancePomo(); }
    function focusAbandon() {
        if (!focus)
            return;
        if (focus.mode === 'pomodoro') {
            if (!confirm('放弃当前阶段？已完成的专注轮次会保留。'))
                return;
            focus = null;
            focusSave();
            renderFocus();
            toast('番茄钟已结束');
            return;
        }
        const min = Math.round(focusElapsedMs() / 60000);
        if (!confirm("放弃这次专注？已经计时的 " + min + " 分钟不会记录。"))
            return;
        focus = null;
        focusSave();
        renderFocus();
        toast("已放弃这次专注");
    }
    function focusFinish() {
        if (!focus)
            return;
        if (focus.mode === 'pomodoro') {
            if (focus.phase === 'work')
                recordPomoWork(focusElapsedMs());
            focus = null;
            focusSave();
            render();
            toast('番茄钟已结束 · 已保留实际专注记录');
            return;
        }
        const min = Math.round(focusElapsedMs() / 60000);
        if (min < 1) {
            toast("不足一分钟，继续专注或选择放弃");
            return;
        }
        const t = tasks.find(x => x.id === focus.id);
        const d = focus.date || toKey(today());
        const name = focus.title;
        // Every completed timer contributes one measured session, including free focus.
        modernSessions.push({ id: uid(), taskId: t?.id || '', occurrence: focus.occurrence || '', title: name, group: t?.subject || '自主学习', date: d, minutes: min, source: 'timer' });
        if (t) {
            const pin = focus.pinStart ? (t.pins || []).find(p => p.date === d && p.start === focus.pinStart) : null;
            if (pin) {
                pin.done = true;
                pin.doneAt = new Date().toISOString();
            }
            if (t.kind !== "daily" && !focus.subId) {
                t.completedDays = [...new Set([...(t.completedDays || []), d])];
            }
            if (focus.subId) {
                const s = (t.subtasks || []).find(x => x.id === focus.subId);
                if (s) {
                    s.actualMin = min;
                    s.done = true;
                    s.doneAt = new Date().toISOString();
                    if (s.min == null)
                        s.min = 60;
                }
            }
            else if (t.kind === "daily") {
                t.doneDates = t.doneDates || [];
                t.logs = t.logs || [];
                t.doneDates = t.doneDates.filter(k => k !== d);
                t.logs = t.logs.filter(l => l.d !== d);
                t.doneDates.push(d);
                t.logs.push({ d: d, m: min, measured: true }); /* 实际耗时覆盖默认时长 */
            }
            else if (t.status !== "done") {
                t.status = "doing";
            }
        }
        focus = null;
        focusSave();
        beep();
        try {
            if (typeof Notification !== "undefined" && Notification.permission === "granted")
                new Notification("专注结束", { body: name + " · 实际 " + min + " 分钟" });
        }
        catch (e) { }
        /* 把「计时 → 打卡 → 下一项」串成一条流：结束时就告诉你接下来做什么 */
        let nxt = null;
        try {
            nxt = nextUp(planDays(1, 0).days[0]);
        }
        catch (e) { }
        render();
        toast(nxt ? `已记录 ${min} 分钟 · 下一项：${nxt.title}（${nxt.s}）` : `已记录实际耗时 ${min} 分钟`);
    }
    function renderFocus() {
        const dock = $("#focusDock");
        if (!dock)
            return;
        if (!focus) {
            focusCompact = false;
            syncMiniWindow();
            dock.innerHTML = '<button class="focus-pill" id="btnFocusStart">' + ICONS.clock + '<span>专注</span></button>';
            const b = $("#btnFocusStart");
            if (b)
                b.addEventListener("click", openFocusPick);
            return;
        }
        const ms = focusElapsedMs();
        const mins = ms / 60000;
        const need = focus.need || 60;
        const pct = Math.min(100, Math.round(mins / need * 100));
        dock.innerHTML = `<div class="focus-card ${focusCompact ? 'compact' : ''} ${focus.mode === 'pomodoro' ? 'pomo-card' : ''}" data-phase="${focus.phase || ''}">
      <div class="focus-titlebar"><div class="ft">${esc(focus.title)}</div><div class="focus-tools"><button class="icon-btn" id="fMini" title="迷你模式" aria-label="迷你模式">${focusCompact ? '↗' : '−'}</button><button class="icon-btn" id="fFloat" title="独立浮窗" aria-label="独立浮窗">▣</button></div></div>
      ${focus.parent ? `<div class="fp">${esc(focus.parent)}</div>` : ""}
      ${focus.mode === 'pomodoro' ? `<div class="pomo-phase"><b>${focusPhaseLabel()}</b><span>第 ${pomoRound()} / ${focus.config.rounds} 轮</span></div><div class="pomo-dots">${pomoDots()}</div>` : `<div class="focus-sub">${focusPhaseLabel()}</div>`}
      <div class="focus-time ${focus.running ? "run" : ""}${mins > need ? " over" : ""}" id="focusTime">${displayFocusTime()}</div>
      <div class="focus-sub">${focus.mode === 'pomodoro' ? `已完成 ${focus.completed} 轮 · ${need} 分钟` : `预计 ${need} 分钟 · 已用 ${Math.floor(mins)} 分钟${mins > need ? " · 已超出" : ""}`}</div>
      <div class="focus-bar"><i style="width:${pct}%"></i></div>
      <div class="focus-acts">
        ${focus.running ? '<button class="btn sm" id="fPause">暂停</button>' : `<button class="btn sm primary" id="fResume" ${focus.mode === 'countdown' && ms >= need * 60000 ? 'disabled' : ''}>${focus.mode === 'countdown' && ms >= need * 60000 ? '已结束' : '继续'}</button>`}
        ${focus.mode === 'pomodoro' && focus.phase !== 'work' ? '<button class="btn sm" id="fSkip">跳过休息</button>' : ''}<button class="btn sm primary" id="fDone">${focus.mode === 'pomodoro' ? '结束' : '结束并记录'}</button>
        <button class="btn sm ghost" id="fGiveUp">放弃</button>
      </div>
    </div>`;
        $("#fMini").onclick = () => { focusCompact = !focusCompact; renderFocus(); };
        $("#fFloat").onclick = openMiniWindow;
        syncMiniWindow();
        const bp = $("#fPause");
        if (bp)
            bp.addEventListener("click", focusPause);
        const br = $("#fResume");
        if (br)
            br.addEventListener("click", focusResume);
        const bd = $("#fDone");
        if (bd)
            bd.addEventListener("click", focusFinish);
        $("#fSkip")?.addEventListener("click", skipPomoRest);
        const bg = $("#fGiveUp");
        if (bg)
            bg.addEventListener("click", focusAbandon);
    }
    function checkpointFocus() { if (focus?.running) {
        focus.ms = focusElapsedMs();
        focus.lastAt = Date.now();
        focusSave();
    } }
    function focusTick() {
        if (!focus)
            return;
        if (focus.running && focus.mode === 'pomodoro' && focusElapsedMs() >= focus.need * 60000) {
            advancePomo();
            return;
        }
        if (focus.running && Date.now() - focus.lastAt >= 15000)
            checkpointFocus();
        const ms = focusElapsedMs();
        const mins = ms / 60000;
        const need = focus.need || 60;
        const el = $("#focusTime");
        if (el) {
            el.textContent = displayFocusTime();
            if (mins > need)
                el.classList.add("over");
        }
        const bar = document.querySelector("#focusDock .focus-bar > i");
        if (bar)
            bar.style.width = Math.min(100, Math.round(mins / need * 100)) + "%";
        if (focus.running && !focus.warned && mins >= need) {
            focus.warned = true;
            focusSave();
            beep();
            toast("已到预计的 " + need + " 分钟");
            if (focus.mode === 'countdown') {
                focus.ms = focusElapsedMs();
                focus.running = false;
                focus.lastAt = null;
                focusSave();
                renderFocus();
            }
        }
        syncMiniWindow();
    }
    function openFocusPick() {
        if (focus) {
            focusCompact = false;
            renderFocus();
            return;
        }
        $('#freeFocusMinutes').value = modernProfile.focusMinutes || 25;
        $('#pomoFields').innerHTML = pomoForm(getPomoConfig());
        const syncMode = () => { const m = $('#freeFocusMode').value; $('#pomoFields').hidden = m !== 'pomodoro'; $('#freeFocusMinutes').closest('label').hidden = m === 'pomodoro'; };
        $('#freeFocusMode').onchange = syncMode;
        syncMode();
        $('#freeFocusStart').onclick = startFreeFocus;
        const plan = planDays(1, 0);
        const seen = new Set();
        const btns = [];
        plan.days[0].items.filter(x => !x.done && !x.emergency).forEach(x => {
            if (seen.has(x.t.id))
                return;
            seen.add(x.t.id);
            btns.push(`<button class="pick-item" data-focus="${x.t.id}"><b>${esc(x.t.title)}</b>
        <div class="p-sub">${x.block ? esc(x.block.start + "–" + x.block.end + " · ") : ""}预计 ${x.t.need || 60} 分钟</div></button>`);
        });
        tasks.filter(t => t.kind === "daily" && !t.temp && !seen.has(t.id)).forEach(t => {
            seen.add(t.id);
            btns.push(`<button class="pick-item" data-focus="${t.id}"><b>${esc(t.title)}</b>
        <div class="p-sub">今天没排进时段 · 预计 ${t.need || 60} 分钟</div></button>`);
        });
        $("#focusDaily").innerHTML = btns.length ? btns.join("") : '<div class="panel-sub">还没有循环任务</div>';
        const subs = [];
        tasks.filter(t => t.kind !== "daily" && t.status !== "done").forEach(t => {
            (t.subtasks || []).filter(x => !x.done).forEach(x => subs.push({ t: t, s: x }));
        });
        $("#focusSub").innerHTML = subs.length
            ? subs.map(x => `<button class="pick-item sub" data-focussub="${x.t.id}|${x.s.id}"><b>${esc(x.s.title)}</b>
        <div class="p-sub">${esc(x.t.title)} · 预计 ${x.s.min || 60} 分钟</div></button>`).join("")
            : '<div class="panel-sub">还没有未完成的子任务 —— 去长期任务卡片里拆几条</div>';
        $$("#focusMask [data-focus]").forEach(b => b.addEventListener("click", () => { const choice = chooseFocusMode(); if (!choice)
            return; closeMask("focusMask"); startFocus(b.dataset.focus, null, choice); }));
        $$("#focusMask [data-focussub]").forEach(b => b.addEventListener("click", () => { const choice = chooseFocusMode(); if (!choice)
            return; const [id, sub] = b.dataset.focussub.split("|"); closeMask("focusMask"); startFocus(id, sub, choice); }));
        $("#focusMask").classList.add("on");
    }
    /* 月度统计 */
    function weekKeys(offsetWeeks) {
        const base = addDays(startOfWeek(today()), offsetWeeks * 7);
        const out = [];
        for (let i = 0; i < 7; i++)
            out.push(toKey(addDays(base, i)));
        return out;
    }
    function doneOn(key) {
        let n = 0;
        tasks.forEach(t => {
            if (t.kind === "daily") {
                if ((t.doneDates || []).indexOf(key) >= 0)
                    n++;
                return;
            }
            (t.pins || []).forEach(p => { if (p.date === key && p.done)
                n++; });
            (t.subtasks || []).forEach(x => { if (x.done && x.doneAt && x.doneAt.slice(0, 10) === key)
                n++; });
            if (t.status === "done" && t.doneAt && t.doneAt.slice(0, 10) === key)
                n++;
        });
        return n;
    }
    /* 月度总结 */
    const MTH_COLORS = ["#2F49C4", "#3D5BD9", "#5272DE", "#6A88E5", "#849DEF", "#9DB2F4", "#B6C8FA", "#CFDCFF"];
    function monthKeys(off) {
        const n = today();
        const first = new Date(n.getFullYear(), n.getMonth() + off, 1);
        const last = new Date(n.getFullYear(), n.getMonth() + off + 1, 0);
        const out = [];
        const d = new Date(first.getTime());
        while (d <= last) {
            out.push(toKey(d));
            d.setDate(d.getDate() + 1);
        }
        return out;
    }
    function hmText(m) {
        m = Math.round(m || 0);
        const h = Math.floor(m / 60), r = m % 60;
        if (h && r)
            return h + "h" + r + "m";
        if (h)
            return h + "h";
        return r + "m";
    }
    function monthStats(off) {
        const keys = monthKeys(off);
        const inSet = {};
        keys.forEach(k => inSet[k] = 1);
        const rec = {}, byGroup = {}, byDay = {};
        keys.forEach(k => byDay[k] = 0);
        let total = 0;
        function add(group, name, date, m) {
            if (!inSet[date])
                return;
            m = Math.max(0, Math.round(m || 0));
            const k = group + "\u0001" + name + "\u0001" + date;
            if (rec[k]) {
                if (m > rec[k].m) {
                    byDay[date] += m - rec[k].m;
                    total += m - rec[k].m;
                    rec[k].m = m;
                }
                rec[k].n++;
                return;
            }
            rec[k] = { group: group, name: name, date: date, m: m, n: 1 };
            byDay[date] += m;
            total += m;
        }
        tasks.forEach(t => {
            if (t.kind === "daily") {
                const group = t.temp ? "临时事务" : "每日循环";
                const need = t.need || 60;
                const logged = {};
                (t.logs || []).forEach(l => { if (l && l.d)
                    logged[l.d] = (logged[l.d] || 0) + (l.m || need); });
                (t.doneDates || []).forEach(d => add(group, t.title, d, logged[d] || need));
                Object.keys(logged).forEach(d => { if ((t.doneDates || []).indexOf(d) < 0)
                    add(group, t.title, d, logged[d]); });
                (t.pins || []).forEach(p => { if (p.done)
                    add(group, t.title, p.date, p.min || need); });
            }
            else {
                const group = t.subject || "未分类";
                const pinned = {};
                (t.pins || []).forEach(p => {
                    if (!p.done)
                        return;
                    const sub = p.subId ? (t.subtasks || []).find(x => x.id === p.subId) : null;
                    if (sub)
                        pinned[sub.id] = 1;
                    add(group, sub ? sub.title : t.title, p.date, p.min || (sub && sub.min) || 60);
                });
                (t.subtasks || []).forEach(x => {
                    if (!x.done || !x.doneAt || pinned[x.id])
                        return;
                    add(group, x.title, x.doneAt.slice(0, 10), x.actualMin || x.min || 60);
                });
                if (t.status === "done" && t.doneAt) {
                    const h = parseFloat(t.hours);
                    if (h > 0)
                        add(group, t.title, t.doneAt.slice(0, 10), h * 60);
                }
            }
        });
        const items = Object.keys(rec).map(k => rec[k]);
        const byTask = {};
        items.forEach(x => {
            const k = x.group + "\u0001" + x.name;
            if (!byTask[k])
                byTask[k] = { group: x.group, name: x.name, m: 0, n: 0 };
            byTask[k].m += x.m;
            byTask[k].n += x.n;
        });
        items.forEach(x => {
            if (!byGroup[x.group])
                byGroup[x.group] = { group: x.group, m: 0, n: 0 };
            byGroup[x.group].m += x.m;
            byGroup[x.group].n += x.n;
        });
        const groups = Object.keys(byGroup).map(k => byGroup[k]).sort((a, b) => b.m - a.m);
        const list = Object.keys(byTask).map(k => byTask[k]).sort((a, b) => b.m - a.m);
        groups.forEach((g, i) => g.color = MTH_COLORS[i % MTH_COLORS.length]);
        return { keys: keys, byDay: byDay, groups: groups, tasks: list, total: total,
            activeDays: keys.filter(k => byDay[k] > 0).length };
    }
    function monthHTML() {
        const st = monthStats(monthOffset);
        const n = today();
        const base = new Date(n.getFullYear(), n.getMonth() + monthOffset, 1);
        const ym = base.getFullYear() + " 年 " + (base.getMonth() + 1) + " 月";
        const maxDay = st.keys.reduce((a, k) => Math.max(a, st.byDay[k] || 0), 0);
        const avg = st.activeDays ? Math.round(st.total / st.activeDays) : 0;
        const maxG = st.groups.reduce((a, g) => Math.max(a, g.m), 0) || 1;
        const stack = st.total ? st.groups.map(g => `<i style="width:${(g.m / st.total * 100).toFixed(2)}%;background:${g.color}" title="${esc(g.group)} ${hmText(g.m)}"></i>`).join("") : "";
        const legend = st.groups.map(g => `<span><b style="background:${g.color}"></b>${esc(g.group)} ${hmText(g.m)} · ${Math.round(g.m / (st.total || 1) * 100)}%</span>`).join("");
        const groupRows = st.groups.length ? st.groups.map(g => `<div class="mth-row">
        <div class="mth-name"><b>${esc(g.group)}</b><span class="g">${g.n} 次</span></div>
        <div class="mth-bar"><i style="width:${Math.round(g.m / maxG * 100)}%;background:${g.color}"></i></div>
        <div class="mth-val">${hmText(g.m)}</div>
        <div class="mth-sub">${Math.round(g.m / (st.total || 1) * 100)}%</div>
      </div>`).join("") : `<div class="mth-empty">这个月还没有记录</div>`;
        const taskRows = st.tasks.length ? st.tasks.map(x => {
            const g = st.groups.find(y => y.group === x.group);
            const c = g ? g.color : MTH_COLORS[0];
            return `<div class="mth-row">
        <div class="mth-name">${esc(x.name)}<span class="g">${esc(x.group)} · ${x.n} 次</span></div>
        <div class="mth-bar"><i style="width:${Math.round(x.m / (st.tasks[0].m || 1) * 100)}%;background:${c}"></i></div>
        <div class="mth-val">${hmText(x.m)}</div>
        <div class="mth-sub">${Math.round(x.m / (st.total || 1) * 100)}%</div>
      </div>`;
        }).join("") : `<div class="mth-empty">这个月还没有记录</div>`;
        const bars = st.keys.map(k => {
            const v = st.byDay[k] || 0;
            const wd = new Date(k + "T00:00:00").getDay();
            const we = (wd === 0 || wd === 6);
            const isToday = k === toKey(today());
            return `<div class="bar-col ${we ? "we" : ""}">
        <div class="bn">${v ? hmText(v) : ""}</div>
        <div class="bar ${isToday ? "today" : ""} ${v ? "" : "zero"}" style="height:${v ? Math.max(4, Math.round(v / maxDay * 82)) : 2}%" title="${k} · ${hmText(v)}"></div>
        <div class="bl">${+k.slice(8)}</div>
      </div>`;
        }).join("");
        return `<div class="mth-wrap">
      <div class="week-banner">
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
          <b>${ym}</b>
          <button class="btn sm" data-month="-1">← 上一月</button>
          <button class="btn sm" data-month="0">本月</button>
          <button class="btn sm" data-month="1">下一月 →</button>
        </div>
        </div>
      <div class="rev-cards">
        <div class="rev-card"><div class="v">${hmText(st.total)}</div><div class="l">本月总投入</div><div class="s">${st.keys.length} 天合计</div></div>
        <div class="rev-card"><div class="v">${st.activeDays} / ${st.keys.length}</div><div class="l">有投入的天数</div></div>
        <div class="rev-card"><div class="v">${avg ? hmText(avg) : "—"}</div><div class="l">有产出日均</div></div>
        <div class="rev-card"><div class="v">${st.groups.length}</div><div class="l">涉及板块</div><div class="s">${st.tasks.length} 个任务有记录</div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>各板块时间占比</h3><span class="panel-sub">共 ${hmText(st.total)}</span></div>
        <div class="mth-stack">${stack}</div>
        <div class="mth-legend">${legend || '<span class="panel-sub">暂无数据</span>'}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>板块排行</h3></div>
        ${groupRows}
      </div>
      <div class="panel">
        <div class="panel-head"><h3>每日投入</h3></div>
        <div class="chart mth-chart">${bars}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>任务明细</h3></div>
        ${taskRows}
      </div>
      <div class="panel">
        <div class="panel-head"><h3>历史月报口径（包含计划估算）</h3></div>
        <div class="hint" style="line-height:1.7">
          · <b>循环任务打卡</b>：按打卡那一刻的任务设定时长记（现在改时长不影响历史）；用专注计时器结束的，按<b>实际专注时长</b>记<br>
          · <b>日程里勾选完成</b>：按排进去时占的时长记；临时任务按你选的时长记<br>
          · <b>子任务完成</b>：有专注计时记录就用实际耗时，没有则按子任务的预计时长记（默认 60 分钟，可在任务编辑弹窗里改）<br>
          · <b>主任务标记完成</b>：按「预计总时长」记，没填就记 0<br>
          · 同一任务同一天只算一次，取最大值，不会重复累计
        </div>
      </div>
    </div>`;
    }
    function renderMonth() {
        $("#stats").innerHTML = "";
        $("#view").innerHTML = monthHTML();
        $$("#view [data-month]").forEach(b => b.addEventListener("click", () => {
            const v = +b.dataset.month;
            monthOffset = v === 0 ? 0 : monthOffset + v;
            renderMonth();
        }));
    }
    // Timetable page uses actual calendar weeks; imports are staged until confirmation.
    let courseOffset = 0, courseDraftBackup = null;
    const courseColors = ['#3D5BD9', '#158660', '#A65F19', '#7952B3', '#C44A70', '#168A9B', '#6971A8'];
    function openSchoolClock() {
        const dlg = document.createElement('dialog');
        dlg.className = 'import-dialog school-clock-dialog';
        const existing = Object.keys(schoolTimes).length > 0;
        dlg.innerHTML = `<div class="v2-head"><h2>学校作息</h2><button class="icon-btn" data-clock-close aria-label="关闭">×</button></div><div class="clock-editor"><table class="v2-table"><thead><tr><th>节次</th><th>开始</th><th>结束</th><th>来源</th></tr></thead><tbody>${Array.from({ length: 13 }, (_, i) => { const n = i + 1, v = schoolTimes[n] || (!existing ? DEFAULT_PERIOD_TIMES[n] : ['', '']); return `<tr><td>第 ${n} 节</td><td><input type="time" data-clock="${n}" data-edge="0" value="${v[0]}"></td><td><input type="time" data-clock="${n}" data-edge="1" value="${v[1]}"></td><td>${schoolTimes[n] ? '已设置' : existing ? '未设置' : '参考'}</td></tr>`; }).join('')}</tbody></table></div><div class="clock-footer"><span id="clockError" role="status"></span><button class="btn" id="clockPreset">填入参考作息</button><button class="btn primary" id="clockSave">保存作息</button></div>`;
        document.body.append(dlg);
        dlg.querySelector('[data-clock-close]').onclick = () => dlg.close();
        dlg.addEventListener('close', () => dlg.remove(), { once: true });
        dlg.querySelector('#clockPreset').onclick = () => dlg.querySelectorAll('[data-clock]').forEach(el => el.value = DEFAULT_PERIOD_TIMES[el.dataset.clock][el.dataset.edge]);
        dlg.querySelector('#clockSave').onclick = () => {
            const result = {};
            let last = null;
            for (let n = 1; n <= 13; n++) {
                const t = [0, 1].map(i => dlg.querySelector(`[data-clock="${n}"][data-edge="${i}"]`).value);
                if (!t[0] && !t[1])
                    continue;
                if (!t[0] || !t[1] || t[0] >= t[1] || (last && t[0] < last[1] && t.join() !== last.join())) {
                    dlg.querySelector('#clockError').textContent = '第 ' + n + ' 节作息不合法或重叠';
                    return;
                }
                result[n] = t;
                last = t;
            }
            if (!Object.keys(result).length) {
                dlg.querySelector('#clockError').textContent = '至少设置一组作息';
                return;
            } // Update imported courses that inherited the previous school clock, preserving course-specific exceptions.
            for (const c of CLASSES) {
                const before1 = schoolTimes[c.p1], before2 = schoolTimes[c.p2];
                if (c.start && c.end && before1 && before2 && c.start === before1[0] && c.end === before2[1] && result[c.p1] && result[c.p2]) {
                    c.start = result[c.p1][0];
                    c.end = result[c.p2][1];
                }
            }
            setSchoolTimes(result);
            saveClasses();
            dlg.close();
            render();
            toast('学校作息已保存');
        };
        dlg.showModal();
    }
    function renderCoursePage() { const start = addDays(startOfWeek(today()), courseOffset * 7), dates = Array.from({ length: 7 }, (_, i) => addDays(start, i)), keys = dates.map(toKey), wk = termWeek(start); const events = []; dates.forEach((date, day) => { const key = keys[day], cls = classesOn(key); for (const c of cls) {
        const p1 = c.p1, p2 = c.p2;
        if (p1 && p2)
            events.push({ ...c, day, p1: +p1, p2: +p2 });
    } }); const hash = t => [...t].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 0); const conflict = e => events.some(f => f !== e && f.day === e.day && f.p1 <= e.p2 && e.p1 <= f.p2); let grid = '<div class="course-day" style="grid-column:1;grid-row:1">节次</div>' + dates.map((d, i) => `<div class="course-day ${keys[i] === toKey(today()) ? 'now' : ''}" style="grid-column:${i + 2};grid-row:1">${DAY_NAMES[i]}<span>${d.getMonth() + 1}/${d.getDate()}</span></div>`).join(''); const maxPeriod = Math.max(1, ...Object.keys(schoolTimes).map(Number), ...CLASSES.map(c => c.p2), ...(Object.keys(schoolTimes).length ? [] : [13])); for (let p = 1; p <= maxPeriod; p++) {
        const timeText = schoolTimes[p] ? schoolTimes[p].join("–") : '-';
        const hint = schoolTimes[p] ? '' : '<span class="course-estimate pending">待输入</span>';
        grid += `<div class="course-period" style="grid-column:1;grid-row:${p + 1}"><b>第 ${p} 节</b><span>${esc(timeText)}</span>${hint}</div>`;
        for (let d = 0; d < 7; d++)
            grid += `<div class="course-cell" style="grid-column:${d + 2};grid-row:${p + 1}"></div>`;
    } grid += events.map(e => `<button class="course-event ${conflict(e) ? 'conflict' : ''}" style="grid-column:${e.day + 2};grid-row:${e.p1 + 1} / ${e.p2 + 2};--course-color:${courseColors[hash(e.name) % courseColors.length]}" title="${esc(e.name + ' ' + e.room + ' ' + e.start + '–' + e.end)}" data-course-edit><strong>${esc(e.name)}</strong>${e.room ? `<small>${esc(e.room)}</small>` : ''}<small>${esc(e.start)}–${esc(e.end)}</small>${conflict(e) ? '<span class="course-overlap">时间冲突</span>' : ''}</button>`).join(''); $('#view').innerHTML = `<div class="course-toolbar"><div class="course-controls"><button class="btn" data-week="-1" aria-label="上一周">‹</button><div class="course-week-label">${keys[0].slice(5)} 至 ${keys[6].slice(5)}${wk && wk > 0 && wk <= 52 ? ' · 第 ' + wk + ' 周' : ''}</div><button class="btn" data-week="1" aria-label="下一周">›</button><button class="btn" data-week="0">本周</button></div><div class="course-actions"><button class="btn" id="courseClockEdit">学校作息</button><button class="btn" id="courseVacation">假期</button><button class="btn" id="courseEdit">编辑课程</button><button class="btn primary" id="courseImport">导入课表</button></div></div><section class="v2-card" style="padding:16px 20px;margin:16px 0"><div class="course-toolbar"><div class="course-term course-term-split"><label for="courseTerm"><span>第一周</span><span>周一</span></label><input type="text" id="courseTerm" inputmode="numeric" placeholder="待输入" value="${esc(TERM_START)}"><button class="btn sm" id="courseTermSave">保存</button></div><div class="course-summary"><span class="v2-tag ${Object.keys(schoolTimes).length ? 'blue' : 'amber'}">${Object.keys(schoolTimes).length ? '已设置作息' : '作息待确认'}</span><b>${events.length} 门次</b><span>${CLASSES.length} 条课程</span>${!TERM_START ? '<span class="v2-tag amber">开学日期待输入</span>' : ''}</div></div></section><div class="course-shell"><div class="course-grid" style="--period-count:${maxPeriod}">${grid}</div></div>`; $$('#view [data-week]').forEach(b => b.onclick = () => { const n = +b.dataset.week; courseOffset = n === 0 ? 0 : courseOffset + n; renderCoursePage(); }); $('#courseTermSave').onclick = () => { const d = $('#courseTerm').value.trim(); if (!StudyCore.validDate(d) || new Date(d + 'T12:00:00').getDay() !== 1) {
        toast('请输入第一周周一，例如 2026-03-02');
        return;
    } TERM_START = d; saveTermStart(d); render(); toast('开学日期已保存'); }; $('#courseClockEdit').onclick = openSchoolClock; $('#courseEdit').onclick = openSchedule; $('#courseVacation').onclick = openVacation; $('#courseImport').onclick = openCourseImport; $$('[data-course-edit]').forEach(b => b.onclick = openSchedule); }
    function openCourseImport() {
        const dlg = document.createElement('dialog');
        dlg.className = 'import-dialog smart-import';
        dlg.innerHTML = `<div class="v2-head"><h2 style="margin:0">导入课程表</h2><button class="icon-btn" data-close-import aria-label="关闭">×</button></div>
    <div class="import-form"><div class="import-drop" id="courseDrop"><div><b>拖入课表文件或截图</b><div class="v2-muted">图片 · XLS · XLSX · HTML · PDF · CSV · JSON</div></div><label class="btn primary import-file-label">选择文件<input id="courseFile" type="file" aria-label="选择课表文件"></label></div>
    <div class="course-toolbar"><button class="btn sm" id="coursePasteImage">粘贴截图</button><button class="btn sm" id="coursePaste">识别粘贴内容</button><button class="btn sm" id="courseAddRow">手动补充</button></div><textarea id="courseText" placeholder="粘贴教务网页表格、HTML 或文本"></textarea>
    <div class="course-term course-term-split"><label for="importTerm"><span>第一周</span><span>周一</span></label><input type="text" id="importTerm" inputmode="numeric" placeholder="待输入" value="${esc(TERM_START)}"></div><div id="courseImportError" class="import-error" role="status"></div>
    <div class="import-source" id="courseSource" hidden><div><b>原始课表</b><button class="btn sm" id="courseSourceToggle">展开 / 收起</button></div><img id="courseSourceImage" alt="上传的原始课程表" hidden><pre id="courseRawText" hidden></pre></div>
    <div id="courseClock" class="import-clock"></div><div id="coursePreview" class="import-preview"></div><div class="import-footer"><label class="check-chip import-confirm"><input type="checkbox" id="courseVerified"><span>识别正确</span></label><label class="check-chip"><input type="checkbox" id="courseReplace"><span>替换现有课表</span></label><button class="btn primary" id="courseCommit" disabled>确认导入</button></div></div>`;
        document.body.append(dlg);
        let pending = [], warnings = [], times = {}, sourceUrl = '', busy = false, revision = 0;
        const get = s => dlg.querySelector(s);
        const invalidate = () => { get('#courseVerified').checked = false; updateCommit(); };
        const expand = () => pending.flatMap(g => g.days.map(day => ({ ...g, day })));
        const invalid = () => { try {
            if (!StudyCore.validClock(times))
                return true;
            const a = expand();
            a.forEach((c, i) => CourseImport.validate(c, i));
            return !a.length || pending.some(g => !g.days.length);
        }
        catch {
            return true;
        } };
        function updateCommit() { const d = get('#importTerm').value; get('#courseCommit').disabled = busy || invalid() || !StudyCore.validDate(d) || new Date(d + 'T12:00:00').getDay() !== 1 || !get('#courseVerified').checked; get('#courseCommit').textContent = '确认导入' + (pending.length ? ' ' + expand().length + ' 条' : ''); }
        const field = (g, i, key, label, type = 'text') => `<label class="import-field"><span>${label}</span><input data-g="${i}" data-key="${key}" type="${type}" value="${esc(g[key] ?? '')}" ${type === 'number' ? `min="1" max="${key.startsWith('w') ? 52 : 13}"` : ''}></label>`;
        function renderPreview() {
            const clock = Object.entries(times).filter(([k, v]) => Array.isArray(v) && v.length === 2);
            const groups = [];
            for (const [k, v] of clock) {
                const last = groups.at(-1);
                if (last && last.end + 1 === +k && last.time.join() === v.join())
                    last.end = +k;
                else
                    groups.push({ start: +k, end: +k, time: v });
            }
            get('#courseClock').innerHTML = groups.length ? `<b>识别作息</b>${groups.map(g => `<label class="clock-chip">${g.start === g.end ? g.start : g.start + '–' + g.end} 节 <input aria-label="开始时间" type="time" data-period="${g.start}" data-end-period="${g.end}" data-time-edge="0" value="${esc(g.time[0])}"> – <input aria-label="结束时间" type="time" data-period="${g.start}" data-end-period="${g.end}" data-time-edge="1" value="${esc(g.time[1])}"></label>`).join('')}` : '<span class="v2-muted">未识别学校作息；沿用已设置作息，未设置的节次显示为待输入，可在课程表中修改。</span>';
            get('#coursePreview').innerHTML = pending.length ? `<div class="import-review-head"><b>识别结果 · ${pending.length} 组课程</b><span>${expand().length} 条记录</span></div>${pending.map((g, i) => `<article class="import-card ${g.edited ? 'edited' : g.uncertain ? 'uncertain' : ''}" data-import-row="${i}"><div class="import-card-head"><input aria-label="课程名称" class="import-name" data-g="${i}" data-key="name" list="import-suggestions-${i}" value="${esc(g.name)}" placeholder="课程名称"><datalist id="import-suggestions-${i}">${[...new Set([...(g.suggestions || []), ...(g.alternatives || [])])].map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist><span class="import-tone">${g.edited ? '已修改' : g.uncertain ? '待核对' : '已提取'}</span><button class="icon-btn" data-delete-row="${i}" title="删除该组" aria-label="删除该组">×</button></div><div class="import-days">${DAY_NAMES.map((d, k) => `<button class="import-day ${g.days.includes(k + 1) ? 'selected' : ''}" data-day="${k + 1}" data-group="${i}" aria-pressed="${g.days.includes(k + 1)}">${d}</button>`).join('')}</div><div class="import-fields">${field(g, i, 'p1', '起节', 'number')}${field(g, i, 'p2', '止节', 'number')}${field(g, i, 'w1', '起周', 'number')}${field(g, i, 'w2', '止周', 'number')}${field(g, i, 'start', '开始', 'time')}${field(g, i, 'end', '结束', 'time')}${field(g, i, 'room', '教室')}</div>${g.suggestions?.length ? `<div class="import-suggestions">${[...new Set(g.suggestions)].slice(0, 5).map(n => `<button class="btn sm" data-rename-group="${i}" data-name="${esc(n)}">${esc(n)}</button>`).join('')}<button class="btn sm" data-sync-name="${i}">同周次节次批量改名</button></div>` : ''}${g.source ? `<details class="import-evidence"><summary>原始识别文本</summary>${esc(g.source)}</details>` : ''}</article>`).join('')}` : '';
            get('#courseImportError').textContent = warnings.join('\n');
            updateCommit();
        }
        function preview(result) { warnings = (result.errors || []).slice(0, 20); times = result.times || {}; const map = new Map(); for (const c of result.rows || []) {
            const key = JSON.stringify([c.name, c.p1, c.p2, c.w1, c.w2, c.room, c.start, c.end]);
            if (!map.has(key))
                map.set(key, { ...c, days: [], edited: false });
            const g = map.get(key);
            if (!g.days.includes(+c.day))
                g.days.push(+c.day);
            if (c.source && !String(g.source || '').includes(c.source))
                g.source = [g.source, c.source].filter(Boolean).join('；');
            g.uncertain = !!(g.uncertain || c.uncertain);
            g.suggestions = [...new Set([...(g.suggestions || []), ...(c.suggestions || [])])];
        } pending = [...map.values()]; if (result.format)
            warnings.unshift('来源：' + result.format); get('#courseRawText').textContent = result.rawText || ''; get('#courseRawText').hidden = true; if (result.rawText)
            get('#courseSource').hidden = false; invalidate(); renderPreview(); }
        function fail(e) { pending = []; times = {}; warnings = [e.message || '读取失败']; invalidate(); renderPreview(); }
        function clearSource() { if (sourceUrl)
            URL.revokeObjectURL(sourceUrl); sourceUrl = ''; get('#courseSource').hidden = true; get('#courseSourceImage').hidden = true; get('#courseRawText').hidden = true; }
        async function loadFile(f) { if (!f || busy)
            return; clearSource(); let run = ++revision; busy = true; pending = []; warnings = ['正在识别原始文件…']; invalidate(); renderPreview(); if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name)) {
            sourceUrl = URL.createObjectURL(f);
            get('#courseSourceImage').src = sourceUrl;
            get('#courseSourceImage').hidden = false;
            get('#courseSource').hidden = false;
        } try {
            const result = await CourseImport.readFile(f);
            if (run === revision && dlg.isConnected)
                preview(result);
        }
        catch (e) {
            if (run === revision && dlg.isConnected)
                fail(e);
        }
        finally {
            busy = false;
            updateCommit();
        } }
        get('#courseFile').onchange = e => loadFile(e.target.files[0]);
        const drop = get('#courseDrop');
        drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
        drop.ondragleave = () => drop.classList.remove('drag');
        drop.ondrop = e => { e.preventDefault(); drop.classList.remove('drag'); loadFile(e.dataTransfer.files[0]); };
        dlg.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) {
            e.preventDefault();
            loadFile(f);
            return;
        } const html = e.clipboardData?.getData('text/html'); if (html && /<table[\s>]/i.test(html)) {
            e.preventDefault();
            if (busy)
                return;
            clearSource();
            try {
                preview(CourseImport.htmlRows(html));
            }
            catch (err) {
                fail(err);
            }
        } });
        get('#coursePasteImage').onclick = async () => { try {
            if (!navigator.clipboard?.read)
                throw Error();
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const type = item.types.find(t => t.startsWith('image/'));
                if (type) {
                    await loadFile(new File([await item.getType(type)], 'clipboard.png', { type }));
                    return;
                }
            }
            throw Error();
        }
        catch {
            warnings = ['请在此窗口直接按 Ctrl+V 粘贴截图，或选择图片文件。'];
            renderPreview();
        } };
        get('#coursePaste').onclick = () => { if (busy)
            return; clearSource(); try {
            preview(CourseImport.fromText(get('#courseText').value));
        }
        catch (e) {
            fail(e);
        } };
        get('#courseAddRow').onclick = () => { pending.push({ name: '', days: [1], p1: 1, p2: 2, w1: 1, w2: 16, room: '', start: '', end: '', edited: true }); invalidate(); renderPreview(); get(`[data-import-row="${pending.length - 1}"] .import-name`)?.focus(); };
        get('#courseSourceToggle').onclick = () => { const img = get('#courseSourceImage'), raw = get('#courseRawText'); if (sourceUrl) {
            img.hidden = !img.hidden;
            if (raw.textContent)
                raw.hidden = img.hidden ? false : true;
        }
        else if (raw.textContent)
            raw.hidden = !raw.hidden; };
        get('#coursePreview').oninput = e => { const el = e.target; if (!el.dataset.key)
            return; const g = pending[+el.dataset.g]; if (!g)
            return; g[el.dataset.key] = el.type === 'number' ? Number(el.value) : el.value; g.edited = true; const card = el.closest('.import-card'); if (['p1', 'p2'].includes(el.dataset.key) && times[g.p1] && times[g.p2]) {
            g.start = times[g.p1][0];
            g.end = times[g.p2][1];
            card.querySelector('[data-key=start]').value = g.start;
            card.querySelector('[data-key=end]').value = g.end;
        } card.classList.add('edited'); card.querySelector('.import-tone').textContent = '已修改'; invalidate(); };
        get('#coursePreview').onclick = e => { const b = e.target.closest('button'); if (!b)
            return; if (b.dataset.renameGroup !== undefined) {
            const g = pending[+b.dataset.renameGroup];
            g.name = b.dataset.name;
            g.edited = true;
            invalidate();
            renderPreview();
            return;
        } if (b.dataset.syncName !== undefined) {
            const g = pending[+b.dataset.syncName];
            if (!g.name.trim())
                return;
            if (!confirm('将所有相同周次及节次的候选统一为「' + g.name + '」？'))
                return;
            for (const x of pending) {
                if (x.w1 === g.w1 && x.w2 === g.w2 && x.p1 === g.p1 && x.p2 === g.p2) {
                    x.name = g.name;
                    x.edited = true;
                }
            }
            invalidate();
            renderPreview();
            return;
        } if (b.dataset.deleteRow !== undefined) {
            pending.splice(+b.dataset.deleteRow, 1);
            invalidate();
            renderPreview();
        } if (b.dataset.day) {
            const g = pending[+b.dataset.group], day = +b.dataset.day;
            g.days = g.days.includes(day) ? g.days.filter(x => x !== day) : [...g.days, day].sort();
            g.edited = true;
            invalidate();
            renderPreview();
        } };
        get('#courseClock').onchange = e => { const el = e.target; if (!el.dataset.period)
            return; const start = +el.dataset.period, end = +el.dataset.endPeriod, edge = +el.dataset.timeEdge, old = times[start]?.[edge]; for (let p = start; p <= end; p++)
            times[p] = [...times[p].map((v, i) => i === edge ? el.value : v)]; for (const g of pending) {
            const k = edge ? 'end' : 'start', p = edge ? g.p2 : g.p1;
            if (p >= start && p <= end && g[k] === old) {
                g[k] = el.value;
                g.edited = true;
            }
        } invalidate(); renderPreview(); };
        get('#courseVerified').onchange = updateCommit;
        get('#importTerm').onchange = invalidate;
        get('#courseReplace').onchange = invalidate;
        get('#courseCommit').onclick = () => { if (!get('#courseVerified').checked || busy || invalid())
            return; const d = get('#importTerm').value; if (!StudyCore.validDate(d) || new Date(d + 'T12:00:00').getDay() !== 1) {
            get('#courseImportError').textContent = '请输入第一周周一，例如 2026-03-02';
            return;
        } const replace = get('#courseReplace').checked; if (replace && !confirm('替换现有课程表？'))
            return; const rows = replace ? [] : CLASSES.slice(); const signature = c => JSON.stringify([c.day, c.p1, c.p2, c.name, c.room, c.w1, c.w2]); const seen = new Set(rows.map(signature)); for (const [i, c] of expand().entries()) {
            const v = CourseImport.validate(c, i), k = signature(v);
            if (!seen.has(k)) {
                rows.push(v);
                seen.add(k);
            }
        } CLASSES = rows; TERM_START = d; if (Object.keys(times).length) {
            if (replace || !Object.keys(schoolTimes).length)
                setSchoolTimes(times);
            else
                setSchoolTimes({ ...schoolTimes, ...times });
        } saveTermStart(d); saveClasses(); dlg.close(); render(); toast('课程表已导入，日程已重新计算'); };
        get('[data-close-import]').onclick = () => dlg.close();
        dlg.addEventListener('close', () => { revision++; clearSource(); dlg.remove(); }, { once: true });
        dlg.showModal();
        updateCommit();
    }
    /* 课程编辑 / Course editor */
    const DAY_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    function openSchedule() { courseDraftBackup = { classes: structuredClone(CLASSES), makeups: structuredClone(makeups) }; $("#termStart").value = TERM_START; renderClassEditor(); renderMakeupList(); $("#schedMask").classList.add("on"); }
    function renderClassEditor() {
        const el = $("#clsList");
        el.innerHTML = CLASSES.map((c, i) => `
      <div class="cls-row" data-cls="${i}">
        <select data-cf="day">${DAY_NAMES.map((d, k) => `<option value="${k + 1}" ${c.day === k + 1 ? "selected" : ""}>${d}</option>`).join("")}</select>
        <input data-cf="p1" type="number" min="1" max="13" value="${c.p1}" />
        <span style="text-align:center;color:var(--text-3)">–</span>
        <input data-cf="p2" type="number" min="1" max="13" value="${c.p2}" />
        <input data-cf="name" value="${esc(c.name)}" placeholder="课程名" />
        <input data-cf="room" value="${esc(c.room)}" placeholder="教室" />
        <input data-cf="w1" type="number" min="1" max="52" value="${c.w1}" />
        <input data-cf="w2" type="number" min="1" max="52" value="${c.w2}" />
        <button class="icon-btn" data-clsdel="${i}" title="删除">✕</button>
      </div>`).join("") || `<div class="panel-sub">课程表是空的，点下面加一门</div>`;
        $$("#clsList [data-clsdel]").forEach(b => b.addEventListener("click", () => {
            const index = +b.dataset.clsdel;
            CLASSES = readClassDraft();
            CLASSES.splice(index, 1);
            renderClassEditor();
        }));
    }
    /* 调课/补课列表：日期 + 按周几上课 */
    function renderMakeupList() {
        const el = $("#mkList");
        if (!el)
            return;
        el.innerHTML = makeups.slice().sort((a, b) => a.date < b.date ? -1 : 1).map((m, i) => `
      <div class="mk-row" data-mk="${m.date}">
        <input data-mf="date" value="${esc(m.date)}" placeholder="2026-10-10" />
        <select data-mf="day">${DAY_NAMES.map((d, k) => `<option value="${k + 1}" ${m.day === k + 1 ? "selected" : ""}>${d}</option>`).join("")}</select>
        <input data-mf="name" value="${esc(m.name || "")}" placeholder="备注（选填）" />
        <button class="icon-btn" data-mkdel="${esc(m.date)}" title="删除">✕</button>
      </div>`).join("") || `<div class="panel-sub">没有调课安排。调休上班日在这里加一条，日程就会按对应那天的课表算。</div>`;
        $$("#mkList [data-mkdel]").forEach(b => b.addEventListener("click", () => {
            makeups = makeups.filter(x => x.date !== b.dataset.mkdel);
            renderMakeupList();
        }));
    }
    function collectMakeups() {
        const out = [];
        const prev = {};
        makeups.forEach(m => prev[m.date] = m);
        $$("#mkList [data-mk]").forEach(row => {
            const g = k => row.querySelector('[data-mf="' + k + '"]');
            if (!g("date"))
                return;
            const date = parseDate(g("date").value);
            if (!date)
                return;
            const old = prev[row.dataset.mk] || {};
            out.push({ date: date, day: +g("day").value || 1, name: g("name").value.trim(),
                preset: old.preset && old.date === date ? true : undefined });
        });
        return out;
    }
    function readClassDraft() { return $$("#clsList [data-cls]").map(row => { const g = k => row.querySelector(`[data-cf="${k}"]`).value; const old = CLASSES[+row.dataset.cls] || {}; return { ...(+g("p1") === old.p1 && +g("p2") === old.p2 ? { start: old.start, end: old.end } : {}), day: +g("day"), p1: +g("p1"), p2: +g("p2"), name: g("name"), room: g("room"), w1: +g("w1"), w2: +g("w2") }; }); }
    function collectClasses() {
        const out = [];
        $$("#clsList [data-cls]").forEach(row => {
            const g = k => row.querySelector('[data-cf="' + k + '"]');
            if (!g("day"))
                return;
            const old = CLASSES[+row.dataset.cls] || {};
            out.push({ ...(+g("p1").value === old.p1 && +g("p2").value === old.p2 ? { start: old.start, end: old.end } : {}), day: +g("day").value, p1: +g("p1").value, p2: +g("p2").value,
                name: g("name").value.trim(), room: g("room").value.trim(),
                w1: +g("w1").value, w2: +g("w2").value });
        });
        /* 统一走消毒：节次夹到 1..13、周次夹到 1..20、丢弃没名字的行 */
        return sanitizeClasses(out);
    }
    /* 假期模式 */
    const VKIND_NAME = { holiday: "法定节假日", leave: "放假模式" };
    function vacDays(v) {
        if (!v.from || !v.to)
            return 1;
        return Math.round((new Date(v.to + "T00:00:00") - new Date(v.from + "T00:00:00")) / 86400000) + 1;
    }
    function openVacation() {
        renderVacList();
        $("#f_v_from").value = "";
        $("#f_v_to").value = "";
        $("#f_v_name").value = "";
        if ($("#f_v_kind"))
            $("#f_v_kind").value = "holiday";
        $("#vacMask").classList.add("on");
    }
    function renderVacList() {
        const el = $("#vacList");
        if (!vacations.length) {
            el.innerHTML = `<div class="panel-sub">还没有设置节假日</div>`;
            return;
        }
        el.innerHTML = vacations.slice().sort((a, b) => a.from < b.from ? -1 : 1).map(v => {
            const k = v.kind || "leave";
            return `
      <div class="vac-item">
        <div style="min-width:0">
          <div style="font-weight:600">${esc(v.name || "假期")}<span class="vkind ${k}">${VKIND_NAME[k] || k}</span>${v.preset ? '<span class="vkind preset">内置</span>' : ""}</div>
          <div class="panel-sub">${esc(v.from)} ~ ${esc(v.to)} · 共 ${vacDays(v)} 天 · ${k === "holiday" ? "停课，任务照排" : "停课且不排任务"}</div>
        </div>
        <button class="btn sm danger" data-vacdel="${esc(v.from)}|${esc(v.to)}|${esc(k)}">删除</button>
      </div>`;
        }).join("");
        $$("#vacList [data-vacdel]").forEach(b => b.addEventListener("click", () => {
            const p = b.dataset.vacdel.split("|");
            vacations = vacations.filter(x => !(x.from === p[0] && x.to === p[1] && (x.kind || "leave") === p[2]));
            saveVacations();
            renderVacList();
            render();
            toast("已删除这段假期");
        }));
    }
    /* 深色模式 */
    const THEME_KEY = "sp-test-theme";
    function systemDark() { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme:dark)").matches); }
    function isDarkNow() {
        const t = localStorage.getItem(THEME_KEY);
        return t === "dark" || ((t !== "light") && systemDark());
    }
    function applyTheme() {
        const t = localStorage.getItem(THEME_KEY);
        if (t === "dark" || t === "light")
            document.documentElement.setAttribute("data-theme", t);
        else
            document.documentElement.removeAttribute("data-theme");
        const b = $("#btnTheme");
        if (b)
            b.textContent = isDarkNow() ? "浅色" : "深色";
    }
    /* 通用操作 / Utilities */
    $("#btnAdd").addEventListener("click", () => openTask());
    $("#coachNext").addEventListener("click", () => {
        coachStep++;
        if (coachStep >= COACH_STEPS.length)
            endCoach();
        else
            renderCoachStep();
    });
    $("#coachSkip").addEventListener("click", endCoach);
    window.addEventListener("resize", () => {
        const m = $("#coachMask");
        if (m && m.classList.contains("on"))
            renderCoachStep();
    });
    $("#btnClsAdd").addEventListener("click", () => {
        CLASSES = readClassDraft();
        CLASSES.push({ day: 1, p1: 1, p2: 2, name: "", room: "", w1: 1, w2: 16 });
        renderClassEditor();
    });
    $("#btnClsReset").addEventListener("click", () => {
        if (!confirm("清空课程表？你自己加的课会丢失。"))
            return;
        CLASSES = [];
        renderClassEditor();
        toast("保存后生效");
    });
    $("#btnClsSave").addEventListener("click", () => {
        const tv = $("#termStart") ? $("#termStart").value.trim() : "";
        if (tv && (!StudyCore.validDate(tv) || new Date(tv + "T12:00:00").getDay() !== 1)) {
            toast("请选择第一周周一");
            return;
        }
        CLASSES = collectClasses();
        makeups = collectMakeups();
        courseDraftBackup = null;
        TERM_START = tv;
        saveTermStart(tv);
        saveClasses();
        saveMakeups();
        closeMask("schedMask");
        render();
        toast("课程表与调课已保存");
    });
    $("#btnMkAdd").addEventListener("click", () => {
        const last = makeups.slice().sort((a, b) => a.date < b.date ? -1 : 1).pop();
        makeups.push({ date: toKey(addDays(today(), 1)), day: last ? last.day : 1, name: "" });
        renderMakeupList();
    });
    $("#btnVacAdd").addEventListener("click", () => {
        const a = parseDate($("#f_v_from").value);
        const b = parseDate($("#f_v_to").value);
        if (!a || !b) {
            toast("请填写开始和结束日期");
            return;
        }
        if (b < a) {
            toast("结束日期不能早于开始日期");
            return;
        }
        const kind = $("#f_v_kind") ? $("#f_v_kind").value : "leave";
        const name = $("#f_v_name").value.trim();
        /* 同一区间已存在就改类型，不再堆两条 */
        const dup = vacations.find(x => x.from === a && x.to === b);
        if (dup) {
            dup.kind = kind;
            if (name)
                dup.name = name;
        }
        else
            vacations.push({ from: a, to: b, name: name, kind: kind });
        saveVacations();
        $("#f_v_from").value = "";
        $("#f_v_to").value = "";
        $("#f_v_name").value = "";
        renderVacList();
        render();
        toast(kind === "holiday" ? "已添加节假日：停课，任务照常排" : "已添加假期：停课，也不自动排任务");
    });
    if ($("#btnVacPreset"))
        $("#btnVacPreset").addEventListener("click", () => {
            restorePresets();
            renderVacList();
            render();
            toast("已恢复内置节假日与调课");
        });
    /* 侧栏模块导航 */
    $$("#sideNav .side-item").forEach(t => t.addEventListener("click", () => setModule(t.dataset.module)));
    /* 更多菜单 */
    const moreBtn = $("#moreBtn"), moreMenu = $("#moreMenu");
    if (moreBtn && moreMenu) {
        moreBtn.addEventListener("click", e => { e.stopPropagation(); moreMenu.hidden = !moreMenu.hidden; });
        document.addEventListener("click", e => {
            if (!moreMenu.hidden && !moreMenu.contains(e.target) && e.target !== moreBtn)
                moreMenu.hidden = true;
        });
        $$("#moreMenu [data-act]").forEach(b => b.addEventListener("click", () => {
            moreMenu.hidden = true;
            const act = b.dataset.act;
            if (act === "theme") {
                localStorage.setItem(THEME_KEY, isDarkNow() ? "light" : "dark");
                applyTheme();
            }
            else if (act === "bulk")
                $("#bulkMask").classList.add("on");
            else if (act === "import")
                $("#fileInput").click();
            else if (act === "export")
                doExport();
            else if (act === "settings")
                openSettings();
            else if (act === "quit") {
                const m = $("#quitMask");
                if (m)
                    m.classList.add("on");
            }
        }));
    }
    $$("[data-close]").forEach(b => b.addEventListener("click", () => closeMask(b.dataset.close)));
    $$(".mask").forEach(m => m.addEventListener("mousedown", e => { if (e.target === m)
        closeMask(m.id); }));
    document.addEventListener("keydown", e => {
        if (e.key === "Escape")
            $$(".mask.on").forEach(m => closeMask(m.id));
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && $("#taskMask").classList.contains("on"))
            $("#btnSaveTask").click();
    });
    function closeMask(id) { if (id === "schedMask" && courseDraftBackup) {
        CLASSES = courseDraftBackup.classes;
        makeups = courseDraftBackup.makeups;
        courseDraftBackup = null;
    } $("#" + id).classList.remove("on"); }
    let tt;
    function toast(msg) {
        const el = $("#toast");
        el.textContent = msg;
        el.classList.add("on");
        clearTimeout(tt);
        tt = setTimeout(() => el.classList.remove("on"), 2200);
    }
    /* 统一线性图标（Lucide 风格，16px / stroke 1.7）。界面不用 emoji 当图标 */
    const ico = (p, sz) => `<svg viewBox="0 0 24 24" width="${sz || 16}" height="${sz || 16}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const ICONS = {
        list: ico('<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>'),
        layers: ico('<path d="m12.8 2.2-9.2 4a1 1 0 0 0 0 1.8l9.2 4a2 2 0 0 0 1.6 0l9.2-4a1 1 0 0 0 0-1.8l-9.2-4a2 2 0 0 0-1.6 0Z"/><path d="m22 17.6-9.2 4a2 2 0 0 1-1.6 0L2 17.6"/><path d="m22 12.6-9.2 4a2 2 0 0 1-1.6 0L2 12.6"/>'),
        refresh: ico('<path d="M3 12a9 9 0 1 0 9-9 9.8 9.8 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5"/>'),
        chart: ico('<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'),
        calendar: ico('<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'),
        clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
        pencil: ico('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
        trash: ico('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
        flame: ico('<path d="M12 2c1.6 4 5 5.6 5 9a5 5 0 0 1-10 0c0-1.4.5-2.5 1.3-3.5"/>'),
        alert: ico('<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'),
        check: ico('<path d="m4 12 5 5L20 6"/>'),
        bell: ico('<path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
        hourglass: ico('<path d="M6 2h12"/><path d="M6 22h12"/><path d="M6 2c0 5 6 6 6 10s-6 5-6 10"/><path d="M18 2c0 5-6 6-6 10s6 5 6 10"/>'),
        repeat: ico('<path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'),
        off: ico('<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m2 2 20 20"/>')
    };
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
    /* 设置 / Settings */
    function openSettings() { renderSettings(); $("#setMask").classList.add("on"); }
    let modelName = localStorage.getItem('sp-studio-model') || 'qwen3:0.6b';
    function renderSettings() {
        const body = $('#setBody'), tv = localStorage.getItem(THEME_KEY), mode = ['dark', 'light'].includes(tv) ? tv : 'auto';
        body.innerHTML = `<div class="set-sec"><div class="set-h">外观</div><div class="set-row"><div class="set-t">主题</div><div class="tabs" id="setTheme">${[['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(([v, l]) => `<button class="tab ${mode === v ? 'on' : ''}" data-theme-opt="${v}">${l}</button>`).join('')}</div></div></div>
      <div class="set-sec"><div class="set-h">学习</div><div class="set-row"><div class="set-t">学习画像</div><button class="btn sm" id="setProfile">编辑</button></div><div class="set-row"><div class="set-t">学校作息</div><button class="btn sm" id="setSchoolClock">编辑</button></div><div class="set-row"><div class="set-t">首次引导</div><button class="btn sm" id="setGuide">重新体验</button></div><div class="set-row"><div class="set-t">桌面提醒</div><button class="btn sm" id="setNotify">${notifyEnabled() ? '关闭' : '开启'}</button></div></div>
      <div class="set-sec"><div class="set-h">番茄钟</div><div id="pomoSettings">${pomoForm(getPomoConfig())}</div><div class="set-row"><button class="btn sm primary" id="pomoSave">保存番茄设置</button></div></div><div class="set-sec"><div class="set-h">启动</div><div class="set-row"><div class="set-t">开机自启</div><button class="btn sm" id="setAutostart" role="switch" aria-checked="false" disabled>关闭</button></div><div id="setAutostartStatus" class="v2-muted" role="status"></div></div>
      <div class="set-sec"><div class="set-h">AI 连接</div><div class="ai-fields"><label>连接方式<select id="setProvider"><option value="local">本地 Ollama</option><option value="remote">远程 API（OpenAI 兼容）</option></select></label><label id="setBaseRow" hidden>API 地址<input id="setBase" placeholder="https://api.example.com/v1" maxlength="300"></label><label>模型名称<input id="setModel" value="${esc(modelName)}" maxlength="120"></label><label id="setKeyRow" hidden>API Key<input id="setKey" type="password" autocomplete="off" placeholder="待输入" maxlength="2048"></label><div class="ai-actions"><button class="btn" id="setModelSave">保存</button><button class="btn primary" id="setModelCheck">测试连接</button></div><div id="setModelStatus" class="v2-muted" role="status"></div></div></div>
      <div class="set-sec"><div class="set-h">数据</div><div class="set-row"><div class="set-t">自动备份</div><span id="setBackupState">${backupLast ? '已备份 · ' + fmtWhen(backupLast) : '本地服务同步中'}</span><button class="btn sm" id="setManualBackup">立即备份</button></div><div class="set-row"><div class="set-t">备份文件</div><div class="v2-toolbar"><button class="btn sm" id="setExport">导出</button><button class="btn sm" id="setImport">导入</button></div></div><div class="set-row"><div class="set-t">历史备份</div><button class="btn sm" id="setHistory">查看</button></div><div id="setHistoryList"></div><div class="set-row"><div class="set-t">节假日与调课</div><button class="btn sm" id="setVac">设置</button></div></div>`;
        $$('#setTheme .tab').forEach(b => b.onclick = () => { const v = b.dataset.themeOpt; if (v === 'auto')
            localStorage.removeItem(THEME_KEY);
        else
            localStorage.setItem(THEME_KEY, v); applyTheme(); renderSettings(); });
        $('#setSchoolClock').onclick = () => { closeMask('setMask'); openSchoolClock(); };
        $('#setProfile').onclick = () => { closeMask('setMask'); modern.profileStart(); };
        $('#setGuide').onclick = () => { closeMask('setMask'); startCoach(true); };
        $('#setNotify').onclick = () => { if (notifyEnabled()) {
            localStorage.removeItem(NOTIFY_KEY);
            renderSettings();
        }
        else
            Promise.resolve(requestNotify()).then(() => renderSettings()); };
        const provider = $('#setProvider'), model = $('#setModel'), key = $('#setKey'), base = $('#setBase'), status = $('#setModelStatus');
        const showProvider = () => { const remote = provider.value === 'remote'; $('#setBaseRow').hidden = !remote; $('#setKeyRow').hidden = !remote; };
        provider.onchange = () => { showProvider(); model.value = provider.value === 'local' ? (localStorage.getItem('sp-studio-model') || 'qwen3:0.6b') : ''; status.textContent = ''; };
        fetch('/api/ai/config').then(async (r) => { if (!r.ok)
            return; const c = await r.json(); if (!provider.isConnected)
            return; provider.value = c.provider; model.value = c.model; base.value = c.base || ''; key.placeholder = c.hasKey ? '已保存，留空保持不变' : '待输入'; showProvider(); }).catch(() => { });
        const saveModel = async () => { const r = await fetch('/api/ai/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: provider.value, model: model.value.trim(), base: base.value.trim(), key: key.value }) }); const d = await r.json(); if (!r.ok)
            throw Error(d.error || '保存失败'); if (d.provider === 'local') {
            modelName = d.model;
            localStorage.setItem('sp-studio-model', modelName);
        } key.value = ''; key.placeholder = d.hasKey ? '已保存，留空保持不变' : '待输入'; return d; };
        for (const [id, test] of [['setModelSave', false], ['setModelCheck', true]])
            $('#' + id).onclick = async () => { const buttons = [$('#setModelSave'), $('#setModelCheck')]; buttons.forEach(b => b.disabled = true); status.textContent = test ? '正在连接…' : '正在保存…'; try {
                const d = await saveModel();
                if (test) {
                    const r = await fetch('/api/ai/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), v = await r.json();
                    if (!r.ok)
                        throw Error(v.error || '连接失败');
                }
                status.textContent = test ? '已连接 · ' + d.model : '已保存';
            }
            catch (e) {
                status.textContent = e.message || '操作失败';
            }
            finally {
                buttons.forEach(b => b.disabled = false);
            } };
        $('#pomoSave').onclick = () => { const c = readPomoForm($('#pomoSettings')); if (c) {
            storePomo(c);
            toast('番茄钟设置已保存，下次启动生效');
        } };
        const startup = $('#setAutostart'), startupStatus = $('#setAutostartStatus');
        const reflect = v => { startup.setAttribute('aria-checked', String(v)); startup.textContent = v ? '开启' : '关闭'; startup.classList.toggle('primary', v); };
        if (window.studyDesktop) {
            window.studyDesktop.getStartup().then(v => { reflect(v); startup.disabled = false; }).catch(() => startupStatus.textContent = '无法读取系统启动项');
            startup.onclick = async () => { startup.disabled = true; try {
                reflect(await window.studyDesktop.setStartup(startup.getAttribute('aria-checked') !== 'true'));
                startupStatus.textContent = '';
            }
            catch {
                startupStatus.textContent = '启动项修改失败';
            }
            finally {
                startup.disabled = false;
            } };
        }
        else
            startupStatus.textContent = '仅 Windows 桌面版可用';
        $('#setManualBackup').onclick = async () => { backupFingerprint = ''; queueBackup(); await flushBackup(); const el = $('#setBackupState'); if (el)
            el.textContent = backupQueued || backupInFlight ? '备份待重试' : backupLast ? '最近备份 · ' + fmtWhen(backupLast) : '备份未成功'; };
        $('#setExport').onclick = doExport;
        $('#setImport').onclick = () => { closeMask('setMask'); $('#fileInput').click(); };
        $('#setVac').onclick = () => { closeMask('setMask'); openVacation(); };
        $('#setHistory').onclick = async () => { const box = $('#setHistoryList'); try {
            const r = await fetch('/api/backups'), d = await r.json();
            if (!r.ok)
                throw Error();
            box.innerHTML = d.items.map(x => `<div class="set-row"><span>${esc(new Date(x.at).toLocaleString('zh-CN'))}</span><button class="btn sm" data-restore-file="${esc(x.id)}">恢复</button></div>`).join('') || '<div class="v2-muted">暂无历史备份</div>';
            box.querySelectorAll('[data-restore-file]').forEach(b => b.onclick = async () => { if (!confirm('恢复此备份？当前数据将被替换，恢复前会自动备份。'))
                return; try {
                const r = await fetch('/api/backups/' + encodeURIComponent(b.dataset.restoreFile)), d = await r.json();
                if (!r.ok || !Array.isArray(d.tasks))
                    throw Error();
                backupFingerprint = '';
                queueBackup();
                await flushBackup();
                if (backupQueued || backupInFlight)
                    throw Error();
                tasks = normalize(d.tasks);
                restoreModern(d);
                CLASSES = sanitizeClasses(d.classes || []);
                vacations = d.vacations || [];
                makeups = d.makeups || [];
                saveClasses();
                saveVacations();
                saveMakeups();
                closeMask('setMask');
                render();
                toast('已恢复备份');
            }
            catch (e) {
                toast('恢复失败，当前数据未变更');
            } });
        }
        catch (e) {
            box.textContent = '本地备份服务不可用';
        } };
    }
    $('#navSettings').addEventListener('click', openSettings);
    /* 启动页 Welcome Desk */
    const SPLASH_KEY = "sp-test-splash";
    const SPLASH_STREAK_KEY = "sp-test-splash-streak";
    const SPLASH_STREAK_NEED = 3;
    let splashTimers = [], splashClosed = false, splashSettled = false;
    let pendingToast = "";
    /* 启动页盖着的时候 toast 看不见，先攒着，遮罩撤掉再弹 */
    function toastSoon(msg) {
        if (document.getElementById("splash")) {
            pendingToast = msg;
            return;
        }
        toast(msg);
    }
    function splashPref() {
        try {
            return JSON.parse(localStorage.getItem(SPLASH_KEY) || "{}") || {};
        }
        catch (e) {
            return {};
        }
    }
    function saveSplashPref(patch) {
        const next = Object.assign({}, splashPref(), patch);
        try {
            localStorage.setItem(SPLASH_KEY, JSON.stringify(next));
        }
        catch (e) { }
        return next;
    }
    function splashStreak(n) {
        try {
            if (n === undefined)
                return (+localStorage.getItem(SPLASH_STREAK_KEY)) || 0;
            localStorage.setItem(SPLASH_STREAK_KEY, String(n));
        }
        catch (e) { }
        return n === undefined ? 0 : n;
    }
    function splashLine() {
        const d = today();
        const wd = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
        const dEl = $("#spDate");
        if (dEl)
            dEl.textContent = d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 " + wd;
        const sEl = $("#spSubline");
        if (!sEl)
            return;
        let n = 0, cls = 0, vac = null;
        try {
            const plan = planDays(1, 0);
            const d0 = plan && plan.days && plan.days[0];
            if (d0) {
                n = d0.items.length + d0.pins.length;
                cls = d0.cls.length;
                vac = d0.vac;
            }
        }
        catch (e) { }
        const parts = [n ? ("今天有 " + n + " 项日程") : "今天还没有排程"];
        if (cls)
            parts.push(cls + " 节课");
        if (vac)
            parts.push(vac);
        sEl.textContent = parts.join(" · ");
    }
    const COACH_STEPS = [
        { sel: "#btnAdd", title: "第一步 · 建一个主任务", desc: "把要完成的事放进来，设好截止日期。日程会自动帮你排时间。", side: "below" },
        { sel: '.side-item[data-module="schedule"]', title: "第二步 · 填开学日期和课程表", desc: "先填第一周  周一，再导入课程表，系统才知道哪些时间有空。", side: "right" },
        { sel: '.side-item[data-module="today"]', title: "第三步 · 每日学习与打卡", desc: "在今日页面开始专注、完成任务，并查看实际学习时长。", side: "right" }
    ];
    let coachStep = 0, coachScrollTry = 0;
    let coachReplay = false;
    function showWelcomeIfFirst() { if (!modernProfile.configured && !localStorage.getItem("sp-v32-profile-skipped"))
        modern.profileStart(true);
    else if (isWelcomeFirst())
        startCoach(false); }
    function startCoach(replay) {
        coachScrollTry = 0;
        coachReplay = replay;
        coachStep = 0;
        const m = $("#coachMask");
        if (!m)
            return;
        m.classList.add("on");
        renderCoachStep();
    }
    function renderCoachStep() {
        const st = COACH_STEPS[coachStep];
        const hole = $("#coachHole"), tip = $("#coachTip");
        const target = document.querySelector(st.sel);
        if (!target || target.offsetParent === null) {
            endCoach();
            return;
        }
        const r0 = target.getBoundingClientRect();
        /* 目标不在视口内（小窗口/滚动区）：尝试滚动一次；仍不可见则高亮框固定在视口顶部 */
        if ((r0.top < 0 || r0.top > window.innerHeight - 30) && coachScrollTry < 1) {
            coachScrollTry++;
            if (target.scrollIntoView)
                target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
            setTimeout(() => renderCoachStep(), 300);
            return;
        }
        const offscreen = r0.top < 0 || r0.top > window.innerHeight - 30;
        const r = offscreen ? { top: 56, left: Math.min(r0.left, window.innerWidth - 120), right: Math.min(r0.right, window.innerWidth - 12), bottom: 100, width: Math.min(r0.width, 110) } : r0;
        const pad = 7;
        hole.style.top = (r.top - pad) + "px";
        hole.style.left = (r.left - pad) + "px";
        hole.style.width = (r.width + pad * 2) + "px";
        hole.style.height = ((r.bottom - r.top) + pad * 2) + "px";
        hole.classList.remove("coach-pulse");
        void hole.offsetWidth;
        hole.classList.add("coach-pulse");
        $("#coachCount").textContent = (coachStep + 1) + " / " + COACH_STEPS.length;
        $("#coachTitle").textContent = st.title;
        $("#coachDesc").textContent = st.desc;
        $("#coachNext").textContent = coachStep === COACH_STEPS.length - 1 ? "完成" : "下一步 →";
        const tw = Math.min(286, window.innerWidth - 24), th = 150, gap = 16, vw = window.innerWidth, vh = window.innerHeight;
        let left, top;
        if (st.side === "right") {
            left = r.right + gap;
            top = r.top - 12;
        }
        else if (st.side === "left") {
            left = r.left - tw - gap;
            top = r.top - 12;
        }
        else {
            left = r.left;
            top = r.bottom + gap + 8;
            if (top + th > vh)
                top = r.top - th - gap;
        }
        /* 目标可能在滚动区外：先把它滚进视口，再把气泡夹在视口内 */
        if ((r.top < 0 || r.bottom > vh) && coachScrollTry < 2) {
            coachScrollTry++;
            if (target.scrollIntoView)
                target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
            setTimeout(() => renderCoachStep(), 320);
            return;
        }
        coachScrollTry = 0;
        left = Math.min(Math.max(12, left), vw - tw - 12);
        top = Math.min(Math.max(12, top), vh - th - 12);
        tip.style.left = left + "px";
        tip.style.top = top + "px";
    }
    function endCoach() {
        markWelcomed();
        localStorage.setItem("sp-studio-guide-v3", "1");
        const m = $("#coachMask");
        if (m)
            m.classList.remove("on");
    }
    function splashRelease() {
        const wrap = document.querySelector(".wrap");
        if (wrap) {
            wrap.removeAttribute("inert");
            wrap.removeAttribute("aria-hidden");
        }
        if (pendingToast) {
            const m = pendingToast;
            pendingToast = "";
            toast(m);
        }
        setTimeout(showWelcomeIfFirst, 260);
    }
    function splashPlay(compact) {
        const el = $("#splash");
        if (!el)
            return;
        if (compact)
            el.classList.add("compact");
        const T = compact ? { settle: 640 } : { settle: 1300 };
        /* 40ms 后再挂类，确保「变化前」样式已被计算，过渡才会真的播 */
        splashTimers.push(setTimeout(() => { el.classList.add("ready", "chars-on"); }, 40));
        splashTimers.push(setTimeout(() => { el.classList.add("settled"); splashSettled = true; }, T.settle));
        splashTimers.push(setTimeout(() => {
            const b = $("#spToday");
            if (b) {
                try {
                    b.focus({ preventScroll: true });
                }
                catch (e) { }
            }
        }, T.settle + 620));
        /* 保险：无论逐字动画有没有跑完，2.5s 后强制标题可见 */
        splashTimers.push(setTimeout(() => { el.classList.add("chars-in"); }, T.settle + 1200));
    }
    function splashInstant() {
        if (splashClosed)
            return;
        splashTimers.forEach(t => clearTimeout(t));
        splashTimers = [];
        const el = $("#splash");
        if (el)
            el.classList.add("instant", "settled", "chars-in");
        splashSettled = true;
        const b = $("#spToday");
        if (b) {
            try {
                b.focus({ preventScroll: true });
            }
            catch (e) { }
        }
    }
    function splashInit() {
        const el = $("#splash");
        if (!el)
            return;
        if (splashPref().enabled === false) {
            el.remove();
            setTimeout(showWelcomeIfFirst, 120);
            return;
        }
        /* 网页版关不掉标签页，按钮文案降级，不假装能退出 */
        const api = window.desktopAPI;
        if (!(api && api.quit)) {
            const lbl = $("#spQuitLbl");
            if (lbl)
                lbl.textContent = "关闭欢迎页";
        }
        splashLine();
        const wrap = document.querySelector(".wrap");
        if (wrap) {
            wrap.setAttribute("inert", "");
            wrap.setAttribute("aria-hidden", "true");
        }
        const reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches);
        let compact = false;
        if (!reduced && splashPref().autoShorten !== false && splashStreak() >= SPLASH_STREAK_NEED)
            compact = true;
        if (reduced)
            splashInstant();
        else
            splashPlay(compact);
    }
    function splashToToday() {
        setModule("daily");
        schedOffset = 0;
        setTimeout(() => {
            const col = $("#view .day-col.today");
            if (col && col.scrollIntoView)
                col.scrollIntoView({ block: "nearest", inline: "start" });
        }, 80);
    }
    function splashGo(action) {
        if (splashClosed)
            return;
        splashClosed = true;
        splashTimers.forEach(t => clearTimeout(t));
        splashTimers = [];
        const wrapAct = document.querySelector('.sp-act[data-act="' + action + '"]');
        if (wrapAct)
            wrapAct.classList.add("pressed");
        /* 路由先切好，遮罩淡出时用户直接看到目标页，不闪 */
        if (action === "today") {
            splashToToday();
            splashStreak(splashStreak() + 1);
        }
        else
            splashStreak(0);
        if (action === "settings")
            setTimeout(openSettings, 70);
        const el = $("#splash");
        setTimeout(() => {
            if (el)
                el.classList.add("out");
            setTimeout(() => { if (el)
                el.remove(); splashRelease(); }, 280);
        }, 110);
    }
    function splashQuit() {
        const api = window.desktopAPI;
        if (!(api && api.quit)) {
            splashGo("quit");
            return;
        }
        const c = $("#spConfirm");
        if (!c) {
            splashGo("quit");
            return;
        }
        c.classList.add("on");
        const y = $("#spQuitYes");
        if (y) {
            try {
                y.focus({ preventScroll: true });
            }
            catch (e) { }
        }
    }
    /* 主界面「退出」按钮：仅桌面版（有 desktopAPI.quit）有效；网页版在初始化时隐藏按钮 */
    function appQuit() {
        const api = window.desktopAPI;
        if (!(api && api.quit))
            return;
        let fired = false;
        const once = () => { if (!fired) {
            fired = true;
            try {
                api.quit();
            }
            catch (e) { }
        } };
        setTimeout(once, 500);
        /* 退出前把待落盘的改动刷掉（localStorage 落盘是 debounce 的，直接退会丢最后一次改动） */
        try {
            clearTimeout(dtTimer);
            api.saveData(snapshotJSON());
        }
        catch (e) { }
        if (fileHandle) {
            try {
                writeFile().then(once).catch(once);
            }
            catch (e) { }
        }
    }
    function splashBind() {
        const el = $("#splash");
        if (!el)
            return;
        const g = (sel, fn) => { const b = $(sel); if (b)
            b.addEventListener("click", fn); };
        g("#spToday", () => splashGo("today"));
        g("#spSetup", () => splashGo("settings"));
        g("#spQuit", () => splashQuit());
        g("#spQuitNo", () => {
            const c = $("#spConfirm");
            if (c)
                c.classList.remove("on");
            const q = $("#spQuit");
            if (q) {
                try {
                    q.focus();
                }
                catch (e) { }
            }
        });
        g("#spQuitYes", () => {
            const api = window.desktopAPI;
            splashGo("quit");
            if (!(api && api.quit))
                return;
            /* 退出前把待落盘的改动刷掉（localStorage 落盘是 debounce 的，直接退会丢最后一次改动） */
            let fired = false;
            const once = () => { if (!fired) {
                fired = true;
                try {
                    api.quit();
                }
                catch (e) { }
            } };
            setTimeout(once, 500);
            try {
                clearTimeout(dtTimer);
                window.desktopAPI.saveData(snapshotJSON());
            }
            catch (e) { }
            if (fileHandle) {
                try {
                    writeFile().then(once).catch(once);
                }
                catch (e) { }
            }
        });
        document.addEventListener("keydown", e => {
            const box = document.getElementById("splash");
            if (!box || splashClosed)
                return;
            const conf = document.getElementById("spConfirm");
            const inConf = !!(conf && conf.classList.contains("on"));
            if (e.key === "Escape") {
                e.preventDefault();
                if (inConf) {
                    conf.classList.remove("on");
                    const q = $("#spQuit");
                    if (q)
                        q.focus();
                    return;
                }
                splashQuit();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key === ",") {
                e.preventDefault();
                splashGo("settings");
                return;
            }
            if (e.key === "Enter") {
                if (inConf) {
                    e.preventDefault();
                    const y = $("#spQuitYes");
                    if (y)
                        y.click();
                    return;
                }
                const ae = document.activeElement;
                if (ae && ae.tagName === "BUTTON")
                    return;
                e.preventDefault();
                splashGo("today");
                return;
            }
            if (e.key === "Tab") {
                const list = Array.from(box.querySelectorAll("button"))
                    .filter(b => {
                    if (b.offsetParent === null)
                        return false;
                    if (getComputedStyle(b).visibility === "hidden")
                        return false;
                    const cf = b.closest(".sp-confirm");
                    if (cf && !cf.classList.contains("on"))
                        return false;
                    return true;
                });
                if (!list.length)
                    return;
                e.preventDefault();
                const i = list.indexOf(document.activeElement);
                const nx = e.shiftKey ? list[(i <= 0 ? list.length : i) - 1] : list[(i + 1) % list.length];
                try {
                    nx.focus({ preventScroll: true });
                }
                catch (e2) { }
            }
        });
    }
    $("#btnQuitYes").addEventListener("click", () => { closeMask("quitMask"); appQuit(); });
    /* 网页版没有退出能力，隐藏菜单里的「退出」项（仅桌面版显示） */
    if (!(window.desktopAPI && window.desktopAPI.quit)) {
        const q = $('#moreMenu [data-act="quit"]');
        if (q)
            q.style.display = "none";
    }
    window.addEventListener("keydown", e => {
        if ((e.ctrlKey || e.metaKey) && e.key === ",") {
            if (document.getElementById("splash"))
                return;
            e.preventDefault();
            openSettings();
        }
    });
    /* The modern dashboard reuses the existing task, schedule and backup contracts. */
    function cleanProfile(p) { p = p && typeof p === 'object' ? p : {}; return { goal: typeof p.goal === 'string' ? p.goal.slice(0, 80) : '', level: typeof p.level === 'string' ? p.level.slice(0, 40) : '', dailyBudgetMinutes: StudyCore.clamp(p.dailyBudgetMinutes, 15, 720, 180), focusMinutes: StudyCore.clamp(p.focusMinutes, 5, 240, 45), session: ['morning', 'afternoon', 'evening', 'any'].includes(p.session) ? p.session : 'any', recovery: ['ask', 'deadline', 'keep'].includes(p.recovery) ? p.recovery : 'ask', deadline: StudyCore.validDate(p.deadline) ? p.deadline : '', detail: typeof p.detail === 'string' ? p.detail.slice(0, 500) : '', suggestionSource: ['local', 'remote'].includes(p.suggestionSource) ? p.suggestionSource : 'rules', configured: !!p.configured }; }
    function readModern() { try {
        const d = JSON.parse(localStorage.getItem(KEY) || '{}');
        return d?.profile && Array.isArray(d.sessions) ? d : JSON.parse(localStorage.getItem('sp-modern-v1') || '{}');
    }
    catch (e) {
        return {};
    } }
    function cleanSessions(list) { return Array.isArray(list) ? list.filter(x => x && StudyCore.validDate(x.date) && Number.isInteger(x.minutes) && x.minutes > 0 && x.minutes <= 1440 && typeof x.title === 'string').map(x => ({ id: String(x.id || uid()), taskId: String(x.taskId || ''), occurrence: String(x.occurrence || ''), title: x.title.slice(0, 160), group: String(x.group || '自主学习').slice(0, 80), date: x.date, minutes: x.minutes, source: x.source === 'manual' ? 'manual' : 'timer' })) : []; }
    function restoreModern(d) { modernSessions = []; setSchoolTimes(d?.periodTimes || {}); if (d && typeof d === 'object' && !Array.isArray(d)) {
        if (d.profile)
            modernProfile = cleanProfile(d.profile);
        modernSessions = cleanSessions(d.sessions);
        if (typeof d.termStart === 'string') {
            TERM_START = StudyCore.validDate(d.termStart) ? d.termStart : '';
            saveTermStart(TERM_START);
        }
    } }
    function measuredRecords() { const r = modernSessions.slice(), represented = new Set(r.map(x => x.taskId + '|' + x.date)); for (const t of tasks) {
        for (const l of t.logs || []) {
            if (l.measured === true && StudyCore.validDate(l.d) && Number.isFinite(l.m) && l.m > 0 && !represented.has(t.id + '|' + l.d))
                r.push({ id: 'old-' + t.id + '-' + l.d, taskId: t.id, occurrence: '', title: t.title, group: t.subject || '每日循环', date: l.d, minutes: Math.round(l.m), source: 'timer' });
        }
        for (const s of t.subtasks || []) {
            const d = s.doneAt?.slice(0, 10);
            if (s.actualMin > 0 && StudyCore.validDate(d) && !represented.has(t.id + '|' + d))
                r.push({ id: 'old-' + s.id, taskId: t.id, occurrence: '', title: s.title, group: t.subject || '自主学习', date: d, minutes: Math.round(s.actualMin), source: 'timer' });
        }
    } return r; }
    function modernToggle(r, force) { const t = r.task, done = force ?? !r.done; if (r.pin) {
        r.pin.done = done;
        r.pin.doneAt = done ? new Date().toISOString() : null;
        if (r.subId) {
            const s = t.subtasks.find(x => x.id === r.subId);
            if (s) {
                s.done = done;
                s.doneAt = r.pin.doneAt;
            }
        }
    }
    else if (t.kind === 'daily') {
        t.doneDates = (t.doneDates || []).filter(d => d !== r.date);
        if (done)
            t.doneDates.push(r.date);
    }
    else {
        t.completedDays = (t.completedDays || []).filter(d => d !== r.date);
        if (done)
            t.completedDays.push(r.date);
    } }
    function modernRemove(r) { const t = r.task, wasSkipped = (t.skipDates || []).includes(r.date); if (r.pin)
        t.pins = (t.pins || []).filter(p => p !== r.pin); if (!(t.pins || []).some(p => p.date === r.date)) {
        t.skipDates = [...new Set([...(t.skipDates || []), r.date])];
    } return () => { if (r.pin && !(t.pins || []).includes(r.pin))
        t.pins = [...(t.pins || []), r.pin]; if (!wasSkipped)
        t.skipDates = (t.skipDates || []).filter(d => d !== r.date); }; }
    function modernSaveTask(o, r) { if (!o.title || !o.subject || !StudyCore.validDate(o.date) || !Number.isInteger(o.need) || o.need < 5 || o.need > 240 || ![0, 1, 2, 3, 7].includes(o.cycleDays))
        throw Error('请检查任务名称、日期和时长'); const t = tasks.find(t => t.id === o.id); if (t && r?.done && o.date !== r.date)
        throw Error('已完成的日期不能移动'); const update = { title: o.title, subject: o.subject, need: o.need, cycleDays: o.cycleDays, session: o.session, plannedDate: o.date, createdDate: t?.createdDate || o.date, offset: Math.round((Date.parse(o.date) - Date.parse(toKey(today()))) / 86400000) }; if (t) {
        if (r?.pin && !r.done) {
            t.pins = (t.pins || []).filter(p => p !== r.pin);
            t.skipDates = (t.skipDates || []).filter(d => d !== o.date);
        }
        Object.assign(t, update, { adjustedAt: new Date().toISOString() });
    }
    else
        tasks.push({ id: uid(), kind: 'daily', status: 'todo', priority: 'P1', doneDates: [], skipDates: [], pins: [], logs: [], ...update }); }
    function modernAddLog(o, r, done) { if (!o.title || !o.group || !StudyCore.validDate(o.date) || o.date > toKey(today()) || !Number.isInteger(o.minutes) || o.minutes < 1 || o.minutes > 1440)
        throw Error('请检查日期和实际时长'); modernSessions.push({ id: uid(), taskId: r?.task.id || '', occurrence: r?.key || '', title: o.title, group: o.group, date: o.date, minutes: o.minutes, source: 'manual' }); if (r && done)
        modernToggle(r, true); }
    function modernRecover(rs) { const changed = []; for (const r of rs) {
        const t = r.task;
        if (t.kind !== 'daily' || t.cycleDays !== 0)
            continue;
        const old = { date: t.plannedDate, pins: (t.pins || []).slice(), skip: (t.skipDates || []).slice(), adjusted: t.adjustedAt };
        changed.push([t, old]);
        if (r.pin)
            t.pins = t.pins.filter(p => p !== r.pin);
        t.plannedDate = toKey(addDays(new Date(r.date + 'T00:00:00'), 1));
        t.adjustedAt = new Date().toISOString();
    } return () => changed.forEach(([t, o]) => { t.plannedDate = o.date; t.pins = o.pins; t.skipDates = o.skip; t.adjustedAt = o.adjusted; }); }
    function modernApplyProfile(p, suggestions) { modernProfile = cleanProfile({ ...p, configured: true }); markOnboarded(); markWelcomed(); if (!suggestions.length)
        return; const target = tasks.find(t => t.kind !== 'daily' && t.title === p.goal && t.status !== 'done'); if (!target)
        tasks.push({ id: uid(), kind: 'long', title: p.goal || '学习目标', subject: p.goal || '学习', due: modernProfile.deadline, start: toKey(today()), status: 'todo', priority: 'P1', hours: '', subtasks: [], pins: [], skipDates: [] }); for (const s of suggestions) {
        tasks.push({ id: uid(), kind: 'daily', title: s.title, subject: p.goal || '自主学习', need: s.minutes, cycleDays: 0, plannedDate: toKey(today()), createdDate: toKey(today()), session: modernProfile.session, priority: 'P1', status: 'todo', pins: [], doneDates: [], logs: [], skipDates: [], aiSuggested: ['local', 'remote'].includes(p.suggestionSource) });
    } }
    function modernFocus(r) { if (r.date !== toKey(today())) {
        toast('只能计时今天的任务');
        return;
    } if (focus) {
        toast('请先结束或放弃当前专注');
        return;
    } startFocus(r.task.id, r.subId); if (focus) {
        focus.need = r.plan;
        focus.occurrence = r.key;
        focus.pinStart = r.pin?.start || null;
        focus.date = r.date;
        focusSave();
        renderFocus();
    } }
    const modern = StudyModern.create({ esc, scope: () => scope, profile: () => modernProfile, setProfile: p => { modernProfile = cleanProfile({ ...p, configured: true }); }, tasks: () => tasks, records: measuredRecords, today: () => toKey(today()), addDate: (d, n) => toKey(addDays(new Date(d + 'T00:00:00'), n)), plan: planDays, render, navigate: setModule, openGoal: openTask, saveTask: modernSaveTask, toggle: modernToggle, remove: modernRemove, addLog: modernAddLog, recover: modernRecover, applyProfile: modernApplyProfile, afterInitialProfile: applied => { if (!applied)
            localStorage.setItem("sp-v32-profile-skipped", "1"); if (!localStorage.getItem("sp-studio-guide-v3"))
            startCoach(false); }, focus: modernFocus, freeFocus: openFocusPick });
    applyTheme();
    $$(".si-ico[data-ico]").forEach(el => { const svg = ICONS[el.dataset.ico]; if (svg)
        el.innerHTML = svg; });
    /* 测试版：不注入内置节假日/调课，那些是 2026 华大校历专属数据 */
    focusLoad();
    document.getElementById("splash")?.remove();
    render();
    $(".wrap")?.setAttribute("inert", "");
    initializeBackup();
    setInterval(() => { if (backupQueued && !backupInFlight)
        flushBackup();
    else if (backupLast)
        backupStatus('已自动备份 · ' + fmtWhen(backupLast), 'ok'); }, 15000);
    notifyTick();
    setInterval(notifyTick, 60000);
    setInterval(focusTick, 1000);
    window.addEventListener("pagehide", checkpointFocus);
    if (focus && focus.running)
        toastSoon("接着上次的专注继续计时：" + focus.title);
    else if (focus && focus.pausedByReload)
        toastSoon("上次的专注已自动暂停，点「继续」接着计");
    if (bootMsg) {
        toastSoon(bootMsg);
        bootMsg = "";
    }
    desktopPull();
    resumeBinding().then(() => { renderBackup(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden && fileHandle) {
        clearTimeout(writeTimer);
        writeFile();
    } });
})();
