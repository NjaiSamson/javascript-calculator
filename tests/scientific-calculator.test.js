// Unit tests for the scientific calculator. Run with: npm test
const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const { createCalculator, evaluate, keyToKeys, toDMS, primeFactors, KEYMAP, TOKENS } = require('../scripts/scientific-calculator.js')
const { toFraction } = require('../scripts/calculator-helpers.js')

// Presses keys by name, e.g. calcWith('1 add 2 equals'). Random numbers are always 0.5.
function calcWith(sequence, calc = createCalculator({ random: () => 0.5 })) {
    sequence.split(/\s+/).filter(Boolean).forEach((k) => {
        if (!(k in KEYMAP)) throw new Error(`Unknown key: ${k}`)
        calc.press(k)
    })
    return calc
}
const show = (sequence, calc) => calcWith(sequence, calc).getDisplay()
const out = (sequence, calc) => {
    const d = show(sequence, calc)
    return d.screen === 'menu' ? d.menu.title : d.outputText
}
const input = (sequence) => show(sequence).inputText

// num('12.5') gives '1 2 dot 5'
const num = (s) => [...s].map((c) => (c === '.' ? 'dot' : c)).join(' ')

describe('basic arithmetic', () => {
    test('add', () => assert.equal(out('1 2 add 7 equals'), '19'))
    test('subtract', () => assert.equal(out('5 sub 8 equals'), '-3'))
    test('multiply', () => assert.equal(out('6 mul 7 equals'), '42'))
    test('divide exactly', () => assert.equal(out('9 div 4 equals'), '9⌟4'))
    test('shows the expression above the answer', () => {
        const d = show('1 2 add 7 equals')
        assert.equal(d.inputText, '12+7')
        assert.equal(d.outputText, '19')
    })
    test('thousands separators', () => assert.equal(out('1 2 3 4 5 6 7 mul 1 equals'), '1,234,567'))
})

describe('order of operations', () => {
    test('× before +', () => assert.equal(out('2 add 3 mul 4 equals'), '14'))
    test('÷ before −', () => assert.equal(out('1 0 sub 6 div 2 equals'), '7'))
    test('powers before ×', () => assert.equal(out('2 mul 3 pow 2 equals'), '18'))
    test('brackets first', () => assert.equal(out('lparen 2 add 3 rparen mul 4 equals'), '20'))
    test('missing closing brackets are added', () => assert.equal(out('lparen 2 add 3 mul 4 equals'), '14'))
    test('implied multiplication', () => {
        assert.equal(out('2 lparen 3 add 4 rparen equals'), '14')
        assert.equal(out('2 shift exp equals'), '6.28318530718')
        assert.equal(out('2 sin 3 0 equals'), '1')
    })
    test('implied multiplication comes before ÷', () => assert.equal(out('1 div 2 shift exp equals'), '0.159154943092'))
    test('negative sign comes after powers', () => assert.equal(out('neg 2 square equals'), '-4'))
    test('brackets around a negative', () => assert.equal(out('lparen neg 2 rparen square equals'), '4'))
    test('long mixed expression', () => assert.equal(out('1 add 2 mul 3 sub 4 div 2 pow 2 equals'), '6'))
})

describe('rounding and number format', () => {
    test('0.1 + 0.2 = 0.3', () => assert.equal(out('dot 1 add dot 2 sd'), '0.3'))
    test('results keep 12 significant digits', () => {
        assert.equal(out('2 div 3 equals sd'), '0.666666666667')
        assert.equal(out('1 div 7 equals sd'), '0.142857142857')
        assert.equal(out('1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 add 0 equals'), '1.23456789012×10^14')
    })
    test('very large numbers use ×10 powers', () => {
        assert.equal(out('1 0 pow 2 5 equals'), '1×10^25')
        assert.equal(out('neg 1 0 pow 2 5 equals'), '-1×10^25')
    })
    test('very small numbers use ×10 powers', () => assert.equal(out('1 div 1 0 pow 1 0 equals sd'), '1×10^-10'))
    test('numbers down to 1×10⁻⁹ are written out', () => assert.equal(out('1 0 pow neg 8 equals sd'), '0.00000001'))
    test('no negative zero', () => assert.equal(out('neg 0 mul 5 equals'), '0'))
    test('×10ˣ key enters scientific numbers', () => {
        assert.equal(out('2 exp 3 equals'), '2,000')
        assert.equal(out('2 exp neg 3 equals sd'), '0.002')
        assert.equal(out('exp 3 equals'), '1,000')
    })
})

