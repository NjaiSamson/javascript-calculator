// End-to-end tests: opens pages/index.html in headless Chrome or Edge and uses it like a person would.
// Skips if no browser is found. Set CHROME_PATH to use a specific one.
const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { launch, browserPath } = require('./browser-harness.js')
const { KEYMAP } = require('../scripts/scientific-calculator.js')

describe('calculator in a real browser', { skip: !browserPath && 'no Chrome or Edge found' }, () => {
    let b
    before(async () => { b = await launch() })
    after(() => b && b.close())

    test('loads with styles and scripts, and no errors', async () => {
        await b.open()
        assert.equal(await b.evaluate(`typeof ScientificCalculator`), 'object')
        assert.equal(await b.evaluate(`getComputedStyle(document.querySelector('.fn-keys')).display`), 'grid', 'stylesheet did not load')
        assert.deepEqual(await b.screen(), { input: '', output: '', menu: null })
        assert.deepEqual(b.errors, [])
    })

    test('every key on the page is a calculator key, and every calculator key is on the page', async () => {
        await b.open()
        const pageKeys = await b.evaluate(`[...document.querySelectorAll('[data-key]')].map((el) => el.dataset.key)`)
        assert.equal(new Set(pageKeys).size, pageKeys.length, 'a key appears twice')
        assert.deepEqual([...pageKeys].sort(), Object.keys(KEYMAP).sort())
        assert.equal(pageKeys.length, 50)
    })

    test('real mouse clicks', async () => {
        await b.open()
        await b.click('1', 'add', '2', 'mul', '3', 'equals')
        assert.deepEqual(await b.screen(), { input: '1+2×3', output: '7', menu: null })
    })

    test('fractions are drawn stacked', async () => {
        await b.open()
        await b.click('1', 'frac', '3', 'add', '1', 'frac', '4', 'equals')
        const shape = await b.evaluate(`(() => {
            const fracs = [...document.querySelectorAll('.lcd .frac')]
            return fracs.map((f) => {
                const [n, d] = f.children
                return n.getBoundingClientRect().bottom <= d.getBoundingClientRect().top + 1
            })
        })()`)
        assert.deepEqual(shape, [true, true, true], 'numerators should sit above denominators')
        assert.equal((await b.screen()).output, '712')
    })

    test('S⇔D switches to a decimal', async () => {
        await b.open()
        await b.click('1', 'div', '3', 'equals', 'sd')
        assert.equal((await b.screen()).output, '0.333333333333')
    })

    test('SHIFT and ALPHA light up their labels and the indicator', async () => {
        await b.open()
        await b.click('shift')
        const on = await b.evaluate(`({
            indicator: document.querySelector('[data-ind="shift"]').classList.contains('on'),
            glowing: document.getElementById('calc').classList.contains('shift-on'),
        })`)
        assert.deepEqual(on, { indicator: true, glowing: true })
        await b.click('sin', '1', 'equals')
        assert.equal((await b.screen()).output, '90')
        await b.click('alpha')
        assert.equal(await b.evaluate(`document.querySelector('[data-ind="alpha"]').classList.contains('on')`), true)
    })

    test('errors show a message and AC clears it', async () => {
        await b.open()
        await b.click('5', 'div', '0', 'equals')
        assert.match((await b.screen()).menu, /^Math ERROR/)
        await b.click('ac')
        assert.deepEqual(await b.screen(), { input: '', output: '', menu: null })
    })

    test('SETUP menu changes the angle unit', async () => {
        await b.open()
        await b.click('shift', 'menu')
        assert.match((await b.screen()).menu, /^SETUP1:Angle UnitDeg/)
        await b.click('1', '2')
        assert.equal(await b.evaluate(`document.querySelector('[data-ind="angle"]').textContent`), 'R')
    })

    test('OFF blanks the screen and ON brings it back', async () => {
        await b.open()
        await b.click('shift', 'ac')
        assert.equal(await b.evaluate(`document.getElementById('lcd').classList.contains('off')`), true)
        await b.click('7')
        await b.click('on')
        assert.equal(await b.evaluate(`document.getElementById('lcd').classList.contains('off')`), false)
        assert.equal((await b.screen()).input, '')
    })

    test('keyboard input', async () => {
        await b.open()
        await b.type([...'12*-3', 'Enter'])
        assert.deepEqual(await b.screen(), { input: '12×−3', output: '−36', menu: null })
        await b.type(['Escape', ...'2^10', 'Enter'])
        assert.equal((await b.screen()).output, '1,024')
        await b.type(['Escape', ...'24s30', 'Enter'])
        assert.equal((await b.screen()).output, '12')
        await b.type(['Escape', ...'5!', 'Enter'])
        assert.equal((await b.screen()).output, '120')
        await b.type(['Escape', ...'123', 'ArrowLeft', 'ArrowLeft', 'Backspace', 'Enter'])
        assert.equal((await b.screen()).output, '23')
    })

    test('Enter on a focused key calculates instead of pressing that key again', async () => {
        await b.open()
        await b.click('7')
        await b.type(['+', '1', 'Enter'])
        assert.deepEqual(await b.screen(), { input: '7+1', output: '8', menu: null })
    })

    test('Ctrl shortcuts are left to the browser', async () => {
        await b.open()
        await b.type(['5'])
        await b.type(['-', '1', 's'], 2)
        assert.equal((await b.screen()).input, '5')
    })

    test('keyboard presses light up the matching key', async () => {
        await b.open()
        await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '8', text: '8' })
        assert.equal(await b.evaluate(`document.querySelector('[data-key="8"]').classList.contains('is-pressed')`), true)
        await b.evaluate(`new Promise((r) => setTimeout(r, 200))`)
        assert.equal(await b.evaluate(`document.querySelector('[data-key="8"]').classList.contains('is-pressed')`), false)
    })

    test('memory and settings survive a reload', async () => {
        await b.open()
        await b.click('9', 'equals', 'sto', 'neg', 'shift', 'menu', '1', '2')
        await b.open(400, 860, { clearStorage: false })
        assert.equal(await b.evaluate(`document.querySelector('[data-ind="angle"]').textContent`), 'R')
        await b.click('alpha', 'neg', 'equals')
        assert.equal((await b.screen()).output, '9')
    })

    test('works when storage is blocked', async () => {
        await b.open()
        await b.evaluate(`Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } }); true`)
        await b.click('2', 'add', '2', 'equals')
        assert.equal((await b.screen()).output, '4')
    })

    test('long expressions scroll to keep the cursor in view', async () => {
        await b.open(320, 568, { mobile: true })
        await b.type([...'123456789+123456789+123456789+123456789+123456789'])
        const view = await b.evaluate(`(() => {
            const el = document.getElementById('lcd-input')
            const box = el.getBoundingClientRect()
            const c = el.querySelector('.cursor').getBoundingClientRect()
            return { overflowing: el.scrollWidth > el.clientWidth, cursorVisible: c.left >= box.left && c.right <= box.right + 1 }
        })()`)
        assert.deepEqual(view, { overflowing: true, cursorVisible: true })
        await b.type(['ArrowRight'])                       // wraps to the start
        assert.equal(await b.evaluate(`document.getElementById('lcd-input').scrollLeft`), 0)
    })

    // Every key is at least 24×24 px (the WCAG 2.2 minimum target size); number keys at least 32 px
    for (const [name, width, height] of [
        ['small phone', 320, 568],
        ['phone', 390, 844],
        ['large phone', 430, 932],
        ['tablet', 820, 1180],
        ['desktop', 1440, 900],
        ['phone sideways', 844, 390],
        ['small phone sideways', 640, 360],
        ['smallest sideways', 568, 320],
    ]) {
        test(`layout fits on a ${name} (${width}×${height})`, async () => {
            await b.open(width, height, { mobile: width < 1000 })
            const layout = await b.evaluate(`(() => {
                const doc = document.documentElement
                const keys = [...document.querySelectorAll('[data-key]')].map((k) => k.getBoundingClientRect())
                const calc = document.getElementById('calc').getBoundingClientRect()
                return {
                    horizontalScroll: doc.scrollWidth > innerWidth,
                    verticalScroll: doc.scrollHeight > innerHeight,
                    keysOnScreen: keys.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight),
                    keysInsideCase: keys.every((r) => r.left >= calc.left && r.right <= calc.right && r.top >= calc.top && r.bottom <= calc.bottom),
                    smallestNumberKey: Math.round(Math.min(...[...document.querySelectorAll('.key.num, .key.yellow')].map((k) => Math.min(k.getBoundingClientRect().width, k.getBoundingClientRect().height)))),
                    smallestKey: Math.round(Math.min(...keys.map((r) => Math.min(r.width, r.height)))),
                    smallestIs: [...document.querySelectorAll('[data-key]')].map((k) => [k.dataset.key, Math.min(k.getBoundingClientRect().width, k.getBoundingClientRect().height)]).sort((x, y) => x[1] - y[1])[0][0],
                }
            })()`)
            const info = JSON.stringify(layout)
            assert.equal(layout.horizontalScroll, false, `page scrolls sideways: ${info}`)
            assert.equal(layout.verticalScroll, false, `page scrolls up and down: ${info}`)
            assert.equal(layout.keysOnScreen, true, `some keys are off screen: ${info}`)
            assert.equal(layout.keysInsideCase, true, `some keys stick out of the case: ${info}`)
            assert.ok(layout.smallestKey >= 24, `keys too small to tap: ${info}`)
            assert.ok(layout.smallestNumberKey >= 32, `number keys too small: ${info}`)
        })
    }

    test('arrow pad wedges never overlap', async () => {
        await b.open(390, 844, { mobile: true })
        const hits = await b.evaluate(`(() => {
            const pad = document.querySelector('.dpad').getBoundingClientRect()
            const at = (fx, fy) => {
                const el = document.elementFromPoint(pad.left + pad.width * fx, pad.top + pad.height * fy)
                return el && el.closest('.pad') ? el.closest('.pad').dataset.key : 'none'
            }
            return {
                up: at(0.5, 0.15), down: at(0.5, 0.85), left: at(0.15, 0.5), right: at(0.85, 0.5),
                centre: at(0.5, 0.5),
                grooves: [at(0.3, 0.3), at(0.7, 0.3), at(0.3, 0.7), at(0.7, 0.7)],
            }
        })()`)
        assert.deepEqual(hits, { up: 'up', down: 'down', left: 'left', right: 'right', centre: 'none', grooves: ['none', 'none', 'none', 'none'] })
    })

    test('arrow pad moves the cursor', async () => {
        await b.open()
        await b.click('1', '2', '3', 'left', 'left', '9', 'right', 'right', '0')
        assert.equal((await b.screen()).input, '19230')
        await b.click('equals', 'ac', 'up')
        assert.equal((await b.screen()).input, '19230')
    })

    test('no key labels overlap each other', async () => {
        await b.open(390, 844, { mobile: true })
        const overlaps = await b.evaluate(`(() => {
            const spans = [...document.querySelectorAll('.lbl > span')].filter((s) => s.textContent.trim() || s.children.length)
            const boxes = spans.map((s) => s.getBoundingClientRect())
            const hits = []
            for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i], c = boxes[j]
                if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) hits.push(spans[i].textContent + ' / ' + spans[j].textContent)
            }
            return hits
        })()`)
        assert.deepEqual(overlaps, [])
    })

    test('buttons have accessible names', async () => {
        await b.open()
        const a11y = await b.evaluate(`({
            unnamed: [...document.querySelectorAll('button')].filter((el) => !(el.getAttribute('aria-label') || el.textContent.trim())).map((el) => el.dataset.key),
            notButtons: [...document.querySelectorAll('button')].filter((el) => el.type !== 'button').length,
            live: document.getElementById('lcd').getAttribute('aria-live'),
        })`)
        assert.deepEqual(a11y, { unnamed: [], notButtons: 0, live: 'polite' })
    })

    test('no errors were logged during any test', () => {
        assert.deepEqual(b.errors, [])
    })
})
