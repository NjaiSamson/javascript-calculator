// Unit tests for the scientific calculator. Run with: npm test
const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const { createCalculator, evaluate, calculatorKeysFor, toDegreesMinutesSeconds, primeFactors, KEY_ACTIONS, TOKENS } = require('../scripts/scientific-calculator.js')
const { toFraction } = require('../scripts/calculator-helpers.js')

// Presses keys by name, e.g. calculatorAfter('1 add 2 equals'). Random numbers are always 0.5.
function calculatorAfter(keySequence, calculator = createCalculator({ random: () => 0.5 })) {
    keySequence.split(/\s+/).filter(Boolean).forEach((key) => {
        if (!(key in KEY_ACTIONS)) throw new Error(`Unknown key: ${key}`)
        calculator.press(key)
    })
    return calculator
}
const pressAndShow = (keySequence, calculator) => calculatorAfter(keySequence, calculator).getDisplay()
const answerAfter = (keySequence, calculator) => {
    const display = pressAndShow(keySequence, calculator)
    return display.screen === 'menu' ? display.menu.title : display.answerText
}
const expressionAfter = (keySequence) => pressAndShow(keySequence).expressionText

// digitKeys('12.5') gives '1 2 decimalPoint 5'
const digitKeys = (numberText) => [...numberText].map((character) => (character === '.' ? 'decimalPoint' : character)).join(' ')

describe('basic arithmetic', () => {
    test('add', () => assert.equal(answerAfter('1 2 add 7 equals'), '19'))
    test('subtract', () => assert.equal(answerAfter('5 subtract 8 equals'), '-3'))
    test('multiply', () => assert.equal(answerAfter('6 multiply 7 equals'), '42'))
    test('divide exactly', () => assert.equal(answerAfter('9 divide 4 equals'), '9⌟4'))
    test('shows the expression above the answer', () => {
        const display = pressAndShow('1 2 add 7 equals')
        assert.equal(display.expressionText, '12+7')
        assert.equal(display.answerText, '19')
    })
    test('thousands separators', () => assert.equal(answerAfter('1 2 3 4 5 6 7 multiply 1 equals'), '1,234,567'))
})

describe('order of operations', () => {
    test('× before +', () => assert.equal(answerAfter('2 add 3 multiply 4 equals'), '14'))
    test('÷ before −', () => assert.equal(answerAfter('1 0 subtract 6 divide 2 equals'), '7'))
    test('powers before ×', () => assert.equal(answerAfter('2 multiply 3 power 2 equals'), '18'))
    test('brackets first', () => assert.equal(answerAfter('openBracket 2 add 3 closeBracket multiply 4 equals'), '20'))
    test('missing closing brackets are added', () => assert.equal(answerAfter('openBracket 2 add 3 multiply 4 equals'), '14'))
    test('implied multiplication', () => {
        assert.equal(answerAfter('2 openBracket 3 add 4 closeBracket equals'), '14')
        assert.equal(answerAfter('2 shift timesTenPower equals'), '6.28318530718')
        assert.equal(answerAfter('2 sine 3 0 equals'), '1')
    })
    test('implied multiplication comes before ÷', () => assert.equal(answerAfter('1 divide 2 shift timesTenPower equals'), '0.159154943092'))
    test('negative sign comes after powers', () => assert.equal(answerAfter('negative 2 square equals'), '-4'))
    test('brackets around a negative', () => assert.equal(answerAfter('openBracket negative 2 closeBracket square equals'), '4'))
    test('long mixed expression', () => assert.equal(answerAfter('1 add 2 multiply 3 subtract 4 divide 2 power 2 equals'), '6'))
})

describe('rounding and number format', () => {
    test('0.1 + 0.2 = 0.3', () => assert.equal(answerAfter('decimalPoint 1 add decimalPoint 2 fractionDecimal'), '0.3'))
    test('results keep 12 significant digits', () => {
        assert.equal(answerAfter('2 divide 3 equals fractionDecimal'), '0.666666666667')
        assert.equal(answerAfter('1 divide 7 equals fractionDecimal'), '0.142857142857')
        assert.equal(answerAfter('1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 add 0 equals'), '1.23456789012×10^14')
    })
    test('very large numbers use ×10 powers', () => {
        assert.equal(answerAfter('1 0 power 2 5 equals'), '1×10^25')
        assert.equal(answerAfter('negative 1 0 power 2 5 equals'), '-1×10^25')
    })
    test('very small numbers use ×10 powers', () => assert.equal(answerAfter('1 divide 1 0 power 1 0 equals fractionDecimal'), '1×10^-10'))
    test('numbers down to 1×10⁻⁹ are written out', () => assert.equal(answerAfter('1 0 power negative 8 equals fractionDecimal'), '0.00000001'))
    test('no negative zero', () => assert.equal(answerAfter('negative 0 multiply 5 equals'), '0'))
    test('×10ˣ key enters scientific numbers', () => {
        assert.equal(answerAfter('2 timesTenPower 3 equals'), '2,000')
        assert.equal(answerAfter('2 timesTenPower negative 3 equals fractionDecimal'), '0.002')
        assert.equal(answerAfter('timesTenPower 3 equals'), '1,000')
    })
})