describe('fractions', () => {
    test('exact answers show as fractions', () => {
        assert.equal(out('1 div 3 equals'), '1⌟3')
        assert.equal(out('1 frac 2 add 1 frac 3 equals'), '5⌟6')
    })
    test('decimals that are exact fractions', () => assert.equal(out('dot 1 add dot 2 equals'), '3⌟10'))
    test('S⇔D switches between fraction and decimal', () => {
        assert.equal(out('1 div 3 equals sd'), '0.333333333333')
        assert.equal(out('1 div 3 equals sd sd'), '1⌟3')
    })
    test('S⇔D right after typing gives a decimal', () => assert.equal(out('3 div 4 sd'), '0.75'))
    test('≈ (SHIFT =) gives a decimal', () => assert.equal(out('3 div 4 shift equals'), '0.75'))
    test('mixed fractions', () => {
        assert.equal(out('7 div 4 equals shift sd'), '1⌟3⌟4')
        assert.equal(out('1 frac 1 frac 2 add 1 equals'), '5⌟2')
        assert.equal(out('1 frac 1 frac 2 add 1 equals shift sd'), '2⌟1⌟2')
    })
    test('negative fractions', () => assert.equal(out('neg 3 frac 4 equals'), '-3⌟4'))
    test('irrational answers stay decimal', () => assert.equal(out('sqrt 2 equals'), '1.41421356237'))
    test('a denominator of 0 is a Math ERROR', () => assert.equal(out('1 frac 0 equals'), 'Math ERROR'))
    test('decimal results setting', () => {
        assert.equal(out('shift menu 4 2 1 div 3 equals'), '0.333333333333')
    })
    test('mixed fraction setting', () => assert.equal(out('shift menu 3 1 7 div 4 equals'), '1⌟3⌟4'))
})

describe('powers and roots', () => {
    test('x²', () => assert.equal(out('1 2 square equals'), '144'))
    test('x³', () => assert.equal(out('3 cube equals'), '27'))
    test('x^n', () => assert.equal(out('2 pow 1 0 equals'), '1,024'))
    test('x^n continues after the bracket', () => assert.equal(out('2 pow 3 rparen add 1 equals'), '9'))
    test('negative and fractional powers', () => {
        assert.equal(out('2 pow neg 2 equals'), '1⌟4')
        assert.equal(out('9 pow dot 5 equals'), '3')
    })
    test('x⁻¹', () => assert.equal(out('4 inverse equals'), '1⌟4'))
    test('√', () => assert.equal(out('sqrt 1 4 4 equals'), '12'))
    test('∛ (SHIFT √)', () => {
        assert.equal(out('shift sqrt 2 7 equals'), '3')
        assert.equal(out('shift sqrt neg 8 equals'), '-2')
    })
    test('ⁿ√ (SHIFT x^n)', () => {
        assert.equal(out('4 shift pow 8 1 equals'), '3')
        assert.equal(out('3 shift pow neg 8 equals'), '-2')
    })
    test('odd roots of negatives are real', () => assert.equal(out('lparen neg 8 rparen pow 1 frac 3 equals'), '-2'))
    test('even roots of negatives are a Math ERROR', () => {
        assert.equal(out('sqrt neg 4 equals'), 'Math ERROR')
        assert.equal(out('lparen neg 8 rparen pow dot 5 equals'), 'Math ERROR')
        assert.equal(out('2 shift pow neg 4 equals'), 'Math ERROR')
    })
    test('0 to a negative power, and 0⁰, are Math ERRORs', () => {
        assert.equal(out('0 pow neg 1 equals'), 'Math ERROR')
        assert.equal(out('0 pow 0 equals'), 'Math ERROR')
        assert.equal(out('0 inverse equals'), 'Math ERROR')
    })
    test('overflow is a Math ERROR', () => {
        assert.equal(out('1 0 pow 1 0 0 equals'), 'Math ERROR')
        assert.equal(out('1 0 pow 9 9 equals'), '1×10^99')
    })
})

