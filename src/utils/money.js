const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/

function normalizeCurrency(value) {
    if (typeof value !== "string") {
        throw new TypeError("Currency must be a three-letter code")
    }

    const currency = value.trim().toUpperCase()

    if (!CURRENCY_CODE_PATTERN.test(currency)) {
        throw new TypeError("Currency must be a three-letter code such as INR or USD")
    }

    return currency
}

function getCurrencyFractionDigits(currency) {
    return new Intl.NumberFormat("en", {
        style: "currency",
        currency
    }).resolvedOptions().maximumFractionDigits
}

function normalizeAmount(value, currency) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError("Amount must be a finite number")
    }

    if (value <= 0) {
        throw new TypeError("Amount must be greater than zero")
    }

    const fractionDigits = getCurrencyFractionDigits(currency)
    const factor = 10 ** fractionDigits
    const scaledAmount = value * factor
    const roundedScaledAmount = Math.round(scaledAmount)
    const roundingTolerance = Number.EPSILON * Math.max(1, Math.abs(scaledAmount)) * 4

    if (Math.abs(scaledAmount - roundedScaledAmount) > roundingTolerance) {
        throw new TypeError(
            `${currency} amounts can have at most ${fractionDigits} decimal places`
        )
    }

    if (!Number.isSafeInteger(roundedScaledAmount)) {
        throw new TypeError("Amount is too large")
    }

    return roundedScaledAmount / factor
}

function formatCurrencyAmount(amount, currency) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency
    }).format(amount)
}

module.exports = {
    formatCurrencyAmount,
    getCurrencyFractionDigits,
    normalizeAmount,
    normalizeCurrency
}
