const { app, BrowserWindow, Menu, session } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const local = path.join(__dirname, 'index.html')
const url = pathToFileURL(local).href
const allow = (contents, permission) =>
  contents?.getURL() === url && ['fullscreen', 'pointerLock'].includes(permission)

function open() {
  const win = new BrowserWindow({
    title: 'Project Breakout',
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#080908',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      devTools: !app.isPackaged,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e, to) => {
    if (to !== url) e.preventDefault()
  })
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.isAutoRepeat) {
      e.preventDefault()
      win.setFullScreen(!win.isFullScreen())
    }
  })
  win.once('ready-to-show', () => {
    win.maximize()
    win.show()
  })
  win.loadFile(local)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus())
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionCheckHandler(allow)
    session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(allow(wc, p)))
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_, cb) =>
      cb({ cancel: true }),
    )
    open()
  })
}
app.on('window-all-closed', () => app.quit())
