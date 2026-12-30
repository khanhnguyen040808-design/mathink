// MathInk Desktop Shell (Electron) — Live-first web + full native auto-updater (electron-updater)
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const REMOTE_URL = 'https://mathink.pages.dev/';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.zip': 'application/zip',
  '.json': 'application/json'
};

// Fixed local port keeps IndexedDB / localStorage persistent when falling back offline
function startLocalServer(port = 41789) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(DIST_DIR, reqPath === '/' ? 'index.html' : reqPath);
      if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', () => {
      server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
    });
    server.listen(port, '127.0.0.1', () => resolve({ server, port }));
  });
}

let mainServer = null;
let mainWindow = null;

function isInstalledApp() {
  return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app-update-status', payload);
  }
}

function setupAutoUpdater() {
  if (!isInstalledApp()) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({ status: 'downloading', version: info?.version || '' });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({ status: 'downloaded', version: info?.version || '' });
  });
  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({ status: 'up-to-date', version: app.getVersion() });
  });
  autoUpdater.on('error', () => {
    sendUpdateStatus({ status: 'error' });
  });

  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(() => {});
  }, 6000);
}

ipcMain.handle('reload-fresh', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  await mainWindow.webContents.session.clearCache();
  await mainWindow.loadURL(`${REMOTE_URL}?v=${Date.now()}`);
  return true;
});

ipcMain.handle('check-app-update', async () => {
  if (!isInstalledApp()) return { supported: false, version: app.getVersion() };
  try {
    const res = await autoUpdater.checkForUpdates();
    return { supported: true, version: app.getVersion(), latest: res?.updateInfo?.version || app.getVersion() };
  } catch {
    return { supported: true, error: true, version: app.getVersion() };
  }
});

ipcMain.handle('install-app-update', () => {
  if (isInstalledApp()) {
    autoUpdater.quitAndInstall(false, true);
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const started = await startLocalServer(41789);
  mainServer = started.server;

  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'MathInk — Bảng viết tay Toán & Vật Lý',
    autoHideMenuBar: true,
    backgroundColor: '#e8ecf1',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow = win;
  win.maximize();

  // Live-first: load production web for instant updates; auto-fallback to bundled offline copy if offline/slow
  const localUrl = `http://127.0.0.1:${started.port}/`;
  let settled = false;
  const fallbackToOffline = () => {
    if (settled) return;
    settled = true;
    win.loadURL(localUrl);
  };
  const timer = setTimeout(fallbackToOffline, 10000);
  win.webContents.once('dom-ready', () => {
    if (win.webContents.getURL().startsWith(REMOTE_URL)) {
      settled = true;
      clearTimeout(timer);
    }
  });
  win.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) {
      clearTimeout(timer);
      fallbackToOffline();
    }
  });
  win.loadURL(REMOTE_URL);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (
      /^https?:\/\//i.test(url) &&
      !url.startsWith(localUrl) &&
      !url.startsWith(REMOTE_URL)
    ) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  mainServer?.close();
  app.quit();
});