describe('logarithms and exponentials', () => {
    test('log', () => assert.equal(out('log 1 0 0 0 equals'), '3'))
    test('ln', () => assert.equal(out('ln alpha exp equals'), '1'))
    test('log to a base', () => assert.equal(out('logab 2 shift rparen 8 equals'), '3'))
    test('10^x (SHIFT log)', () => assert.equal(out('shift log 3 equals'), '1,000'))
    test('e^x (SHIFT ln)', () => assert.equal(out('shift ln 1 equals'), '2.71828182846'))
    test('log of 0 or a negative is a Math ERROR', () => {
        assert.equal(out('log 0 equals'), 'Math ERROR')
        assert.equal(out('ln neg 1 equals'), 'Math ERROR')
        assert.equal(out('logab 1 shift rparen 5 equals'), 'Math ERROR')
    })
    test('log to a base needs two numbers', () => assert.equal(out('logab 8 equals'), 'Syntax ERROR'))
})

describe('trigonometry', () => {
    test('degrees', () => {
        assert.equal(out('sin 3 0 equals'), '1⌟2')
        assert.equal(out('cos 6 0 equals'), '1⌟2')
        assert.equal(out('tan 4 5 equals'), '1')
    })
    test('exact zeros', () => {
        assert.equal(out('sin 1 8 0 equals'), '0')
        assert.equal(out('cos 9 0 equals'), '0')
        assert.equal(out('tan 1 8 0 equals'), '0')
    })
    test('tan 90° is a Math ERROR', () => {
        assert.equal(out('tan 9 0 equals'), 'Math ERROR')
        assert.equal(out('tan neg 2 7 0 equals'), 'Math ERROR')
    })
    test('inverse functions', () => {
        assert.equal(out('shift sin dot 5 equals'), '30')
        assert.equal(out('shift cos 0 equals'), '90')
        assert.equal(out('shift tan 1 equals'), '45')
    })
    test('inverse outside −1…1 is a Math ERROR', () => assert.equal(out('shift sin 2 equals'), 'Math ERROR'))
    test('radians', () => {
        assert.equal(out('shift menu 1 2 sin shift exp div 2 equals'), '1')
        assert.equal(out('shift menu 1 2 sin shift exp equals'), '0')
        assert.equal(out('shift menu 1 2 shift cos neg 1 equals'), '3.14159265359')
    })
    test('gradians', () => {
        assert.equal(out('shift menu 1 3 sin 1 0 0 equals'), '1')
        assert.equal(out('shift menu 1 3 tan 1 0 0 equals'), 'Math ERROR')
    })
    test('hyperbolic functions from OPTN', () => {
        assert.equal(out('optn 1 0 equals'), '0')
        assert.equal(out('optn 2 0 equals'), '1')
        assert.equal(out('optn 3 1 equals sd'), '0.761594155956')
        assert.equal(out('optn 4 0 equals'), '0')
        assert.equal(out('optn 5 1 equals'), '0')
        assert.equal(out('optn 6 2 equals'), 'Math ERROR')
        assert.equal(input('optn 1'), 'sinh(')
    })
    test('OPTN can be closed with AC', () => assert.equal(show('optn ac').screen, 'calc'))
})

