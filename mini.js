"use strict";
const $ = id => document.getElementById(id);
window.miniAPI.onState(s => { if (!s)
    return; document.body.dataset.phase = s.phase || ''; $('name').textContent = s.title; $('time').textContent = s.time; $('mode').textContent = s.label || '专注钟'; $('toggle').textContent = s.running ? '暂停' : s.expired ? '已结束' : '继续'; $('toggle').disabled = !!s.expired; $('skip').hidden = !(s.mode === 'pomodoro' && s.phase !== 'work'); $('round').textContent = s.rounds ? `第 ${s.round} / ${s.rounds} 轮 · 已完成 ${s.completed} 轮` : ''; $('arc').setAttribute('stroke-dasharray', `${365 * Math.max(0, Math.min(1, s.progress || 0))} 365`); const n = s.rounds || 0, done = n ? (s.phase === 'work' ? s.completed % n : (s.completed - 1) % n + 1) : 0; $('dots').replaceChildren(...Array.from({ length: n }, (_, i) => { const e = document.createElement('i'); e.className = i < done ? 'done' : i === done && s.phase === 'work' ? 'current' : ''; return e; })); });
for (const a of ['toggle', 'skip', 'finish', 'restore', 'close'])
    $(a).onclick = () => window.miniAPI.action(a);
