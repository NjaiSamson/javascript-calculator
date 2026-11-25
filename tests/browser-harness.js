// Drives headless Chrome or Edge through the DevTools protocol, with no dependencies.
// Set CHROME_PATH to pick a browser.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const PAGE_URL = pathToFileURL(path.join(__dirname, '..', 'pages', 'index.html')).href

const BROWSERS = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
].filter(Boolean)
const browserPath = BROWSERS.find((p) => fs.existsSync(p))

async function launch() {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calc-browser-'))
    const chrome = spawn(browserPath, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`,
        '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank',
    ])
    const wsUrl = await new Promise((resolve, reject) => {
        let output = ''
        const timer = setTimeout(() => reject(new Error('Browser did not start:\n' + output)), 15000)
        chrome.stderr.on('data', (chunk) => {
            output += chunk
            const match = /DevTools listening on (ws:\/\/\S+)/.exec(output)
            if (match) { clearTimeout(timer); resolve(match[1]) }
        })
        chrome.on('error', reject)
    })

    const socket = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })

    let nextId = 0
    let sessionId
    const pending = new Map()
    const listeners = []
    const errors = []

    socket.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id)
            pending.delete(msg.id)
            msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
        } else {
            listeners.slice().forEach((listener) => listener(msg))
        }
    }

    function send(method, params = {}) {
        const id = ++nextId
        socket.send(JSON.stringify({ id, method, params, sessionId }))
        return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
    }

    function waitFor(method) {
        return new Promise((resolve) => {
            const listener = (msg) => {
                if (msg.method !== method) return
                listeners.splice(listeners.indexOf(listener), 1)
                resolve(msg.params)
            }
            listeners.push(listener)
        })
    }

    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    ;({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }))

    // Collect anything that goes wrong on the page
    listeners.push((msg) => {
        if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || 'exception')
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console.error')
        if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`${msg.params.entry.text} ${msg.params.entry.url || ''}`)
    })
    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable')])

    async function evaluate(expression) {
        const { result, exceptionDetails } = await send('Runtime.evaluate', {
            expression, returnByValue: true, awaitPromise: true,
        })
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text)
        return result.value
    }

    async function open(width = 400, height = 860, { mobile = false, clearStorage = true } = {}) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
        if (clearStorage) {
            await send('Storage.clearDataForOrigin', { origin: 'file://', storageTypes: 'local_storage' }).catch(() => {})
        }
        const loaded = waitFor('Page.loadEventFired')
        await send('Page.navigate', { url: PAGE_URL })
        await loaded
        if (clearStorage) {
            await evaluate('localStorage.clear()')
            const reloaded = waitFor('Page.loadEventFired')
            await send('Page.reload')
            await reloaded
        }
    }

    // Clicks the middle of a key. Arrow-pad wedges cover the whole pad, so they're clicked on their arrow.
    async function click(...keys) {
        for (const key of keys) {
            const point = await evaluate(`(() => {
                const el = document.querySelector('[data-key="${key}"]')
                if (!el) return null
                const r = (el.classList.contains('pad') ? el.querySelector('i') : el).getBoundingClientRect()
                return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
            })()`)
            if (!point) throw new Error(`No key ${key}`)
            for (const type of ['mousePressed', 'mouseReleased']) {
                await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
            }
        }
    }

    // Real key presses. modifiers: 2 = Ctrl
    async function type(keys, modifiers = 0) {
        for (const key of keys) {
            const text = key.length === 1 && !modifiers ? key : undefined
            await send('Input.dispatchKeyEvent', { type: 'keyDown', key, text, modifiers })
            await send('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers })
        }
    }

    const screen = () => evaluate(`({
        input: document.getElementById('lcd-input').textContent,
        output: document.getElementById('lcd-output').textContent,
        menu: document.getElementById('lcd-menu').hidden ? null : document.getElementById('lcd-menu').textContent,
    })`)

    async function screenshot(file) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' })
        fs.writeFileSync(file, Buffer.from(data, 'base64'))
    }

    function close() {
        try { socket.close() } catch {}
        chrome.kill()
        try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3 }) } catch {}
    }

    return { send, evaluate, open, click, type, screen, screenshot, close, errors }
}

module.exports = { launch, browserPath, PAGE_URL }