describe('degrees, minutes, seconds', () => {
    test('typing d°m°s° gives a d°m′s″ answer', () => {
        assert.equal(out('1 2 dms 3 0 dms equals'), '12°30′0″')
        assert.equal(out('1 2 dms 3 0 dms 1 5 dms equals'), '12°30′15″')
    })
    test('°′″ switches a decimal answer to d°m′s″ and back', () => {
        assert.equal(out('1 2 dot 7 5 equals dms'), '12°45′0″')
        assert.equal(out('1 2 dot 7 5 equals dms dms'), '51⌟4')
    })
    test('DMS values can be used in sums', () => assert.equal(out('1 dms 3 0 dms add 2 dms 4 5 dms equals'), '4°15′0″'))
    test('DMS with S⇔D gives degrees as a decimal', () => assert.equal(out('1 dms 3 0 dms equals sd'), '1.5'))
    test('toDMS', () => {
        assert.equal(toDMS(0.5), '0°30′0″')
        assert.equal(toDMS(-1.2575), '-1°15′27″')
        assert.equal(toDMS(10.999999999), '11°0′0″')
    })
})

describe('factorials, permutations, combinations', () => {
    test('x! (SHIFT x⁻¹)', () => {
        assert.equal(out('5 shift inverse equals'), '120')
        assert.equal(out('0 shift inverse equals'), '1')
        assert.equal(out('6 9 shift inverse equals'), '1.71122452428×10^98')
    })
    test('x! of a non-whole, negative or too big number is a Math ERROR', () => {
        assert.equal(out('dot 5 shift inverse equals'), 'Math ERROR')
        assert.equal(out('lparen neg 1 rparen shift inverse equals'), 'Math ERROR')
        assert.equal(out('7 0 shift inverse equals'), 'Math ERROR')
    })
    test('nPr (SHIFT ×)', () => assert.equal(out('5 shift mul 2 equals'), '20'))
    test('nCr (SHIFT ÷)', () => {
        assert.equal(out('5 shift div 2 equals'), '10')
        assert.equal(out('5 2 shift div 5 equals'), '2,598,960')
    })
    test('nPr with r > n is a Math ERROR', () => assert.equal(out('2 shift mul 5 equals'), 'Math ERROR'))
})

describe('other functions', () => {
    test('Abs', () => assert.equal(out('abs neg 7 equals'), '7'))
    test('% (SHIFT Ans)', () => {
        assert.equal(out('5 0 shift ans equals'), '1⌟2')
        assert.equal(out('2 0 0 mul 1 5 shift ans equals'), '30')
    })
    test('π and e', () => {
        assert.equal(out('shift exp equals'), '3.14159265359')
        assert.equal(out('alpha exp equals'), '2.71828182846')
    })
    test('Pol (SHIFT +) gives r and θ', () => assert.equal(out('shift add 3 shift rparen 4 equals'), 'r=5\nθ=53.1301023542'))
    test('Rec (SHIFT −) gives x and y', () => assert.equal(out('shift sub 2 shift rparen 6 0 equals'), 'x=1\ny=1.73205080757'))
    test('Pol stores r in x and θ in y', () => {
        const calc = calcWith('shift add 3 shift rparen 4 equals')
        assert.equal(out('ac alpha rparen equals', calc), '5')
    })
    test('Pol must be the whole expression', () => assert.equal(out('1 add shift add 3 shift rparen 4 equals'), 'Syntax ERROR'))
    test('Ran# (SHIFT .)', () => assert.equal(out('shift dot equals'), '1⌟2'))
    test('RanInt# (ALPHA .)', () => assert.equal(out('alpha dot 1 shift rparen 6 equals'), '4'))
    test('Rnd (SHIFT 0) rounds to the Fix setting', () => {
        assert.equal(out('shift menu 2 3 2 shift 0 1 div 3 shift equals'), '0.33')
        assert.equal(out('shift menu 2 3 2 shift 0 1 div 3 shift equals mul 3 shift equals'), '0.99')
    })
})

