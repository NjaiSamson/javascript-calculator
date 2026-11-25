// Connects the page to the scientific calculator
const calculatorElement = document.getElementById('calculator')
const screenElement = document.getElementById('screen')
const expressionElement = document.getElementById('screen-expression')
const answerElement = document.getElementById('screen-answer')
const menuElement = document.getElementById('screen-menu')
const indicatorElements = document.querySelectorAll('[data-indicator]')

const STORAGE_KEY = 'js-calculator-state'
const PRESS_FLASH_MS = 120
const calculator = ScientificCalculator.createCalculator()

// Like a real calculator, settings and memory are kept between visits
try {
    const savedState = localStorage.getItem(STORAGE_KEY)
    if (savedState) calculator.importState(JSON.parse(savedState))
} catch { /* storage blocked or corrupt: start fresh */ }

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(calculator.exportState()))
    } catch { /* storage blocked: nothing to do */ }
}

function showMenu(menu) {
    menuElement.innerHTML = ''
    const title = document.createElement('div')
    title.className = 'menu-title'
    title.textContent = menu.title
    menuElement.append(title)

    // "1:Angle Unit  Deg" puts the label on the left and the current value on the right
    menu.lines.forEach((line) => {
        const row = document.createElement('div')
        row.className = 'menu-row'
        line.split(/\s{2,}/).forEach((text) => {
            const column = document.createElement('span')
            column.textContent = text
            row.append(column)
        })
        menuElement.append(row)
    })
}

function render() {
    const display = calculator.getDisplay()

    screenElement.classList.toggle('off', !display.poweredOn)
    calculatorElement.classList.toggle('shift-on', display.indicators.shift)
    calculatorElement.classList.toggle('alpha-on', display.indicators.alpha)

    indicatorElements.forEach((element) => {
        const name = element.dataset.indicator
        const value = display.indicators[name]
        if (name === 'angleUnit') element.textContent = value
        element.classList.toggle('is-on', display.poweredOn && Boolean(value))
    })

    const menuShown = display.screen === 'menu'
    menuElement.hidden = !menuShown
    expressionElement.hidden = menuShown
    answerElement.hidden = menuShown

    if (menuShown) {
        showMenu(display.menu)
    } else {
        expressionElement.innerHTML = display.expressionHtml      // safe: built from the engine's own fixed text
        answerElement.innerHTML = display.answerHtml
        answerElement.classList.toggle('two-lines', display.answerText.includes('\n'))
        keepCursorInView()
    }
    saveState()
}

// Long expressions scroll sideways so the cursor stays visible
function keepCursorInView() {
    const cursor = expressionElement.querySelector('.cursor')
    if (!cursor) {
        expressionElement.scrollLeft = 0
        return
    }
    const margin = 8
    const cursorLeft = cursor.offsetLeft - expressionElement.offsetLeft
    const visibleLeft = expressionElement.scrollLeft
    const visibleRight = visibleLeft + expressionElement.clientWidth
    if (cursorLeft < visibleLeft + margin) expressionElement.scrollLeft = Math.max(0, cursorLeft - 3 * margin)
    else if (cursorLeft > visibleRight - margin) expressionElement.scrollLeft = cursorLeft - expressionElement.clientWidth + 3 * margin
}

function pressKeys(keys) {
    calculator.pressKeys(keys)
    render()
}

calculatorElement.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-key]')
    if (button) pressKeys([button.dataset.key])
})

// Shows the matching key being pressed
function flashKey(key) {
    const button = calculatorElement.querySelector(`[data-key="${CSS.escape(key)}"]`)
    if (!button) return
    button.classList.add('is-pressed')
    setTimeout(() => button.classList.remove('is-pressed'), PRESS_FLASH_MS)
}

document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return   // leave browser shortcuts alone
    const keys = ScientificCalculator.calculatorKeysFor(event.key)
    if (!keys) return

    event.preventDefault()   // so Enter doesn't also click the focused key
    pressKeys(keys)
    keys.forEach(flashKey)
})

render()
