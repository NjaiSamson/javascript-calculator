# Javascript Calculator

By Njai Samson · **Try it online: [natural-calculator.netlify.app](https://natural-calculator.netlify.app)**

A scientific calculator for the browser, built to look and work like a real handheld one. It has a natural display: you type a whole expression, and fractions, powers and roots are drawn the way they look on paper.

It's written in plain HTML, CSS and JavaScript, with no libraries, images (apart from the browser-tab icon), web fonts or build step. The whole look, from the case and the screen to the keys, is made with CSS.

<p align="center">
  <img src="docs/screenshot.png" alt="The calculator showing 98×65 = 6,370" width="380">
</p>

## Getting started

Use it online at **https://natural-calculator.netlify.app**, or open [pages/index.html](pages/index.html) in a browser. It works offline, straight from the file.

## Putting it online with Netlify

The live site is **https://natural-calculator.netlify.app**. [netlify.toml](netlify.toml) shows the calculator at the site's root address, so that's the whole link to share. It also:

- shows [404.html](404.html) for any address that doesn't exist
- keeps project files that aren't part of the site (`tests/`, `package.json`, `netlify.toml`) from being served
- adds standard security headers

There's no build step. Either way below, leave the build command empty and the publish directory as the project root.

- **From GitHub (recommended):** push the project to a GitHub repository, then in Netlify choose **Add new site → Import an existing project** and pick the repository. Each push updates the site.
- **Drag and drop:** drop the project folder onto [app.netlify.com/drop](https://app.netlify.com/drop).

The site's name (`natural-calculator`) is set in Netlify under **Site configuration → Change site name**. If you change it, update the address here and the `canonical` link in [pages/index.html](pages/index.html).

## Features

- **Natural display:** fractions are stacked, powers are raised and square roots have a bar, both while you type and in the answer.
- **Exact answers:** where an answer is an exact fraction, it shows as one (`1 ÷ 3` → ⅓, `sin 30` → ½). **S⇔D** switches between fraction and decimal.
- **Order of operations,** as on a scientific calculator (highest priority first):
  1. Brackets and functions
  2. x², x³, x⁻¹, x!, %
  3. Powers and roots
  4. Fractions
  5. Implied multiplication, like `2π`
  6. Negative sign (−), so (−)2² = −4
  7. nPr, nCr
  8. × and ÷
  9. \+ and −
- **Accuracy:** answers keep 12 significant digits, so `0.1 + 0.2` gives `3⁄10`, or `0.3` as a decimal. Very large and very small numbers use powers of ten, like `1×10²⁵`.
- **Editing:** move the cursor with the arrow pad to change any part of an expression. **INS** switches to typing over, and **UNDO** takes back the last edit.
- **History:** ▲ and ▼ step through earlier calculations. After an answer, press ◀ or ▶ to edit the expression that gave it.
- **Memory:** variables A–F, x, y and M, plus M+, M− and Ans. Settings, variables and Ans are saved in the browser, so they survive a reload.
- **Errors:** Math ERROR and Syntax ERROR, as on a real calculator. Press ◀ or ▶ to jump to the problem, or AC to cancel.
- **Any screen size:** it fits phones (upright or sideways), tablets and desktops without scrolling. Every key is at least 24×24 px, and number keys at least 32 px.

## Keys

Each key has up to three functions. Press **SHIFT** (gold labels) or **ALPHA** (pink labels) first to use the second or third. When SHIFT or ALPHA is on, its labels light up, and **S** or **A** shows on the screen.

| Key | Normal | SHIFT | ALPHA |
|---|---|---|---|
| MENU | SETUP | SETUP | |
| ON | Clear and turn on | | |
| OPTN | Hyperbolic functions | | |
| x³ | Cube | | |
| Abs | Absolute value | | |
| log□□ | Log to any base: `log(base, x)` | | |
| ⊟ | Fraction | Mixed fraction | |
| √■ | Square root | Cube root ∛ | |
| x² | Square | | |
| x^■ | Power | nth root ⁿ√ | |
| log | Log base 10 | 10ˣ | |
| ln | Natural log | eˣ | |
| (−) | Negative sign | | A |
| ° ′ ″ | Degrees, minutes, seconds | FACT (prime factors) | B |
| x⁻¹ | Reciprocal | x! | C |
| sin | sin | sin⁻¹ | D |
| cos | cos | cos⁻¹ | E |
| tan | tan | tan⁻¹ | F |
| STO | Store in a variable | RECALL | |
| ENG | Engineering notation | ENG ← | |
| ( | Open bracket | | |
| ) | Close bracket | , (comma) | x |
| S⇔D | Fraction ⇔ decimal | Mixed ⇔ improper fraction | y |
| M+ | Add to memory | M− | M |
| 9 | 9 | RESET | |
| DEL | Delete | INS (type over) | UNDO |
| AC | All clear | OFF | |
| × | Multiply | nPr | |
| ÷ | Divide | nCr | |
| + | Add | Pol (rectangular → polar) | |
| − | Subtract | Rec (polar → rectangular) | |
| 0 | 0 | Rnd (round to display) | |
| • | Decimal point | Ran# | RanInt# |
| ×10ˣ | Scientific number | π | e |
| Ans | Last answer | % | |
| = | Calculate | ≈ (decimal answer) | |

### How some keys work

- **Fractions:** **⊟** gives an empty fraction with the cursor in the top box. Type the top, press **▼** (or **▶**) for the bottom, then **▶** to leave the fraction and carry on. **SHIFT ⊟** gives a mixed fraction: whole number, then top, then bottom, moving with **▶**.
  - If you've just typed a number, ⊟ uses it as the top (or as the whole number, for SHIFT ⊟).
  - Each box can hold a whole expression, like `(1+2)/3`.
  - **▲** and **▼** move between the top and bottom to change them. DEL on an empty fraction removes it.
- **Roots and powers:** **SHIFT x^■** (■√□) gives an empty root. Type the small index, press **▶**, then type what goes under the root. For the 4th root of 12, press SHIFT x^■, 4, ▶, 12, =. A number typed first becomes the index: `4` SHIFT x^■ `12`.
  - **x^■** straight after a number raises it (`2` x^■ `10` is 2¹⁰). On an empty screen or after an answer, it gives empty boxes for the base and the power.
  - To raise to a fraction, put one in the power box: `12` x^■ ⊟ `1` ▼ `4` is 12^¼.
- **Starting with an operator** uses the last answer: pressing `+ 5` gives `Ans+5`. A digit, function, fraction, root or power starts a new calculation.
- **STO:** after an answer (or with an expression typed), press **STO** then a variable's key. You don't need ALPHA. For example, **STO** **(−)** stores the value in A.
- **M+ / M−:** add the current answer, or the typed expression, to M. The **M** indicator shows while M isn't zero.
- **Degrees, minutes, seconds:** type `12°30°15°`. Pressing °′″ on a decimal answer switches it to d°m′s″, and pressing it again switches back.
- **ENG:** moves the exponent in steps of 3, for example 1234 → 1.234×10³ → 0.001234×10⁶. **ENG ←** goes the other way.
- **Pol / Rec:** `Pol(3,4)` gives r = 5 and θ = 53.13… They are stored in x and y.
- **DEL on an answer does nothing,** and pressing **=** again doesn't repeat the calculation.

### SETUP (MENU or SHIFT MENU)

| Option | Choices |
|---|---|
| 1: Angle Unit | Degree (default), Radian, Gradian. Shown as D, R or G on the screen. |
| 2: Number Format | Norm 1, Norm 2 (default), Fix 0–9 decimal places, Sci 1–10 significant digits |
| 3: Fraction | ab/c (mixed) or d/c (improper, default) |
| 4: Results | Fraction when exact (default), or always decimal |
| 5: Separator | Thousands separators on (default) or off |

Choosing an option closes SETUP. Press AC to leave without changing anything.

**RESET** (SHIFT 9, then =) restores the settings and clears the variables, Ans and history.

## Keyboard

| Key | Does |
|---|---|
| `0`–`9`, `.` or `,` | Digits and decimal point |
| `+` `-` `*` or `x` `/` `^` | Operators. `-` where a number is expected is a negative sign. |
| `(` `)` | Brackets |
| `!` `%` | Factorial, percent |
| `s` `c` `t` | sin, cos, tan |
| `l` `n` `r` | log, ln, square root |
| `p` `e` `a` | π, e, Ans |
| Enter or `=` | Calculate |
| Backspace | DEL |
| Escape or Delete | AC |
| Arrow keys | Arrow pad |

Shortcuts that use Ctrl, Cmd or Alt are left to the browser.

## Project structure

```
pages/index.html                     The page: screen and all 50 keys
404.html                             "Page not found" page for Netlify
favicon.svg                          The browser-tab icon
netlify.toml                         Netlify settings: root address, 404 page, security headers
styles/index.css                     The look, all CSS
styles/404.css                       Styles for the 404 page
scripts/calculator-helpers.js        Shared helpers: rounding, fractions, number formatting
scripts/basic-calculator.js          The core: + − × ÷, brackets, %, fractions, editing, memory, history
scripts/scientific-calculator.js     Adds powers, logs, trig, variables, SETUP and more to the core
scripts/main.js                      Connects the calculator to the page, keyboard and saved state
tests/basic-calculator.test.js       Unit tests for the basic calculator and extend()
tests/scientific-calculator.test.js  Unit tests for every scientific key and function
tests/browser.test.js                End-to-end tests in a real browser
tests/browser-harness.js             Drives headless Chrome or Edge for the browser tests
docs/screenshot.png                  The picture at the top of this README
package.json                         Test scripts
```

The three calculator scripts have no DOM code, so they run in the browser (as the globals `CalculatorHelpers`, `BasicCalculator` and `ScientificCalculator`) and in Node (with `require`). They're loaded in that order.

The scientific calculator is the basic one plus an extension: `BasicCalculator.extend({...})` takes extra tokens, keys, maths functions, commands, menus and answer views. The page passes key names to `calculator.press(key)` (for example `press('sine')` or `press('memoryPlus')`), then draws the result of `calculator.getDisplay()`.

## Tests

You need Node.js 22 or newer. There's nothing to install.

```sh
npm test               # everything
npm run test:unit      # calculators only
npm run test:browser   # real browser only
```

- **Unit tests** cover every key and function, rounding, errors, editing, history, memory, settings, saving and restoring state, and 500 random expressions checked against JavaScript's own arithmetic.
- **Browser tests** open the page in headless Chrome or Edge and use it with real mouse clicks and key presses. They check:
  - The page loads without errors, and its keys match the engine's keys.
  - Fractions are drawn stacked, and the arrow-pad wedges never overlap.
  - Memory survives a reload, and the page still works when browser storage is blocked.
  - The layout fits at eight screen sizes, from 320×568 phones to desktops.

The browser tests find Chrome or Edge in the usual install locations. To use a different browser, set `CHROME_PATH` to its path. If no browser is found, those tests are skipped.
