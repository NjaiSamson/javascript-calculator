// Connects the page to the scientific calculator
const calcEl = document.getElementById('calc')
const lcd = document.getElementById('lcd')
const inputEl = document.getElementById('lcd-input')
const outputEl = document.getElementById('lcd-output')
const menuEl = document.getElementById('lcd-menu')
const indicators = document.querySelectorAll('[data-ind]')

const STORAGE_KEY = 'js-calculator-state'
const calc = ScientificCalculator.createCalculator()

// Like a real calculator, settings and memory are kept between visits
try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) calc.importState(JSON.parse(saved))
} catch { /* storage blocked or corrupt: start fresh */ }

function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(calc.exportState())) } catch { /* ignore */ }
}

function render() {
    const d = calc.getDisplay()

    lcd.classList.toggle('off', !d.power)
    calcEl.classList.toggle('shift-on', d.indicators.shift)
    calcEl.classList.toggle('alpha-on', d.indicators.alpha)

    indicators.forEach((el) => {
        const name = el.dataset.ind
        const value = d.indicators[name]
        if (name === 'angle') el.textContent = value
        el.classList.toggle('on', d.power && Boolean(value))
    })

    const showMenu = d.screen === 'menu'
    menuEl.hidden = !showMenu
    inputEl.hidden = showMenu
    outputEl.hidden = showMenu

    if (showMenu) {
        menuEl.innerHTML = ''
        const title = document.createElement('div')
        title.className = 'menu-title'
        title.textContent = d.menu.title
        menuEl.append(title)
        d.menu.lines.forEach((line) => {
            const row = document.createElement('div')
            row.className = 'menu-row'
            line.split(/\s{2,}/).forEach((part) => {
                const cell = document.createElement('span')
                cell.textContent = part
                row.append(cell)
            })
            menuEl.append(row)
        })
    } else {
        inputEl.innerHTML = d.inputHtml      // safe: built from the engine's own fixed text
        outputEl.innerHTML = d.outputHtml
        outputEl.classList.toggle('two-lines', d.outputText.includes('\n'))
        keepCursorInView()
    }
    save()
}

// Long expressions scroll sideways so the cursor stays visible
function keepCursorInView() {
    const cursor = inputEl.querySelector('.cursor')
    if (!cursor) {
        inputEl.scrollLeft = 0
        return
    }
    const left = cursor.offsetLeft - inputEl.offsetLeft
    if (left < inputEl.scrollLeft + 8) inputEl.scrollLeft = Math.max(0, left - 24)
    else if (left > inputEl.scrollLeft + inputEl.clientWidth - 8) inputEl.scrollLeft = left - inputEl.clientWidth + 24
}

function press(keys) {
    calc.pressKeys(keys)
    render()
}

calcEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-key]')
    if (button) press([button.dataset.key])
})

// Shows the matching key being pressed
function flashKey(key) {
    const button = calcEl.querySelector(`[data-key="${CSS.escape(key)}"]`)
    if (!button) return
    button.classList.add('is-pressed')
    setTimeout(() => button.classList.remove('is-pressed'), 120)
}

document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return   // leave browser shortcuts alone
    const keys = ScientificCalculator.keyToKeys(event.key)
    if (!keys) return

    event.preventDefault()   // so Enter doesn't also click the focused key
    press(keys)
    keys.forEach(flashKey)
})

render()
