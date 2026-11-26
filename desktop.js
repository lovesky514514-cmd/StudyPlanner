'use strict';
const { app, BrowserWindow, ipcMain, session, safeStorage, dialog, screen } = require('electron');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
app.setName('Study Planner');
app.setAppUserModelId('StudyPlanner.Desktop');
const origin = 'http://127.0.0.1:4174', token = crypto.randomBytes(32).toString('hex');
let main = null, mini = null, server = null, focusState = null;
const trusted = (e, w) => w && !w.isDestroyed() && e.sender === w.webContents && e.senderFrame?.url.startsWith(origin + '/');
const loginOptions = { path: process.execPath, args: [], name: 'StudyPlanner.Desktop' };
function startup() { return app.getLoginItemSettings(loginOptions).openAtLogin === true; }
function windowPrefs(preload) { return { preload: path.join(__dirname, preload), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }; }
function guard(w) { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== origin)
    e.preventDefault(); }); }
// 密钥仅存于系统加密存储。 / Keep API keys in OS-backed encrypted storage.
function modelStore() { const file = path.join(app.getPath('userData'), 'model-config.json'); return { loadModel() { try {
        const d = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (d.provider === 'remote') {
            if (!safeStorage.isEncryptionAvailable())
                return null;
            d.key = safeStorage.decryptString(Buffer.from(d.encryptedKey, 'base64'));
            delete d.encryptedKey;
        }
        return d;
    }
    catch {
        return null;
    } }, saveModel(d) { const copy = { ...d }; if (copy.key) {
        if (!safeStorage.isEncryptionAvailable())
            throw Error('系统密钥加密不可用');
        copy.encryptedKey = safeStorage.encryptString(copy.key).toString('base64');
        delete copy.key;
    } fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(copy), { mode: 0o600 }); fs.renameSync(tmp, file); } }; }
function showMini() { if (mini && !mini.isDestroyed()) {
    mini.show();
    return;
} const area = screen.getDisplayMatching(main.getBounds()).workArea; mini = new BrowserWindow({ width: 300, height: 280, x: area.x + area.width - 320, y: area.y + 30, frame: false, transparent: true, alwaysOnTop: true, resizable: false, skipTaskbar: true, show: false, webPreferences: windowPrefs('mini-preload.js') }); guard(mini); mini.loadURL(origin + '/mini.html'); mini.webContents.on('did-finish-load', () => { mini?.webContents.send('focus:state', focusState); }); mini.once('ready-to-show', () => mini?.show()); mini.on('closed', () => { mini = null; }); }
function register() { ipcMain.handle('startup:get', e => { if (!trusted(e, main))
    throw Error('unauthorized'); return startup(); }); ipcMain.handle('startup:set', (e, enabled) => { if (!trusted(e, main) || typeof enabled !== 'boolean')
    throw Error('unauthorized'); app.setLoginItemSettings({ ...loginOptions, openAtLogin: enabled }); const actual = startup(); if (actual !== enabled)
    throw Error('startup not changed'); return actual; }); ipcMain.handle('focus:open', e => { if (!trusted(e, main))
    throw Error('unauthorized'); showMini(); return true; }); ipcMain.on('focus:sync', (e, state) => { if (!trusted(e, main))
    return; if (state !== null && (!state || typeof state.title !== 'string' || state.title.length > 300 || typeof state.time !== 'string' || state.time.length > 20 || typeof state.running !== 'boolean'))
    return; focusState = state; if (!state) {
    mini?.close();
    return;
} if (mini && !mini.isDestroyed())
    mini.webContents.send('focus:state', state); }); ipcMain.on('focus:action', (e, action) => { if (!trusted(e, mini))
    return; if (action === 'close') {
    mini.close();
    return;
} if (action === 'restore') {
    main.show();
    main.restore();
    main.focus();
    return;
} if (['toggle', 'finish', 'skip'].includes(action))
    main.webContents.send('focus:action', action); }); }
if (!app.requestSingleInstanceLock())
    app.quit();
else {
    app.on('second-instance', () => { if (main) {
        main.restore();
        main.show();
        main.focus();
    } });
    app.whenReady().then(() => { process.env.PORT = '4174'; process.env.STUDY_DATA_DIR = path.join(app.getPath('userData'), 'data'); global.studyDesktopOptions = { token, ...modelStore() }; server = require('./server.js'); server.once('error', () => { dialog.showErrorBox('启动失败', '本地端口 4174 被占用，请关闭其他学习计划实例。'); app.quit(); }); server.once('listening', () => { session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [origin + '/*'] }, (d, cb) => { d.requestHeaders['X-Study-Session'] = token; cb({ requestHeaders: d.requestHeaders }); }); session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'notifications')); register(); main = new BrowserWindow({ width: 1500, height: 950, minWidth: 900, minHeight: 620, title: '学习计划看板 1.0', backgroundColor: '#F5F6F8', autoHideMenuBar: true, show: false, webPreferences: windowPrefs('desktop-preload.js') }); main.setMenu(null); guard(main); main.loadURL(origin + '/'); main.once('ready-to-show', () => main.show()); main.on('closed', () => { main = null; mini?.close(); app.quit(); }); }); });
    app.on('before-quit', () => server?.close());
    app.on('window-all-closed', () => app.quit());
}