describe('number format settings', () => {
    test('Fix', () => assert.equal(out('shift menu 2 3 2 2 div 3 sd'), '0.67'))
    test('Sci', () => assert.equal(out('shift menu 2 4 3 1 2 3 4 5 equals'), '1.23×10^4'))
    test('Norm 1 uses ×10 below 0.01', () => assert.equal(out('shift menu 2 1 dot 0 0 1 sd'), '1×10^-3'))
    test('FIX and SCI indicators', () => {
        assert.equal(show('shift menu 2 3 2').indicators.fix, true)
        assert.equal(show('shift menu 2 4 3').indicators.sci, true)
    })
    test('digit separator can be turned off', () => assert.equal(out('shift menu 5 2 1 2 3 4 equals'), '1234'))
    test('angle indicator', () => {
        assert.equal(show('').indicators.angle, 'D')
        assert.equal(show('shift menu 1 2').indicators.angle, 'R')
        assert.equal(show('shift menu 1 3').indicators.angle, 'G')
    })
    test('MENU opens SETUP too', () => assert.equal(show('menu').menu.title, 'SETUP'))
    test('AC leaves SETUP without changing anything', () => {
        const d = show('shift menu 1 ac')
        assert.equal(d.screen, 'calc')
        assert.equal(d.indicators.angle, 'D')
    })
})

describe('ENG and FACT', () => {
    test('ENG uses powers of 10 in steps of 3', () => {
        assert.equal(out('1 2 3 4 equals eng'), '1.234×10^3')
        assert.equal(out('1 2 3 4 equals eng eng'), '0.001234×10^6')
        assert.equal(out('1 2 3 4 equals shift eng'), '1,234×10^0')
        assert.equal(out('dot 0 0 5 equals eng'), '5×10^-3')
    })
    test('FACT (SHIFT °′″) gives prime factors', () => {
        assert.equal(out('3 6 0 equals shift dms'), '2^3×3^2×5')
        assert.equal(out('9 7 equals shift dms'), '97')
    })
    test('FACT of a non-whole number is a Math ERROR', () => assert.equal(out('dot 5 equals shift dms'), 'Math ERROR'))
    test('primeFactors', () => assert.deepEqual(primeFactors(9999999967), [[9999999967, 1]]))
})

describe('memory and variables', () => {
    test('STO stores the answer in a variable', () => {
        const calc = calcWith('7 equals sto neg')
        assert.equal(calc.getDisplay().inputText, 'Ans→A')
        assert.equal(out('ac alpha neg mul 2 equals', calc), '14')
    })
    test('STO from a typed expression calculates it first', () => {
        const calc = calcWith('2 add 3 sto sin')
        assert.equal(calc.getDisplay().inputText, '2+3→D')
        assert.equal(out('alpha sin equals', calc), '5')
    })
    test('every variable key works', () => {
        const keys = { neg: 'A', dms: 'B', inverse: 'C', sin: 'D', cos: 'E', tan: 'F', rparen: 'x', sd: 'y', mplus: 'M' }
        for (const [key, name] of Object.entries(keys)) {
            const calc = calcWith(`9 equals sto ${key}`)
            assert.equal(out(`alpha ${key} add 1 equals`, calc), '10', name)
        }
    })
    test('STO then a key with no variable cancels', () => {
        const d = show('7 equals sto 5')
        assert.equal(d.indicators.sto, false)
        assert.equal(d.outputText, '7')
    })
    test('STO indicator', () => assert.equal(show('7 equals sto').indicators.sto, true))
    test('variables start at 0', () => assert.equal(out('alpha tan equals'), '0'))
    test('M+ and M−', () => {
        const calc = calcWith('1 0 equals mplus 4 mplus 3 shift mplus')
        assert.equal(calc.getDisplay().indicators.memory, true)
        assert.equal(out('alpha mplus equals', calc), '11')
    })
    test('M+ shows what was added', () => assert.deepEqual([input('6 mplus'), out('6 mplus')], ['6M+', '6']))
    test('RECALL (SHIFT STO) shows the variables', () => {
        const d = show('5 equals sto cos shift sto')
        assert.equal(d.menu.title, 'RECALL')
        assert.match(d.menu.lines.join(' '), /E=5/)
        assert.equal(d.indicators.rcl, true)
    })
    test('RECALL then a variable key types it', () => assert.equal(input('5 equals sto cos shift sto cos'), 'E'))
})

