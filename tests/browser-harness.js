// Drives headless Chrome or Edge through the DevTools protocol, with no dependencies.
// Set CHROME_PATH to pick a browser.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const PAGE_URL = pathToFileURL(path.join(__dirname, '..', 'pages', 'index.html')).href
const STARTUP_TIMEOUT_MS = 15000

const BROWSER_LOCATIONS = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
].filter(Boolean)
const browserPath = BROWSER_LOCATIONS.find((location) => fs.existsSync(location))

async function launchBrowser() {
    const profileFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'calculator-browser-'))
    const browserProcess = spawn(browserPath, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileFolder}`,
        '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank',
    ])
    const debuggerUrl = await new Promise((resolve, reject) => {
        let browserOutput = ''
        const timer = setTimeout(() => reject(new Error('Browser did not start:\n' + browserOutput)), STARTUP_TIMEOUT_MS)
        browserProcess.stderr.on('data', (chunk) => {
            browserOutput += chunk
            const match = /DevTools listening on (ws:\/\/\S+)/.exec(browserOutput)
            if (match) { clearTimeout(timer); resolve(match[1]) }
        })
        browserProcess.on('error', reject)
    })

    const socket = new WebSocket(debuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })

    let lastCommandId = 0
    let sessionId
    const waitingCommands = new Map()
    const eventListeners = []
    const pageErrors = []

    socket.onmessage = (event) => {
        const message = JSON.parse(event.data)
        if (message.id && waitingCommands.has(message.id)) {
            const { resolve, reject } = waitingCommands.get(message.id)
            waitingCommands.delete(message.id)
            message.error ? reject(new Error(message.error.message)) : resolve(message.result)
        } else {
            eventListeners.slice().forEach((listener) => listener(message))
        }
    }

    function sendCommand(method, params = {}) {
        const id = ++lastCommandId
        socket.send(JSON.stringify({ id, method, params, sessionId }))
        return new Promise((resolve, reject) => waitingCommands.set(id, { resolve, reject }))
    }

    function waitForEvent(method) {
        return new Promise((resolve) => {
            const listener = (message) => {
                if (message.method !== method) return
                eventListeners.splice(eventListeners.indexOf(listener), 1)
                resolve(message.params)
            }
            eventListeners.push(listener)
        })
    }

    const { targetId } = await sendCommand('Target.createTarget', { url: 'about:blank' })
    ;({ sessionId } = await sendCommand('Target.attachToTarget', { targetId, flatten: true }))

    // Collect anything that goes wrong on the page
    eventListeners.push((message) => {
        const { method, params } = message
        if (method === 'Runtime.exceptionThrown') pageErrors.push(params.exceptionDetails.exception?.description || 'exception')
        if (method === 'Runtime.consoleAPICalled' && params.type === 'error') pageErrors.push('console.error')
        if (method === 'Log.entryAdded' && params.entry.level === 'error') pageErrors.push(`${params.entry.text} ${params.entry.url || ''}`)
    })
    await Promise.all([sendCommand('Page.enable'), sendCommand('Runtime.enable'), sendCommand('Log.enable')])

    /** Runs JavaScript in the page and returns its result. */
    async function evaluate(expression) {
        const { result, exceptionDetails } = await sendCommand('Runtime.evaluate', {
            expression, returnByValue: true, awaitPromise: true,
        })
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text)
        return result.value
    }

    /** Opens the calculator at this screen size, with saved state cleared unless asked not to. */
    async function openPage(width = 400, height = 860, { mobile = false, clearStorage = true } = {}) {
        await sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
        const loaded = waitForEvent('Page.loadEventFired')
        await sendCommand('Page.navigate', { url: PAGE_URL })
        await loaded
        if (clearStorage) {
            await evaluate('localStorage.clear()')
            const reloaded = waitForEvent('Page.loadEventFired')
            await sendCommand('Page.reload')
            await reloaded
        }
    }

    /** Clicks keys by their data-key. Arrow-pad wedges cover the whole pad, so they're clicked on their arrow. */
    async function clickKeys(...keys) {
        for (const key of keys) {
            const point = await evaluate(`(() => {
                const button = document.querySelector('[data-key="${key}"]')
                if (!button) return null
                const target = button.classList.contains('arrow') ? button.querySelector('i') : button
                const box = target.getBoundingClientRect()
                return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
            })()`)
            if (!point) throw new Error(`No key ${key}`)
            for (const type of ['mousePressed', 'mouseReleased']) {
                await sendCommand('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
            }
        }
    }

    /** Presses real keyboard keys. modifiers: 2 = Ctrl */
    async function typeKeys(keys, modifiers = 0) {
        for (const key of keys) {
            const text = key.length === 1 && !modifiers ? key : undefined
            await sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key, text, modifiers })
            await sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers })
        }
    }

    /** What the calculator screen shows right now. */
    const readScreen = () => evaluate(`(() => {
        const menu = document.getElementById('screen-menu')
        return {
            expression: document.getElementById('screen-expression').textContent,
            answer: document.getElementById('screen-answer').textContent,
            menu: menu.hidden ? null : menu.textContent,
        }
    })()`)

    async function saveScreenshot(file) {
        const { data } = await sendCommand('Page.captureScreenshot', { format: 'png' })
        fs.writeFileSync(file, Buffer.from(data, 'base64'))
    }

    function close() {
        try { socket.close() } catch { /* already closed */ }
        browserProcess.kill()
        try { fs.rmSync(profileFolder, { recursive: true, force: true, maxRetries: 3 }) } catch { /* left for the OS to clean */ }
    }

    return { sendCommand, evaluate, openPage, clickKeys, typeKeys, readScreen, saveScreenshot, close, pageErrors }
}

module.exports = { launchBrowser, browserPath, PAGE_URL }
