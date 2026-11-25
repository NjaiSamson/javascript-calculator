// Unit tests for the basic calculator on its own, and for extend(). Run with: npm test
const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const Basic = require('../scripts/basic-calculator.js')

function show(sequence, calc = Basic.createCalculator()) {
    sequence.split(/\s+/).filter(Boolean).forEach((k) => calc.press(k))
    return calc.getDisplay()
}
const out = (sequence, calc) => {
    const d = show(sequence, calc)
    return d.screen === 'menu' ? d.menu.title : d.outputText
}

describe('basic calculator', () => {
    test('+ − × ÷ with the right order', () => {
        assert.equal(out('1 add 2 mul 3 equals'), '7')
        assert.equal(out('lparen 1 add 2 rparen mul 3 equals'), '9')
        assert.equal(out('8 sub 1 0 equals'), '-2')
    })
    test('fractions and S⇔D', () => {
        assert.equal(out('1 div 3 equals'), '1⌟3')
        assert.equal(out('1 div 3 equals sd'), '0.333333333333')
        assert.equal(out('1 frac 2 add 1 frac 4 equals'), '3⌟4')
        assert.equal(out('7 div 4 equals shift sd'), '1⌟3⌟4')
    })
    test('% and (−)', () => {
        assert.equal(out('2 0 0 mul 1 5 shift ans equals'), '30')
        assert.equal(out('neg 4 add 1 equals'), '-3')
    })
    test('Ans, M+ and M−', () => {
        assert.equal(out('5 equals mul 2 equals'), '10')
        const calc = Basic.createCalculator()
        show('1 0 mplus 4 shift mplus', calc)
        assert.equal(calc.getDisplay().indicators.memory, true)
        assert.equal(calc.exportState().vars.M, 6)
    })
    test('editing, history and errors', () => {
        assert.equal(show('1 2 3 left del').inputText, '13')
        assert.equal(show('1 add 1 equals 2 add 2 equals up').inputText, '1+1')
        assert.equal(out('5 div 0 equals'), 'Math ERROR')
        assert.equal(out('1 add mul equals'), 'Syntax ERROR')
    })
    test('has no scientific keys', () => {
        for (const key of ['sin', 'log', 'sqrt', 'pow', 'sto', 'menu', 'exp']) assert.ok(!(key in Basic.KEYMAP), key)
        assert.equal(show('sin 1').inputText, '1')
        assert.equal(Basic.keyToKeys('s'), null)
        assert.equal(Basic.TOKENS['sin('], undefined)
    })
    test('SHIFT functions that belong to the basic keys', () => {
        assert.equal(out('2 add 2 shift equals'), '4')
        assert.equal(out('shift 9'), 'Reset All?')
        assert.equal(show('shift ac').power, false)
    })
})

describe('extend()', () => {
    // A tiny extension: a "double" postfix on the cube key, and a constant on the exp key
    const Doubling = Basic.extend({
        tokens: [['post', ['×2']], ['const', ['τ']]],
        keys: { cube: { normal: 'ins:×2' }, exp: { normal: 'ins:τ' } },
        postfix: { '×2': (v) => v * 2 },
        constants: { 'τ': () => 2 * Math.PI },
    })

    test('adds tokens, keys and maths', () => {
        assert.equal(out('2 1 cube equals', Doubling.createCalculator()), '42')
        assert.equal(out('exp div 2 equals', Doubling.createCalculator()), '3.14159265359')
    })
    test('keeps every basic key working', () => {
        assert.equal(out('1 div 4 add 1 frac 4 equals', Doubling.createCalculator()), '1⌟2')
    })
    test('does not change the basic calculator', () => {
        assert.ok(!('cube' in Basic.KEYMAP))
        assert.equal(Basic.TOKENS['×2'], undefined)
    })
})
