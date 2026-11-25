/**
 * The scientific calculator: the basic calculator plus powers and roots, logs, trigonometry,
 * ×10ˣ, degrees-minutes-seconds, nPr and nCr, Pol and Rec, variables, ENG, FACT and SETUP.
 */
(function (root) {
    'use strict'

    const H = typeof require === 'function' ? require('./calculator-helpers.js') : root.CalculatorHelpers
    const Basic = typeof require === 'function' ? require('./basic-calculator.js') : root.BasicCalculator
    const { CalcError, mathError, round, check, isWhole, toFraction, trimZeros, plain, separate, txt, sup, partsToText } = H

    const VARIABLES = ['A', 'B', 'C', 'D', 'E', 'F', 'x', 'y', 'M']
    const OPTN_ITEMS = ['sinh(', 'cosh(', 'tanh(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(']
    const ANGLE_NAMES = { deg: 'Deg', rad: 'Rad', gra: 'Gra' }

    const toRad = (x, angle) => (angle === 'deg' ? x * Math.PI / 180 : angle === 'gra' ? x * Math.PI / 200 : x)
    const fromRad = (x, angle) => (angle === 'deg' ? x * 180 / Math.PI : angle === 'gra' ? x * 200 / Math.PI : x)

    // Exact at multiples of 90°, so sin 180° is 0 and tan 90° is an error
    function trig(name, x, pos, angle) {
        const degrees = angle === 'deg' ? x : angle === 'gra' ? x * 0.9 : null
        if (degrees !== null && isWhole(degrees / 90)) {
            const k = ((Math.round(degrees / 90) % 4) + 4) % 4
            if (name === 'sin') return [0, 1, 0, -1][k]
            if (name === 'cos') return [1, 0, -1, 0][k]
            if (k % 2) mathError(pos)
            return 0
        }
        const r = toRad(x, angle)
        if (name === 'tan' && Math.abs(Math.cos(r)) < 1e-14) mathError(pos)
        const v = name === 'sin' ? Math.sin(r) : name === 'cos' ? Math.cos(r) : Math.tan(r)
        return Math.abs(v) < 1e-14 ? 0 : v
    }

    function power(b, e, pos) {
        if (b === 0 && e <= 0) mathError(pos)
        if (b < 0 && !isWhole(e)) {
            const f = toFraction(e, 99)          // odd roots of negatives are fine: (−8)^(1⌟3) = −2
            if (!f || f.d % 2 === 0) mathError(pos)
            return check((Math.abs(f.n) % 2 ? -1 : 1) * Math.pow(-b, e), pos)
        }
        return check(Math.pow(b, isWhole(e) ? Math.round(e) : e), pos)
    }

    function nthRoot(n, x, pos) {
        if (n === 0) mathError(pos)
        if (x < 0) {
            if (!isWhole(n) || Math.round(n) % 2 === 0) mathError(pos)
            return check(-Math.pow(-x, 1 / n), pos)
        }
        return check(Math.pow(x, 1 / n), pos)
    }

    function factorial(x, pos) {
        if (!isWhole(x) || x < 0 || x > 69) mathError(pos)
        let r = 1
        for (let k = 2; k <= Math.round(x); k++) r *= k
        return r
    }

    function arrangements(n, r, kind, pos) {
        if (!isWhole(n) || !isWhole(r) || r < 0 || n < r || n >= 1e10) mathError(pos)
        n = Math.round(n)
        r = Math.round(r)
        let v = 1
        if (kind === 'nPr') {
            for (let k = 0; k < r; k++) v *= n - k
        } else {
            r = Math.min(r, n - r)
            for (let k = 1; k <= r; k++) v = v * (n - r + k) / k
            v = Math.round(v)
        }
        return v
    }

    function roundToFormat(x, format) {
        if (format.type === 'fix') return Number(x.toFixed(format.n))
        if (format.type === 'sci') return Number(x.toPrecision(format.n || 10))
        return round(x)
    }

    // 12.5 → 12°30′0″
    function toDMS(v) {
        const sign = v < 0 ? '-' : ''
        const total = Math.round(Math.abs(v) * 360000) / 100
        const d = Math.floor(total / 3600)
        const m = Math.floor((total - d * 3600) / 60)
        const s = trimZeros((total - d * 3600 - m * 60).toFixed(2))
        return `${sign}${d}°${m}′${s}″`
    }

    // 360 → [[2, 3], [3, 2], [5, 1]]
    function primeFactors(n) {
        const out = []
        for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
            let count = 0
            while (n % p === 0) { n /= p; count++ }
            if (count) out.push([p, count])
        }
        if (n > 1) out.push([n, 1])
        return out
    }

    // 1234 → 1.234×10³, and each step moves the exponent by 3
    function engParts(v, step, settings) {
        const exp = (v === 0 ? 0 : Math.floor(Math.floor(Math.log10(Math.abs(round(v)))) / 3) * 3) + step * 3
        const mant = round(v / Math.pow(10, exp))
        return [txt(separate(plain(mant), settings)), txt('×10'), sup(exp)]
    }

    function factParts(n) {
        const parts = []
        primeFactors(n).forEach(([p, count], k) => {
            if (k) parts.push(txt('×'))
            parts.push(txt(String(p)))
            if (count > 1) parts.push(sup(count))
        })
        return parts.length ? parts : [txt('1')]
    }

    const one = (run) => ({ run: ([x], pos, ctx) => run(x, pos, ctx) })
    const two = (run) => ({ args: 2, run: ([x, y], pos, ctx) => run(x, y, pos, ctx) })
    const inRange = (ok, v, pos) => (ok ? v : mathError(pos))

    const FUNCTIONS = {
        'sin(': one((x, pos, ctx) => trig('sin', x, pos, ctx.angle)),
        'cos(': one((x, pos, ctx) => trig('cos', x, pos, ctx.angle)),
        'tan(': one((x, pos, ctx) => trig('tan', x, pos, ctx.angle)),
        'sin⁻¹(': one((x, pos, ctx) => inRange(Math.abs(x) <= 1, fromRad(Math.asin(x), ctx.angle), pos)),
        'cos⁻¹(': one((x, pos, ctx) => inRange(Math.abs(x) <= 1, fromRad(Math.acos(x), ctx.angle), pos)),
        'tan⁻¹(': one((x, pos, ctx) => fromRad(Math.atan(x), ctx.angle)),
        'sinh(': one(Math.sinh),
        'cosh(': one(Math.cosh),
        'tanh(': one(Math.tanh),
        'sinh⁻¹(': one(Math.asinh),
        'cosh⁻¹(': one((x, pos) => inRange(x >= 1, Math.acosh(x), pos)),
        'tanh⁻¹(': one((x, pos) => inRange(Math.abs(x) < 1, Math.atanh(x), pos)),
        'log(': one((x, pos) => inRange(x > 0, Math.log10(x), pos)),
        'ln(': one((x, pos) => inRange(x > 0, Math.log(x), pos)),
        'logₐ(': two((base, x, pos) => inRange(base > 0 && base !== 1 && x > 0, Math.log(x) / Math.log(base), pos)),
        '10^(': one((x, pos) => power(10, x, pos)),
        'e^(': one(Math.exp),
        '√(': one((x, pos) => inRange(x >= 0, Math.sqrt(x), pos)),
        '∛(': one(Math.cbrt),
        'Abs(': one(Math.abs),
        'Rnd(': one((x, pos, ctx) => roundToFormat(x, ctx.format)),
        'RanInt#(': two((a, b, pos, ctx) => {
            if (!isWhole(a) || !isWhole(b) || a > b || b - a >= 1e10) mathError(pos)
            return Math.round(a) + Math.floor(ctx.random() * (Math.round(b) - Math.round(a) + 1))
        }),
    }

    // Degrees°minutes°seconds° right after a number
    function afterNumber(value, p) {
        if (!p.at('dms')) return value
        p.take()
        for (const scale of [60, 3600]) {
            if (!p.at('num')) break
            const mark = p.peek(1)
            if (!mark || mark.type !== 'dms') p.syntax(mark ? mark.pos : p.end)
            value += p.take().v / scale
            p.take()
        }
        return value
    }

    // Pol( and Rec( give two answers, so they must be the whole expression
    function whole(p, ctx) {
        const first = p.peek()
        if (first.type !== 'func' || (first.v !== 'Pol(' && first.v !== 'Rec(')) return null
        p.take()
        const a = p.expression()
        if (!p.at('comma')) p.syntax()
        p.take()
        const b = p.expression()
        p.closeBracket()
        if (!p.done) p.syntax()

        if (first.v === 'Pol(') {
            const r = round(check(Math.hypot(a, b), 0))
            const theta = round(a === 0 && b === 0 ? 0 : fromRad(Math.atan2(b, a), ctx.angle))
            return { pair: [r, theta], labels: ['r', 'θ'], store: { x: r, y: theta } }
        }
        const rad = toRad(b, ctx.angle)
        const tidy = (v) => round(Math.abs(v) < 1e-14 * Math.abs(a) ? 0 : v)
        const x = tidy(a * Math.cos(rad))
        const y = tidy(a * Math.sin(rad))
        return { pair: [x, y], labels: ['x', 'y'], store: { x, y } }
    }

    // Raised powers, square roots under a bar, and a raised exponent after ×10
    const RENDERERS = {
        '^(': (r, k, to) => {
            const end = Math.min(r.closeOf(k), to)
            return { html: r.cur(k) + `<sup class="pw">${r.box(k + 1, end)}</sup>`, next: end < to ? end + 1 : end }
        },
        '√(': (r, k, to) => {
            const end = Math.min(r.closeOf(k), to)
            return {
                html: r.cur(k) + `<span class="sqrt">√<span class="radicand">${r.box(k + 1, end)}</span></span>`,
                next: end < to ? end + 1 : end,
            }
        },
        exp: (r, k, to) => {
            let e = k + 1
            if (r.list[e] === 'neg' || r.list[e] === '−') e++
            while (e < to && r.kindOf(r.list[e]) === 'digit') e++
            e = Math.min(e, to)
            return { html: r.cur(k) + '<span class="t">×10</span>' + `<sup class="pw">${r.seg(k + 1, e)}${r.cur(e)}</sup>`, next: e }
        },
    }

    function store(core, variable) {
        const target = core.valueForMemory()
        if (!target.ok) return
        core.s.vars[variable] = target.value
        core.s.ans = target.value
        core.showSingle(target.value, `${target.title}→${variable}`)
    }

    function openMode(core, mode) {
        core.s.returnMode = core.s.mode
        core.s.mode = mode
    }

    const COMMANDS = {
        setup: (core) => { core.s.mode = 'setup'; core.s.menuPage = 'main' },
        optn: (core) => openMode(core, 'optn'),
        recall: (core) => openMode(core, 'recall'),
        sto: (core) => {
            core.s.nextKey = {
                name: 'sto',
                handle: (key) => { if (core.variableFor(key)) store(core, core.variableFor(key)) },
            }
        },
        dms: (core) => {
            const { s } = core
            if (s.mode === 'input') core.insert('°')
            else if (!s.result.pair) s.view = s.view === 'dms' ? 'auto' : 'dms'
        },
        fact: (core) => {
            const { s } = core
            if (s.mode !== 'result' || s.result.pair) return
            const v = s.result.value
            if (!Number.isInteger(v) || v < 1 || v >= 1e10) core.showError()
            else s.view = 'fact'
        },
        eng: (core, action) => {
            const { s } = core
            if (s.mode !== 'result' || s.result.pair) return
            const step = action === 'eng' ? 1 : -1
            if (s.view !== 'eng') {
                s.view = 'eng'
                s.engShift = step > 0 ? 0 : -1
            } else {
                s.engShift += step
            }
        },
    }
    COMMANDS.engLeft = COMMANDS.eng

    const digitOf = (action) => (/^ins:[0-9]$/.test(action) ? Number(action.slice(4)) : null)

    function setupKey(action, key, core) {
        const { s } = core
        if (action === 'ac' || action === 'setup') { s.mode = 'input'; return }
        if (action === 'left' || action === 'del') {
            if (s.menuPage === 'main') s.mode = 'input'
            else s.menuPage = s.menuPage === 'fix' || s.menuPage === 'sci' ? 'format' : 'main'
            return
        }
        const digit = digitOf(action)
        if (digit === null) return
        const choose = (change) => { change(s.settings); s.menuPage = 'main'; s.mode = 'input' }   // picking one closes SETUP
        const yesNo = digit === 1 || digit === 2
        switch (s.menuPage) {
            case 'main':
                s.menuPage = [null, 'angle', 'format', 'fraction', 'output', 'separator'][digit] || 'main'
                break
            case 'angle':
                if (digit >= 1 && digit <= 3) choose((set) => { set.angle = ['deg', 'rad', 'gra'][digit - 1] })
                break
            case 'format':
                if (yesNo) choose((set) => { set.format = { type: 'norm', n: digit } })
                else if (digit === 3) s.menuPage = 'fix'
                else if (digit === 4) s.menuPage = 'sci'
                break
            case 'fix':
            case 'sci':
                choose((set) => { set.format = { type: s.menuPage, n: digit } })
                break
            case 'fraction':
                if (yesNo) choose((set) => { set.mixed = digit === 1 })
                break
            case 'output':
                if (yesNo) choose((set) => { set.output = digit === 1 ? 'fraction' : 'decimal' })
                break
            case 'separator':
                if (yesNo) choose((set) => { set.separator = digit === 1 })
                break
        }
    }

    function setupMenu(core) {
        const set = core.s.settings
        const format = set.format.type === 'norm' ? `Norm ${set.format.n}` : `${set.format.type === 'fix' ? 'Fix' : 'Sci'} ${set.format.n}`
        switch (core.s.menuPage) {
            case 'angle': return { title: 'Angle Unit', lines: ['1:Degree', '2:Radian', '3:Gradian'] }
            case 'format': return { title: 'Number Format', lines: ['1:Norm 1  (0.01 > x)', '2:Norm 2  (1E-9 > x)', '3:Fix', '4:Sci'] }
            case 'fix': return { title: 'Fix', lines: ['Decimal places?', '[0] ~ [9]'] }
            case 'sci': return { title: 'Sci', lines: ['Significant digits?', '[1] ~ [9], [0] = 10'] }
            case 'fraction': return { title: 'Fraction Result', lines: ['1:ab/c  (mixed)', '2:d/c  (improper)'] }
            case 'output': return { title: 'Results', lines: ['1:Fraction when exact', '2:Decimal'] }
            case 'separator': return { title: 'Digit Separator', lines: ['1:On', '2:Off'] }
        }
        return {
            title: 'SETUP',
            lines: [
                `1:Angle Unit  ${ANGLE_NAMES[set.angle]}`,
                `2:Number Format  ${format}`,
                `3:Fraction  ${set.mixed ? 'ab/c' : 'd/c'}`,
                `4:Results  ${set.output === 'fraction' ? 'Fraction' : 'Decimal'}`,
                `5:Separator  ${set.separator ? 'On' : 'Off'}`,
            ],
        }
    }

    const MODES = {
        setup: { key: setupKey, menu: setupMenu },
        optn: {
            key(action, key, core) {
                const { s } = core
                if (action === 'ac' || action === 'optn' || action === 'left') { s.mode = s.returnMode; return }
                const digit = digitOf(action)
                if (digit >= 1 && digit <= OPTN_ITEMS.length) {
                    s.mode = s.returnMode
                    core.insert(OPTN_ITEMS[digit - 1])
                }
            },
            menu: () => ({ title: 'Hyperbolic', lines: ['1:sinh  2:cosh  3:tanh', '4:sinh⁻¹  5:cosh⁻¹', '6:tanh⁻¹'] }),
        },
        recall: {
            key(action, key, core) {
                const { s } = core
                const variable = core.variableFor(key)
                if (variable) {
                    s.mode = s.returnMode
                    core.insert(variable)
                } else if (action === 'ac' || action === 'recall') {
                    s.mode = s.returnMode
                }
            },
            menu(core) {
                const settings = { ...core.s.settings, separator: false }
                const rows = [VARIABLES.slice(0, 3), VARIABLES.slice(3, 6), VARIABLES.slice(6)]
                const show = (v) => `${v}=${partsToText(core.numberParts(core.s.vars[v], settings))}`
                return { title: 'RECALL', lines: rows.map((row) => row.map(show).join('  ')) }
            },
        },
    }

    const scientific = Basic.extend({
        tokens: [
            ['exp', ['exp'], '×10^'],
            ['op', ['nPr'], 'P'],
            ['op', ['nCr'], 'C'],
            ['post', ['²', '³', '⁻¹', '!']],
            ['dms', ['°']],
            ['pow', ['^(', 'ˣ√(']],
            ['func', [...Object.keys(FUNCTIONS), 'Pol(', 'Rec(']],
            ['comma', [',']],
            ['const', ['π', 'e', 'Ran#']],
            ['var', VARIABLES],
        ],
        keys: {
            menu: { normal: 'setup', shift: 'setup' },
            optn: { normal: 'optn' },
            cube: { normal: 'ins:³' },
            abs: { normal: 'ins:Abs(' },
            logab: { normal: 'ins:logₐ(' },
            sqrt: { normal: 'ins:√(', shift: 'ins:∛(' },
            square: { normal: 'ins:²' },
            pow: { normal: 'ins:^(', shift: 'ins:ˣ√(' },
            log: { normal: 'ins:log(', shift: 'ins:10^(' },
            ln: { normal: 'ins:ln(', shift: 'ins:e^(' },
            neg: { alpha: 'ins:A' },
            dms: { normal: 'dms', shift: 'fact', alpha: 'ins:B' },
            inverse: { normal: 'ins:⁻¹', shift: 'ins:!', alpha: 'ins:C' },
            sin: { normal: 'ins:sin(', shift: 'ins:sin⁻¹(', alpha: 'ins:D' },
            cos: { normal: 'ins:cos(', shift: 'ins:cos⁻¹(', alpha: 'ins:E' },
            tan: { normal: 'ins:tan(', shift: 'ins:tan⁻¹(', alpha: 'ins:F' },
            sto: { normal: 'sto', shift: 'recall' },
            eng: { normal: 'eng', shift: 'engLeft' },
            rparen: { shift: 'ins:,', alpha: 'ins:x' },
            sd: { alpha: 'ins:y' },
            mplus: { alpha: 'ins:M' },
            mul: { shift: 'ins:nPr' },
            div: { shift: 'ins:nCr' },
            add: { shift: 'ins:Pol(' },
            sub: { shift: 'ins:Rec(' },
            0: { shift: 'ins:Rnd(' },
            dot: { shift: 'ins:Ran#', alpha: 'ins:RanInt#(' },
            exp: { normal: 'ins:exp', shift: 'ins:π', alpha: 'ins:e' },
        },
        keyboard: {
            '^': ['pow'], '!': ['shift', 'inverse'], s: ['sin'], c: ['cos'], t: ['tan'],
            l: ['log'], n: ['ln'], r: ['sqrt'], p: ['shift', 'exp'], e: ['alpha', 'exp'],
        },
        variables: VARIABLES,
        binary: {
            nPr: (n, r, pos) => arrangements(n, r, 'nPr', pos),
            nCr: (n, r, pos) => arrangements(n, r, 'nCr', pos),
        },
        powers: {
            '^(': (base, e, pos) => power(base, e, pos),
            'ˣ√(': (n, x, pos) => nthRoot(n, x, pos),
        },
        postfix: {
            '²': (v) => v * v,
            '³': (v) => v * v * v,
            '⁻¹': (v, pos) => (v === 0 ? mathError(pos) : 1 / v),
            '!': (v, pos) => factorial(v, pos),
        },
        constants: {
            'π': () => Math.PI,
            e: () => Math.E,
            'Ran#': (ctx) => Math.floor(ctx.random() * 1000) / 1000,
        },
        functions: FUNCTIONS,
        afterNumber,
        whole,
        renderers: RENDERERS,
        settings: { angle: 'deg' },
        readSettings(saved, settings) {
            if (ANGLE_NAMES[saved.angle]) settings.angle = saved.angle
        },
        env: (settings) => ({ angle: settings.angle }),
        commands: COMMANDS,
        modes: MODES,
        views: {
            dms: (v) => [txt(toDMS(v))],
            eng: (v, core) => engParts(v, core.s.engShift, core.s.settings),
            fact: (v) => factParts(v),
        },
        // DMS in, DMS out
        startView: (tokens, result) => (tokens.includes('°') && !result.pair ? 'dms' : null),
        indicators: (core) => ({
            sto: Boolean(core.s.nextKey && core.s.nextKey.name === 'sto'),
            rcl: core.s.mode === 'recall',
            angle: { deg: 'D', rad: 'R', gra: 'G' }[core.s.settings.angle],
        }),
    })

    const api = { ...scientific, CalcError, toDMS, primeFactors }
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.ScientificCalculator = api
})(globalThis)
