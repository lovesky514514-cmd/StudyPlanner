/* 独立排程与计时规则 / Scheduling and timer primitives. */
(function (root) {
    const clamp = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : fallback;
    const duration = v => clamp(v, 1, 1440, 60);
    const minute = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : NaN;
    const hm = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
    function subtract(windows, blocked) { let result = windows.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).map(x => x.slice()); for (const [a, b] of blocked) {
        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a)
            continue;
        result = result.flatMap(([s, e]) => b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]].filter(([x, y]) => y > x));
    } return result.sort((a, b) => a[0] - b[0]); }
    const fits = (windows, s, n) => Number.isFinite(s) && Number.isFinite(n) && n > 0 && windows.some(([a, b]) => s >= a && s + n <= b);
    const reserve = (windows, s, n) => fits(windows, s, n) ? subtract(windows, [[s, s + n]]) : null;
    function choose(windows, n, session = 'any', after = 0) { const bucket = s => s < 750 ? 'morning' : s < 1080 ? 'afternoon' : 'evening'; const options = windows.map(([a, b]) => [Math.max(a, after), b]).filter(([a, b]) => b - a >= n); return (options.find(([a]) => session !== 'any' && bucket(a) === session) || options[0] || [])[0] ?? null; }
    function tone({ done, actual, plan, edited, urgent, ai }) { if (actual !== null && actual > plan)
        return ['red', `超时 ${actual - plan}m`]; if (done && actual !== null && actual < plan)
        return ['green', `提前 ${plan - actual}m`]; if (done)
        return ['green', actual === null ? '已完成 · 未计时' : '已完成']; if (edited)
        return ['blue', '已调整']; if (urgent)
        return ['amber', '待安排']; if (ai)
        return ['purple', '智能建议']; return ['neutral', '待完成']; }
    function validSuggestions(x) { if (!x || !Array.isArray(x.tasks) || x.tasks.length < 1 || x.tasks.length > 8)
        throw Error('建议格式不正确'); return x.tasks.map(t => { if (!t || typeof t.title !== 'string' || !t.title.trim() || t.title.length > 60 || !Number.isInteger(t.minutes) || t.minutes < 5 || t.minutes > 240)
        throw Error('任务建议超出允许范围'); return { title: t.title.trim(), minutes: t.minutes }; }); }
    // Identical windows can represent a recognized group of multiple periods.
    function validClock(times) { let previous = null; for (const [k, v] of Object.entries(times || {}).sort((a, b) => Number(a[0]) - Number(b[0]))) {
        if (!Number.isInteger(+k) || +k < 1 || +k > 13 || !Array.isArray(v) || v.length !== 2 || !Number.isFinite(minute(v[0])) || !Number.isFinite(minute(v[1])) || v[0] >= v[1] || (previous && v[0] < previous[1] && v.join() !== previous.join()))
            return false;
        previous = v;
    } return true; }
    // Pomodoro phases are independent of task completion and learning quality.
    function pomodoroConfig(v = {}) { return { work: clamp(v.work ?? 25, 1, 240, 25), short: clamp(v.short ?? 5, 1, 60, 5), long: clamp(v.long ?? 15, 1, 120, 15), rounds: clamp(v.rounds ?? 4, 1, 12, 4), autoRest: v.autoRest !== false, autoWork: v.autoWork === true, sound: v.sound !== false }; }
    // 休息不增加完成轮次。 / Only completed work advances the round counter.
    function pomodoroNext(phase, completed, config) { const c = pomodoroConfig(config); if (phase === 'work') {
        const n = completed + 1;
        const next = n % c.rounds === 0 ? 'long' : 'short';
        return { phase: next, completed: n, need: c[next], running: c.autoRest };
    } return { phase: 'work', completed, need: c.work, running: c.autoWork }; }
    const api = { pomodoroConfig, pomodoroNext, validClock, clamp, duration, minute, hm, validDate, subtract, fits, reserve, choose, tone, validSuggestions };
    if (typeof module !== 'undefined' && module.exports)
        module.exports = api;
    else
        root.StudyCore = api;
})(globalThis);