describe('Ans', () => {
    test('typing an operator first uses Ans', () => {
        assert.equal(input('add 1'), 'Ans+1')
        assert.equal(out('5 equals mul 2 equals'), '10')
    })
    test('Ans key', () => assert.equal(out('6 equals ans add ans equals'), '12'))
    test('Ans is the last answer', () => assert.equal(out('2 add 3 equals 1 0 sub ans equals'), '5'))
    test('a digit after an answer starts fresh', () => assert.equal(input('2 add 3 equals 7'), '7'))
    test('−  after an answer carries on from it', () => assert.equal(input('5 equals sub 2'), 'Ans−2'))
    test('− at the start is a negative sign', () => assert.equal(out('sub 5 add 2 equals'), '-3'))
    test('− after an operator is a negative sign', () => assert.equal(out('5 mul sub 3 equals'), '-15'))
    test('an error does not change Ans', () => assert.equal(out('2 add 2 equals 5 div 0 equals ac ans equals'), '4'))
})

describe('editing', () => {
    test('DEL removes the token before the cursor', () => assert.equal(input('1 2 3 del'), '12'))
    test('DEL removes a whole function at once', () => assert.equal(input('sin del'), ''))
    test('arrows move the cursor, typing inserts there', () => assert.equal(input('1 2 3 left left 9'), '1923'))
    test('DEL at the cursor position', () => assert.equal(input('1 2 3 left del'), '13'))
    test('the cursor wraps around', () => {
        assert.equal(input('1 2 right 9'), '912')
        assert.equal(input('1 2 left left left 9'), '129')
    })
    test('INS (SHIFT DEL) switches to typing over', () => assert.equal(input('1 2 3 left left shift del 9'), '193'))
    test('UNDO (ALPHA DEL)', () => {
        assert.equal(input('1 2 3 del alpha del'), '123')
        assert.equal(input('1 2 alpha del'), '1')
    })
    test('long expressions stop at 99 keys', () => {
        assert.equal(show(Array(120).fill('1').join(' ')).inputText.length, 99)
    })
    test('AC clears the expression', () => assert.equal(input('1 add 2 ac'), ''))
})

describe('your rules for answers', () => {
    test('DEL does nothing to an answer', () => {
        const d = show('2 add 3 equals del del')
        assert.deepEqual([d.inputText, d.outputText], ['2+3', '5'])
        assert.equal(out('1 0 pow 2 5 equals del'), '1×10^25')
    })
    test('the answer can still be used after DEL', () => assert.equal(out('2 add 3 equals del mul 2 equals'), '10'))
    test('= twice does not repeat the last operation', () => {
        assert.equal(out('2 add 3 equals equals'), '5')
        assert.equal(out('ans add 1 equals equals equals'), '1')
    })
    test('◀ after an answer goes back to edit the expression', () => {
        assert.equal(out('2 add 3 equals left 0 equals'), '32')      // 2+30
        assert.equal(out('2 add 3 equals right 1 equals'), '15')     // 12+3
    })
})

describe('history', () => {
    test('▲ shows earlier calculations', () => {
        const calc = calcWith('1 add 1 equals 2 add 2 equals')
        assert.deepEqual([show('up', calc).inputText, show('', calc).outputText], ['1+1', '2'])
        assert.equal(show('up', calc).inputText, '1+1')        // already the oldest
        assert.equal(show('down', calc).inputText, '2+2')
        assert.equal(show('ac up', calc).inputText, '2+2')      // from a cleared screen, ▲ starts at the newest
    })
    test('▲ indicator', () => {
        assert.equal(show('').indicators.up, false)
        assert.equal(show('1 equals').indicators.up, false)           // the only one is on screen
        assert.equal(show('1 equals 2 equals').indicators.up, true)
        assert.equal(show('1 equals 2 equals up').indicators.down, true)
        assert.equal(show('1 equals ac').indicators.up, true)
    })
    test('editing an old calculation', () => assert.equal(out('2 mul 3 equals 9 equals up left 0 equals'), '60'))
})

