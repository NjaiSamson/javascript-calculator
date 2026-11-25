/**
 * The basic calculator: typing and editing, + − × ÷, brackets, (−), %, fractions,
 * Ans, M+ and M−, history and errors.
 *
 * scientific-calculator.js builds on it with extend(), which takes extra tokens, keys,
 * maths, templates, commands, menus and answer views. See buildCalculator() for the list.
 */
(function (root) {
    'use strict'

    const Helpers = typeof require === 'function' ? require('./calculator-helpers.js') : root.CalculatorHelpers
    const {
        CalculatorError, throwMathError, roundToPrecision, ensureValid, toFraction, escapeHtml, textPart, lineBreakPart,
        numberToParts, fractionToParts, partsToText, partsToHtml,
    } = Helpers

    const LONGEST_EXPRESSION = 99       // tokens
    const HISTORY_LENGTH = 30
    const UNDO_STEPS = 50

    // Pressed first, these carry on from Ans: + 5 becomes Ans+5
    const KINDS_THAT_CONTINUE = ['operator', 'power', 'postfix']
    // After these, − means a negative sign
    const KINDS_BEFORE_A_NUMBER = [
        'operator', 'negative', 'power', 'function', 'openBracket', 'comma', 'timesTenPower',
        'templateStart', 'templateSeparator',
    ]
    // A value ends with one of these, so x^■ straight after it raises that value
    const KINDS_THAT_END_A_VALUE = ['digit', 'decimalPoint', 'closeBracket', 'constant', 'variable', 'postfix', 'templateEnd', 'degreeMark']
    const TEMPLATE_PIECE_KINDS = ['templateStart', 'templateSeparator', 'templateEnd']

    const BASIC = {
        // [kind, ids, text shown]. Every key press adds one token, so DEL removes "sin(" in one go.
        tokens: [
            ['digit', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']],
            ['decimalPoint', ['.']],
            ['operator', ['+', '−', '×', '÷']],
            ['negative', ['negative'], '-'],
            ['postfix', ['%']],
            ['openBracket', ['(']],
            ['closeBracket', [')']],
            ['constant', ['Ans']],
        ],
        // Templates have boxes to fill in. Their pieces are tokens: a start, separators between boxes, and an end.
        templates: {
            fraction: {
                pieces: [['fraction(', ''], ['fractionBar', '⌟'], ['fractionEnd', '']],
                usesNumberBefore: true,     // 3 then ⊟ gives 3 over □
                verticalBoxes: [0, 1],      // ▲ goes to the top box, ▼ to the bottom
                evaluate: ([top, bottom], position) => (bottom === 0 ? throwMathError(position) : top / bottom),
                html: ([top, bottom]) => fractionHtml(top, bottom),
            },
            mixedFraction: {
                pieces: [['mixed(', ''], ['mixedWhole', '⌟'], ['mixedBar', '⌟'], ['mixedEnd', '']],
                usesNumberBefore: true,
                verticalBoxes: [1, 2],
                evaluate: ([whole, top, bottom], position) => {
                    if (bottom === 0) throwMathError(position)
                    return whole < 0 ? whole - top / bottom : whole + top / bottom
                },
                html: ([whole, top, bottom]) => `<span class="fraction-whole">${whole}</span>${fractionHtml(top, bottom)}`,
            },
        },
        // What each key does on its own, after SHIFT and after ALPHA.
        // 'type:x' types token x, 'template:name' inserts a template, anything else is a command.
        keys: {
            shift: {},
            alpha: {},
            up: { normal: 'historyBack' },
            down: { normal: 'historyForward' },
            left: { normal: 'cursorLeft' },
            right: { normal: 'cursorRight' },
            on: { normal: 'powerOn' },
            fraction: { normal: 'template:fraction', shift: 'template:mixedFraction' },
            negative: { normal: 'type:negative' },
            openBracket: { normal: 'type:(' },
            closeBracket: { normal: 'type:)' },
            fractionDecimal: { normal: 'fractionDecimal', shift: 'mixedFraction' },
            memoryPlus: { normal: 'memoryPlus', shift: 'memoryMinus' },
            7: { normal: 'type:7' },
            8: { normal: 'type:8' },
            9: { normal: 'type:9', shift: 'confirmReset' },
            delete: { normal: 'delete', shift: 'toggleOverwrite', alpha: 'undo' },
            allClear: { normal: 'allClear', shift: 'powerOff' },
            4: { normal: 'type:4' },
            5: { normal: 'type:5' },
            6: { normal: 'type:6' },
            multiply: { normal: 'type:×' },
            divide: { normal: 'type:÷' },
            1: { normal: 'type:1' },
            2: { normal: 'type:2' },
            3: { normal: 'type:3' },
            add: { normal: 'type:+' },
            subtract: { normal: 'type:−' },
            0: { normal: 'type:0' },
            decimalPoint: { normal: 'type:.' },
            answer: { normal: 'type:Ans', shift: 'type:%' },
            equals: { normal: 'equals', shift: 'approximate' },
        },
        keyboard: {
            '.': ['decimalPoint'], ',': ['decimalPoint'], '+': ['add'], '-': ['subtract'],
            '*': ['multiply'], x: ['multiply'], X: ['multiply'], '/': ['divide'],
            '(': ['openBracket'], ')': ['closeBracket'], '%': ['shift', 'answer'],
            Enter: ['equals'], '=': ['equals'], Backspace: ['delete'], Escape: ['allClear'], Delete: ['allClear'],
            ArrowLeft: ['left'], ArrowRight: ['right'], ArrowUp: ['up'], ArrowDown: ['down'], a: ['answer'],
        },
        postfixOperators: { '%': (value) => value / 100 },
        settings: {
            numberFormat: { style: 'normal2', digits: 0 },
            resultFormat: 'fraction',
            mixedFractions: false,
            digitSeparator: true,
        },
    }

    function fractionHtml(top, bottom) {
        return `<span class="fraction"><span class="fraction-numerator">${top}</span>` +
            `<span class="fraction-denominator">${bottom}</span></span>`
    }

    const EXTENSION_TABLES = [
        'keyboard', 'binaryOperators', 'powers', 'postfixOperators', 'constants', 'functions',
        'templates', 'renderers', 'commands', 'modes', 'views', 'settings',
    ]

    function combineWithBasic(extension) {
        const config = { ...extension }
        EXTENSION_TABLES.forEach((name) => { config[name] = { ...BASIC[name], ...extension[name] } })
        config.tokens = [...BASIC.tokens, ...(extension.tokens || [])]
        config.keys = {}
        for (const keys of [BASIC.keys, extension.keys || {}]) {
            for (const [key, layers] of Object.entries(keys)) config.keys[key] = { ...config.keys[key], ...layers }
        }
        config.variables = [...new Set([...(extension.variables || []), 'M'])]
        return config
    }

    // Joins digits, decimal points and ×10^ into numbers
    function groupNumbers(tokens, kindOf) {
        const lexemes = []
        let i = 0
        const kindAt = (index) => (index < tokens.length ? kindOf(tokens[index]) : null)
        while (i < tokens.length) {
            const kind = kindAt(i)
            if (kind === 'digit' || kind === 'decimalPoint' || kind === 'timesTenPower') {
                const start = i
                let mantissa = ''
                while (kindAt(i) === 'digit' || kindAt(i) === 'decimalPoint') mantissa += tokens[i++]
                if (mantissa.split('.').length > 2) throw new CalculatorError('Syntax', start + mantissa.lastIndexOf('.'))
                let numberText = mantissa === '.' ? '0' : mantissa || '1'
                if (tokens[i] === 'timesTenPower') {
                    i++
                    let sign = ''
                    if (tokens[i] === 'negative' || tokens[i] === '−') { sign = '-'; i++ }
                    let exponentDigits = ''
                    while (kindAt(i) === 'digit') exponentDigits += tokens[i++]
                    if (!exponentDigits) throw new CalculatorError('Syntax', i)
                    numberText += 'e' + sign + exponentDigits
                }
                lexemes.push({ type: 'number', value: Number(numberText), position: start })
                continue
            }
            lexemes.push({ type: kind, value: tokens[i], position: i })
            i++
        }
        return lexemes
    }

    /**
     * Finds the templates in an expression, inner ones included.
     * Each is { name, start, separators, end } as token positions, plus its boxes as [from, to] ranges.
     */
    function findTemplates(tokens, kindOf, templateNameOf) {
        const found = []
        const open = []
        tokens.forEach((id, index) => {
            const kind = kindOf(id)
            if (kind === 'templateStart') {
                open.push({ name: templateNameOf[id], start: index, separators: [], end: null })
            } else if (kind === 'templateSeparator' && open.length) {
                open[open.length - 1].separators.push(index)
            } else if (kind === 'templateEnd' && open.length) {
                const template = open.pop()
                template.end = index
                const edges = [template.start, ...template.separators, template.end]
                template.boxes = edges.slice(0, -1).map((edge, box) => [edge + 1, edges[box + 1]])
                found.push(template)
            }
        })
        return found
    }

    function makeEvaluator(config, kindOf, templateNameOf) {
        /**
         * Works out an expression. Priority, highest first: brackets, functions and templates,
         * postfix (x² %), powers, implied multiplication (2π), (−), nPr nCr, × ÷, then + −.
         * @returns {{ value: number } | { pair: number[], labels: string[], saveTo?: object }}
         * @throws {CalculatorError}
         */
        return function evaluate(tokens, environment = {}) {
            const context = {
                answer: 0,
                variables: {},
                random: Math.random,
                numberFormat: { style: 'normal2', digits: 0 },
                ...environment,
            }
            const lexemes = groupNumbers(tokens, kindOf)
            let i = 0

            const isAt = (type, value) =>
                i < lexemes.length && lexemes[i].type === type && (value === undefined || lexemes[i].value === value)
            const currentPosition = () => (i < lexemes.length ? lexemes[i].position : tokens.length)
            const throwSyntaxError = (position = currentPosition()) => { throw new CalculatorError('Syntax', position) }

            // The grammar, lowest priority first
            function sum() {
                let value = product()
                while (isAt('operator', '+') || isAt('operator', '−')) {
                    const { value: operator, position } = lexemes[i++]
                    const right = product()
                    value = ensureValid(operator === '+' ? value + right : value - right, position)
                }
                return value
            }

            function product() {
                let value = arrangement()
                while (isAt('operator', '×') || isAt('operator', '÷')) {
                    const { value: operator, position } = lexemes[i++]
                    const right = arrangement()
                    if (operator === '÷' && right === 0) throw new CalculatorError('Math', position)
                    value = ensureValid(operator === '×' ? value * right : value / right, position)
                }
                return value
            }

            function arrangement() {
                let value = negation()
                while (isAt('operator') && config.binaryOperators[lexemes[i].value]) {
                    const { value: operator, position } = lexemes[i++]
                    value = ensureValid(config.binaryOperators[operator](value, negation(), position, context), position)
                }
                return value
            }

            function negation() {
                if (isAt('negative')) { i++; return -negation() }
                return impliedProduct()
            }

            const startsAValue = () =>
                isAt('number') || isAt('constant') || isAt('variable') || isAt('openBracket') || isAt('function') || isAt('templateStart')

            function impliedProduct() {
                let value = powers()
                while (startsAValue()) {
                    const position = currentPosition()
                    value = ensureValid(value * powers(), position)
                }
                return value
            }

            function powers() {
                let value = postfix(primary())
                while (isAt('power')) {
                    const { value: operator, position } = lexemes[i++]
                    const inside = sum()
                    closeBracket()
                    value = postfix(ensureValid(config.powers[operator](value, inside, position, context), position))
                }
                return value
            }

            function postfix(value) {
                while (isAt('postfix')) {
                    const { value: operator, position } = lexemes[i++]
                    value = ensureValid(config.postfixOperators[operator](value, position, context), position)
                }
                return value
            }

            // Closing brackets can be left off at the end of the expression or of a template's box
            const atEndOfBox = () => isAt('templateSeparator') || isAt('templateEnd')
            function closeBracket() {
                if (isAt('closeBracket')) i++
                else if (i < lexemes.length && !atEndOfBox()) throwSyntaxError()
            }

            // Reads each box of a template in turn. Every box must be filled in.
            function template() {
                const { value: startId, position } = lexemes[i++]
                const definition = config.templates[templateNameOf[startId]]
                const boxValues = []
                const boxCount = definition.pieces.length - 1
                for (let box = 0; box < boxCount; box++) {
                    boxValues.push(sum())
                    const isLastBox = box === boxCount - 1
                    if (!isLastBox) {
                        if (isAt('templateSeparator')) i++
                        else throwSyntaxError()
                    } else if (isAt('templateEnd')) {
                        i++
                    } else if (i < lexemes.length) {
                        throwSyntaxError()
                    }
                }
                return ensureValid(definition.evaluate(boxValues, position, context), position)
            }

            function primary() {
                if (i >= lexemes.length) throwSyntaxError()
                const lexeme = lexemes[i]
                if (lexeme.type === 'number') {
                    i++
                    return config.afterNumber ? config.afterNumber(lexeme.value, reader) : lexeme.value
                }
                if (lexeme.type === 'constant') {
                    i++
                    return lexeme.value === 'Ans' ? context.answer : config.constants[lexeme.value](context)
                }
                if (lexeme.type === 'variable') {
                    i++
                    return context.variables[lexeme.value] || 0
                }
                if (lexeme.type === 'openBracket') {
                    i++
                    const value = sum()
                    closeBracket()
                    return value
                }
                if (lexeme.type === 'templateStart') return template()
                const mathsFunction = lexeme.type === 'function' && config.functions[lexeme.value]
                if (mathsFunction) {
                    i++
                    const args = [sum()]
                    while (isAt('comma')) { i++; args.push(sum()) }
                    closeBracket()
                    if (args.length !== (mathsFunction.argumentCount || 1)) throwSyntaxError(lexeme.position)
                    return ensureValid(mathsFunction.run(args, lexeme.position, context), lexeme.position)
                }
                return throwSyntaxError(lexeme.position)
            }

            // What extensions get to read the expression with
            const reader = {
                isAt,
                throwSyntaxError,
                readSum: sum,
                closeBracket,
                take: () => lexemes[i++],
                peek: (ahead = 0) => lexemes[i + ahead],
                get finished() { return i >= lexemes.length },
                endPosition: tokens.length,
            }

            if (lexemes.length === 0) throwSyntaxError(0)
            const wholeResult = config.wholeExpression && config.wholeExpression(reader, context)
            if (wholeResult) return wholeResult

            const value = sum()
            if (i < lexemes.length) throwSyntaxError()
            return { value: ensureValid(roundToPrecision(ensureValid(value, tokens.length)), tokens.length) }
        }
    }

    /**
     * Builds a calculator from the basic parts plus an extension. An extension can add:
     * - tokens, keys, keyboard and variables
     * - maths: binaryOperators (nPr), powers (^), postfixOperators (x²), constants (π),
     *   functions (sin), afterNumber(value, reader), and wholeExpression(reader, context) for Pol(
     * - templates with boxes to fill in (pieces, evaluate, html, and optionally usesNumberBefore,
     *   verticalBoxes and tokenAfterValue)
     * - renderers for drawing tokens on screen
     * - settings, readSettings(saved, settings) and environment(settings)
     * - commands, modes (with handleKey() and menu()), views, viewForNewAnswer() and indicators()
     */
    function buildCalculator(extension = {}) {
        const config = combineWithBasic(extension)

        // Template pieces become tokens too: a start, separators and an end
        const templateNameOf = {}
        Object.entries(config.templates).forEach(([name, definition]) => {
            const ids = definition.pieces.map(([id]) => id)
            templateNameOf[ids[0]] = name
            config.tokens.push(
                ['templateStart', [ids[0]], definition.pieces[0][1]],
                ...definition.pieces.slice(1, -1).map(([id, text]) => ['templateSeparator', [id], text]),
                ['templateEnd', [ids[ids.length - 1]], definition.pieces[ids.length - 1][1]],
            )
        })

        const TOKENS = {}
        config.tokens.forEach(([kind, ids, text]) => ids.forEach((id) => { TOKENS[id] = { id, kind, text: text === undefined ? id : text } }))
        const KEY_ACTIONS = config.keys
        const kindOf = (id) => TOKENS[id].kind
        const evaluate = makeEvaluator(config, kindOf, templateNameOf)
        const templatesIn = (tokens) => findTemplates(tokens, kindOf, templateNameOf)

        // STO and RECALL pick a variable by its key, without ALPHA
        const VARIABLE_FOR_KEY = {}
        Object.entries(KEY_ACTIONS).forEach(([key, layers]) => {
            const variable = layers.alpha && layers.alpha.replace('type:', '')
            if (config.variables.includes(variable)) VARIABLE_FOR_KEY[key] = variable
        })

        /** Turns a KeyboardEvent.key into the calculator keys to press, or null. */
        function calculatorKeysFor(keyboardKey) {
            if (/^[0-9]$/.test(keyboardKey)) return [keyboardKey]
            return Object.prototype.hasOwnProperty.call(config.keyboard, keyboardKey) ? config.keyboard[keyboardKey] : null
        }

        const defaultSettings = () => JSON.parse(JSON.stringify(config.settings))
        const defaultVariables = () => Object.fromEntries(config.variables.map((name) => [name, 0]))

        /** Makes a calculator. Tests pass `random` to fix the random numbers. */
        function createCalculator(options = {}) {
            const random = options.random || Math.random
            const state = {
                settings: defaultSettings(),
                variables: defaultVariables(),
                answer: 0,
                history: [],                // { tokens, result }
                historyIndex: null,
                poweredOn: true,
                shiftOn: false,
                alphaOn: false,
                mode: 'input',              // input | result | error | confirmReset, plus extension modes
                returnMode: 'input',
                tokens: [],
                cursor: 0,
                overwriteMode: false,
                undoStack: [],
                result: null,
                view: 'auto',               // auto | decimal | fraction, plus extension views
                showMixed: false,
                answerTitle: null,          // shown instead of the expression, e.g. "Ans→A"
                error: null,
                nextKeyHandler: null,       // { name, handle(key) }: the next key goes here, as after STO
            }

            function clearInput() {
                state.tokens = []
                state.cursor = 0
                state.mode = 'input'
                state.result = null
                state.answerTitle = null
                state.error = null
                state.nextKeyHandler = null
                state.historyIndex = null
                state.undoStack = []
            }

            function showError(kind = 'Math') {
                state.mode = 'error'
                state.error = { kind, position: state.tokens.length }
            }

            function saveUndoStep() {
                state.undoStack.push({ tokens: state.tokens.slice(), cursor: state.cursor })
                if (state.undoStack.length > UNDO_STEPS) state.undoStack.shift()
            }

            function environment() {
                const extra = config.environment ? config.environment(state.settings) : {}
                return {
                    variables: state.variables,
                    answer: state.answer,
                    random,
                    numberFormat: state.settings.numberFormat,
                    ...extra,
                }
            }

            function showNewResult(result, view) {
                state.result = result
                state.mode = 'result'
                state.view = view
                state.showMixed = state.settings.mixedFractions
                state.answerTitle = null
            }

            // Returns false if it ended in an error
            function calculate(startingView = 'auto') {
                if (state.tokens.length === 0) return false
                let result
                try {
                    result = evaluate(state.tokens, environment())
                } catch (error) {
                    if (!(error instanceof CalculatorError)) throw error
                    state.mode = 'error'
                    state.error = { kind: error.kind, position: Math.min(error.position, state.tokens.length) }
                    return false
                }
                state.answer = result.pair ? result.pair[0] : result.value
                if (result.saveTo) Object.assign(state.variables, result.saveTo)
                state.history.push({ tokens: state.tokens.slice(), result })
                if (state.history.length > HISTORY_LENGTH) state.history.shift()
                state.historyIndex = state.history.length - 1     // so ▲ starts at the one before
                const preferredView = startingView === 'auto' && config.viewForNewAnswer
                    ? config.viewForNewAnswer(state.tokens, result)
                    : null
                showNewResult(result, preferredView || startingView)
                return true
            }

            const resultValue = () => (state.result.pair ? state.result.pair[0] : state.result.value)
            const canShowAsFraction = () => !state.result.pair && toFraction(state.result.value) !== null

            function currentView() {
                if (state.view !== 'auto') return state.view
                return state.settings.resultFormat === 'fraction' && canShowAsFraction() ? 'fraction' : 'decimal'
            }

            const isTemplatePiece = (id) => id !== undefined && TEMPLATE_PIECE_KINDS.includes(kindOf(id))
            const isNumberToken = (id) => id !== undefined && (kindOf(id) === 'digit' || kindOf(id) === 'decimalPoint')
            const valueEndsAtCursor = () => {
                const tokenBefore = state.tokens[state.cursor - 1]
                return tokenBefore !== undefined && KINDS_THAT_END_A_VALUE.includes(kindOf(tokenBefore))
            }

            function insertToken(id) {
                if (state.mode === 'result') {
                    // Operators carry on from the answer, anything else starts afresh
                    const carriesOn = KINDS_THAT_CONTINUE.includes(kindOf(id))
                    clearInput()
                    if (carriesOn) { state.tokens = ['Ans']; state.cursor = 1 }
                }
                if (state.mode !== 'input') return

                // − where a number is expected is a negative sign, as in 5×−3
                if (id === '−') {
                    const tokenBefore = state.tokens[state.cursor - 1]
                    if (tokenBefore === undefined || KINDS_BEFORE_A_NUMBER.includes(kindOf(tokenBefore))) id = 'negative'
                }
                if (state.tokens.length === 0 && KINDS_THAT_CONTINUE.includes(kindOf(id))) {
                    state.tokens = ['Ans']
                    state.cursor = 1
                }
                // Typing over never replaces part of a template
                const replacing = state.overwriteMode && state.cursor < state.tokens.length && !isTemplatePiece(state.tokens[state.cursor])
                if (state.tokens.length >= LONGEST_EXPRESSION && !replacing) return

                saveUndoStep()
                if (replacing) state.tokens[state.cursor] = id
                else state.tokens.splice(state.cursor, 0, id)
                state.cursor++
            }

            /**
             * Inserts an empty template, such as a fraction, with the cursor in its first box.
             * Some templates use a number typed just before the cursor as their first box instead.
             */
            function insertTemplate(name) {
                const definition = config.templates[name]
                // x^■ straight after a value raises that value, like 2^(3)
                if (definition.tokenAfterValue && state.mode === 'input' && valueEndsAtCursor()) {
                    return insertToken(definition.tokenAfterValue)
                }
                if (state.mode === 'result') clearInput()      // a template starts a new calculation
                if (state.mode !== 'input') return
                const pieces = definition.pieces.map(([id]) => id)
                if (state.tokens.length + pieces.length > LONGEST_EXPRESSION) return
                saveUndoStep()

                let numberStart = state.cursor
                if (definition.usesNumberBefore) {
                    while (isNumberToken(state.tokens[numberStart - 1])) numberStart--
                }
                const [start, ...rest] = pieces
                if (numberStart < state.cursor) {
                    // The number goes in the first box, and the cursor moves on to the second
                    state.tokens.splice(numberStart, 0, start)
                    state.tokens.splice(state.cursor + 1, 0, ...rest)
                    state.cursor += 2
                } else {
                    state.tokens.splice(state.cursor, 0, ...pieces)
                    state.cursor += 1
                }
            }

            const templateOfPiece = (index) => templatesIn(state.tokens)
                .find((template) => [template.start, ...template.separators, template.end].includes(index))

            function deleteToken() {
                const target = state.overwriteMode && state.cursor < state.tokens.length ? state.cursor : state.cursor - 1
                if (target < 0) return

                // DEL on part of a template removes it if all its boxes are empty, and otherwise steps into it
                if (isTemplatePiece(state.tokens[target])) {
                    const template = templateOfPiece(target)
                    const pieceCount = template && template.separators.length + 2
                    if (template && template.end - template.start + 1 === pieceCount) {
                        saveUndoStep()
                        state.tokens.splice(template.start, pieceCount)
                        state.cursor = template.start
                    } else if (target === state.cursor - 1) {
                        state.cursor--
                    }
                    return
                }

                saveUndoStep()
                state.tokens.splice(target, 1)
                if (target === state.cursor - 1) state.cursor--
            }

            // ▲ and ▼ move between the top and bottom of a fraction. Returns false if the cursor isn't in one.
            function moveBetweenBoxes(direction) {
                const enclosing = templatesIn(state.tokens)
                    .filter((template) => config.templates[template.name].verticalBoxes)
                    .filter((template) => template.start < state.cursor && state.cursor <= template.end)
                    .sort((first, second) => second.start - first.start)[0]     // the innermost
                if (!enclosing) return false
                const [topBox, bottomBox] = config.templates[enclosing.name].verticalBoxes
                const currentBox = enclosing.boxes.findIndex(([from, to]) => from <= state.cursor && state.cursor <= to)
                if (direction === 'down' && currentBox !== bottomBox) state.cursor = enclosing.boxes[bottomBox][1]
                else if (direction === 'up' && currentBox === bottomBox) state.cursor = enclosing.boxes[topBox][1]
                return true
            }

            function editAt(position) {
                state.mode = 'input'
                state.result = null
                state.answerTitle = null
                state.error = null
                state.historyIndex = null
                state.cursor = Math.max(0, Math.min(position, state.tokens.length))
            }

            function showHistoryEntry(index) {
                const entry = state.history[index]
                state.historyIndex = index
                state.tokens = entry.tokens.slice()
                showNewResult(entry.result, 'auto')
            }

            function browseHistory(step) {
                if (!state.history.length) return
                if (state.historyIndex === null) {
                    if (step < 0) showHistoryEntry(state.history.length - 1)
                    return
                }
                const nextIndex = state.historyIndex + step
                if (nextIndex >= 0 && nextIndex < state.history.length) showHistoryEntry(nextIndex)
            }

            // STO, M+ and M− work out what's typed first
            function valueForMemory() {
                if (state.mode === 'result') return { ok: true, value: resultValue(), title: 'Ans' }
                if (state.mode !== 'input') return { ok: false }
                if (!state.tokens.length) return { ok: true, value: state.answer, title: 'Ans' }
                const typed = expressionText(state.tokens)
                return calculate() ? { ok: true, value: resultValue(), title: typed } : { ok: false }
            }

            function showSingleValue(value, title) {
                if (state.mode !== 'result') state.tokens = []
                showNewResult({ value }, 'auto')
                state.answerTitle = title
                state.historyIndex = null
            }

            function addToMemory(sign) {
                const target = valueForMemory()
                if (!target.ok) return
                const total = roundToPrecision(state.variables.M + sign * target.value)
                if (!Number.isFinite(total) || Math.abs(total) >= Helpers.LARGEST_NUMBER) return showError()
                state.variables.M = total
                state.answer = target.value
                showSingleValue(target.value, `${target.title}${sign > 0 ? 'M+' : 'M−'}`)
            }

            function resetEverything() {
                state.settings = defaultSettings()
                state.variables = defaultVariables()
                state.answer = 0
                state.history = []
                clearInput()
            }

            // What extension commands, modes and views get to work with
            const calculator = {
                state,
                insertToken,
                insertTemplate,
                calculate,
                clearInput,
                editAt,
                showSingleValue,
                showError,
                valueForMemory,
                variableForKey: (key) => VARIABLE_FOR_KEY[key],
                numberToParts: (value, settings = state.settings) => numberToParts(value, settings),
            }

            function runAction(action, key) {
                if (state.nextKeyHandler) {
                    const { handle } = state.nextKeyHandler
                    state.nextKeyHandler = null
                    handle(key)
                    return
                }

                if (action === 'powerOn') return clearInput()
                if (action === 'powerOff') { clearInput(); state.poweredOn = false; return }

                if (state.mode === 'confirmReset') {
                    if (action === 'equals') resetEverything()
                    else if (action === 'allClear') clearInput()
                    return
                }
                if (state.mode === 'error') {
                    if (action === 'allClear') clearInput()
                    else if (['cursorLeft', 'cursorRight', 'delete'].includes(action)) editAt(state.error.position)
                    return
                }
                const extensionMode = config.modes[state.mode]
                if (extensionMode) return extensionMode.handleKey(action, key, calculator)

                if (action.startsWith('type:')) return insertToken(action.replace('type:', ''))
                if (action.startsWith('template:')) return insertTemplate(action.replace('template:', ''))
                if (config.commands[action]) return config.commands[action](calculator, action)

                const typing = state.mode === 'input'
                switch (action) {
                    case 'allClear': clearInput(); break
                    case 'equals': if (typing) calculate(); break
                    case 'approximate':
                        if (typing) calculate('decimal')
                        else state.view = 'decimal'
                        break
                    case 'delete': if (typing) deleteToken(); break
                    case 'toggleOverwrite': state.overwriteMode = !state.overwriteMode; break
                    case 'undo':
                        if (typing && state.undoStack.length) ({ tokens: state.tokens, cursor: state.cursor } = state.undoStack.pop())
                        break
                    case 'cursorLeft':
                        if (!typing) editAt(state.tokens.length)
                        else if (state.tokens.length) state.cursor = state.cursor === 0 ? state.tokens.length : state.cursor - 1
                        break
                    case 'cursorRight':
                        if (!typing) editAt(0)
                        else if (state.tokens.length) state.cursor = state.cursor === state.tokens.length ? 0 : state.cursor + 1
                        break
                    case 'historyBack':
                        if (!(typing && moveBetweenBoxes('up'))) browseHistory(-1)
                        break
                    case 'historyForward':
                        if (!(typing && moveBetweenBoxes('down'))) browseHistory(1)
                        break
                    case 'confirmReset': state.mode = 'confirmReset'; break
                    case 'memoryPlus': addToMemory(1); break
                    case 'memoryMinus': addToMemory(-1); break
                    case 'fractionDecimal':
                        if (typing) calculate('decimal')
                        else if (!state.result.pair) state.view = currentView() === 'decimal' && canShowAsFraction() ? 'fraction' : 'decimal'
                        break
                    case 'mixedFraction':
                        if (!typing && currentView() === 'fraction') state.showMixed = !state.showMixed
                        break
                }
            }

            function expressionText(tokens) {
                return tokens.map((id) => TOKENS[id].text).join('')
            }

            // Draws the expression as it would look on paper. cursorAt is -1 for no cursor.
            function expressionHtml(tokens, cursorAt) {
                const cursorHtml = `<span class="cursor${state.overwriteMode ? ' overwrite' : ''}"></span>`
                let cursorDrawn = false
                const cursorIfAt = (index) => {
                    if (index !== cursorAt || cursorDrawn) return ''
                    cursorDrawn = true
                    return cursorHtml
                }

                const closingBracketOf = {}
                const openBrackets = []
                tokens.forEach((id, index) => {
                    const kind = kindOf(id)
                    if (kind === 'function' || kind === 'power' || kind === 'openBracket') openBrackets.push(index)
                    else if (kind === 'closeBracket' && openBrackets.length) closingBracketOf[openBrackets.pop()] = index
                })
                const closeOf = (index) => (closingBracketOf[index] !== undefined ? closingBracketOf[index] : tokens.length)

                const templateStartingAt = {}
                templatesIn(tokens).forEach((template) => { templateStartingAt[template.start] = template })

                const tokenHtml = (id) => {
                    const text = id === 'negative' ? '−' : escapeHtml(TOKENS[id].text)
                    return `<span class="token${id === 'negative' ? ' negative-sign' : ''}">${text}</span>`
                }
                // A box shows its tokens and the cursor if it's at the end, or an empty □ to fill in
                const box = (from, to) => {
                    const inside = drawRange(from, to)
                    return inside ? inside + cursorIfAt(to) : cursorIfAt(to) + '<span class="placeholder"></span>'
                }
                const drawing = { tokens, kindOf, cursorIfAt, box, closeOf, drawRange: (from, to) => drawRange(from, to) }

                function drawRange(from, to) {
                    let html = ''
                    let index = from
                    while (index < to) {
                        const id = tokens[index]

                        const template = templateStartingAt[index]
                        if (template && template.end < to) {
                            const boxesHtml = template.boxes.map(([boxFrom, boxTo]) => box(boxFrom, boxTo))
                            html += cursorIfAt(index) + config.templates[template.name].html(boxesHtml)
                            index = template.end + 1
                            continue
                        }

                        const renderer = config.renderers[id]
                        if (renderer) {
                            const drawn = renderer(drawing, index, to)
                            html += drawn.html
                            index = drawn.next
                            continue
                        }

                        html += cursorIfAt(index) + tokenHtml(id)
                        index++
                    }
                    return html
                }

                return drawRange(0, tokens.length) + cursorIfAt(tokens.length)
            }

            function answerParts() {
                const { result } = state
                if (result.pair) {
                    return [
                        textPart(result.labels[0] + '='), ...numberToParts(result.pair[0], state.settings), lineBreakPart(),
                        textPart(result.labels[1] + '='), ...numberToParts(result.pair[1], state.settings),
                    ]
                }
                const view = currentView()
                if (view === 'fraction') return fractionToParts(result.value, state.showMixed)
                if (config.views[view]) return config.views[view](result.value, calculator)
                return numberToParts(result.value, state.settings)
            }

            function currentMenu() {
                if (state.mode === 'confirmReset') {
                    return { title: 'Reset All?', lines: ['Settings, memory', 'and history', '[=] : Yes', '[AC] : Cancel'] }
                }
                if (state.mode === 'error') {
                    return { title: `${state.error.kind} ERROR`, lines: ['[AC] :Cancel', '[◀][▶]:Goto'] }
                }
                const extensionMode = config.modes[state.mode]
                return extensionMode ? extensionMode.menu(calculator) : null
            }

            function getDisplay() {
                const canBrowse = state.mode === 'input' || state.mode === 'result'
                const indicators = {
                    shift: state.shiftOn,
                    alpha: state.alphaOn,
                    memory: state.variables.M !== 0,
                    fixed: state.settings.numberFormat.style === 'fixed',
                    scientific: state.settings.numberFormat.style === 'scientific',
                    olderHistory: canBrowse && state.history.length > 0 && (state.historyIndex === null || state.historyIndex > 0),
                    newerHistory: state.historyIndex !== null && state.historyIndex < state.history.length - 1,
                    ...(config.indicators ? config.indicators(calculator) : {}),
                }
                const blank = { expressionText: '', expressionHtml: '', answerText: '', answerHtml: '', menu: null }
                if (!state.poweredOn) return { poweredOn: false, screen: 'off', indicators, ...blank }

                const menu = currentMenu()
                if (menu) return { poweredOn: true, screen: 'menu', indicators, ...blank, menu }

                if (state.mode === 'result') {
                    const parts = answerParts()
                    const titled = state.answerTitle !== null
                    return {
                        poweredOn: true,
                        screen: 'calculation',
                        indicators,
                        expressionText: titled ? state.answerTitle : expressionText(state.tokens),
                        expressionHtml: titled ? escapeHtml(state.answerTitle) : expressionHtml(state.tokens, -1),
                        answerText: partsToText(parts),
                        answerHtml: partsToHtml(parts),
                        menu: null,
                    }
                }

                return {
                    poweredOn: true,
                    screen: 'calculation',
                    indicators,
                    expressionText: expressionText(state.tokens),
                    expressionHtml: expressionHtml(state.tokens, state.cursor),
                    answerText: '',
                    answerHtml: '',
                    menu: null,
                }
            }

            function importState(saved) {
                if (!saved || typeof saved !== 'object') return
                const savedSettings = saved.settings || {}
                const format = savedSettings.numberFormat
                const validFormat = format && Number.isInteger(format.digits) && format.digits >= 0 && format.digits <= 9 &&
                    ['normal1', 'normal2', 'fixed', 'scientific'].includes(format.style)
                if (validFormat) state.settings.numberFormat = { style: format.style, digits: format.digits }
                if (['fraction', 'decimal'].includes(savedSettings.resultFormat)) state.settings.resultFormat = savedSettings.resultFormat
                if (typeof savedSettings.mixedFractions === 'boolean') state.settings.mixedFractions = savedSettings.mixedFractions
                if (typeof savedSettings.digitSeparator === 'boolean') state.settings.digitSeparator = savedSettings.digitSeparator
                if (config.readSettings) config.readSettings(savedSettings, state.settings)

                config.variables.forEach((name) => {
                    const value = saved.variables && saved.variables[name]
                    if (typeof value === 'number' && Number.isFinite(value)) state.variables[name] = value
                })
                if (typeof saved.answer === 'number' && Number.isFinite(saved.answer)) state.answer = saved.answer
            }

            return {
                /** Presses a key by its KEY_ACTIONS name, e.g. press('sine'). */
                press(key) {
                    if (!Object.prototype.hasOwnProperty.call(KEY_ACTIONS, key)) return
                    if (!state.poweredOn) {
                        if (key === 'on') { state.poweredOn = true; clearInput() }
                        return
                    }
                    if (key === 'shift') { state.shiftOn = !state.shiftOn; state.alphaOn = false; return }
                    if (key === 'alpha') { state.alphaOn = !state.alphaOn; state.shiftOn = false; return }
                    const layers = KEY_ACTIONS[key]
                    const action = (state.shiftOn ? layers.shift : state.alphaOn ? layers.alpha : layers.normal) || null
                    state.shiftOn = false
                    state.alphaOn = false
                    if (action) runAction(action, key)
                    else state.nextKeyHandler = null
                },
                /** Presses keys from the keyboard, ignoring a SHIFT or ALPHA left on by the mouse. */
                pressKeys(keys) {
                    if (keys.length > 1) { state.shiftOn = false; state.alphaOn = false }
                    keys.forEach((key) => this.press(key))
                },
                getDisplay,
                exportState: () => JSON.parse(JSON.stringify({
                    settings: state.settings,
                    variables: state.variables,
                    answer: state.answer,
                })),
                importState,
            }
        }

        return { createCalculator, evaluate, calculatorKeysFor, KEY_ACTIONS, TOKENS, VARIABLE_FOR_KEY, extend: buildCalculator }
    }

    const api = buildCalculator()
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.BasicCalculator = api
})(globalThis)
