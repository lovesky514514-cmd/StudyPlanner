/* 首页、问卷与账本 / Today, onboarding and ledger UI. */
(function (root) {
    const C = root.StudyCore;
    function create(a) {
        const $ = s => document.querySelector(s), esc = a.esc;
        const dialog = document.createElement('dialog');
        dialog.className = 'v2-dialog';
        dialog.id = 'modernDialog';
        document.body.append(dialog);
        const snack = document.createElement('div');
        snack.className = 'v2-toast';
        snack.hidden = true;
        snack.setAttribute('role', 'status');
        document.body.append(snack);
        let selectedDay = a.today(), rows = [], undo = null, undoTimer, qstep = 0, draft = {}, suggestions = [], modelLoading = false, ledgerRange = 'week', activeGroup = '';
        const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
        const dayOffset = () => Math.round((Date.parse(selectedDay + 'T00:00:00Z') - Date.parse(a.today() + 'T00:00:00Z')) / 86400000);
        const labelDay = d => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(d + 'T12:00:00'));
        function notify(message, fn) { clearTimeout(undoTimer); undo = fn || null; snack.innerHTML = `<span>${esc(message)}</span>${fn ? '<button data-v2="undo">撤销</button>' : ''}<button data-v2="dismiss" aria-label="关闭提示">×</button>`; snack.hidden = false; undoTimer = setTimeout(() => { snack.hidden = true; undo = null; }, 8000); }
        const button = (name, act, extra = '') => `<button class="btn sm ${extra}" data-v2="${act}">${name}</button>`;
        function show(title, body) { dialog.innerHTML = `<div class="v2-head"><h2>${title}</h2><button class="icon-btn" type="button" data-v2="close" aria-label="${firstProfile ? '稍后设置' : '关闭'}">${firstProfile ? '稍后设置' : '×'}</button></div>${body}`; if (!dialog.open)
            dialog.showModal(); }
        function close() { if (dialog.open)
            dialog.close(); }
        function keys() { return new Map([...document.querySelectorAll('.v2-bubble[data-key]')].map(el => [el.dataset.key, el.getBoundingClientRect()])); }
        function animate(old) { if (reduced())
            return; for (const el of document.querySelectorAll('.v2-bubble[data-key]')) {
            const prev = old.get(el.dataset.key);
            if (!prev) {
                el.animate([{ opacity: 0, transform: 'scale(.84)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 190, easing: 'ease-out' });
                continue;
            }
            const next = el.getBoundingClientRect(), dx = prev.x - next.x, dy = prev.y - next.y;
            if (dx || dy)
                el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }], { duration: 230, easing: 'cubic-bezier(.22,1,.36,1)' });
        } }
        const format = n => `${Math.round(n)}m`;
        const actualFor = r => a.records().filter(x => x.date === r.date && x.taskId === r.task.id && (x.occurrence === r.key || (!x.occurrence && !r.subId))).reduce((v, x) => ({ found: true, m: v.m + x.minutes }), { found: false, m: 0 });
        function viewRows() { const p = a.plan(1, dayOffset()), d = p.days[0]; const list = d.pins.concat(d.items).map(it => { const t = it.t, sub = it.pin?.subId ? (t.subtasks || []).find(s => s.id === it.pin.subId) : null, start = it.pin ? it.start : it.block.start, end = it.pin ? it.end : it.block.end; return { task: t, pin: it.pin || null, subId: sub?.id || null, title: sub?.title || t.title, date: d.key, start, end, plan: C.minute(end) - C.minute(start), done: !!(it.pin?.done || it.done), key: it.pin ? `${t.id}|${d.key}|${start}` : `${t.id}|${d.key}`, urgent: false }; }); for (const u of p.unplaced) {
            if (u.key !== d.key || list.some(r => r.task.id === u.t.id && !u.pin))
                continue;
            const t = u.t, pin = u.pin || null, sub = pin?.subId ? (t.subtasks || []).find(s => s.id === pin.subId) : null;
            list.push({ task: t, pin, subId: sub?.id || null, title: sub?.title || t.title, date: d.key, start: null, end: null, plan: u.need || t.need || a.profile().focusMinutes, done: !!pin?.done, key: pin ? `${t.id}|${d.key}|${pin.start}` : `${t.id}|${d.key}`, urgent: true, reason: u.reason || '没有足够空闲时间' });
        } return { d, list: list.sort((x, y) => (x.start || '99:99').localeCompare(y.start || '99:99')) }; }
        function state(r) { const actual = actualFor(r); return C.tone({ done: r.done, actual: actual.found ? actual.m : null, plan: r.plan, edited: !!r.task.adjustedAt, urgent: r.urgent, ai: r.task.aiSuggested }); }
        function bubble(r, i) { const [tone, text] = state(r); return `<div class="v2-bubble ${tone}" data-key="${esc(r.key)}"><button data-v2="edit" data-i="${i}" title="${esc(text)}"><i class="v2-dot"></i><span class="v2-title">${esc(r.title)}</span><span>${r.plan}m</span></button>${!r.done ? `<button class="v2-x" data-v2="remove" data-i="${i}" aria-label="移除${esc(r.title)}">×</button>` : ''}</div>`; }
        function taskLine(r, i) { const [tone, text] = state(r), act = actualFor(r); return `<div class="v2-line"><button class="v2-check ${r.done ? 'done' : ''}" aria-label="${r.done ? '取消完成' : '标记完成'} ${esc(r.title)}" aria-pressed="${r.done}" data-v2="toggle" data-i="${i}">${r.done ? '✓' : '○'}</button><div class="v2-task"><strong>${esc(r.title)}</strong><small>${r.start ? `${r.start}–${r.end}` : '待安排'} · ${r.plan}m${act.found ? ` / 实际 ${act.m}m` : ''}</small>${r.reason ? `<small style="color:var(--amber);display:block">${esc(r.reason)}</small>` : ''}</div><span class="v2-tag ${tone}">${esc(text)}</span><button class="icon-btn v2-more" data-v2="edit" data-i="${i}" aria-label="编辑${esc(r.title)}">⋯</button></div>`; }
        function groups(records) { const m = new Map; for (const r of records) {
            const g = r.group || '自主学习';
            m.set(g, (m.get(g) || 0) + r.minutes);
        } return [...m.entries()].sort((a, b) => b[1] - a[1]); }
        function groupBars(gs, total, interactive = false) { const colors = ['var(--accent)', 'var(--green)', 'var(--purple)', 'var(--amber)', 'var(--red)']; return gs.map(([g, v], i) => `<div ${interactive ? 'class="v2-group"' : ''}><div class="v2-numrow"><b>${esc(g)}</b>${interactive ? `<button class="btn ghost sm ${activeGroup === g ? 'v2-selected' : ''}" data-v2="group" data-group="${esc(g)}">${format(v)} ›</button>` : `<span>${format(v)}</span>`}</div><div class="v2-bar"><i style="background:${colors[i % colors.length]};width:${Math.min(100, 100 * v / Math.max(1, total))}%"></i></div></div>`).join('') || '<div class="v2-empty">暂无学习记录</div>'; }
        function renderToday() { const old = keys(), { d, list } = viewRows(); rows = list; const rec = a.records().filter(x => x.date === selectedDay), actual = rec.reduce((s, r) => s + r.minutes, 0), planned = rows.reduce((s, r) => s + r.plan, 0), done = rows.filter(r => r.done).length, budget = a.profile().dailyBudgetMinutes, pct = Math.round(actual / Math.max(1, budget) * 100), next = rows.find(r => !r.done && r.start), nidx = rows.indexOf(next); const circumference = 2 * Math.PI * 40; const plannedActual = rows.filter(r => !r.urgent).reduce((s, r) => s + r.plan, 0); const goals = a.tasks().filter(t => t.kind !== 'daily' && t.status !== 'done').slice(0, 5); $('#view').innerHTML = `<div class="v2-head"><div class="v2-date">${esc(labelDay(selectedDay))}</div><div class="v2-toolbar">${button('‹', 'prevday')}${button('今天', 'today')}${button('›', 'nextday')}${button('学习画像', 'profile')}${button('+ 新建', 'add', 'primary')}</div></div><div class="v2-grid v2-view-enter today-grid"><div class="v2-stack"><section class="v2-card today-overview"><div class="v2-head"><h3>${selectedDay === a.today() ? "今日学习" : "当日学习"}</h3>${button('调整预算', 'budget')}</div><div class="v2-summary"><div class="v2-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="base" cx="50" cy="50" r="40"/><circle class="arc" cx="50" cy="50" r="40" stroke-dasharray="${Math.min(100, pct) * circumference / 100} ${circumference}" ${pct > 100 ? 'style="stroke:var(--red)"' : ''}/></svg><b>${pct}%</b></div><div><div class="v2-big">${actual}<small> / ${budget} 分钟</small></div><div class="v2-metrics"><span>计划<b>${planned}m</b></span><span>完成<b>${done}/${rows.length} 项</b></span><span>剩余<b style="${actual > budget ? 'color:var(--red)' : ''}">${budget - actual}m</b></span></div></div></div><div class="v2-head"><h4>任务气泡</h4><div class="v2-toolbar"><span class="v2-muted">${rows.length} 项</span><button class="v2-add" data-v2="add">＋ 添加</button></div></div><div class="v2-bubbles panel-scroll">${rows.map(bubble).join('') || '<div class="v2-empty">暂无任务</div>'}</div></section><section class="v2-card today-tasks"><div class="v2-head"><h3>任务明细</h3>${button('调整计划', 'recover')}</div><div class="panel-scroll">${rows.map(taskLine).join('') || '<div class="v2-empty">还没有学习任务</div>'}</div></section><section class="v2-card today-courses"><div class="v2-head"><h3>课程</h3><button class="btn sm" data-v2="coursePage">课程表 ›</button></div><div class="panel-scroll">${d.cls.map(c => `<div class="v2-numrow" style="padding:8px 0"><b>${esc(c.name)}</b><span>${c.start}–${c.end}</span></div>`).join('') || '<div class="v2-empty">暂无课程</div>'}</div></section></div><div class="v2-stack"><section class="v2-card today-next"><div class="v2-head"><h3>下一项</h3></div>${next ? `<div class="v2-next"><b>${esc(next.title)}</b><span>${next.start} · ${next.plan} 分钟</span><button class="btn primary" data-v2="focus" data-i="${nidx}" ${selectedDay !== a.today() ? 'disabled' : ''}>▶ 开始专注</button></div>` : '<div class="v2-empty">没有待执行的安排</div><button class="btn primary" data-v2="freeFocus">自由专注</button>'}</section><section class="v2-card today-budget"><div class="v2-head"><h3>时间预算</h3>${button('账本 ›', 'ledger')}</div><div class="v2-numrow"><b>${plannedActual} / ${budget}m</b><span class="v2-tag ${plannedActual > budget ? 'red' : 'blue'}">${plannedActual > budget ? '超额' : plannedActual ? '已分配' : '未分配'}</span></div><div class="v2-bar ${plannedActual > budget ? 'over' : ''}"><i style="width:${Math.min(100, plannedActual / budget * 100)}%"></i></div><div class="v2-numrow" style="margin:12px 0 18px"><span>实际投入</span><b>${actual}m</b></div><div class="panel-scroll">${groupBars(groups(rec), actual)}</div></section><section class="v2-card today-goals"><div class="v2-head"><h3>学习目标</h3>${button('查看 ›', 'plan')}</div><div class="v2-route panel-scroll">${goals.map((t, i) => { const subs = t.subtasks || [], n = subs.filter(s => s.done).length; return `<div class="node"><span class="v2-node ${subs.length && n === subs.length ? 'done' : ''}">${i + 1}</span><div><b>${esc(t.title)}</b><small style="display:block">${subs.length ? `${n}/${subs.length} 阶段` : t.due ? `截止 ${esc(t.due)}` : '未拆分'}</small></div></div>`; }).join('') || '<div class="v2-empty">暂无长期目标</div>'}</div>${button('＋ 新目标', 'goal', 'primary')}</section></div></div>`; animate(old); }
        function renderLedger() {
            const now = new Date(a.today() + 'T12:00:00'), start = new Date(now);
            if (ledgerRange === 'week')
                start.setDate(start.getDate() - (start.getDay() + 6) % 7);
            else
                start.setDate(1);
            const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const from = key(start), until = a.today(), records = a.records().filter(r => r.date >= from && r.date <= until);
            const days = [];
            for (let d = new Date(start); key(d) <= until; d.setDate(d.getDate() + 1))
                days.push(key(d));
            const dailyBudget = a.profile().dailyBudgetMinutes, budget = days.length * dailyBudget, total = records.reduce((s, r) => s + r.minutes, 0), gs = groups(records);
            const daily = days.map(date => { const rs = records.filter(r => r.date === date); return { date, used: rs.reduce((s, r) => s + r.minutes, 0), count: rs.length }; });
            const filtered = records.filter(r => !activeGroup || r.group === activeGroup).sort((x, y) => y.date.localeCompare(x.date));
            const usage = Math.round(total / Math.max(1, budget) * 100), max = Math.max(dailyBudget, ...daily.map(d => d.used), 1);
            const fmt = n => n.toLocaleString('zh-CN') + ' 分钟';
            $('#view').innerHTML = `<div class="v2-head ledger-toolbar"><div class="v2-date">${from} — ${until}</div><div class="v2-toolbar">${button('本周', 'rangeWeek', ledgerRange === 'week' ? 'primary' : '')}${button('本月', 'rangeMonth', ledgerRange === 'month' ? 'primary' : '')}${button('月度报告', 'oldMonth')}${button('＋ 补录', 'log', 'primary')}</div></div>
        <div class="ledger-grid">
          <section class="v2-card ledger-overview"><div class="v2-head"><h3>用量统计</h3><span class="v2-tag ${total > budget ? 'red' : 'blue'}">${usage}%</span></div><div class="ledger-metrics">${[['实际投入', total, ''], ['时间预算', budget, ''], ['剩余预算', budget - total, total > budget ? 'red' : 'green'], ['学习次数', records.length, '']].map(([l, n, t], i) => `<div class="ledger-metric"><span>${l}</span><strong class="${t}">${n.toLocaleString('zh-CN')}<small>${i === 3 ? ' 次' : ' 分钟'}</small></strong></div>`).join('')}</div><div class="v2-bar ${total > budget ? 'over' : ''}"><i style="width:${Math.min(100, usage)}%"></i></div></section>
          <section class="v2-card ledger-usage"><div class="v2-head"><h3>每日用量</h3><div class="ledger-legend"><span><i></i>实际</span><span><i></i>超额</span><span><i></i>预算</span></div></div><div class="usage-chart" role="img" aria-label="每日实际学习时长和预算"><div class="usage-budget-line" style="bottom:calc(20px + (100% - 20px) * ${dailyBudget / max})"></div>${daily.map(d => `<div class="usage-day" title="${d.date}：${d.used} 分钟"><div class="usage-track"><i class="${d.used > dailyBudget ? 'over' : ''}" style="height:${d.used / max * 100}%"></i></div><span>${d.date.slice(5)}</span></div>`).join('')}</div><div class="panel-scroll usage-table"><table class="v2-table"><thead><tr><th>日期</th><th>预算</th><th>实际投入</th><th>剩余</th><th>记录</th><th>用量</th></tr></thead><tbody>${daily.slice().reverse().map(d => `<tr><td>${d.date}</td><td>${fmt(dailyBudget)}</td><td>${fmt(d.used)}</td><td class="${d.used > dailyBudget ? 'red' : 'green'}">${fmt(dailyBudget - d.used)}</td><td>${d.count}</td><td>${Math.round(d.used / dailyBudget * 100)}%</td></tr>`).join('')}</tbody></table></div></section>
          <section class="v2-card ledger-categories"><div class="v2-head"><h3>分类统计</h3>${activeGroup ? button('全部分类', 'allGroups') : ''}</div><div class="panel-scroll"><table class="v2-table category-table"><thead><tr><th>分类</th><th>学习次数</th><th>实际投入</th><th>占比</th><th>分布</th></tr></thead><tbody>${gs.map(([g, v], i) => `<tr><td><button class="ledger-link" data-v2="group" data-group="${esc(g)}">${esc(g)}</button></td><td>${records.filter(r => r.group === g).length}</td><td>${fmt(v)}</td><td>${Math.round(v / Math.max(1, total) * 100)}%</td><td><div class="v2-bar"><i style="width:${v / Math.max(1, total) * 100}%;background:${['var(--accent)', 'var(--green)', 'var(--purple)', 'var(--amber)', 'var(--red)'][i % 5]}"></i></div></td></tr>`).join('')}</tbody></table>${gs.length ? '' : '<div class="v2-empty">暂无分类记录</div>'}</div></section>
          <section class="v2-card ledger-records"><div class="v2-head"><h3>学习流水${activeGroup ? ' · ' + esc(activeGroup) : ''}</h3>${activeGroup ? button('全部', 'allGroups') : ''}</div><div class="panel-scroll"><table class="v2-table ledger-record-table"><thead><tr><th>日期</th><th>任务</th><th>分类</th><th>来源</th><th>实际投入</th></tr></thead><tbody>${filtered.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.title)}</td><td>${esc(r.group)}</td><td>${r.source === 'manual' ? '补录' : '计时'}</td><td>${fmt(r.minutes)}</td></tr>`).join('')}</tbody></table>${filtered.length ? '' : '<div class="v2-empty">暂无实测或补录时长</div>'}</div></section>
        </div>`;
        }
        function taskDialog(r) { if (r && r.task.kind !== 'daily') {
            a.openGoal(r.task.id);
            return;
        } const t = r?.task; show(t ? '编辑任务' : '添加任务', `<form class="v2-form" data-form="task" data-id="${esc(t?.id || '')}" data-row="${r ? rows.indexOf(r) : -1}"><label>任务名称<input name="title" required maxlength="80" value="${esc(t?.title || '')}"></label><div class="v2-two"><label>科目<input name="subject" required maxlength="30" value="${esc(t?.subject || '自主学习')}"></label><label>计划时长（分钟）<input type="number" name="need" required min="5" max="240" value="${t?.need || a.profile().focusMinutes}"></label></div><div class="v2-two"><label>日期<input type="date" name="date" required value="${esc(r?.date || selectedDay)}"></label><label>周期<select name="cycle">${[[0, '只做一次'], [1, '每天'], [2, '每两天'], [3, '每三天'], [7, '每周']].map(([v, l]) => `<option value="${v}" ${(t?.cycleDays ?? 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div><label>时段<select name="session">${[['any', '不限'], ['morning', '上午'], ['afternoon', '下午'], ['evening', '晚上']].map(([v, l]) => `<option value="${v}" ${(t?.session || a.profile().session) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><p class="v2-form-error" aria-live="polite"></p><div class="v2-actions">${r ? '<button type="button" class="btn" data-v2="rowLog" data-i="' + rows.indexOf(r) + '">补录用时</button>' : ''}<button type="button" class="btn" data-v2="close">取消</button><button class="btn primary" type="submit">保存</button></div></form>`); }
        function logDialog(r) { show('补录学习时长', `<form class="v2-form" data-form="log" data-row="${r ? rows.indexOf(r) : -1}"><label>任务<input name="title" value="${esc(r?.title || '')}" required maxlength="80" ${r ? 'readonly' : ''}></label><label>分类<input name="group" value="${esc(r?.task.subject || '自主学习')}" required maxlength="30" ${r ? 'readonly' : ''}></label><div class="v2-two"><label>日期<input name="date" type="date" max="${a.today()}" value="${r?.date || a.today()}" required ${r ? 'readonly' : ''}></label><label>实际分钟<input name="minutes" type="number" min="1" max="1440" required value="${r?.plan || 30}"></label></div><label style="display:flex;align-items:center"><input type="checkbox" name="done" style="width:auto" ${r ? 'checked' : ''}> ${r ? '标记任务完成' : '独立学习记录'}</label><p class="v2-form-error"></p><button class="btn primary" type="submit">记录</button></form>`); }
        const questions = [{ key: 'goal', title: '你想完成什么？', options: ['期末考试', '语言考试', '考研备考', '竞赛准备', '学习新技能', '其他目标'] }, { key: 'level', title: '目前学到哪了？', options: ['刚开始', '已经入门', '正在学习', '准备冲刺'] }, { key: 'dailyBudgetMinutes', title: '每天能学多久？', options: [30, 60, 90, 120, 180, 240] }, { key: 'session', title: '什么时候学习？', options: ['morning', 'afternoon', 'evening', 'any'], labels: ['上午', '下午', '晚上', '灵活安排'] }, { key: 'focusMinutes', title: '一次专注多久？', options: [25, 45, 60] }, { key: 'recovery', title: '计划被打乱时？', options: ['ask', 'deadline', 'keep'], labels: ['由我决定', '优先截止日期', '保持学习强度'] }];
        let firstProfile = false, profileApplied = false;
        dialog.addEventListener('close', () => { if (firstProfile) {
            const applied = profileApplied;
            firstProfile = false;
            profileApplied = false;
            a.afterInitialProfile?.(applied);
        } });
        function profileStart(initial = false) { firstProfile = initial; profileApplied = false; draft = { ...a.profile() }; qstep = 0; suggestions = []; wizard(); }
        function wizard() { if (qstep < questions.length) {
            const q = questions[qstep];
            show('学习画像', `<div class="v2-bar"><i style="width:${(qstep + 1) / 7 * 100}%"></i></div><div class="v2-wizard-question"><h2>${q.title}</h2><div class="v2-choices">${q.options.map((o, i) => `<button class="v2-choice" aria-pressed="${draft[q.key] === o}" data-v2="choice" data-i="${i}">${esc(q.labels?.[i] ?? (typeof o === 'number' ? `${o} 分钟` : o))}</button>`).join('')}</div></div><div class="v2-actions"><button class="btn" data-v2="qprev" ${qstep === 0 ? 'disabled' : ''}>返回</button><span class="v2-muted" style="margin-right:auto">${qstep + 1}/7</span><button class="btn" data-v2="qskip">跳过</button><button class="btn primary" data-v2="qnext" ${draft[q.key] == null ? 'disabled' : ''}>继续</button></div>`);
            return;
        } show('初始计划', `<form class="v2-form" data-form="profile"><label>目标<input name="goal" maxlength="80" value="${esc(draft.goal || '自主学习')}" required></label><label>截止日期<input name="deadline" type="date" min="${a.today()}" value="${esc(draft.deadline || '')}"></label><label>学习内容（选填）<textarea name="detail" maxlength="500" placeholder="例如：每天练习英语阅读，周末复习">${esc(draft.detail || '')}</textarea></label><div class="v2-numrow"><b>每日 ${draft.dailyBudgetMinutes}m</b><b>专注 ${draft.focusMinutes}m</b></div><div id="v2Suggestions">${suggestions.map((s, i) => `<label class="v2-plan-option"><input type="checkbox" name="s${i}" checked> ${esc(s.title)} · ${s.minutes}m</label>`).join('')}</div><p id="v2ModelStatus" class="v2-form-error" aria-live="polite"></p><div class="v2-actions"><button type="button" class="btn" data-v2="qprev">返回</button><button type="button" class="btn" data-v2="rules">规则建议</button><button type="button" class="btn" data-v2="model" ${modelLoading ? 'disabled' : ''}>${modelLoading ? '生成中…' : 'AI 模型建议'}</button><button type="submit" class="btn primary">应用</button></div></form>`); }
        function captureProfile() { const f = dialog.querySelector('[data-form=profile]'); if (f) {
            const fd = new FormData(f);
            draft.goal = String(fd.get('goal') || '').trim();
            draft.detail = String(fd.get('detail') || '');
            draft.deadline = String(fd.get('deadline') || '');
        } }
        function recovery() { const pending = rows.filter(r => !r.done); show('调整计划', `<div class="v2-form"><div class="v2-numrow"><b>${pending.length} 项未完成</b><span>${pending.reduce((s, r) => s + r.plan, 0)}m</span></div><button class="btn" data-v2="recoverTomorrow" ${!pending.length ? 'disabled' : ''}>将一次性待办移至下一天</button><button class="btn" data-v2="budget">调整每日预算</button><button class="btn" data-v2="plan">手动查看计划</button><button class="btn primary" data-v2="close">保留现有安排</button></div>`); }
        function render() { if (a.scope() === 'today')
            renderToday();
        else if (a.scope() === 'ledger')
            renderLedger(); }
        function rerender() { a.render(); }
        function remove(r) { if (!r || r.done)
            return; const el = document.querySelector(`.v2-bubble[data-key="${CSS.escape(r.key)}"]`); const apply = () => { const restore = a.remove(r); rerender(); notify('已移除当日安排', () => { restore(); rerender(); }); }; if (el && !reduced()) {
            el.querySelectorAll('button').forEach(b => b.disabled = true);
            el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6)' }], { duration: 150, fill: 'forwards' }).finished.then(apply, apply);
        }
        else
            apply(); }
        document.addEventListener('click', async (e) => { const b = e.target.closest('[data-v2]'); if (!b || b.disabled)
            return; const act = b.dataset.v2, r = rows[Number(b.dataset.i)]; switch (act) {
            case 'close':
                close();
                break;
            case 'dismiss':
                snack.hidden = true;
                undo = null;
                break;
            case 'undo': {
                const f = undo;
                snack.hidden = true;
                undo = null;
                f?.();
                break;
            }
            case 'add':
                taskDialog();
                break;
            case 'edit':
                taskDialog(r);
                break;
            case 'remove':
                remove(r);
                break;
            case 'toggle':
                if (r) {
                    a.toggle(r);
                    rerender();
                }
                break;
            case 'focus':
                if (r)
                    a.focus(r);
                break;
            case 'freeFocus':
                a.freeFocus();
                break;
            case 'coursePage':
                a.navigate('schedule');
                break;
            case 'profile':
                profileStart();
                break;
            case 'prevday':
                selectedDay = a.addDate(selectedDay, -1);
                rerender();
                break;
            case 'nextday':
                selectedDay = a.addDate(selectedDay, 1);
                rerender();
                break;
            case 'today':
                selectedDay = a.today();
                rerender();
                break;
            case 'budget':
                show('每日预算', `<form class="v2-form" data-form="budget"><label>可用分钟<input type="number" name="budget" min="15" max="720" required value="${a.profile().dailyBudgetMinutes}"></label><button class="btn primary" type="submit">保存</button></form>`);
                break;
            case 'ledger':
                close();
                a.navigate('ledger');
                break;
            case 'plan':
                close();
                a.navigate('home');
                break;
            case 'oldMonth':
                a.navigate('month');
                break;
            case 'goal':
                a.openGoal();
                break;
            case 'log':
                logDialog();
                break;
            case 'rowLog':
                logDialog(r);
                break;
            case 'rangeWeek':
                ledgerRange = 'week';
                activeGroup = '';
                rerender();
                break;
            case 'rangeMonth':
                ledgerRange = 'month';
                activeGroup = '';
                rerender();
                break;
            case 'group':
                activeGroup = b.dataset.group;
                rerender();
                break;
            case 'allGroups':
                activeGroup = '';
                rerender();
                break;
            case 'recover':
                recovery();
                break;
            case 'recoverTomorrow': {
                const restore = a.recover(rows.filter(r => !r.done));
                close();
                rerender();
                notify('已调整一次性待办', () => { restore(); rerender(); });
                break;
            }
            case 'choice':
                draft[questions[qstep].key] = questions[qstep].options[Number(b.dataset.i)];
                wizard();
                break;
            case 'qprev':
                captureProfile();
                qstep = Math.max(0, qstep - 1);
                wizard();
                break;
            case 'qskip':
            case 'qnext':
                qstep = Math.min(questions.length, qstep + 1);
                wizard();
                break;
            case 'rules':
                captureProfile();
                suggestions = [{ title: `${draft.goal || '自主学习'} · 学习与练习`, minutes: Math.min(draft.focusMinutes, draft.dailyBudgetMinutes) }];
                draft.suggestionSource = 'rules';
                wizard();
                break;
            case 'model': {
                captureProfile();
                if (modelLoading)
                    break;
                let provider;
                try {
                    const cfg = await fetch('/api/ai/config');
                    if (cfg.ok)
                        provider = (await cfg.json()).provider;
                }
                catch { }
                if (provider === 'remote' && !confirm('将学习目标、学习内容和时间预算发送至你配置的 API 服务。是否继续？'))
                    break;
                modelLoading = true;
                const requestDraft = draft;
                b.disabled = true;
                b.textContent = '生成中…';
                const status = $('#v2ModelStatus');
                try {
                    const res = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ goal: draft.goal, detail: draft.detail, minutes: draft.dailyBudgetMinutes, focusMinutes: draft.focusMinutes, provider: provider || 'local', model: localStorage.getItem("sp-studio-model") || "qwen3:0.6b" }) });
                    const data = await res.json();
                    if (!res.ok)
                        throw Error(data.error || '模型不可用');
                    if (requestDraft === draft && dialog.open && dialog.querySelector('[data-form=profile]')) {
                        suggestions = C.validSuggestions(data);
                        draft.suggestionSource = data.provider === 'remote' ? 'remote' : 'local';
                        modelLoading = false;
                        wizard();
                    }
                }
                catch (err) {
                    if (status?.isConnected)
                        status.textContent = '模型未就绪，可使用规则建议。';
                }
                finally {
                    modelLoading = false;
                    const current = dialog.querySelector('[data-v2=model]');
                    if (current) {
                        current.disabled = false;
                        current.textContent = 'AI 模型建议';
                    }
                }
                break;
            }
        } });
        dialog.addEventListener('submit', e => { e.preventDefault(); const f = e.target, fd = new FormData(f), r = rows[Number(f.dataset.row)]; try {
            switch (f.dataset.form) {
                case 'task':
                    a.saveTask({ id: f.dataset.id, title: String(fd.get('title')).trim(), subject: String(fd.get('subject')).trim(), need: Number(fd.get('need')), date: String(fd.get('date')), cycleDays: Number(fd.get('cycle')), session: String(fd.get('session')) }, r);
                    close();
                    rerender();
                    notify(f.dataset.id ? '任务已调整' : '已添加任务');
                    break;
                case 'budget':
                    a.setProfile({ ...a.profile(), dailyBudgetMinutes: Number(fd.get('budget')) });
                    close();
                    rerender();
                    notify('预算已更新');
                    break;
                case 'log':
                    a.addLog({ title: String(fd.get('title')).trim(), group: String(fd.get('group')).trim(), date: String(fd.get('date')), minutes: Number(fd.get('minutes')) }, r, fd.has('done'));
                    close();
                    rerender();
                    notify('已记录实际用时');
                    break;
                case 'profile':
                    captureProfile();
                    a.applyProfile(draft, suggestions.filter((s, i) => fd.has('s' + i)));
                    profileApplied = true;
                    close();
                    rerender();
                    notify('学习画像已保存');
                    break;
            }
        }
        catch (err) {
            const target = f.querySelector('.v2-form-error') || $('#v2ModelStatus');
            if (target)
                target.textContent = err.message;
            else
                notify(err.message);
        } });
        return { render, profileStart, notify };
    }
    root.StudyModern = { create };
})(globalThis);