describe('errors', () => {
    test('Math ERROR', () => assert.equal(out('5 div 0 equals'), 'Math ERROR'))
    test('Syntax ERROR', () => {
        assert.equal(out('1 add mul 2 equals'), 'Syntax ERROR')
        assert.equal(out('rparen equals'), 'Syntax ERROR')
        assert.equal(out('1 dot 2 dot 3 equals'), 'Syntax ERROR')
        assert.equal(out('2 exp equals'), 'Syntax ERROR')
    })
    test('◀ or ▶ go back to the place of the error', () => {
        const d = show('1 add 5 div 0 add 2 equals left')
        assert.equal(d.inputText, '1+5÷0+2')
        assert.equal(d.screen, 'calc')
        assert.match(d.inputHtml, /5<\/span><span class="cursor"><\/span><span class="t">÷/)   // cursor at the ÷
    })
    test('AC clears an error', () => assert.equal(show('5 div 0 equals ac').screen, 'calc'))
    test('other keys are ignored on an error', () => assert.equal(out('5 div 0 equals 7 add'), 'Math ERROR'))
    test('= with nothing typed does nothing', () => assert.equal(show('equals').screen, 'calc'))
})

describe('SHIFT, ALPHA, power and reset', () => {
    test('SHIFT and ALPHA indicators', () => {
        assert.equal(show('shift').indicators.shift, true)
        assert.equal(show('alpha').indicators.alpha, true)
        assert.equal(show('shift shift').indicators.shift, false)
        assert.equal(show('shift 1').indicators.shift, false)
    })
    test('SHIFT then ALPHA switches to ALPHA', () => assert.equal(input('shift alpha neg'), 'A'))
    test('a key with no SHIFT function does nothing', () => assert.equal(input('shift 5'), ''))
    test('OFF (SHIFT AC) and ON', () => {
        const calc = calcWith('5 equals sto neg shift ac')
        assert.equal(calc.getDisplay().power, false)
        assert.equal(out('7', calc), '')
        assert.equal(calc.getDisplay().power, false)
        assert.equal(out('on alpha neg equals', calc), '5')    // memory survives OFF
    })
    test('RESET (SHIFT 9) asks first', () => {
        assert.equal(out('shift 9'), 'Reset All?')
        assert.equal(out('5 equals sto neg shift 9 ac alpha neg equals'), '5')
    })
    test('RESET clears variables, settings and history', () => {
        const calc = calcWith('5 equals sto neg shift menu 1 2 shift 9 equals')
        const d = calc.getDisplay()
        assert.equal(d.indicators.angle, 'D')
        assert.equal(d.indicators.up, false)
        assert.equal(out('alpha neg equals', calc), '0')
    })
})

describe('keyboard', () => {
    test('maps keys to calculator keys', () => {
        assert.deepEqual(keyToKeys('7'), ['7'])
        assert.deepEqual(keyToKeys('*'), ['mul'])
        assert.deepEqual(keyToKeys('!'), ['shift', 'inverse'])
        assert.deepEqual(keyToKeys('p'), ['shift', 'exp'])
        assert.deepEqual(keyToKeys('Enter'), ['equals'])
        assert.deepEqual(keyToKeys('ArrowLeft'), ['left'])
    })
    test('unused keys return null', () => {
        for (const key of ['', 'b', 'Tab', 'Shift', 'F5', ' ', 'constructor', 'toString']) assert.equal(keyToKeys(key), null)
    })
    test('every keyboard key is a real calculator key', () => {
        for (const key of [...'0123456789.,+-*/^()!%xXsctlnrpea', 'Enter', 'Backspace', 'Escape', 'Delete', 'ArrowUp', 'ArrowDown']) {
            for (const k of keyToKeys(key)) assert.ok(k in KEYMAP, `${key} -> ${k}`)
        }
    })
    test('pressKeys clears SHIFT left on by the mouse', () => {
        const calc = createCalculator()
        calc.press('shift')
        calc.pressKeys(['shift', 'inverse'])
        assert.equal(calc.getDisplay().inputText, 'Ans!')   // x!, not SHIFT pressed twice
    })
})

