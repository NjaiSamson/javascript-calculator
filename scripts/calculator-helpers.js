/**
 * Helpers shared by the basic and scientific calculators: rounding, fractions,
 * number formatting, and turning answers into text or HTML.
 */
(function (root) {
    'use strict'

    const SIGNIFICANT_DIGITS = 12
    const LARGEST_NUMBER = 1e100        // anything this big is a Math ERROR
    const LARGEST_DENOMINATOR = 9999    // bigger fractions are shown as decimals

    class CalculatorError extends Error {
        constructor(kind, position) {
            super(kind + ' ERROR')
            this.kind = kind              // 'Math' or 'Syntax'
            this.position = position      // the token the cursor jumps to
        }
    }

    function throwMathError(position) {
        throw new CalculatorError('Math', position)
    }

    /** Rounds to 12 significant digits, which also hides float noise like 0.1 + 0.2. */
    function roundToPrecision(number) {
        if (number === 0) return 0
        const rounded = parseFloat(number.toPrecision(SIGNIFICANT_DIGITS))
        return Object.is(rounded, -0) ? 0 : rounded
    }

    const isWholeNumber = (number) => Number.isInteger(roundToPrecision(number))

    /** Returns the value, or throws a Math ERROR if it isn't a number or is too big. */
    function ensureValid(value, position) {
        if (!Number.isFinite(value) || Math.abs(value) >= LARGEST_NUMBER) throwMathError(position)
        return value
    }

    /** Finds a fraction equal to the value, or null if there isn't one with a small enough denominator. */
    function toFraction(value, largestDenominator = LARGEST_DENOMINATOR) {
        if (!Number.isFinite(value) || Number.isInteger(value)) return null
        const sign = value < 0 ? -1 : 1
        const size = Math.abs(value)
        const target = roundToPrecision(size)

        // Continued fractions: each step gives a closer numerator/denominator pair
        let previousNumerator = 0, numerator = 1
        let previousDenominator = 1, denominator = 0
        let remainder = size
        for (let step = 0; step < 40; step++) {
            const wholePart = Math.floor(remainder)
            const nextNumerator = wholePart * numerator + previousNumerator
            const nextDenominator = wholePart * denominator + previousDenominator
            if (nextDenominator > largestDenominator || nextNumerator >= 1e10) break
            previousNumerator = numerator
            numerator = nextNumerator
            previousDenominator = denominator
            denominator = nextDenominator
            if (roundToPrecision(numerator / denominator) === target) {
                return denominator === 1 ? null : { numerator: sign * numerator, denominator }
            }
            const fractionalPart = remainder - wholePart
            if (fractionalPart < 1e-15) break
            remainder = 1 / fractionalPart
        }
        return null
    }

    const trimTrailingZeros = (text) => (text.includes('.') ? text.replace(/\.?0+$/, '') : text)

    /** Writes a number out in full, without an exponent. */
    function fullNumberText(value) {
        if (value === 0) return '0'
        const digitsBeforePoint = Math.floor(Math.log10(Math.abs(value))) + 1
        const decimalPlaces = Math.max(0, Math.min(20, SIGNIFICANT_DIGITS - digitsBeforePoint))
        return trimTrailingZeros(value.toFixed(decimalPlaces))
    }

    function toScientific(value, significantDigits, keepTrailingZeros) {
        const [mantissa, exponent] = value.toExponential(significantDigits - 1).split('e')
        return { mantissa: keepTrailingZeros ? mantissa : trimTrailingZeros(mantissa), exponent: Number(exponent) }
    }

    /** Splits a number into the mantissa and exponent the current number format calls for. */
    function formatDecimal(value, settings) {
        value = roundToPrecision(value)
        const { style, digits } = settings.numberFormat
        const size = Math.abs(value)
        if (style === 'scientific') return toScientific(value, digits || 10, true)
        if (style === 'fixed') {
            if (size >= 1e12) return toScientific(value, SIGNIFICANT_DIGITS, false)
            return { mantissa: value.toFixed(digits), exponent: null }
        }
        const smallestWrittenOut = style === 'normal1' ? 1e-2 : 1e-9
        if (value !== 0 && (size < smallestWrittenOut || size >= 1e12)) return toScientific(value, SIGNIFICANT_DIGITS, false)
        return { mantissa: fullNumberText(value), exponent: null }
    }

    function addDigitSeparators(numberText, settings) {
        if (!settings.digitSeparator) return numberText
        const [wholePart, decimalPart] = numberText.split('.')
        const withCommas = wholePart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
        return decimalPart === undefined ? withCommas : withCommas + '.' + decimalPart
    }

    // Answers are lists of parts, so they can be shown as plain text (for tests) or HTML
    const textPart = (text) => ({ type: 'text', text })
    const superscriptPart = (text) => ({ type: 'superscript', text: String(text) })
    const lineBreakPart = () => ({ type: 'lineBreak' })

    function numberToParts(value, settings) {
        const { mantissa, exponent } = formatDecimal(value, settings)
        const parts = [textPart(addDigitSeparators(mantissa, settings))]
        if (exponent !== null) parts.push(textPart('×10'), superscriptPart(exponent))
        return parts
    }

    function fractionToParts(value, showMixed) {
        const fraction = toFraction(value)
        const sign = fraction.numerator < 0 ? [textPart('-')] : []
        const numerator = Math.abs(fraction.numerator)
        const { denominator } = fraction
        if (showMixed && numerator > denominator) {
            return [...sign, { type: 'fraction', whole: Math.floor(numerator / denominator), numerator: numerator % denominator, denominator }]
        }
        return [...sign, { type: 'fraction', numerator, denominator }]
    }

    function partsToText(parts) {
        return parts.map((part) => {
            if (part.type === 'text') return part.text
            if (part.type === 'superscript') return '^' + part.text
            if (part.type === 'lineBreak') return '\n'
            const { whole, numerator, denominator } = part
            return whole !== undefined ? `${whole}⌟${numerator}⌟${denominator}` : `${numerator}⌟${denominator}`
        }).join('')
    }

    const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
    const withMinusSigns = (text) => escapeHtml(text).replace(/-/g, '−')

    function partsToHtml(parts) {
        return parts.map((part) => {
            if (part.type === 'text') return withMinusSigns(part.text)
            if (part.type === 'superscript') return `<sup>${withMinusSigns(part.text)}</sup>`
            if (part.type === 'lineBreak') return '<br>'
            const whole = part.whole !== undefined ? `<span class="fraction-whole">${part.whole}</span>` : ''
            return `${whole}<span class="fraction"><span class="fraction-numerator">${part.numerator}</span>` +
                `<span class="fraction-denominator">${part.denominator}</span></span>`
        }).join('')
    }

    const api = {
        SIGNIFICANT_DIGITS, LARGEST_NUMBER, LARGEST_DENOMINATOR, CalculatorError, throwMathError,
        roundToPrecision, isWholeNumber, ensureValid, toFraction, trimTrailingZeros, fullNumberText,
        formatDecimal, addDigitSeparators, textPart, superscriptPart, lineBreakPart, numberToParts,
        fractionToParts, partsToText, partsToHtml, escapeHtml,
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.CalculatorHelpers = api
})(globalThis)
