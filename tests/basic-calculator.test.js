// Unit tests for the basic calculator on its own, and for extend(). Run with: npm test
const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const BasicCalculator = require('../scripts/basic-calculator.js')

// Presses keys by name, e.g. pressAndShow('1 add 2 equals')
function pressAndShow(keySequence, calculator = BasicCalculator.createCalculator()) {
    keySequence.split(/\s+/).filter(Boolean).forEach((key) => calculator.press(key))
    return calculator.getDisplay()
}
const answerAfter = (keySequence, calculator) => {
    const display = pressAndShow(keySequence, calculator)
    return display.screen === 'menu' ? display.menu.title : display.answerText
}

describe('basic calculator', () => {
    test('+ − × ÷ with the right order', () => {
        assert.equal(answerAfter('1 add 2 multiply 3 equals'), '7')
        assert.equal(answerAfter('openBracket 1 add 2 closeBracket multiply 3 equals'), '9')
        assert.equal(answerAfter('8 subtract 1 0 equals'), '-2')
    })
    test('fractions and S⇔D', () => {
        assert.equal(answerAfter('1 divide 3 equals'), '1⌟3')
        assert.equal(answerAfter('1 divide 3 equals fractionDecimal'), '0.333333333333')
        assert.equal(answerAfter('1 fraction 2 right add 1 fraction 4 equals'), '3⌟4')
        assert.equal(answerAfter('5 equals fraction 1 down 2 equals'), '1⌟2')
        assert.equal(answerAfter('7 divide 4 equals shift fractionDecimal'), '1⌟3⌟4')
    })
    test('% and (−)', () => {
        assert.equal(answerAfter('2 0 0 multiply 1 5 shift answer equals'), '30')
        assert.equal(answerAfter('negative 4 add 1 equals'), '-3')
    })
    test('Ans, M+ and M−', () => {
        assert.equal(answerAfter('5 equals multiply 2 equals'), '10')
        const calculator = BasicCalculator.createCalculator()
        pressAndShow('1 0 memoryPlus 4 shift memoryPlus', calculator)
        assert.equal(calculator.getDisplay().indicators.memory, true)
        assert.equal(calculator.exportState().variables.M, 6)
    })
    test('editing, history and errors', () => {
        assert.equal(pressAndShow('1 2 3 left delete').expressionText, '13')
        assert.equal(pressAndShow('1 add 1 equals 2 add 2 equals up').expressionText, '1+1')
        assert.equal(answerAfter('5 divide 0 equals'), 'Math ERROR')
        assert.equal(answerAfter('1 add multiply equals'), 'Syntax ERROR')
    })
    test('has no scientific keys', () => {
        for (const key of ['sine', 'log', 'squareRoot', 'power', 'store', 'menu', 'timesTenPower']) {
            assert.ok(!(key in BasicCalculator.KEY_ACTIONS), key)
        }
        assert.equal(pressAndShow('sine 1').expressionText, '1')
        assert.equal(BasicCalculator.calculatorKeysFor('s'), null)
        assert.equal(BasicCalculator.TOKENS['sin('], undefined)
    })
    test('SHIFT functions that belong to the basic keys', () => {
        assert.equal(answerAfter('2 add 2 shift equals'), '4')
        assert.equal(answerAfter('shift 9'), 'Reset All?')
        assert.equal(pressAndShow('shift allClear').poweredOn, false)
    })
})

describe('extend()', () => {
    // A tiny extension: a "double" postfix on the cube key, and a constant on the ×10ˣ key
    const DoublingCalculator = BasicCalculator.extend({
        tokens: [['postfix', ['×2']], ['constant', ['τ']]],
        keys: { cube: { normal: 'type:×2' }, timesTenPower: { normal: 'type:τ' } },
        postfixOperators: { '×2': (value) => value * 2 },
        constants: { 'τ': () => 2 * Math.PI },
    })

    test('adds tokens, keys and maths', () => {
        assert.equal(answerAfter('2 1 cube equals', DoublingCalculator.createCalculator()), '42')
        assert.equal(answerAfter('timesTenPower divide 2 equals', DoublingCalculator.createCalculator()), '3.14159265359')
    })
    test('keeps every basic key working', () => {
        assert.equal(answerAfter('1 divide 4 add 1 fraction 4 equals', DoublingCalculator.createCalculator()), '1⌟2')
    })
    test('does not change the basic calculator', () => {
        assert.ok(!('cube' in BasicCalculator.KEY_ACTIONS))
        assert.equal(BasicCalculator.TOKENS['×2'], undefined)
    })
})
