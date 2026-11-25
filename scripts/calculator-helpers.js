/**
 * Helpers shared by the basic and scientific calculators: rounding, fractions,
 * number formatting, and turning answers into text or HTML.
 */
(function (root) {
    'use strict'

    const PRECISION = 12        // significant digits
    const MAX_ABS = 1e100       // anything this big is a Math ERROR
    const MAX_DEN = 9999        // largest denominator shown as a fraction

    class CalcError extends Error {
        constructor(kind, pos) {
            super(kind + ' ERROR')
            this.kind = kind      // 'Math' or 'Syntax'
            this.pos = pos        // where the cursor jumps to
        }
    }

    /** Throws a Math ERROR at token `pos`. */
    function mathError(pos) {
        throw new CalcError('Math', pos)
    }

    /** Rounds to 12 significant digits, which also hides float noise like 0.1 + 0.2. */
    function round(n) {
        if (n === 0) return 0
        const r = parseFloat(n.toPrecision(PRECISION))
        return Object.is(r, -0) ? 0 : r
    }

    const isWhole = (n) => Number.isInteger(round(n))

    /** Returns v, or throws a Math ERROR if it isn't a number or is too big. */
    function check(v, pos) {
        if (!Number.isFinite(v) || Math.abs(v) >= MAX_ABS) mathError(pos)
        return v
    }

    /** Finds a fraction equal to v, or null if there isn't one with a small enough denominator. */
    function toFraction(v, maxDen = MAX_DEN) {
        if (!Number.isFinite(v) || Number.isInteger(v)) return null
        const sign = v < 0 ? -1 : 1
        const x = Math.abs(v)
        const target = round(x)
        let h0 = 0, h1 = 1, k0 = 1, k1 = 0
        let b = x
        for (let step = 0; step < 40; step++) {
            const a = Math.floor(b)
            const h2 = a * h1 + h0
            const k2 = a * k1 + k0
            if (k2 > maxDen || h2 >= 1e10) break
            h0 = h1; h1 = h2; k0 = k1; k1 = k2
            if (round(h1 / k1) === target) return k1 === 1 ? null : { n: sign * h1, d: k1 }
            const rest = b - a
            if (rest < 1e-15) break
            b = 1 / rest
        }
        return null
    }

    const trimZeros = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s)

    // Writes a number out in full, without an exponent
    function plain(v) {
        if (v === 0) return '0'
        const before = Math.floor(Math.log10(Math.abs(v))) + 1
        const decimals = Math.max(0, Math.min(20, PRECISION - before))
        return trimZeros(v.toFixed(decimals))
    }

    function scientific(v, sig, keepZeros) {
        const [m, e] = v.toExponential(sig - 1).split('e')
        return { mant: keepZeros ? m : trimZeros(m), exp: Number(e) }
    }

    function decimalForm(v, settings) {
        v = round(v)
        const f = settings.format
        const a = Math.abs(v)
        if (f.type === 'sci') return scientific(v, f.n || 10, true)
        if (f.type === 'fix') {
            if (a >= 1e12) return scientific(v, PRECISION, false)
            return { mant: v.toFixed(f.n), exp: null }
        }
        const low = f.n === 1 ? 1e-2 : 1e-9
        if (v !== 0 && (a < low || a >= 1e12)) return scientific(v, PRECISION, false)
        return { mant: plain(v), exp: null }
    }

    function separate(mant, settings) {
        if (!settings.separator) return mant
        const [whole, dec] = mant.split('.')
        const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
        return dec === undefined ? withCommas : withCommas + '.' + dec
    }

    // Answers are lists of parts, so they can be shown as plain text (for tests) or HTML
    const txt = (v) => ({ t: 'txt', v })
    const sup = (v) => ({ t: 'sup', v: String(v) })

    function numberParts(v, settings) {
        const { mant, exp } = decimalForm(v, settings)
        const parts = [txt(separate(mant, settings))]
        if (exp !== null) parts.push(txt('×10'), sup(exp))
        return parts
    }

    function fractionParts(v, mixed) {
        const f = toFraction(v)
        const sign = f.n < 0 ? [txt('-')] : []
        const n = Math.abs(f.n)
        if (mixed && n > f.d) return [...sign, { t: 'frac', w: Math.floor(n / f.d), n: n % f.d, d: f.d }]
        return [...sign, { t: 'frac', n, d: f.d }]
    }

    function partsToText(parts) {
        return parts.map((p) => {
            if (p.t === 'txt') return p.v
            if (p.t === 'sup') return '^' + p.v
            if (p.t === 'br') return '\n'
            return p.w !== undefined ? `${p.w}⌟${p.n}⌟${p.d}` : `${p.n}⌟${p.d}`
        }).join('')
    }

    const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

    function partsToHtml(parts) {
        return parts.map((p) => {
            if (p.t === 'txt') return escapeHtml(p.v).replace(/-/g, '−')
            if (p.t === 'sup') return `<sup>${escapeHtml(p.v).replace(/-/g, '−')}</sup>`
            if (p.t === 'br') return '<br>'
            const whole = p.w !== undefined ? `<span class="frac-whole">${p.w}</span>` : ''
            return `${whole}<span class="frac"><span class="frac-n">${p.n}</span><span class="frac-d">${p.d}</span></span>`
        }).join('')
    }

    const api = {
        PRECISION, MAX_ABS, MAX_DEN, CalcError, mathError, round, isWhole, check, toFraction,
        trimZeros, plain, decimalForm, separate, txt, sup, numberParts, fractionParts,
        partsToText, partsToHtml, escapeHtml,
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = api
    else root.CalculatorHelpers = api
})(globalThis)