describe('typing fractions', () => {
    test('⊟ on an empty screen gives an empty fraction, not Ans', () => {
        assert.equal(expressionAfter('fraction'), '⌟')
        assert.equal(answerAfter('fraction 3 down 4 equals'), '3⌟4')
    })
    test('⊟ right after an answer starts a new fraction, not Ans', () => {
        assert.equal(answerAfter('2 add 2 equals fraction 1 down 8 equals'), '1⌟8')
        assert.equal(answerAfter('2 add 2 equals shift fraction 1 right 1 right 2 equals'), '3⌟2')
    })
    test('▶ also moves from the top box to the bottom one', () => assert.equal(answerAfter('fraction 2 right 5 equals'), '2⌟5'))
    test('a number typed first becomes the top', () => assert.equal(answerAfter('3 fraction 4 equals'), '3⌟4'))
    test('▶ leaves the fraction so you can carry on', () => {
        assert.equal(answerAfter('fraction 1 down 2 right add fraction 1 down 3 right equals'), '5⌟6')
        assert.equal(answerAfter('1 fraction 2 right add 1 fraction 3 equals'), '5⌟6')
    })
    test('mixed fractions with SHIFT ⊟', () => {
        assert.equal(answerAfter('shift fraction 2 right 1 right 4 equals'), '9⌟4')
        assert.equal(answerAfter('2 shift fraction 1 down 4 equals'), '9⌟4')
        assert.equal(answerAfter('shift fraction 2 right 1 right 4 equals shift fractionDecimal'), '2⌟1⌟4')
    })
    test('▲ and ▼ move between the top and bottom', () => {
        assert.equal(answerAfter('fraction 1 down 5 up 2 equals'), '12⌟5')      // top becomes 12
        assert.equal(answerAfter('fraction 1 down 3 up down 5 equals'), '1⌟35')  // bottom becomes 35
    })
    test('a fraction can be changed after typing it', () => {
        assert.equal(answerAfter('fraction 1 down 3 up delete 2 equals'), '2⌟3')
        assert.equal(answerAfter('fraction 1 down 3 delete 4 equals'), '1⌟4')
        // after an answer: ◀ goes to the end, ◀ again into the bottom box, ▲ up to the top
        assert.equal(answerAfter('fraction 1 down 3 equals left left up delete 2 equals'), '2⌟3')
    })
    test('each box can hold an expression', () => {
        assert.equal(answerAfter('fraction 1 add 2 down 3 multiply 4 equals'), '1⌟4')
        assert.equal(answerAfter('fraction squareRoot 2 down 2 equals'), '0.707106781187')
    })
    test('fractions work inside other things', () => {
        assert.equal(answerAfter('fraction 1 down 3 right square equals'), '1⌟9')
        assert.equal(answerAfter('negative fraction 3 down 4 equals'), '-3⌟4')
        assert.equal(answerAfter('2 power fraction 1 down 2 equals'), '1.41421356237')
    })
    test('DEL on an empty fraction removes it', () => {
        assert.equal(expressionAfter('5 add fraction delete'), '5+')
        assert.equal(pressAndShow('fraction delete').expressionHtml, '<span class="cursor"></span>')
    })
    test('DEL next to a filled fraction steps into it instead of breaking it', () => {
        assert.equal(answerAfter('fraction 1 down 3 right delete delete 4 equals'), '1⌟4')
    })
    test('an empty box is a Syntax ERROR', () => {
        assert.equal(answerAfter('fraction equals'), 'Syntax ERROR')
        assert.equal(answerAfter('fraction 1 equals'), 'Syntax ERROR')
    })
    test('the fraction is drawn as boxes, with the cursor in the top', () => {
        const html = pressAndShow('fraction').expressionHtml
        assert.match(html, /fraction-numerator"><span class="cursor"><\/span><span class="placeholder"><\/span><\/span>/)
        assert.match(html, /fraction-denominator"><span class="placeholder"><\/span>/)
    })
})

describe('fractions', () => {
    test('exact answers show as fractions', () => {
        assert.equal(answerAfter('1 divide 3 equals'), '1⌟3')
        assert.equal(answerAfter('1 fraction 2 right add 1 fraction 3 equals'), '5⌟6')
    })
    test('decimals that are exact fractions', () => assert.equal(answerAfter('decimalPoint 1 add decimalPoint 2 equals'), '3⌟10'))
    test('S⇔D switches between fraction and decimal', () => {
        assert.equal(answerAfter('1 divide 3 equals fractionDecimal'), '0.333333333333')
        assert.equal(answerAfter('1 divide 3 equals fractionDecimal fractionDecimal'), '1⌟3')
    })
    test('S⇔D right after typing gives a decimal', () => assert.equal(answerAfter('3 divide 4 fractionDecimal'), '0.75'))
    test('≈ (SHIFT =) gives a decimal', () => assert.equal(answerAfter('3 divide 4 shift equals'), '0.75'))
    test('mixed fractions', () => {
        assert.equal(answerAfter('7 divide 4 equals shift fractionDecimal'), '1⌟3⌟4')
        assert.equal(answerAfter('1 shift fraction 1 right 2 right add 1 equals'), '5⌟2')
        assert.equal(answerAfter('1 shift fraction 1 right 2 right add 1 equals shift fractionDecimal'), '2⌟1⌟2')
    })
    test('negative fractions', () => assert.equal(answerAfter('negative 3 fraction 4 equals'), '-3⌟4'))
    test('irrational answers stay decimal', () => assert.equal(answerAfter('squareRoot 2 equals'), '1.41421356237'))
    test('a denominator of 0 is a Math ERROR', () => assert.equal(answerAfter('1 fraction 0 equals'), 'Math ERROR'))
    test('decimal results setting', () => {
        assert.equal(answerAfter('shift menu 4 2 1 divide 3 equals'), '0.333333333333')
    })
    test('mixed fraction setting', () => assert.equal(answerAfter('shift menu 3 1 7 divide 4 equals'), '1⌟3⌟4'))
})

describe('typing roots and powers', () => {
    test('■√ on an empty screen gives empty boxes, not Ans', () => {
        assert.equal(expressionAfter('shift power'), 'ˣ√')
        assert.equal(answerAfter('shift power 4 right 1 2 equals'), '1.8612097182')     // the 4th root of 12
    })
    test('■√ right after an answer starts a new root, not Ans', () => {
        assert.equal(answerAfter('2 add 2 equals shift power 4 right 1 2 equals'), '1.8612097182')
    })
    test('a number typed first becomes the index', () => {
        assert.equal(answerAfter('4 shift power 1 2 equals'), '1.8612097182')
        assert.equal(answerAfter('3 shift power 2 7 right add 1 equals'), '4')
    })
    test('odd roots of negatives, and even ones are errors', () => {
        assert.equal(answerAfter('shift power 3 right negative 8 equals'), '-2')
        assert.equal(answerAfter('shift power 2 right negative 4 equals'), 'Math ERROR')
    })
    test('an empty index or root is a Syntax ERROR', () => {
        assert.equal(answerAfter('shift power right 8 equals'), 'Syntax ERROR')
        assert.equal(answerAfter('shift power 4 equals'), 'Syntax ERROR')
    })
    test('x^■ on an empty screen or after an answer gives empty boxes, not Ans', () => {
        assert.equal(answerAfter('power 2 right 1 0 equals'), '1,024')
        assert.equal(answerAfter('5 equals power 2 right 3 equals'), '8')
    })
    test('x^■ straight after a number raises it', () => {
        assert.equal(answerAfter('2 power 1 0 equals'), '1,024')
        assert.equal(answerAfter('1 2 power fraction 1 down 4 equals'), '1.8612097182')   // 12 to the power ¼
    })
    test('x² after an answer still carries on from it', () => assert.equal(answerAfter('5 equals square equals'), '25'))
    test('DEL on an empty root removes it', () => assert.equal(expressionAfter('5 add shift power delete'), '5+'))
    test('the root is drawn with a small index', () => {
        const html = pressAndShow('shift power 4 right 1 2').expressionHtml
        assert.match(html, /class="root-index"><span class="token">4<\/span><\/sup><span class="square-root">√<span class="radicand"><span class="token">1/)
    })
})

describe('powers and roots', () => {
    test('x²', () => assert.equal(answerAfter('1 2 square equals'), '144'))
    test('x³', () => assert.equal(answerAfter('3 cube equals'), '27'))
    test('x^n', () => assert.equal(answerAfter('2 power 1 0 equals'), '1,024'))
    test('x^n continues after the bracket', () => assert.equal(answerAfter('2 power 3 closeBracket add 1 equals'), '9'))
    test('negative and fractional powers', () => {
        assert.equal(answerAfter('2 power negative 2 equals'), '1⌟4')
        assert.equal(answerAfter('9 power decimalPoint 5 equals'), '3')
    })
    test('x⁻¹', () => assert.equal(answerAfter('4 reciprocal equals'), '1⌟4'))
    test('√', () => assert.equal(answerAfter('squareRoot 1 4 4 equals'), '12'))
    test('∛ (SHIFT √)', () => {
        assert.equal(answerAfter('shift squareRoot 2 7 equals'), '3')
        assert.equal(answerAfter('shift squareRoot negative 8 equals'), '-2')
    })
    test('ⁿ√ (SHIFT x^n)', () => {
        assert.equal(answerAfter('4 shift power 8 1 equals'), '3')
        assert.equal(answerAfter('3 shift power negative 8 equals'), '-2')
    })
    test('odd roots of negatives are real', () => assert.equal(answerAfter('openBracket negative 8 closeBracket power 1 fraction 3 equals'), '-2'))
    test('even roots of negatives are a Math ERROR', () => {
        assert.equal(answerAfter('squareRoot negative 4 equals'), 'Math ERROR')
        assert.equal(answerAfter('openBracket negative 8 closeBracket power decimalPoint 5 equals'), 'Math ERROR')
        assert.equal(answerAfter('2 shift power negative 4 equals'), 'Math ERROR')
    })
    test('0 to a negative power, and 0⁰, are Math ERRORs', () => {
        assert.equal(answerAfter('0 power negative 1 equals'), 'Math ERROR')
        assert.equal(answerAfter('0 power 0 equals'), 'Math ERROR')
        assert.equal(answerAfter('0 reciprocal equals'), 'Math ERROR')
    })
    test('overflow is a Math ERROR', () => {
        assert.equal(answerAfter('1 0 power 1 0 0 equals'), 'Math ERROR')
        assert.equal(answerAfter('1 0 power 9 9 equals'), '1×10^99')
    })
})

describe('logarithms and exponentials', () => {
    test('log', () => assert.equal(answerAfter('log 1 0 0 0 equals'), '3'))
    test('naturalLog', () => assert.equal(answerAfter('naturalLog alpha timesTenPower equals'), '1'))
    test('log to a base', () => assert.equal(answerAfter('logBase 2 shift closeBracket 8 equals'), '3'))
    test('10^x (SHIFT log)', () => assert.equal(answerAfter('shift log 3 equals'), '1,000'))
    test('e^x (SHIFT ln)', () => assert.equal(answerAfter('shift naturalLog 1 equals'), '2.71828182846'))
    test('log of 0 or a negative is a Math ERROR', () => {
        assert.equal(answerAfter('log 0 equals'), 'Math ERROR')
        assert.equal(answerAfter('naturalLog negative 1 equals'), 'Math ERROR')
        assert.equal(answerAfter('logBase 1 shift closeBracket 5 equals'), 'Math ERROR')
    })
    test('log to a base needs two numbers', () => assert.equal(answerAfter('logBase 8 equals'), 'Syntax ERROR'))
})

describe('trigonometry', () => {
    test('degrees', () => {
        assert.equal(answerAfter('sine 3 0 equals'), '1⌟2')
        assert.equal(answerAfter('cosine 6 0 equals'), '1⌟2')
        assert.equal(answerAfter('tangent 4 5 equals'), '1')
    })
    test('exact zeros', () => {
        assert.equal(answerAfter('sine 1 8 0 equals'), '0')
        assert.equal(answerAfter('cosine 9 0 equals'), '0')
        assert.equal(answerAfter('tangent 1 8 0 equals'), '0')
    })
    test('tangent 90° is a Math ERROR', () => {
        assert.equal(answerAfter('tangent 9 0 equals'), 'Math ERROR')
        assert.equal(answerAfter('tangent negative 2 7 0 equals'), 'Math ERROR')
    })
    test('reciprocal functions', () => {
        assert.equal(answerAfter('shift sine decimalPoint 5 equals'), '30')
        assert.equal(answerAfter('shift cosine 0 equals'), '90')
        assert.equal(answerAfter('shift tangent 1 equals'), '45')
    })
    test('reciprocal outside −1…1 is a Math ERROR', () => assert.equal(answerAfter('shift sine 2 equals'), 'Math ERROR'))
    test('radians', () => {
        assert.equal(answerAfter('shift menu 1 2 sine shift timesTenPower divide 2 equals'), '1')
        assert.equal(answerAfter('shift menu 1 2 sine shift timesTenPower equals'), '0')
        assert.equal(answerAfter('shift menu 1 2 shift cosine negative 1 equals'), '3.14159265359')
    })
    test('gradians', () => {
        assert.equal(answerAfter('shift menu 1 3 sine 1 0 0 equals'), '1')
        assert.equal(answerAfter('shift menu 1 3 tangent 1 0 0 equals'), 'Math ERROR')
    })
    test('hyperbolic functions from OPTN', () => {
        assert.equal(answerAfter('options 1 0 equals'), '0')
        assert.equal(answerAfter('options 2 0 equals'), '1')
        assert.equal(answerAfter('options 3 1 equals fractionDecimal'), '0.761594155956')
        assert.equal(answerAfter('options 4 0 equals'), '0')
        assert.equal(answerAfter('options 5 1 equals'), '0')
        assert.equal(answerAfter('options 6 2 equals'), 'Math ERROR')
        assert.equal(expressionAfter('options 1'), 'sinh(')
    })
    test('OPTN can be closed with AC', () => assert.equal(pressAndShow('options allClear').screen, 'calculation'))
})

describe('degrees, minutes, seconds', () => {
    test('typing d°m°s° gives a d°m′s″ answer', () => {
        assert.equal(answerAfter('1 2 degreesMinutesSeconds 3 0 degreesMinutesSeconds equals'), '12°30′0″')
        assert.equal(answerAfter('1 2 degreesMinutesSeconds 3 0 degreesMinutesSeconds 1 5 degreesMinutesSeconds equals'), '12°30′15″')
    })
    test('°′″ switches a decimal answer to d°m′s″ and back', () => {
        assert.equal(answerAfter('1 2 decimalPoint 7 5 equals degreesMinutesSeconds'), '12°45′0″')
        assert.equal(answerAfter('1 2 decimalPoint 7 5 equals degreesMinutesSeconds degreesMinutesSeconds'), '51⌟4')
    })
    test('DMS values can be used in sums', () => assert.equal(answerAfter('1 degreesMinutesSeconds 3 0 degreesMinutesSeconds add 2 degreesMinutesSeconds 4 5 degreesMinutesSeconds equals'), '4°15′0″'))
    test('DMS with S⇔D gives degrees as a decimal', () => assert.equal(answerAfter('1 degreesMinutesSeconds 3 0 degreesMinutesSeconds equals fractionDecimal'), '1.5'))
    test('toDegreesMinutesSeconds', () => {
        assert.equal(toDegreesMinutesSeconds(0.5), '0°30′0″')
        assert.equal(toDegreesMinutesSeconds(-1.2575), '-1°15′27″')
        assert.equal(toDegreesMinutesSeconds(10.999999999), '11°0′0″')
    })
})

describe('factorials, permutations, combinations', () => {
    test('x! (SHIFT x⁻¹)', () => {
        assert.equal(answerAfter('5 shift reciprocal equals'), '120')
        assert.equal(answerAfter('0 shift reciprocal equals'), '1')
        assert.equal(answerAfter('6 9 shift reciprocal equals'), '1.71122452428×10^98')
    })
    test('x! of a non-whole, negative or too big number is a Math ERROR', () => {
        assert.equal(answerAfter('decimalPoint 5 shift reciprocal equals'), 'Math ERROR')
        assert.equal(answerAfter('openBracket negative 1 closeBracket shift reciprocal equals'), 'Math ERROR')
        assert.equal(answerAfter('7 0 shift reciprocal equals'), 'Math ERROR')
    })
    test('nPr (SHIFT ×)', () => assert.equal(answerAfter('5 shift multiply 2 equals'), '20'))
    test('nCr (SHIFT ÷)', () => {
        assert.equal(answerAfter('5 shift divide 2 equals'), '10')
        assert.equal(answerAfter('5 2 shift divide 5 equals'), '2,598,960')
    })
    test('nPr with r > n is a Math ERROR', () => assert.equal(answerAfter('2 shift multiply 5 equals'), 'Math ERROR'))
})

describe('other functions', () => {
    test('Abs', () => assert.equal(answerAfter('absolute negative 7 equals'), '7'))
    test('% (SHIFT Ans)', () => {
        assert.equal(answerAfter('5 0 shift answer equals'), '1⌟2')
        assert.equal(answerAfter('2 0 0 multiply 1 5 shift answer equals'), '30')
    })
    test('π and e', () => {
        assert.equal(answerAfter('shift timesTenPower equals'), '3.14159265359')
        assert.equal(answerAfter('alpha timesTenPower equals'), '2.71828182846')
    })
    test('Pol (SHIFT +) gives r and θ', () => assert.equal(answerAfter('shift add 3 shift closeBracket 4 equals'), 'r=5\nθ=53.1301023542'))
    test('Rec (SHIFT −) gives x and y', () => assert.equal(answerAfter('shift subtract 2 shift closeBracket 6 0 equals'), 'x=1\ny=1.73205080757'))
    test('Pol stores r in x and θ in y', () => {
        const calculator = calculatorAfter('shift add 3 shift closeBracket 4 equals')
        assert.equal(answerAfter('allClear alpha closeBracket equals', calculator), '5')
    })
    test('Pol must be the whole expression', () => assert.equal(answerAfter('1 add shift add 3 shift closeBracket 4 equals'), 'Syntax ERROR'))
    test('Ran# (SHIFT .)', () => assert.equal(answerAfter('shift decimalPoint equals'), '1⌟2'))
    test('RanInt# (ALPHA .)', () => assert.equal(answerAfter('alpha decimalPoint 1 shift closeBracket 6 equals'), '4'))
    test('Rnd (SHIFT 0) rounds to the Fix setting', () => {
        assert.equal(answerAfter('shift menu 2 3 2 shift 0 1 divide 3 shift equals'), '0.33')
        assert.equal(answerAfter('shift menu 2 3 2 shift 0 1 divide 3 shift equals multiply 3 shift equals'), '0.99')
    })
})

describe('number format settings', () => {
    test('Fix', () => assert.equal(answerAfter('shift menu 2 3 2 2 divide 3 fractionDecimal'), '0.67'))
    test('Sci', () => assert.equal(answerAfter('shift menu 2 4 3 1 2 3 4 5 equals'), '1.23×10^4'))
    test('Norm 1 uses ×10 below 0.01', () => assert.equal(answerAfter('shift menu 2 1 decimalPoint 0 0 1 fractionDecimal'), '1×10^-3'))
    test('FIX and SCI indicators', () => {
        assert.equal(pressAndShow('shift menu 2 3 2').indicators.fixed, true)
        assert.equal(pressAndShow('shift menu 2 4 3').indicators.scientific, true)
    })
    test('digit separator can be turned off', () => assert.equal(answerAfter('shift menu 5 2 1 2 3 4 equals'), '1234'))
    test('angle indicator', () => {
        assert.equal(pressAndShow('').indicators.angleUnit, 'D')
        assert.equal(pressAndShow('shift menu 1 2').indicators.angleUnit, 'R')
        assert.equal(pressAndShow('shift menu 1 3').indicators.angleUnit, 'G')
    })
    test('MENU opens SETUP too', () => assert.equal(pressAndShow('menu').menu.title, 'SETUP'))
    test('AC leaves SETUP without changing anything', () => {
        const display = pressAndShow('shift menu 1 allClear')
        assert.equal(display.screen, 'calculation')
        assert.equal(display.indicators.angleUnit, 'D')
    })
})

describe('ENG and FACT', () => {
    test('ENG uses powers of 10 in steps of 3', () => {
        assert.equal(answerAfter('1 2 3 4 equals engineering'), '1.234×10^3')
        assert.equal(answerAfter('1 2 3 4 equals engineering engineering'), '0.001234×10^6')
        assert.equal(answerAfter('1 2 3 4 equals shift engineering'), '1,234×10^0')
        assert.equal(answerAfter('decimalPoint 0 0 5 equals engineering'), '5×10^-3')
    })
    test('FACT (SHIFT °′″) gives prime factors', () => {
        assert.equal(answerAfter('3 6 0 equals shift degreesMinutesSeconds'), '2^3×3^2×5')
        assert.equal(answerAfter('9 7 equals shift degreesMinutesSeconds'), '97')
    })
    test('FACT of a non-whole number is a Math ERROR', () => assert.equal(answerAfter('decimalPoint 5 equals shift degreesMinutesSeconds'), 'Math ERROR'))
    test('primeFactors', () => assert.deepEqual(primeFactors(9999999967), [[9999999967, 1]]))
})

describe('memory and variables', () => {
    test('STO stores the answer in a variable', () => {
        const calculator = calculatorAfter('7 equals store negative')
        assert.equal(calculator.getDisplay().expressionText, 'Ans→A')
        assert.equal(answerAfter('allClear alpha negative multiply 2 equals', calculator), '14')
    })
    test('STO from a typed expression calculates it first', () => {
        const calculator = calculatorAfter('2 add 3 store sine')
        assert.equal(calculator.getDisplay().expressionText, '2+3→D')
        assert.equal(answerAfter('alpha sine equals', calculator), '5')
    })
    test('every variable key works', () => {
        const variableKeys = {
            negative: 'A', degreesMinutesSeconds: 'B', reciprocal: 'C', sine: 'D', cosine: 'E', tangent: 'F',
            closeBracket: 'x', fractionDecimal: 'y', memoryPlus: 'M',
        }
        for (const [key, name] of Object.entries(variableKeys)) {
            const calculator = calculatorAfter(`9 equals store ${key}`)
            assert.equal(answerAfter(`alpha ${key} add 1 equals`, calculator), '10', name)
        }
    })
    test('STO then a key with no variable cancels', () => {
        const display = pressAndShow('7 equals store 5')
        assert.equal(display.indicators.storing, false)
        assert.equal(display.answerText, '7')
    })
    test('STO indicator', () => assert.equal(pressAndShow('7 equals store').indicators.storing, true))
    test('variables start at 0', () => assert.equal(answerAfter('alpha tangent equals'), '0'))
    test('M+ and M−', () => {
        const calculator = calculatorAfter('1 0 equals memoryPlus 4 memoryPlus 3 shift memoryPlus')
        assert.equal(calculator.getDisplay().indicators.memory, true)
        assert.equal(answerAfter('alpha memoryPlus equals', calculator), '11')
    })
    test('M+ shows what was added', () => assert.deepEqual([expressionAfter('6 memoryPlus'), answerAfter('6 memoryPlus')], ['6M+', '6']))
    test('RECALL (SHIFT STO) shows the variables', () => {
        const display = pressAndShow('5 equals store cosine shift store')
        assert.equal(display.menu.title, 'RECALL')
        assert.match(display.menu.lines.join(' '), /E=5/)
        assert.equal(display.indicators.recalling, true)
    })
    test('RECALL then a variable key types it', () => assert.equal(expressionAfter('5 equals store cosine shift store cosine'), 'E'))
})

describe('Ans', () => {
    test('typing an operator first uses Ans', () => {
        assert.equal(expressionAfter('add 1'), 'Ans+1')
        assert.equal(answerAfter('5 equals multiply 2 equals'), '10')
    })
    test('Ans key', () => assert.equal(answerAfter('6 equals answer add answer equals'), '12'))
    test('Ans is the last answer', () => assert.equal(answerAfter('2 add 3 equals 1 0 subtract answer equals'), '5'))
    test('a digit after an answer starts fresh', () => assert.equal(expressionAfter('2 add 3 equals 7'), '7'))
    test('−  after an answer carries on from it', () => assert.equal(expressionAfter('5 equals subtract 2'), 'Ans−2'))
    test('− at the start is a negative sign', () => assert.equal(answerAfter('subtract 5 add 2 equals'), '-3'))
    test('− after an operator is a negative sign', () => assert.equal(answerAfter('5 multiply subtract 3 equals'), '-15'))
    test('an error does not change Ans', () => assert.equal(answerAfter('2 add 2 equals 5 divide 0 equals allClear answer equals'), '4'))
})

describe('editing', () => {
    test('DEL removes the token before the cursor', () => assert.equal(expressionAfter('1 2 3 delete'), '12'))
    test('DEL removes a whole function at once', () => assert.equal(expressionAfter('sine delete'), ''))
    test('arrows move the cursor, typing inserts there', () => assert.equal(expressionAfter('1 2 3 left left 9'), '1923'))
    test('DEL at the cursor position', () => assert.equal(expressionAfter('1 2 3 left delete'), '13'))
    test('the cursor wraps around', () => {
        assert.equal(expressionAfter('1 2 right 9'), '912')
        assert.equal(expressionAfter('1 2 left left left 9'), '129')
    })
    test('INS (SHIFT DEL) switches to typing over', () => assert.equal(expressionAfter('1 2 3 left left shift delete 9'), '193'))
    test('UNDO (ALPHA DEL)', () => {
        assert.equal(expressionAfter('1 2 3 delete alpha delete'), '123')
        assert.equal(expressionAfter('1 2 alpha delete'), '1')
    })
    test('long expressions stop at 99 keys', () => {
        assert.equal(pressAndShow(Array(120).fill('1').join(' ')).expressionText.length, 99)
    })
    test('AC clears the expression', () => assert.equal(expressionAfter('1 add 2 allClear'), ''))
})

describe('your rules for answers', () => {
    test('DEL does nothing to an answer', () => {
        const display = pressAndShow('2 add 3 equals delete delete')
        assert.deepEqual([display.expressionText, display.answerText], ['2+3', '5'])
        assert.equal(answerAfter('1 0 power 2 5 equals delete'), '1×10^25')
    })
    test('the answer can still be used after DEL', () => assert.equal(answerAfter('2 add 3 equals delete multiply 2 equals'), '10'))
    test('= twice does not repeat the last operation', () => {
        assert.equal(answerAfter('2 add 3 equals equals'), '5')
        assert.equal(answerAfter('answer add 1 equals equals equals'), '1')
    })
    test('◀ after an answer goes back to edit the expression', () => {
        assert.equal(answerAfter('2 add 3 equals left 0 equals'), '32')      // 2+30
        assert.equal(answerAfter('2 add 3 equals right 1 equals'), '15')     // 12+3
    })
})

describe('history', () => {
    test('▲ shows earlier calculations', () => {
        const calculator = calculatorAfter('1 add 1 equals 2 add 2 equals')
        assert.deepEqual([pressAndShow('up', calculator).expressionText, pressAndShow('', calculator).answerText], ['1+1', '2'])
        assert.equal(pressAndShow('up', calculator).expressionText, '1+1')        // already the oldest
        assert.equal(pressAndShow('down', calculator).expressionText, '2+2')
        assert.equal(pressAndShow('allClear up', calculator).expressionText, '2+2')      // from a cleared screen, ▲ starts at the newest
    })
    test('▲ indicator', () => {
        assert.equal(pressAndShow('').indicators.olderHistory, false)
        assert.equal(pressAndShow('1 equals').indicators.olderHistory, false)           // the only one is on screen
        assert.equal(pressAndShow('1 equals 2 equals').indicators.olderHistory, true)
        assert.equal(pressAndShow('1 equals 2 equals up').indicators.newerHistory, true)
        assert.equal(pressAndShow('1 equals allClear').indicators.olderHistory, true)
    })
    test('editing an old calculation', () => assert.equal(answerAfter('2 multiply 3 equals 9 equals up left 0 equals'), '60'))
})

describe('errors', () => {
    test('Math ERROR', () => assert.equal(answerAfter('5 divide 0 equals'), 'Math ERROR'))
    test('Syntax ERROR', () => {
        assert.equal(answerAfter('1 add multiply 2 equals'), 'Syntax ERROR')
        assert.equal(answerAfter('closeBracket equals'), 'Syntax ERROR')
        assert.equal(answerAfter('1 decimalPoint 2 decimalPoint 3 equals'), 'Syntax ERROR')
        assert.equal(answerAfter('2 timesTenPower equals'), 'Syntax ERROR')
    })
    test('◀ or ▶ go back to the place of the error', () => {
        const display = pressAndShow('1 add 5 divide 0 add 2 equals left')
        assert.equal(display.expressionText, '1+5÷0+2')
        assert.equal(display.screen, 'calculation')
        assert.match(display.expressionHtml, /5<\/span><span class="cursor"><\/span><span class="token">÷/)   // cursor at the ÷
    })
    test('AC clears an error', () => assert.equal(pressAndShow('5 divide 0 equals allClear').screen, 'calculation'))
    test('other keys are ignored on an error', () => assert.equal(answerAfter('5 divide 0 equals 7 add'), 'Math ERROR'))
    test('= with nothing typed does nothing', () => assert.equal(pressAndShow('equals').screen, 'calculation'))
})

describe('SHIFT, ALPHA, power and reset', () => {
    test('SHIFT and ALPHA indicators', () => {
        assert.equal(pressAndShow('shift').indicators.shift, true)
        assert.equal(pressAndShow('alpha').indicators.alpha, true)
        assert.equal(pressAndShow('shift shift').indicators.shift, false)
        assert.equal(pressAndShow('shift 1').indicators.shift, false)
    })
    test('SHIFT then ALPHA switches to ALPHA', () => assert.equal(expressionAfter('shift alpha negative'), 'A'))
    test('a key with no SHIFT function does nothing', () => assert.equal(expressionAfter('shift 5'), ''))
    test('OFF (SHIFT AC) and ON', () => {
        const calculator = calculatorAfter('5 equals store negative shift allClear')
        assert.equal(calculator.getDisplay().poweredOn, false)
        assert.equal(answerAfter('7', calculator), '')
        assert.equal(calculator.getDisplay().poweredOn, false)
        assert.equal(answerAfter('on alpha negative equals', calculator), '5')    // memory survives OFF
    })
    test('RESET (SHIFT 9) asks first', () => {
        assert.equal(answerAfter('shift 9'), 'Reset All?')
        assert.equal(answerAfter('5 equals store negative shift 9 allClear alpha negative equals'), '5')
    })
    test('RESET clears variables, settings and history', () => {
        const calculator = calculatorAfter('5 equals store negative shift menu 1 2 shift 9 equals')
        const display = calculator.getDisplay()
        assert.equal(display.indicators.angleUnit, 'D')
        assert.equal(display.indicators.olderHistory, false)
        assert.equal(answerAfter('alpha negative equals', calculator), '0')
    })
})

describe('keyboard', () => {
    test('maps keys to calculator keys', () => {
        assert.deepEqual(calculatorKeysFor('7'), ['7'])
        assert.deepEqual(calculatorKeysFor('*'), ['multiply'])
        assert.deepEqual(calculatorKeysFor('!'), ['shift', 'reciprocal'])
        assert.deepEqual(calculatorKeysFor('p'), ['shift', 'timesTenPower'])
        assert.deepEqual(calculatorKeysFor('Enter'), ['equals'])
        assert.deepEqual(calculatorKeysFor('ArrowLeft'), ['left'])
    })
    test('unused keys return null', () => {
        for (const key of ['', 'b', 'Tab', 'Shift', 'F5', ' ', 'constructor', 'toString']) assert.equal(calculatorKeysFor(key), null)
    })
    test('every keyboard key is a real calculator key', () => {
        for (const key of [...'0123456789.,+-*/^()!%xXsctlnrpea', 'Enter', 'Backspace', 'Escape', 'Delete', 'ArrowUp', 'ArrowDown']) {
            for (const calculatorKey of calculatorKeysFor(key)) assert.ok(calculatorKey in KEY_ACTIONS, `${key} -> ${calculatorKey}`)
        }
    })
    test('pressKeys clears SHIFT left on by the mouse', () => {
        const calculator = createCalculator()
        calculator.press('shift')
        calculator.pressKeys(['shift', 'reciprocal'])
        assert.equal(calculator.getDisplay().expressionText, 'Ans!')   // x!, not SHIFT pressed twice
    })
})

describe('saving state', () => {
    test('export and import keep settings, variables and Ans', () => {
        const original = calculatorAfter('8 equals store negative shift menu 1 2')
        const restored = createCalculator()
        restored.importState(JSON.parse(JSON.stringify(original.exportState())))
        assert.equal(restored.getDisplay().indicators.angleUnit, 'R')
        assert.equal(answerAfter('alpha negative add answer equals', restored), '16')
    })
    test('bad saved data is ignored', () => {
        const calculator = createCalculator()
        const badSavedStates = [
            null, 5, 'x',
            { settings: { angleUnit: 'up', numberFormat: { style: 'fixed', digits: 99 } }, variables: { A: 'no', Z: 1 }, answer: Infinity },
        ]
        for (const badState of badSavedStates) calculator.importState(badState)
        const display = calculator.getDisplay()
        assert.equal(display.indicators.angleUnit, 'D')
        assert.equal(display.indicators.fixed, false)
        assert.equal(answerAfter('alpha negative add answer equals', calculator), '0')
    })
})

describe('screen output', () => {
    test('fractions are stacked in HTML', () => {
        assert.match(pressAndShow('1 divide 3 equals').answerHtml, /class="fraction"><span class="fraction-numerator">1<\/span><span class="fraction-denominator">3</)
    })
    test('typed fractions are stacked too', () => {
        assert.match(pressAndShow('2 fraction 5').expressionHtml, /class="fraction"><span class="fraction-numerator"><span class="token">2<\/span><\/span><span class="fraction-denominator"><span class="token">5/)
    })
    test('powers are raised', () => assert.match(pressAndShow('1 0 power 2 5 equals').answerHtml, /×10<sup>25<\/sup>/))
    test('no HTML can come from the expression', () => {
        for (const token of Object.values(TOKENS)) assert.doesNotMatch(token.text, /[<>&"]/)
    })
})

describe('engine internals', () => {
    test('evaluate', () => {
        assert.deepEqual(evaluate(['2', '+', '3', '×', '4']), { value: 14 })
        assert.throws(() => evaluate(['1', '÷', '0']), { kind: 'Math' })
        assert.throws(() => evaluate(['+']), { kind: 'Syntax' })
    })
    test('toFraction', () => {
        assert.deepEqual(toFraction(0.75), { numerator: 3, denominator: 4 })
        assert.deepEqual(toFraction(-1 / 3), { numerator: -1, denominator: 3 })
        assert.equal(toFraction(Math.PI), null)
        assert.equal(toFraction(2), null)
    })
})

describe('random expressions match a reference calculation', () => {
    // Compares against plain JavaScript, which uses the same order for + − × ÷
    test('500 random expressions', () => {
        let seed = 12345
        const randomBelow = (limit) => (seed = (seed * 1103515245 + 12345) % 2147483648) % limit
        const OPERATORS = [['+', 'add'], ['-', 'subtract'], ['*', 'multiply'], ['/', 'divide']]
        for (let i = 0; i < 500; i++) {
            const firstNumber = String(randomBelow(1000))
            const javascriptParts = [firstNumber]
            const keys = [digitKeys(firstNumber)]
            for (let term = 0, termCount = 1 + randomBelow(5); term < termCount; term++) {
                const [symbol, key] = OPERATORS[randomBelow(4)]
                const number = String(1 + randomBelow(999))
                javascriptParts.push(symbol, number)
                keys.push(key, digitKeys(number))
            }
            const expression = javascriptParts.join(' ')
            const expected = Function(`return ${expression}`)()
            const shown = Number(pressAndShow(keys.join(' ') + ' shift equals').answerText.replace(/,/g, '').replace('×10^', 'e'))
            const tolerance = Math.abs(expected) * 1e-11 + 1e-11
            assert.ok(Math.abs(shown - expected) <= tolerance, `${expression}: shown ${shown}, expected ${expected}`)
        }
    })
})
