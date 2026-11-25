/**
 * The scientific calculator: the basic calculator plus powers and roots, logs, trigonometry,
 * ×10ˣ, degrees-minutes-seconds, nPr and nCr, Pol and Rec, variables, ENG, FACT and SETUP.
 */
(function (root) {
    'use strict'

    const Helpers = typeof require === 'function' ? require('./calculator-helpers.js') : root.CalculatorHelpers
    const BasicCalculator = typeof require === 'function' ? require('./basic-calculator.js') : root.BasicCalculator
    const {
        CalculatorError, throwMathError, roundToPrecision, ensureValid, isWholeNumber, toFraction,
        trimTrailingZeros, fullNumberText, addDigitSeparators, textPart, superscriptPart, partsToText,
    } = Helpers

    const VARIABLES = ['A', 'B', 'C', 'D', 'E', 'F', 'x', 'y', 'M']
    const HYPERBOLIC_FUNCTIONS = ['sinh(', 'cosh(', 'tanh(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(']
    const ANGLE_UNIT_NAMES = { degrees: 'Deg', radians: 'Rad', gradians: 'Gra' }
    const ANGLE_UNIT_LETTERS = { degrees: 'D', radians: 'R', gradians: 'G' }

    function toRadians(angle, unit) {
        if (unit === 'degrees') return angle * Math.PI / 180
        if (unit === 'gradians') return angle * Math.PI / 200
        return angle
    }

    function fromRadians(angle, unit) {
        if (unit === 'degrees') return angle * 180 / Math.PI
        if (unit === 'gradians') return angle * 200 / Math.PI
        return angle
    }

    // Exact at multiples of 90°, so sin 180° is 0 and tan 90° is an error
    function trigonometry(name, angle, position, unit) {
        const degrees = unit === 'degrees' ? angle : unit === 'gradians' ? angle * 0.9 : null
        if (degrees !== null && isWholeNumber(degrees / 90)) {
            const quarterTurns = ((Math.round(degrees / 90) % 4) + 4) % 4
            if (name === 'sin') return [0, 1, 0, -1][quarterTurns]
            if (name === 'cos') return [1, 0, -1, 0][quarterTurns]
            if (quarterTurns % 2) throwMathError(position)
            return 0
        }
        const radians = toRadians(angle, unit)
        if (name === 'tan' && Math.abs(Math.cos(radians)) < 1e-14) throwMathError(position)
        const value = name === 'sin' ? Math.sin(radians) : name === 'cos' ? Math.cos(radians) : Math.tan(radians)
        return Math.abs(value) < 1e-14 ? 0 : value
    }

    function power(base, exponent, position) {
        if (base === 0 && exponent <= 0) throwMathError(position)
        if (base < 0 && !isWholeNumber(exponent)) {
            // odd roots of negatives are fine: (−8)^(1⌟3) = −2
            const fraction = toFraction(exponent, 99)
            if (!fraction || fraction.denominator % 2 === 0) throwMathError(position)
            const sign = Math.abs(fraction.numerator) % 2 ? -1 : 1
            return ensureValid(sign * Math.pow(-base, exponent), position)
        }
        return ensureValid(Math.pow(base, isWholeNumber(exponent) ? Math.round(exponent) : exponent), position)
    }

    function nthRoot(index, radicand, position) {
        if (index === 0) throwMathError(position)
        if (radicand < 0) {
            if (!isWholeNumber(index) || Math.round(index) % 2 === 0) throwMathError(position)
            return ensureValid(-Math.pow(-radicand, 1 / index), position)
        }
        return ensureValid(Math.pow(radicand, 1 / index), position)
    }

    function factorial(number, position) {
        if (!isWholeNumber(number) || number < 0 || number > 69) throwMathError(position)
        let product = 1
        for (let factor = 2; factor <= Math.round(number); factor++) product *= factor
        return product
    }

    // nPr counts ordered picks of r from n, nCr unordered ones
    function arrangements(n, r, kind, position) {
        if (!isWholeNumber(n) || !isWholeNumber(r) || r < 0 || n < r || n >= 1e10) throwMathError(position)
        n = Math.round(n)
        r = Math.round(r)
        let count = 1
        if (kind === 'nPr') {
            for (let k = 0; k < r; k++) count *= n - k
        } else {
            r = Math.min(r, n - r)
            for (let k = 1; k <= r; k++) count = count * (n - r + k) / k
            count = Math.round(count)
        }
        return count
    }

    function roundToNumberFormat(value, numberFormat) {
        if (numberFormat.style === 'fixed') return Number(value.toFixed(numberFormat.digits))
        if (numberFormat.style === 'scientific') return Number(value.toPrecision(numberFormat.digits || 10))
        return roundToPrecision(value)
    }

    // 12.5 → 12°30′0″
    function toDegreesMinutesSeconds(value) {
        const sign = value < 0 ? '-' : ''
        const totalSeconds = Math.round(Math.abs(value) * 360000) / 100
        const degrees = Math.floor(totalSeconds / 3600)
        const minutes = Math.floor((totalSeconds - degrees * 3600) / 60)
        const seconds = trimTrailingZeros((totalSeconds - degrees * 3600 - minutes * 60).toFixed(2))
        return `${sign}${degrees}°${minutes}′${seconds}″`
    }

    // 360 → [[2, 3], [3, 2], [5, 1]]
    function primeFactors(number) {
        const factors = []
        for (let prime = 2; prime * prime <= number; prime += prime === 2 ? 1 : 2) {
            let count = 0
            while (number % prime === 0) { number /= prime; count++ }
            if (count) factors.push([prime, count])
        }
        if (number > 1) factors.push([number, 1])
        return factors
    }

    // 1234 → 1.234×10³, and each step moves the exponent by 3
    function engineeringParts(value, step, settings) {
        const nearestThree = value === 0 ? 0 : Math.floor(Math.floor(Math.log10(Math.abs(roundToPrecision(value)))) / 3) * 3
        const exponent = nearestThree + step * 3
        const mantissa = roundToPrecision(value / Math.pow(10, exponent))
        return [textPart(addDigitSeparators(fullNumberText(mantissa), settings)), textPart('×10'), superscriptPart(exponent)]
    }

    function primeFactorParts(number) {
        const parts = []
        primeFactors(number).forEach(([prime, count], index) => {
            if (index) parts.push(textPart('×'))
            parts.push(textPart(String(prime)))
            if (count > 1) parts.push(superscriptPart(count))
        })
        return parts.length ? parts : [textPart('1')]
    }

    const oneArgument = (run) => ({ run: ([x], position, context) => run(x, position, context) })
    const twoArguments = (run) => ({ argumentCount: 2, run: ([x, y], position, context) => run(x, y, position, context) })
    const onlyIf = (allowed, value, position) => (allowed ? value : throwMathError(position))

    const FUNCTIONS = {
        'sin(': oneArgument((x, position, context) => trigonometry('sin', x, position, context.angleUnit)),
        'cos(': oneArgument((x, position, context) => trigonometry('cos', x, position, context.angleUnit)),
        'tan(': oneArgument((x, position, context) => trigonometry('tan', x, position, context.angleUnit)),
        'sin⁻¹(': oneArgument((x, position, context) => onlyIf(Math.abs(x) <= 1, fromRadians(Math.asin(x), context.angleUnit), position)),
        'cos⁻¹(': oneArgument((x, position, context) => onlyIf(Math.abs(x) <= 1, fromRadians(Math.acos(x), context.angleUnit), position)),
        'tan⁻¹(': oneArgument((x, position, context) => fromRadians(Math.atan(x), context.angleUnit)),
        'sinh(': oneArgument(Math.sinh),
        'cosh(': oneArgument(Math.cosh),
        'tanh(': oneArgument(Math.tanh),
        'sinh⁻¹(': oneArgument(Math.asinh),
        'cosh⁻¹(': oneArgument((x, position) => onlyIf(x >= 1, Math.acosh(x), position)),
        'tanh⁻¹(': oneArgument((x, position) => onlyIf(Math.abs(x) < 1, Math.atanh(x), position)),
        'log(': oneArgument((x, position) => onlyIf(x > 0, Math.log10(x), position)),
        'ln(': oneArgument((x, position) => onlyIf(x > 0, Math.log(x), position)),
        'logₐ(': twoArguments((base, x, position) =>
            onlyIf(base > 0 && base !== 1 && x > 0, Math.log(x) / Math.log(base), position)),
        '10^(': oneArgument((x, position) => power(10, x, position)),
        'e^(': oneArgument(Math.exp),
        '√(': oneArgument((x, position) => onlyIf(x >= 0, Math.sqrt(x), position)),
        '∛(': oneArgument(Math.cbrt),
        'Abs(': oneArgument(Math.abs),
        'Rnd(': oneArgument((x, position, context) => roundToNumberFormat(x, context.numberFormat)),
        'RanInt#(': twoArguments((lowest, highest, position, context) => {
            if (!isWholeNumber(lowest) || !isWholeNumber(highest) || lowest > highest || highest - lowest >= 1e10) {
                throwMathError(position)
            }
            const low = Math.round(lowest)
            return low + Math.floor(context.random() * (Math.round(highest) - low + 1))
        }),
    }

    // Degrees°minutes°seconds° right after a number
    function readDegreesMinutesSeconds(degrees, reader) {
        if (!reader.isAt('degreeMark')) return degrees
        reader.take()
        let value = degrees
        for (const unitsPerDegree of [60, 3600]) {
            if (!reader.isAt('number')) break
            const mark = reader.peek(1)
            if (!mark || mark.type !== 'degreeMark') reader.throwSyntaxError(mark ? mark.position : reader.endPosition)
            value += reader.take().value / unitsPerDegree
            reader.take()
        }
        return value
    }

    // Pol( and Rec( give two answers, so they must be the whole expression
    function readPolarOrRectangular(reader, context) {
        const first = reader.peek()
        if (first.type !== 'function' || (first.value !== 'Pol(' && first.value !== 'Rec(')) return null
        reader.take()
        const a = reader.readSum()
        if (!reader.isAt('comma')) reader.throwSyntaxError()
        reader.take()
        const b = reader.readSum()
        reader.closeBracket()
        if (!reader.finished) reader.throwSyntaxError()

        if (first.value === 'Pol(') {
            const distance = roundToPrecision(ensureValid(Math.hypot(a, b), 0))
            const angle = roundToPrecision(a === 0 && b === 0 ? 0 : fromRadians(Math.atan2(b, a), context.angleUnit))
            return { pair: [distance, angle], labels: ['r', 'θ'], saveTo: { x: distance, y: angle } }
        }
        const radians = toRadians(b, context.angleUnit)
        const tidy = (value) => roundToPrecision(Math.abs(value) < 1e-14 * Math.abs(a) ? 0 : value)
        const x = tidy(a * Math.cos(radians))
        const y = tidy(a * Math.sin(radians))
        return { pair: [x, y], labels: ['x', 'y'], saveTo: { x, y } }
    }

    // Raised powers, square roots under a bar, and a raised exponent after ×10
    const RENDERERS = {
        '^(': (drawing, index, to) => {
            const end = Math.min(drawing.closeOf(index), to)
            return {
                html: drawing.cursorIfAt(index) + `<sup class="power">${drawing.box(index + 1, end)}</sup>`,
                next: end < to ? end + 1 : end,
            }
        },
        '√(': (drawing, index, to) => {
            const end = Math.min(drawing.closeOf(index), to)
            return {
                html: drawing.cursorIfAt(index) +
                    `<span class="square-root">√<span class="radicand">${drawing.box(index + 1, end)}</span></span>`,
                next: end < to ? end + 1 : end,
            }
        },
        timesTenPower: (drawing, index, to) => {
            const { tokens, kindOf } = drawing
            let end = index + 1
            if (tokens[end] === 'negative' || tokens[end] === '−') end++
            while (end < to && kindOf(tokens[end]) === 'digit') end++
            end = Math.min(end, to)
            return {
                html: drawing.cursorIfAt(index) + '<span class="token">×10</span>' +
                    `<sup class="power">${drawing.drawRange(index + 1, end)}${drawing.cursorIfAt(end)}</sup>`,
                next: end,
            }
        },
    }

    function storeInVariable(calculator, variable) {
        const target = calculator.valueForMemory()
        if (!target.ok) return
        calculator.state.variables[variable] = target.value
        calculator.state.answer = target.value
        calculator.showSingleValue(target.value, `${target.title}→${variable}`)
    }

    function openMode(calculator, mode) {
        calculator.state.returnMode = calculator.state.mode
        calculator.state.mode = mode
    }

    const COMMANDS = {
        openSetup: ({ state }) => {
            state.mode = 'setup'
            state.menuPage = 'main'
        },
        openOptions: (calculator) => openMode(calculator, 'options'),
        openRecall: (calculator) => openMode(calculator, 'recall'),
        store: (calculator) => {
            calculator.state.nextKeyHandler = {
                name: 'store',
                handle: (key) => {
                    const variable = calculator.variableForKey(key)
                    if (variable) storeInVariable(calculator, variable)
                },
            }
        },
        degreesMinutesSeconds: (calculator) => {
            const { state } = calculator
            if (state.mode === 'input') calculator.insertToken('°')
            else if (!state.result.pair) state.view = state.view === 'degreesMinutesSeconds' ? 'auto' : 'degreesMinutesSeconds'
        },
        primeFactors: (calculator) => {
            const { state } = calculator
            if (state.mode !== 'result' || state.result.pair) return
            const { value } = state.result
            if (!Number.isInteger(value) || value < 1 || value >= 1e10) calculator.showError()
            else state.view = 'primeFactors'
        },
        engineering: (calculator, action) => {
            const { state } = calculator
            if (state.mode !== 'result' || state.result.pair) return
            const step = action === 'engineering' ? 1 : -1
            if (state.view !== 'engineering') {
                state.view = 'engineering'
                state.engineeringStep = step > 0 ? 0 : -1
            } else {
                state.engineeringStep += step
            }
        },
    }
    COMMANDS.engineeringBack = COMMANDS.engineering

    const digitPressed = (action) => (/^type:[0-9]$/.test(action) ? Number(action.replace('type:', '')) : null)

    function handleSetupKey(action, key, calculator) {
        const { state } = calculator
        if (action === 'allClear' || action === 'openSetup') { state.mode = 'input'; return }
        if (action === 'cursorLeft' || action === 'delete') {
            if (state.menuPage === 'main') state.mode = 'input'
            else state.menuPage = ['fixedDecimals', 'significantDigits'].includes(state.menuPage) ? 'numberFormat' : 'main'
            return
        }
        const digit = digitPressed(action)
        if (digit === null) return

        // Picking an option closes SETUP
        const choose = (change) => {
            change(state.settings)
            state.menuPage = 'main'
            state.mode = 'input'
        }
        const isOneOrTwo = digit === 1 || digit === 2
        switch (state.menuPage) {
            case 'main':
                state.menuPage = [null, 'angleUnit', 'numberFormat', 'fractionStyle', 'resultFormat', 'digitSeparator'][digit] || 'main'
                break
            case 'angleUnit':
                if (digit >= 1 && digit <= 3) choose((settings) => { settings.angleUnit = ['degrees', 'radians', 'gradians'][digit - 1] })
                break
            case 'numberFormat':
                if (isOneOrTwo) choose((settings) => { settings.numberFormat = { style: `normal${digit}`, digits: 0 } })
                else if (digit === 3) state.menuPage = 'fixedDecimals'
                else if (digit === 4) state.menuPage = 'significantDigits'
                break
            case 'fixedDecimals':
                choose((settings) => { settings.numberFormat = { style: 'fixed', digits: digit } })
                break
            case 'significantDigits':
                choose((settings) => { settings.numberFormat = { style: 'scientific', digits: digit } })
                break
            case 'fractionStyle':
                if (isOneOrTwo) choose((settings) => { settings.mixedFractions = digit === 1 })
                break
            case 'resultFormat':
                if (isOneOrTwo) choose((settings) => { settings.resultFormat = digit === 1 ? 'fraction' : 'decimal' })
                break
            case 'digitSeparator':
                if (isOneOrTwo) choose((settings) => { settings.digitSeparator = digit === 1 })
                break
        }
    }

    function numberFormatName({ style, digits }) {
        if (style === 'fixed') return `Fix ${digits}`
        if (style === 'scientific') return `Sci ${digits}`
        return style === 'normal1' ? 'Norm 1' : 'Norm 2'
    }

    function setupMenu({ state }) {
        const { settings } = state
        switch (state.menuPage) {
            case 'angleUnit': return { title: 'Angle Unit', lines: ['1:Degree', '2:Radian', '3:Gradian'] }
            case 'numberFormat': return { title: 'Number Format', lines: ['1:Norm 1  (0.01 > x)', '2:Norm 2  (1E-9 > x)', '3:Fix', '4:Sci'] }
            case 'fixedDecimals': return { title: 'Fix', lines: ['Decimal places?', '[0] ~ [9]'] }
            case 'significantDigits': return { title: 'Sci', lines: ['Significant digits?', '[1] ~ [9], [0] = 10'] }
            case 'fractionStyle': return { title: 'Fraction Result', lines: ['1:ab/c  (mixed)', '2:d/c  (improper)'] }
            case 'resultFormat': return { title: 'Results', lines: ['1:Fraction when exact', '2:Decimal'] }
            case 'digitSeparator': return { title: 'Digit Separator', lines: ['1:On', '2:Off'] }
        }
        return {
            title: 'SETUP',
            lines: [
                `1:Angle Unit  ${ANGLE_UNIT_NAMES[settings.angleUnit]}`,
                `2:Number Format  ${numberFormatName(settings.numberFormat)}`,
                `3:Fraction  ${settings.mixedFractions ? 'ab/c' : 'd/c'}`,
                `4:Results  ${settings.resultFormat === 'fraction' ? 'Fraction' : 'Decimal'}`,
                `5:Separator  ${settings.digitSeparator ? 'On' : 'Off'}`,
            ],
        }
    }

    const MODES = {
        setup: { handleKey: handleSetupKey, menu: setupMenu },
        options: {
            handleKey(action, key, calculator) {
                const { state } = calculator
                if (['allClear', 'openOptions', 'cursorLeft'].includes(action)) { state.mode = state.returnMode; return }
                const digit = digitPressed(action)
                if (digit >= 1 && digit <= HYPERBOLIC_FUNCTIONS.length) {
                    state.mode = state.returnMode
                    calculator.insertToken(HYPERBOLIC_FUNCTIONS[digit - 1])
                }
            },
            menu: () => ({ title: 'Hyperbolic', lines: ['1:sinh  2:cosh  3:tanh', '4:sinh⁻¹  5:cosh⁻¹', '6:tanh⁻¹'] }),
        },
        recall: {
            handleKey(action, key, calculator) {
                const { state } = calculator
                const variable = calculator.variableForKey(key)
                if (variable) {
                    state.mode = state.returnMode
                    calculator.insertToken(variable)
                } else if (action === 'allClear' || action === 'openRecall') {
                    state.mode = state.returnMode
                }
            },
            menu(calculator) {
                const plainSettings = { ...calculator.state.settings, digitSeparator: false }
                const rows = [VARIABLES.slice(0, 3), VARIABLES.slice(3, 6), VARIABLES.slice(6)]
                const describe = (name) =>
                    `${name}=${partsToText(calculator.numberToParts(calculator.state.variables[name], plainSettings))}`
                return { title: 'RECALL', lines: rows.map((row) => row.map(describe).join('  ')) }
            },
        },
    }

    const ScientificCalculator = BasicCalculator.extend({
        tokens: [
            ['timesTenPower', ['timesTenPower'], '×10^'],
            ['operator', ['nPr'], 'P'],
            ['operator', ['nCr'], 'C'],
            ['postfix', ['²', '³', '⁻¹', '!']],
            ['degreeMark', ['°']],
            ['power', ['^(']],
            ['function', [...Object.keys(FUNCTIONS), 'Pol(', 'Rec(']],
            ['comma', [',']],
            ['constant', ['π', 'e', 'Ran#']],
            ['variable', VARIABLES],
        ],
        keys: {
            menu: { normal: 'openSetup', shift: 'openSetup' },
            options: { normal: 'openOptions' },
            cube: { normal: 'type:³' },
            absolute: { normal: 'type:Abs(' },
            logBase: { normal: 'type:logₐ(' },
            squareRoot: { normal: 'type:√(', shift: 'type:∛(' },
            square: { normal: 'type:²' },
            power: { normal: 'template:power', shift: 'template:nthRoot' },
            log: { normal: 'type:log(', shift: 'type:10^(' },
            naturalLog: { normal: 'type:ln(', shift: 'type:e^(' },
            negative: { alpha: 'type:A' },
            degreesMinutesSeconds: { normal: 'degreesMinutesSeconds', shift: 'primeFactors', alpha: 'type:B' },
            reciprocal: { normal: 'type:⁻¹', shift: 'type:!', alpha: 'type:C' },
            sine: { normal: 'type:sin(', shift: 'type:sin⁻¹(', alpha: 'type:D' },
            cosine: { normal: 'type:cos(', shift: 'type:cos⁻¹(', alpha: 'type:E' },
            tangent: { normal: 'type:tan(', shift: 'type:tan⁻¹(', alpha: 'type:F' },
            store: { normal: 'store', shift: 'openRecall' },
            engineering: { normal: 'engineering', shift: 'engineeringBack' },
            closeBracket: { shift: 'type:,', alpha: 'type:x' },
            fractionDecimal: { alpha: 'type:y' },
            memoryPlus: { alpha: 'type:M' },
            multiply: { shift: 'type:nPr' },
            divide: { shift: 'type:nCr' },
            add: { shift: 'type:Pol(' },
            subtract: { shift: 'type:Rec(' },
            0: { shift: 'type:Rnd(' },
            decimalPoint: { shift: 'type:Ran#', alpha: 'type:RanInt#(' },
            timesTenPower: { normal: 'type:timesTenPower', shift: 'type:π', alpha: 'type:e' },
        },
        keyboard: {
            '^': ['power'], '!': ['shift', 'reciprocal'], s: ['sine'], c: ['cosine'], t: ['tangent'],
            l: ['log'], n: ['naturalLog'], r: ['squareRoot'], p: ['shift', 'timesTenPower'], e: ['alpha', 'timesTenPower'],
        },
        variables: VARIABLES,
        binaryOperators: {
            nPr: (n, r, position) => arrangements(n, r, 'nPr', position),
            nCr: (n, r, position) => arrangements(n, r, 'nCr', position),
        },
        powers: {
            '^(': (base, exponent, position) => power(base, exponent, position),
        },
        templates: {
            // x^■: straight after a value it's ^( on that value; otherwise empty boxes for the base and the power
            power: {
                pieces: [['powerOf(', ''], ['raisedTo', '^'], ['powerEnd', '']],
                tokenAfterValue: '^(',
                evaluate: ([base, exponent], position) => power(base, exponent, position),
                html: ([base, exponent]) => `${base}<sup class="power">${exponent}</sup>`,
            },
            // ■√□: the small index first, then what's under the root. 4 then ■√ uses 4 as the index.
            nthRoot: {
                pieces: [['root(', ''], ['rootOf', 'ˣ√'], ['rootEnd', '']],
                usesNumberBefore: true,
                evaluate: ([index, radicand], position) => nthRoot(index, radicand, position),
                html: ([index, radicand]) =>
                    `<span class="nth-root"><sup class="root-index">${index}</sup>` +
                    `<span class="square-root">√<span class="radicand">${radicand}</span></span></span>`,
            },
        },
        postfixOperators: {
            '²': (value) => value * value,
            '³': (value) => value * value * value,
            '⁻¹': (value, position) => (value === 0 ? throwMathError(position) : 1 / value),
            '!': (value, position) => factorial(value, position),
        },
        constants: {
            'π': () => Math.PI,
            e: () => Math.E,
            'Ran#': (context) => Math.floor(context.random() * 1000) / 1000,
        },
        functions: FUNCTIONS,
        afterNumber: readDegreesMinutesSeconds,
        wholeExpression: readPolarOrRectangular,
        renderers: RENDERERS,
        settings: { angleUnit: 'degrees' },
        readSettings(saved, settings) {
            if (ANGLE_UNIT_NAMES[saved.angleUnit]) settings.angleUnit = saved.angleUnit
        },
        environment: (settings) => ({ angleUnit: settings.angleUnit }),
        commands: COMMANDS,
        modes: MODES,
        views: {
            degreesMinutesSeconds: (value) => [textPart(toDegreesMinutesSeconds(value))],
            engineering: (value, calculator) => engineeringParts(value, calculator.state.engineeringStep, calculator.state.settings),
            primeFactors: (value) => primeFactorParts(value),
        },
        // DMS in, DMS out
        viewForNewAnswer: (tokens, result) => (tokens.includes('°') && !result.pair ? 'degreesMinutesSeconds' : null),
        indicators: ({ state }) => ({
            storing: Boolean(state.nextKeyHandler && state.nextKeyHandler.name === 'store'),
            recalling: state.mode === 'recall',
            angleUnit: ANGLE_UNIT_LETTERS[state.settings.angleUnit],
        }),
    })

    const api = { ...ScientificCalculator, CalculatorError, toDegreesMinutesSeconds, primeFactors }
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.ScientificCalculator = api
})(globalThis)
