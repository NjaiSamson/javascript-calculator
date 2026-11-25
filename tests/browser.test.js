// End-to-end tests: opens pages/index.html in headless Chrome or Edge and uses it like a person would.
// Skips if no browser is found. Set CHROME_PATH to use a specific one.
const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { launchBrowser, browserPath } = require('./browser-harness.js')
const { KEY_ACTIONS } = require('../scripts/scientific-calculator.js')

const isLit = (indicator) => `document.querySelector('[data-indicator="${indicator}"]').classList.contains('is-on')`
const SCREEN_IS_OFF = `document.getElementById('screen').classList.contains('off')`
const ANGLE_INDICATOR_TEXT = `document.querySelector('[data-indicator="angleUnit"]').textContent`

describe('calculator in a real browser', { skip: !browserPath && 'no Chrome or Edge found' }, () => {
    let browser
    before(async () => { browser = await launchBrowser() })
    after(() => browser && browser.close())

    test('loads with styles and scripts, and no errors', async () => {
        await browser.openPage()
        assert.equal(await browser.evaluate(`typeof ScientificCalculator`), 'object')
        const keyGridDisplay = await browser.evaluate(`getComputedStyle(document.querySelector('.function-keys')).display`)
        assert.equal(keyGridDisplay, 'grid', 'stylesheet did not load')
        assert.deepEqual(await browser.readScreen(), { expression: '', answer: '', menu: null })
        assert.deepEqual(browser.pageErrors, [])
    })

    test('every key on the page is a calculator key, and every calculator key is on the page', async () => {
        await browser.openPage()
        const pageKeys = await browser.evaluate(`[...document.querySelectorAll('[data-key]')].map((button) => button.dataset.key)`)
        assert.equal(new Set(pageKeys).size, pageKeys.length, 'a key appears twice')
        assert.deepEqual([...pageKeys].sort(), Object.keys(KEY_ACTIONS).sort())
        assert.equal(pageKeys.length, 50)
    })

    test('real mouse clicks', async () => {
        await browser.openPage()
        await browser.clickKeys('1', 'add', '2', 'multiply', '3', 'equals')
        assert.deepEqual(await browser.readScreen(), { expression: '1+2×3', answer: '7', menu: null })
    })

    test('fractions are drawn stacked', async () => {
        await browser.openPage()
        await browser.clickKeys('1', 'fraction', '3', 'right', 'add', '1', 'fraction', '4', 'equals')
        const numeratorsAboveDenominators = await browser.evaluate(`[...document.querySelectorAll('.screen .fraction')].map((fraction) => {
            const [numerator, denominator] = fraction.children
            return numerator.getBoundingClientRect().bottom <= denominator.getBoundingClientRect().top + 1
        })`)
        assert.deepEqual(numeratorsAboveDenominators, [true, true, true])
        assert.equal((await browser.readScreen()).answer, '712')
    })

    test('⊟ after an answer gives empty boxes to fill in, not Ans', async () => {
        await browser.openPage()
        await browser.clickKeys('2', 'add', '2', 'equals', 'fraction')
        const emptyFraction = await browser.evaluate(`({
            text: document.getElementById('screen-expression').textContent,
            emptyBoxes: document.querySelectorAll('#screen-expression .placeholder').length,
            cursorInTop: Boolean(document.querySelector('#screen-expression .fraction-numerator .cursor')),
        })`)
        assert.deepEqual(emptyFraction, { text: '', emptyBoxes: 2, cursorInTop: true })
        await browser.clickKeys('3', 'down', '4', 'equals')
        assert.equal((await browser.readScreen()).answer, '34')
        await browser.clickKeys('shift', 'fraction', '1', 'right', '1', 'right', '2', 'equals')
        assert.equal((await browser.readScreen()).answer, '32')
    })

    test('the 4th root of 12, starting with ■√ after an answer', async () => {
        await browser.openPage()
        await browser.clickKeys('2', 'add', '2', 'equals', 'shift', 'power')
        const emptyRoot = await browser.evaluate(`({
            emptyBoxes: document.querySelectorAll('#screen-expression .placeholder').length,
            cursorInIndex: Boolean(document.querySelector('#screen-expression .root-index .cursor')),
        })`)
        assert.deepEqual(emptyRoot, { emptyBoxes: 2, cursorInIndex: true })
        await browser.clickKeys('4', 'right', '1', '2', 'equals')
        assert.equal((await browser.readScreen()).answer, '1.8612097182')
    })

    test('S⇔D switches to a decimal', async () => {
        await browser.openPage()
        await browser.clickKeys('1', 'divide', '3', 'equals', 'fractionDecimal')
        assert.equal((await browser.readScreen()).answer, '0.333333333333')
    })

    test('SHIFT and ALPHA light up their labels and the indicator', async () => {
        await browser.openPage()
        await browser.clickKeys('shift')
        const shiftState = await browser.evaluate(`({
            indicatorLit: ${isLit('shift')},
            labelsGlowing: document.getElementById('calculator').classList.contains('shift-on'),
        })`)
        assert.deepEqual(shiftState, { indicatorLit: true, labelsGlowing: true })
        await browser.clickKeys('sine', '1', 'equals')
        assert.equal((await browser.readScreen()).answer, '90')
        await browser.clickKeys('alpha')
        assert.equal(await browser.evaluate(isLit('alpha')), true)
    })

    test('errors show a message and AC clears it', async () => {
        await browser.openPage()
        await browser.clickKeys('5', 'divide', '0', 'equals')
        assert.match((await browser.readScreen()).menu, /^Math ERROR/)
        await browser.clickKeys('allClear')
        assert.deepEqual(await browser.readScreen(), { expression: '', answer: '', menu: null })
    })

    test('SETUP menu changes the angle unit', async () => {
        await browser.openPage()
        await browser.clickKeys('shift', 'menu')
        assert.match((await browser.readScreen()).menu, /^SETUP1:Angle UnitDeg/)
        await browser.clickKeys('1', '2')
        assert.equal(await browser.evaluate(ANGLE_INDICATOR_TEXT), 'R')
    })

    test('OFF blanks the screen and ON brings it back', async () => {
        await browser.openPage()
        await browser.clickKeys('shift', 'allClear')
        assert.equal(await browser.evaluate(SCREEN_IS_OFF), true)
        await browser.clickKeys('7')
        await browser.clickKeys('on')
        assert.equal(await browser.evaluate(SCREEN_IS_OFF), false)
        assert.equal((await browser.readScreen()).expression, '')
    })

    test('keyboard input', async () => {
        await browser.openPage()
        await browser.typeKeys([...'12*-3', 'Enter'])
        assert.deepEqual(await browser.readScreen(), { expression: '12×−3', answer: '−36', menu: null })
        await browser.typeKeys(['Escape', ...'2^10', 'Enter'])
        assert.equal((await browser.readScreen()).answer, '1,024')
        await browser.typeKeys(['Escape', ...'24s30', 'Enter'])
        assert.equal((await browser.readScreen()).answer, '12')
        await browser.typeKeys(['Escape', ...'5!', 'Enter'])
        assert.equal((await browser.readScreen()).answer, '120')
        await browser.typeKeys(['Escape', ...'123', 'ArrowLeft', 'ArrowLeft', 'Backspace', 'Enter'])
        assert.equal((await browser.readScreen()).answer, '23')
    })

    test('Enter on a focused key calculates instead of pressing that key again', async () => {
        await browser.openPage()
        await browser.clickKeys('7')
        await browser.typeKeys(['+', '1', 'Enter'])
        assert.deepEqual(await browser.readScreen(), { expression: '7+1', answer: '8', menu: null })
    })

    test('Ctrl shortcuts are left to the browser', async () => {
        const CTRL = 2
        await browser.openPage()
        await browser.typeKeys(['5'])
        await browser.typeKeys(['-', '1', 's'], CTRL)
        assert.equal((await browser.readScreen()).expression, '5')
    })

    test('keyboard presses light up the matching key', async () => {
        const isPressed = `document.querySelector('[data-key="8"]').classList.contains('is-pressed')`
        await browser.openPage()
        await browser.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: '8', text: '8' })
        assert.equal(await browser.evaluate(isPressed), true)
        await browser.evaluate(`new Promise((resolve) => setTimeout(resolve, 200))`)
        assert.equal(await browser.evaluate(isPressed), false)
    })

    test('memory and settings survive a reload', async () => {
        await browser.openPage()
        await browser.clickKeys('9', 'equals', 'store', 'negative', 'shift', 'menu', '1', '2')
        await browser.openPage(400, 860, { clearStorage: false })
        assert.equal(await browser.evaluate(ANGLE_INDICATOR_TEXT), 'R')
        await browser.clickKeys('alpha', 'negative', 'equals')
        assert.equal((await browser.readScreen()).answer, '9')
    })

    test('works when storage is blocked', async () => {
        await browser.openPage()
        await browser.evaluate(`Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } }); true`)
        await browser.clickKeys('2', 'add', '2', 'equals')
        assert.equal((await browser.readScreen()).answer, '4')
    })

    test('long expressions scroll to keep the cursor in view', async () => {
        await browser.openPage(320, 568, { mobile: true })
        await browser.typeKeys([...'123456789+123456789+123456789+123456789+123456789'])
        const scrolling = await browser.evaluate(`(() => {
            const expression = document.getElementById('screen-expression')
            const visibleArea = expression.getBoundingClientRect()
            const cursor = expression.querySelector('.cursor').getBoundingClientRect()
            return {
                overflowing: expression.scrollWidth > expression.clientWidth,
                cursorVisible: cursor.left >= visibleArea.left && cursor.right <= visibleArea.right + 1,
            }
        })()`)
        assert.deepEqual(scrolling, { overflowing: true, cursorVisible: true })
        await browser.typeKeys(['ArrowRight'])                       // wraps to the start
        assert.equal(await browser.evaluate(`document.getElementById('screen-expression').scrollLeft`), 0)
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
            await browser.openPage(width, height, { mobile: width < 1000 })
            const layout = await browser.evaluate(`(() => {
                const page = document.documentElement
                const buttons = [...document.querySelectorAll('[data-key]')]
                const keyBoxes = buttons.map((button) => button.getBoundingClientRect())
                const caseBox = document.getElementById('calculator').getBoundingClientRect()
                const shortestSide = (box) => Math.min(box.width, box.height)
                const numberKeyBoxes = [...document.querySelectorAll('.key.number, .key.yellow')].map((key) => key.getBoundingClientRect())
                const smallestIndex = keyBoxes.map(shortestSide).indexOf(Math.min(...keyBoxes.map(shortestSide)))
                return {
                    horizontalScroll: page.scrollWidth > innerWidth,
                    verticalScroll: page.scrollHeight > innerHeight,
                    keysOnScreen: keyBoxes.every((box) => box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight),
                    keysInsideCase: keyBoxes.every((box) => box.left >= caseBox.left && box.right <= caseBox.right && box.top >= caseBox.top && box.bottom <= caseBox.bottom),
                    smallestNumberKey: Math.round(Math.min(...numberKeyBoxes.map(shortestSide))),
                    smallestKey: Math.round(shortestSide(keyBoxes[smallestIndex])),
                    smallestKeyName: buttons[smallestIndex].dataset.key,
                }
            })()`)
            const details = JSON.stringify(layout)
            assert.equal(layout.horizontalScroll, false, `page scrolls sideways: ${details}`)
            assert.equal(layout.verticalScroll, false, `page scrolls up and down: ${details}`)
            assert.equal(layout.keysOnScreen, true, `some keys are off screen: ${details}`)
            assert.equal(layout.keysInsideCase, true, `some keys stick out of the case: ${details}`)
            assert.ok(layout.smallestKey >= 24, `keys too small to tap: ${details}`)
            assert.ok(layout.smallestNumberKey >= 32, `number keys too small: ${details}`)
        })
    }

    test('arrow pad wedges never overlap', async () => {
        await browser.openPage(390, 844, { mobile: true })
        const keyAtPoint = await browser.evaluate(`(() => {
            const pad = document.querySelector('.arrow-pad').getBoundingClientRect()
            const keyAt = (across, down) => {
                const element = document.elementFromPoint(pad.left + pad.width * across, pad.top + pad.height * down)
                const arrow = element && element.closest('.arrow')
                return arrow ? arrow.dataset.key : 'none'
            }
            return {
                up: keyAt(0.5, 0.15), down: keyAt(0.5, 0.85), left: keyAt(0.15, 0.5), right: keyAt(0.85, 0.5),
                centre: keyAt(0.5, 0.5),
                grooves: [keyAt(0.3, 0.3), keyAt(0.7, 0.3), keyAt(0.3, 0.7), keyAt(0.7, 0.7)],
            }
        })()`)
        assert.deepEqual(keyAtPoint, {
            up: 'up', down: 'down', left: 'left', right: 'right',
            centre: 'none', grooves: ['none', 'none', 'none', 'none'],
        })
    })

    test('arrow pad moves the cursor', async () => {
        await browser.openPage()
        await browser.clickKeys('1', '2', '3', 'left', 'left', '9', 'right', 'right', '0')
        assert.equal((await browser.readScreen()).expression, '19230')
        await browser.clickKeys('equals', 'allClear', 'up')
        assert.equal((await browser.readScreen()).expression, '19230')
    })

    test('no key labels overlap each other', async () => {
        await browser.openPage(390, 844, { mobile: true })
        const overlaps = await browser.evaluate(`(() => {
            const labels = [...document.querySelectorAll('.key-labels > span')].filter((label) => label.textContent.trim() || label.children.length)
            const boxes = labels.map((label) => label.getBoundingClientRect())
            const overlapping = (first, second) =>
                first.left < second.right - 1 && second.left < first.right - 1 && first.top < second.bottom - 1 && second.top < first.bottom - 1
            const found = []
            for (let i = 0; i < boxes.length; i++) {
                for (let j = i + 1; j < boxes.length; j++) {
                    if (overlapping(boxes[i], boxes[j])) found.push(labels[i].textContent + ' / ' + labels[j].textContent)
                }
            }
            return found
        })()`)
        assert.deepEqual(overlaps, [])
    })

    test('buttons have accessible names', async () => {
        await browser.openPage()
        const accessibility = await browser.evaluate(`(() => {
            const buttons = [...document.querySelectorAll('button')]
            return {
                unnamed: buttons.filter((button) => !(button.getAttribute('aria-label') || button.textContent.trim())).map((button) => button.dataset.key),
                notPlainButtons: buttons.filter((button) => button.type !== 'button').length,
                screenAnnounces: document.getElementById('screen').getAttribute('aria-live'),
            }
        })()`)
        assert.deepEqual(accessibility, { unnamed: [], notPlainButtons: 0, screenAnnounces: 'polite' })
    })

    test('no errors were logged during any test', () => {
        assert.deepEqual(browser.pageErrors, [])
    })
})
