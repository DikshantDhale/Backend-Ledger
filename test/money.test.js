const test = require("node:test")
const assert = require("node:assert/strict")
const {
    formatCurrencyAmount,
    normalizeAmount,
    normalizeCurrency
} = require("../src/utils/money")

test("normalizes three-letter currency codes", () => {
    assert.equal(normalizeCurrency(" inr "), "INR")
    assert.equal(normalizeCurrency("usd"), "USD")
})

test("rejects invalid currency codes", () => {
    assert.throws(() => normalizeCurrency("IN"))
    assert.throws(() => normalizeCurrency(""))
    assert.throws(() => normalizeCurrency(123))
})

test("accepts positive amounts with valid currency precision", () => {
    assert.equal(normalizeAmount(100.25, "INR"), 100.25)
    assert.equal(normalizeAmount(100, "JPY"), 100)
    assert.equal(normalizeAmount(1.234, "KWD"), 1.234)
})

test("rejects invalid or imprecise amounts", () => {
    assert.throws(() => normalizeAmount(0, "INR"))
    assert.throws(() => normalizeAmount(-1, "INR"))
    assert.throws(() => normalizeAmount("100", "INR"))
    assert.throws(() => normalizeAmount(Number.POSITIVE_INFINITY, "INR"))
    assert.throws(() => normalizeAmount(1.001, "INR"))
    assert.throws(() => normalizeAmount(1.5, "JPY"))
})

test("formats emails using the account currency", () => {
    assert.match(formatCurrencyAmount(100.25, "INR"), /₹/)
    assert.match(formatCurrencyAmount(100.25, "USD"), /\$/)
})