describe('saving state', () => {
    test('export and import keep settings, variables and Ans', () => {
        const a = calcWith('8 equals sto neg shift menu 1 2')
        const b = createCalculator()
        b.importState(JSON.parse(JSON.stringify(a.exportState())))
        assert.equal(b.getDisplay().indicators.angle, 'R')
        assert.equal(out('alpha neg add ans equals', b), '16')
    })
    test('bad saved data is ignored', () => {
        const calc = createCalculator()
        for (const bad of [null, 5, 'x', { settings: { angle: 'up', format: { type: 'fix', n: 99 } }, vars: { A: 'no', Z: 1 }, ans: Infinity }]) {
            calc.importState(bad)
        }
        const d = calc.getDisplay()
        assert.equal(d.indicators.angle, 'D')
        assert.equal(d.indicators.fix, false)
        assert.equal(out('alpha neg add ans equals', calc), '0')
    })
})

describe('screen output', () => {
    test('fractions are stacked in HTML', () => {
        assert.match(show('1 div 3 equals').outputHtml, /class="frac"><span class="frac-n">1<\/span><span class="frac-d">3</)
    })
    test('typed fractions are stacked too', () => {
        assert.match(show('2 frac 5').inputHtml, /class="frac"><span class="frac-n"><span class="t">2<\/span><\/span><span class="frac-d"><span class="t">5/)
    })
    test('powers are raised', () => assert.match(show('1 0 pow 2 5 equals').outputHtml, /×10<sup>25<\/sup>/))
    test('no HTML can come from the expression', () => {
        for (const t of Object.values(TOKENS)) assert.doesNotMatch(t.text, /[<>&"]/)
    })
})

describe('engine internals', () => {
    test('evaluate', () => {
        assert.deepEqual(evaluate(['2', '+', '3', '×', '4']), { value: 14 })
        assert.throws(() => evaluate(['1', '÷', '0']), { kind: 'Math' })
        assert.throws(() => evaluate(['+']), { kind: 'Syntax' })
    })
    test('toFraction', () => {
        assert.deepEqual(toFraction(0.75), { n: 3, d: 4 })
        assert.deepEqual(toFraction(-1 / 3), { n: -1, d: 3 })
        assert.equal(toFraction(Math.PI), null)
        assert.equal(toFraction(2), null)
    })
})

describe('random expressions match a reference calculation', () => {
    // Compares against plain JavaScript, which uses the same order for + − × ÷
    test('500 random expressions', () => {
        let seed = 12345
        const rand = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
        const ops = [['+', 'add'], ['-', 'sub'], ['*', 'mul'], ['/', 'div']]
        for (let i = 0; i < 500; i++) {
            const first = String(rand(1000))
            const js = [first]
            const keys = [num(first)]
            for (let t = 0, terms = 1 + rand(5); t < terms; t++) {
                const [sym, key] = ops[rand(4)]
                const n = String(1 + rand(999))
                js.push(sym, n)
                keys.push(key, num(n))
            }
            const expected = Function(`return ${js.join(' ')}`)()
            const got = Number(show(keys.join(' ') + ' shift equals').outputText.replace(/,/g, '').replace('×10^', 'e'))
            const tolerance = Math.abs(expected) * 1e-11 + 1e-11
            assert.ok(Math.abs(got - expected) <= tolerance, `${js.join(' ')}: got ${got}, expected ${expected}`)
        }
    })
})
