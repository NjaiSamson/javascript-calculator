/**
 * The basic calculator: typing and editing, + − × ÷, brackets, (−), %, fractions,
 * Ans, M+ and M−, history and errors.
 *
 * scientific-calculator.js builds on it with extend(), which takes extra tokens, keys,
 * maths, commands, menus and answer views. See build() for what an extension can add.
 */
(function (root) {
    'use strict'

    const H = typeof require === 'function' ? require('./calculator-helpers.js') : root.CalculatorHelpers
    const { CalcError, round, check, toFraction, escapeHtml, numberParts, fractionParts, partsToText, partsToHtml } = H

    const MAX_TOKENS = 99
    const HISTORY_SIZE = 30
    const UNDO_SIZE = 50

    // Pressed first, these carry on from Ans: + 5 becomes Ans+5
    const CONTINUES = ['op', 'frac', 'pow', 'post']
    // After these, − means a negative sign
    const EXPECTS_VALUE = ['op', 'frac', 'neg', 'pow', 'func', 'lparen', 'comma', 'exp']

    const BASIC = {
        // [kind, ids, text]. Every key press adds one token, so DEL removes "sin(" in one go.
        tokens: [
            ['digit', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']],
            ['dot', ['.']],
            ['op', ['+', '−', '×', '÷']],
            ['frac', ['⌟']],
            ['neg', ['neg'], '-'],
            ['post', ['%']],
            ['lparen', ['(']],
            ['rparen', [')']],
            ['const', ['Ans']],
        ],
        // What each key does on its own, after SHIFT and after ALPHA.
        // 'ins:x' types token x, anything else is a command.
        keys: {
            shift: {}, alpha: {},
            up: { normal: 'up' }, down: { normal: 'down' }, left: { normal: 'left' }, right: { normal: 'right' },
            on: { normal: 'on' },
            frac: { normal: 'ins:⌟', shift: 'ins:⌟' },
            neg: { normal: 'ins:neg' },
            lparen: { normal: 'ins:(' },
            rparen: { normal: 'ins:)' },
            sd: { normal: 'sd', shift: 'mixed' },
            mplus: { normal: 'mplus', shift: 'mminus' },
            7: { normal: 'ins:7' }, 8: { normal: 'ins:8' }, 9: { normal: 'ins:9', shift: 'reset' },
            del: { normal: 'del', shift: 'ins-mode', alpha: 'undo' },
            ac: { normal: 'ac', shift: 'off' },
            4: { normal: 'ins:4' }, 5: { normal: 'ins:5' }, 6: { normal: 'ins:6' },
            mul: { normal: 'ins:×' },
            div: { normal: 'ins:÷' },
            1: { normal: 'ins:1' }, 2: { normal: 'ins:2' }, 3: { normal: 'ins:3' },
            add: { normal: 'ins:+' },
            sub: { normal: 'ins:−' },
            0: { normal: 'ins:0' },
            dot: { normal: 'ins:.' },
            ans: { normal: 'ins:Ans', shift: 'ins:%' },
            equals: { normal: 'equals', shift: 'approx' },
        },
        keyboard: {
            '.': ['dot'], ',': ['dot'], '+': ['add'], '-': ['sub'], '*': ['mul'], x: ['mul'], X: ['mul'],
            '/': ['div'], '(': ['lparen'], ')': ['rparen'], '%': ['shift', 'ans'],
            Enter: ['equals'], '=': ['equals'], Backspace: ['del'], Escape: ['ac'], Delete: ['ac'],
            ArrowLeft: ['left'], ArrowRight: ['right'], ArrowUp: ['up'], ArrowDown: ['down'], a: ['ans'],
        },
        postfix: { '%': (v) => v / 100 },
        settings: { format: { type: 'norm', n: 2 }, output: 'fraction', mixed: false, separator: true },
    }

    const HOOK_MAPS = ['keyboard', 'binary', 'powers', 'postfix', 'constants', 'functions', 'renderers', 'commands', 'modes', 'views', 'settings']

    function combine(ext) {
        const cfg = { ...ext }
        HOOK_MAPS.forEach((name) => { cfg[name] = { ...BASIC[name], ...ext[name] } })
        cfg.tokens = [...BASIC.tokens, ...(ext.tokens || [])]
        cfg.keys = {}
        for (const keys of [BASIC.keys, ext.keys || {}]) {
            for (const [key, layers] of Object.entries(keys)) cfg.keys[key] = { ...cfg.keys[key], ...layers }
        }
        cfg.variables = [...new Set([...(ext.variables || []), 'M'])]
        return cfg
    }

    // Joins digits, dots and ×10^ into numbers
    function lex(tokens, kindOf) {
        const out = []
        let i = 0
        const kindAt = (j) => (j < tokens.length ? kindOf(tokens[j]) : null)
        while (i < tokens.length) {
            const kind = kindAt(i)
            if (kind === 'digit' || kind === 'dot' || kind === 'exp') {
                const start = i
                let mant = ''
                while (kindAt(i) === 'digit' || kindAt(i) === 'dot') mant += tokens[i++]
                if (mant.split('.').length > 2) throw new CalcError('Syntax', start + mant.lastIndexOf('.'))
                let text = mant === '.' ? '0' : mant || '1'
                if (tokens[i] === 'exp') {
                    i++
                    let sign = ''
                    if (tokens[i] === 'neg' || tokens[i] === '−') { sign = '-'; i++ }
                    let digits = ''
                    while (kindAt(i) === 'digit') digits += tokens[i++]
                    if (!digits) throw new CalcError('Syntax', i)
                    text += 'e' + sign + digits
                }
                out.push({ type: 'num', v: Number(text), pos: start })
                continue
            }
            out.push({ type: kind, v: tokens[i], pos: i })
            i++
        }
        return out
    }

    function makeEvaluator(cfg, kindOf) {
        /**
         * Works out an expression. Priority, highest first: brackets and functions, postfix (x² %),
         * powers and roots, fractions, implied multiplication (2π), (−), nPr nCr, × ÷, then + −.
         * @returns {{ value: number } | { pair: number[], labels: string[], store?: object }}
         * @throws {CalcError}
         */
        return function evaluate(tokens, env = {}) {
            const ctx = { ans: 0, vars: {}, random: Math.random, format: { type: 'norm', n: 2 }, ...env }
            const lexemes = lex(tokens, kindOf)
            let i = 0

            const at = (type, v) => i < lexemes.length && lexemes[i].type === type && (v === undefined || lexemes[i].v === v)
            const posHere = () => (i < lexemes.length ? lexemes[i].pos : tokens.length)
            const syntax = (pos = posHere()) => { throw new CalcError('Syntax', pos) }

            // The grammar, lowest priority first
            function expression() {
                let v = product()
                while (at('op', '+') || at('op', '−')) {
                    const { v: op, pos } = lexemes[i++]
                    const r = product()
                    v = check(op === '+' ? v + r : v - r, pos)
                }
                return v
            }

            function product() {
                let v = arrangement()
                while (at('op', '×') || at('op', '÷')) {
                    const { v: op, pos } = lexemes[i++]
                    const r = arrangement()
                    if (op === '÷' && r === 0) throw new CalcError('Math', pos)
                    v = check(op === '×' ? v * r : v / r, pos)
                }
                return v
            }

            function arrangement() {
                let v = negative()
                while (at('op') && cfg.binary[lexemes[i].v]) {
                    const { v: op, pos } = lexemes[i++]
                    v = check(cfg.binary[op](v, negative(), pos, ctx), pos)
                }
                return v
            }

            function negative() {
                if (at('neg')) { i++; return -negative() }
                return implied()
            }

            const startsValue = () => at('num') || at('const') || at('var') || at('lparen') || at('func')

            function implied() {
                let v = fraction()
                while (startsValue()) {
                    const pos = posHere()
                    v = check(v * fraction(), pos)
                }
                return v
            }

            function fractionPart() {
                if (at('neg')) { i++; return -powers() }
                return powers()
            }

            function fraction() {
                const v = powers()
                if (!at('frac')) return v
                const pos = posHere()
                i++
                const b = fractionPart()
                if (at('frac')) {   // mixed, a⌟b⌟c
                    const pos2 = posHere()
                    i++
                    const c = fractionPart()
                    if (c === 0) throw new CalcError('Math', pos2)
                    return check(v < 0 ? v - b / c : v + b / c, pos2)
                }
                if (b === 0) throw new CalcError('Math', pos)
                return check(v / b, pos)
            }

            function powers() {
                let v = postfix(primary())
                while (at('pow')) {
                    const { v: op, pos } = lexemes[i++]
                    const inner = expression()
                    closeBracket()
                    v = postfix(check(cfg.powers[op](v, inner, pos, ctx), pos))
                }
                return v
            }

            function postfix(v) {
                while (at('post')) {
                    const { v: op, pos } = lexemes[i++]
                    v = check(cfg.postfix[op](v, pos, ctx), pos)
                }
                return v
            }

            // Closing brackets can be left off at the end
            function closeBracket() {
                if (at('rparen')) i++
                else if (i < lexemes.length) syntax()
            }

            function primary() {
                if (i >= lexemes.length) syntax()
                const l = lexemes[i]
                if (l.type === 'num') {
                    i++
                    return cfg.afterNumber ? cfg.afterNumber(l.v, parser) : l.v
                }
                if (l.type === 'const') {
                    i++
                    return l.v === 'Ans' ? ctx.ans : cfg.constants[l.v](ctx)
                }
                if (l.type === 'var') {
                    i++
                    return ctx.vars[l.v] || 0
                }
                if (l.type === 'lparen') {
                    i++
                    const v = expression()
                    closeBracket()
                    return v
                }
                const fn = l.type === 'func' && cfg.functions[l.v]
                if (fn) {
                    i++
                    const args = [expression()]
                    while (at('comma')) { i++; args.push(expression()) }
                    closeBracket()
                    if (args.length !== (fn.args || 1)) syntax(l.pos)
                    return check(fn.run(args, l.pos, ctx), l.pos)
                }
                return syntax(l.pos)
            }

            // What extensions get to read the expression with
            const parser = {
                at, syntax, expression, closeBracket,
                take: () => lexemes[i++],
                peek: (ahead = 0) => lexemes[i + ahead],
                get done() { return i >= lexemes.length },
                end: tokens.length,
            }

            if (lexemes.length === 0) syntax(0)
            const whole = cfg.whole && cfg.whole(parser, ctx)
            if (whole) return whole

            const value = expression()
            if (i < lexemes.length) syntax()
            return { value: check(round(check(value, tokens.length)), tokens.length) }
        }
    }

    /**
     * Builds a calculator from the basic parts plus an extension. An extension can add:
     * - tokens, keys, keyboard and variables
     * - maths: binary (nPr), powers (^), postfix (x²), constants (π), functions (sin),
     *   afterNumber(value, parser) and whole(parser, ctx) for things like Pol(
     * - renderers for drawing tokens on screen
     * - settings, readSettings(saved, settings) and env(settings)
     * - commands, modes (with key() and menu()), views, startView() and indicators()
     */
    function build(ext = {}) {
        const cfg = combine(ext)

        const TOKENS = {}
        cfg.tokens.forEach(([kind, ids, text]) => ids.forEach((id) => { TOKENS[id] = { id, kind, text: text || id } }))
        const KEYMAP = cfg.keys
        const kindOf = (id) => TOKENS[id].kind
        const evaluate = makeEvaluator(cfg, kindOf)

        // STO and RECALL pick a variable by its key, without ALPHA
        const VARIABLE_KEYS = {}
        Object.entries(KEYMAP).forEach(([key, layers]) => {
            const v = layers.alpha && layers.alpha.slice(4)
            if (cfg.variables.includes(v)) VARIABLE_KEYS[key] = v
        })

        /** Turns a KeyboardEvent.key into the calculator keys to press, or null. */
        function keyToKeys(key) {
            if (/^[0-9]$/.test(key)) return [key]
            return Object.prototype.hasOwnProperty.call(cfg.keyboard, key) ? cfg.keyboard[key] : null
        }

        const defaultSettings = () => JSON.parse(JSON.stringify(cfg.settings))
        const defaultVariables = () => Object.fromEntries(cfg.variables.map((v) => [v, 0]))

        /** Makes a calculator. Tests pass `random` to fix the random numbers. */
        function createCalculator(options = {}) {
            const random = options.random || Math.random
            const s = {
                settings: defaultSettings(),
                vars: defaultVariables(),
                ans: 0,
                history: [],            // { tokens, result }
                historyIndex: null,
                power: true,
                shift: false,
                alpha: false,
                mode: 'input',          // input | result | error | reset, plus extension modes
                returnMode: 'input',
                tokens: [],
                cursor: 0,
                overwrite: false,
                undoStack: [],
                result: null,
                view: 'auto',           // auto | dec | frac, plus extension views
                mixedView: false,
                resultTitle: null,      // shown instead of the expression, e.g. "Ans→A"
                error: null,
                nextKey: null,          // { name, handle(key) }: the next key goes here, as after STO
            }

            function clearInput() {
                s.tokens = []
                s.cursor = 0
                s.mode = 'input'
                s.result = null
                s.resultTitle = null
                s.error = null
                s.nextKey = null
                s.historyIndex = null
                s.undoStack = []
            }

            function showError(kind = 'Math') {
                s.mode = 'error'
                s.error = { kind, pos: s.tokens.length }
            }

            function saveUndo() {
                s.undoStack.push({ tokens: s.tokens.slice(), cursor: s.cursor })
                if (s.undoStack.length > UNDO_SIZE) s.undoStack.shift()
            }

            function env() {
                const extra = cfg.env ? cfg.env(s.settings) : {}
                return { vars: s.vars, ans: s.ans, random, format: s.settings.format, ...extra }
            }

            function newResult(result, view) {
                s.result = result
                s.mode = 'result'
                s.view = view
                s.mixedView = s.settings.mixed
                s.resultTitle = null
            }

            // Returns false if it ended in an error
            function calculate(startView = 'auto') {
                if (s.tokens.length === 0) return false
                let result
                try {
                    result = evaluate(s.tokens, env())
                } catch (e) {
                    if (!(e instanceof CalcError)) throw e
                    s.mode = 'error'
                    s.error = { kind: e.kind, pos: Math.min(e.pos, s.tokens.length) }
                    return false
                }
                s.ans = result.pair ? result.pair[0] : result.value
                if (result.store) Object.assign(s.vars, result.store)
                s.history.push({ tokens: s.tokens.slice(), result })
                if (s.history.length > HISTORY_SIZE) s.history.shift()
                s.historyIndex = s.history.length - 1     // so ▲ starts at the one before
                const view = startView === 'auto' && cfg.startView ? cfg.startView(s.tokens, result) : null
                newResult(result, view || startView)
                return true
            }

            const resultValue = () => (s.result.pair ? s.result.pair[0] : s.result.value)
            const canBeFraction = () => !s.result.pair && toFraction(s.result.value) !== null

            function effectiveView() {
                if (s.view !== 'auto') return s.view
                return s.settings.output === 'fraction' && canBeFraction() ? 'frac' : 'dec'
            }

            function insert(id) {
                if (s.mode === 'result') {
                    // Operators carry on from the answer, anything else starts afresh
                    const carryOn = CONTINUES.includes(kindOf(id))
                    clearInput()
                    if (carryOn) { s.tokens = ['Ans']; s.cursor = 1 }
                }
                if (s.mode !== 'input') return

                // − where a number is expected is a negative sign, as in 5×−3
                if (id === '−') {
                    const before = s.tokens[s.cursor - 1]
                    if (before === undefined || EXPECTS_VALUE.includes(kindOf(before))) id = 'neg'
                }
                if (s.tokens.length === 0 && CONTINUES.includes(kindOf(id))) {
                    s.tokens = ['Ans']
                    s.cursor = 1
                }
                const replacing = s.overwrite && s.cursor < s.tokens.length
                if (s.tokens.length >= MAX_TOKENS && !replacing) return

                saveUndo()
                if (replacing) s.tokens[s.cursor] = id
                else s.tokens.splice(s.cursor, 0, id)
                s.cursor++
            }

            function deleteToken() {
                if (s.overwrite && s.cursor < s.tokens.length) {
                    saveUndo()
                    s.tokens.splice(s.cursor, 1)
                } else if (s.cursor > 0) {
                    saveUndo()
                    s.tokens.splice(s.cursor - 1, 1)
                    s.cursor--
                }
            }

            function edit(at) {
                s.mode = 'input'
                s.result = null
                s.resultTitle = null
                s.error = null
                s.historyIndex = null
                s.cursor = Math.max(0, Math.min(at, s.tokens.length))
            }

            function showHistory(index) {
                const entry = s.history[index]
                s.historyIndex = index
                s.tokens = entry.tokens.slice()
                newResult(entry.result, 'auto')
            }

            function browseHistory(step) {
                if (!s.history.length) return
                if (s.historyIndex === null) {
                    if (step < 0) showHistory(s.history.length - 1)
                    return
                }
                const next = s.historyIndex + step
                if (next >= 0 && next < s.history.length) showHistory(next)
            }

            // STO, M+ and M− work out what's typed first
            function valueForMemory() {
                if (s.mode === 'result') return { ok: true, value: resultValue(), title: 'Ans' }
                if (s.mode !== 'input') return { ok: false }
                if (!s.tokens.length) return { ok: true, value: s.ans, title: 'Ans' }
                const expr = expressionText(s.tokens)
                return calculate() ? { ok: true, value: resultValue(), title: expr } : { ok: false }
            }

            function showSingle(value, title) {
                if (s.mode !== 'result') s.tokens = []
                newResult({ value }, 'auto')
                s.resultTitle = title
                s.historyIndex = null
            }

            function addToMemory(sign) {
                const target = valueForMemory()
                if (!target.ok) return
                const total = round(s.vars.M + sign * target.value)
                if (!Number.isFinite(total) || Math.abs(total) >= H.MAX_ABS) return showError()
                s.vars.M = total
                s.ans = target.value
                showSingle(target.value, `${target.title}${sign > 0 ? 'M+' : 'M−'}`)
            }

            function resetAll() {
                s.settings = defaultSettings()
                s.vars = defaultVariables()
                s.ans = 0
                s.history = []
                clearInput()
            }

            // What extension commands, modes and views get to work with
            const core = {
                s, insert, calculate, clearInput, edit, showSingle, showError, valueForMemory,
                variableFor: (key) => VARIABLE_KEYS[key],
                numberParts: (v, settings = s.settings) => numberParts(v, settings),
            }

            function run(action, key) {
                if (s.nextKey) {
                    const { handle } = s.nextKey
                    s.nextKey = null
                    handle(key)
                    return
                }

                if (action === 'on') return clearInput()
                if (action === 'off') { clearInput(); s.power = false; return }

                if (s.mode === 'reset') {
                    if (action === 'equals') resetAll()
                    else if (action === 'ac') clearInput()
                    return
                }
                if (s.mode === 'error') {
                    if (action === 'ac') clearInput()
                    else if (action === 'left' || action === 'right' || action === 'del') edit(s.error.pos)
                    return
                }
                const mode = cfg.modes[s.mode]
                if (mode) return mode.key(action, key, core)

                if (action.startsWith('ins:')) return insert(action.slice(4))
                if (cfg.commands[action]) return cfg.commands[action](core, action)

                const { mode: m } = s
                switch (action) {
                    case 'ac': clearInput(); break
                    case 'equals': if (m === 'input') calculate(); break
                    case 'approx':
                        if (m === 'input') calculate('dec')
                        else s.view = 'dec'
                        break
                    case 'del': if (m === 'input') deleteToken(); break
                    case 'ins-mode': s.overwrite = !s.overwrite; break
                    case 'undo':
                        if (m === 'input' && s.undoStack.length) ({ tokens: s.tokens, cursor: s.cursor } = s.undoStack.pop())
                        break
                    case 'left':
                        if (m === 'result') edit(s.tokens.length)
                        else if (s.tokens.length) s.cursor = s.cursor === 0 ? s.tokens.length : s.cursor - 1
                        break
                    case 'right':
                        if (m === 'result') edit(0)
                        else if (s.tokens.length) s.cursor = s.cursor === s.tokens.length ? 0 : s.cursor + 1
                        break
                    case 'up': browseHistory(-1); break
                    case 'down': browseHistory(1); break
                    case 'reset': s.mode = 'reset'; break
                    case 'mplus': addToMemory(1); break
                    case 'mminus': addToMemory(-1); break
                    case 'sd':
                        if (m === 'input') calculate('dec')
                        else if (!s.result.pair) s.view = effectiveView() === 'dec' && canBeFraction() ? 'frac' : 'dec'
                        break
                    case 'mixed':
                        if (m === 'result' && effectiveView() === 'frac') s.mixedView = !s.mixedView
                        break
                }
            }

            function expressionText(list) {
                return list.map((id) => TOKENS[id].text).join('')
            }

            // Draws the expression as it would look on paper. cursorAt is -1 for no cursor.
            function tokenHtml(list, cursorAt) {
                const cursorHtml = `<span class="cursor${s.overwrite ? ' overwrite' : ''}"></span>`
                let cursorShown = false
                const cur = (k) => {
                    if (k !== cursorAt || cursorShown) return ''
                    cursorShown = true
                    return cursorHtml
                }

                const closes = {}
                const open = []
                list.forEach((id, k) => {
                    const kind = kindOf(id)
                    if (kind === 'func' || kind === 'pow' || kind === 'lparen') open.push(k)
                    else if (kind === 'rparen' && open.length) closes[open.pop()] = k
                })
                const closeOf = (k) => (closes[k] !== undefined ? closes[k] : list.length)

                const isNumber = (id) => id !== undefined && (kindOf(id) === 'digit' || kindOf(id) === 'dot')
                const runEnd = (k) => { while (isNumber(list[k])) k++; return k }
                const token = (id) => {
                    const text = id === 'neg' ? '−' : id === '⌟' ? '⁄' : escapeHtml(TOKENS[id].text)
                    return `<span class="t${id === 'neg' ? ' neg' : ''}">${text}</span>`
                }
                const box = (from, to) => seg(from, to) + cur(to) || '<span class="ph"></span>'
                const r = { list, kindOf, cur, box, closeOf, seg: (from, to) => seg(from, to) }

                function seg(from, to) {
                    let html = ''
                    let k = from
                    while (k < to) {
                        const id = list[k]

                        // 3⌟4, or mixed 1⌟3⌟4
                        const numEnd = isNumber(id) ? runEnd(k) : k
                        if (numEnd > k && numEnd < to && list[numEnd] === '⌟') {
                            const b = numEnd + 1
                            const bEnd = Math.min(runEnd(b), to)
                            if (list[bEnd] === '⌟' && bEnd < to) {
                                const c = bEnd + 1
                                const cEnd = Math.min(runEnd(c), to)
                                html += `<span class="frac-whole">${seg(k, numEnd)}${cur(numEnd)}</span>` +
                                    `<span class="frac"><span class="frac-n">${box(b, bEnd)}</span><span class="frac-d">${box(c, cEnd)}</span></span>`
                                k = cEnd
                            } else {
                                html += `<span class="frac"><span class="frac-n">${box(k, numEnd)}</span><span class="frac-d">${box(b, bEnd)}</span></span>`
                                k = bEnd
                            }
                            continue
                        }

                        const render = cfg.renderers[id]
                        if (render) {
                            const out = render(r, k, to)
                            html += out.html
                            k = out.next
                            continue
                        }

                        html += cur(k) + token(id)
                        k++
                    }
                    return html
                }

                return seg(0, list.length) + cur(list.length)
            }

            function resultParts() {
                const { result } = s
                if (result.pair) {
                    return [
                        H.txt(result.labels[0] + '='), ...numberParts(result.pair[0], s.settings), { t: 'br' },
                        H.txt(result.labels[1] + '='), ...numberParts(result.pair[1], s.settings),
                    ]
                }
                const view = effectiveView()
                if (view === 'frac') return fractionParts(result.value, s.mixedView)
                if (cfg.views[view]) return cfg.views[view](result.value, core)
                return numberParts(result.value, s.settings)
            }

            function menu() {
                if (s.mode === 'reset') {
                    return { title: 'Reset All?', lines: ['Settings, memory', 'and history', '[=] : Yes', '[AC] : Cancel'] }
                }
                if (s.mode === 'error') {
                    return { title: `${s.error.kind} ERROR`, lines: ['[AC] :Cancel', '[◀][▶]:Goto'] }
                }
                const mode = cfg.modes[s.mode]
                return mode ? mode.menu(core) : null
            }

            function getDisplay() {
                const browsing = s.mode === 'input' || s.mode === 'result'
                const indicators = {
                    shift: s.shift,
                    alpha: s.alpha,
                    memory: s.vars.M !== 0,
                    fix: s.settings.format.type === 'fix',
                    sci: s.settings.format.type === 'sci',
                    up: browsing && s.history.length > 0 && (s.historyIndex === null || s.historyIndex > 0),
                    down: s.historyIndex !== null && s.historyIndex < s.history.length - 1,
                    ...(cfg.indicators ? cfg.indicators(core) : {}),
                }
                const blank = { inputText: '', inputHtml: '', outputText: '', outputHtml: '', menu: null }
                if (!s.power) return { power: false, screen: 'off', indicators, ...blank }

                const lines = menu()
                if (lines) return { power: true, screen: 'menu', indicators, ...blank, menu: lines }

                if (s.mode === 'result') {
                    const parts = resultParts()
                    const titled = s.resultTitle !== null
                    return {
                        power: true, screen: 'calc', indicators,
                        inputText: titled ? s.resultTitle : expressionText(s.tokens),
                        inputHtml: titled ? escapeHtml(s.resultTitle) : tokenHtml(s.tokens, -1),
                        outputText: partsToText(parts),
                        outputHtml: partsToHtml(parts),
                        menu: null,
                    }
                }

                return {
                    power: true, screen: 'calc', indicators,
                    inputText: expressionText(s.tokens),
                    inputHtml: tokenHtml(s.tokens, s.cursor),
                    outputText: '', outputHtml: '', menu: null,
                }
            }

            function importState(state) {
                if (!state || typeof state !== 'object') return
                const saved = state.settings || {}
                const f = saved.format
                const validFormat = f && Number.isInteger(f.n) && (
                    (f.type === 'norm' && (f.n === 1 || f.n === 2)) ||
                    ((f.type === 'fix' || f.type === 'sci') && f.n >= 0 && f.n <= 9))
                if (validFormat) s.settings.format = { type: f.type, n: f.n }
                if (['fraction', 'decimal'].includes(saved.output)) s.settings.output = saved.output
                if (typeof saved.mixed === 'boolean') s.settings.mixed = saved.mixed
                if (typeof saved.separator === 'boolean') s.settings.separator = saved.separator
                if (cfg.readSettings) cfg.readSettings(saved, s.settings)

                cfg.variables.forEach((v) => {
                    const n = state.vars && state.vars[v]
                    if (typeof n === 'number' && Number.isFinite(n)) s.vars[v] = n
                })
                if (typeof state.ans === 'number' && Number.isFinite(state.ans)) s.ans = state.ans
            }

            return {
                /** Presses a key by its KEYMAP name, e.g. press('sin'). */
                press(key) {
                    if (!Object.prototype.hasOwnProperty.call(KEYMAP, key)) return
                    if (!s.power) {
                        if (key === 'on') { s.power = true; clearInput() }
                        return
                    }
                    if (key === 'shift') { s.shift = !s.shift; s.alpha = false; return }
                    if (key === 'alpha') { s.alpha = !s.alpha; s.shift = false; return }
                    const layers = KEYMAP[key]
                    const action = (s.shift ? layers.shift : s.alpha ? layers.alpha : layers.normal) || null
                    s.shift = s.alpha = false
                    if (action) run(action, key)
                    else s.nextKey = null
                },
                /** Presses keys from the keyboard, ignoring a SHIFT or ALPHA left on by the mouse. */
                pressKeys(keys) {
                    if (keys.length > 1) { s.shift = false; s.alpha = false }
                    keys.forEach((k) => this.press(k))
                },
                getDisplay,
                exportState: () => JSON.parse(JSON.stringify({ settings: s.settings, vars: s.vars, ans: s.ans })),
                importState,
            }
        }

        return { createCalculator, evaluate, keyToKeys, KEYMAP, TOKENS, VARIABLE_KEYS, extend: build }
    }

    const api = build()
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.BasicCalculator = api
})(globalThis)
