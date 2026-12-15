// Ladder Quest desktop app: a window that runs the same Vite build that
// GitHub Pages serves. The game is served from a fixed app://ladder-quest
// origin so saved progress (localStorage) survives restarts and updates.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const ORIGIN = 'app://ladder-quest'
const WEB_ROOT = path.join(__dirname, 'web')

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

function serveWebBuild() {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url)
    const file = path.normalize(path.join(WEB_ROOT, decodeURIComponent(pathname)))
    // Never serve anything outside the bundled web build.
    const inside = file === WEB_ROOT || file.startsWith(WEB_ROOT + path.sep)
    const target = inside && path.extname(file) ? file : path.join(WEB_ROOT, 'index.html')
    return net.fetch(pathToFileURL(target).toString())
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Ladder Quest',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  })

  // Links to other sites open in the normal browser, not in the game window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(ORIGIN)) {
      event.preventDefault()
      if (url.startsWith('http')) shell.openExternal(url)
    }
  })

  win.loadURL(`${ORIGIN}/index.html`)
}

// Wayland-friendly defaults (CachyOS ships KDE Plasma on Wayland).
app.commandLine.appendSwitch('ozone-platform-hint', 'auto')
app.setName('Ladder Quest')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    serveWebBuild()
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
