const test = require("node:test")
const assert = require("node:assert/strict")
const mongoose = require("mongoose")
const accountModel = require("../src/models/account.model")
const transactionModel = require("../src/models/transaction.model")

test("account currency is normalized and validated", () => {
    const account = new accountModel({
        user: new mongoose.Types.ObjectId(),
        currency: "usd"
    })

    assert.equal(account.currency, "USD")
    assert.equal(account.validateSync(), undefined)

    account.currency = "US"
    assert.ok(account.validateSync())
})

test("transaction amount must be greater than zero", () => {
    const transaction = new transactionModel({
        fromAccount: new mongoose.Types.ObjectId(),
        toAccount: new mongoose.Types.ObjectId(),
        amount: 10,
        currency: "INR",
        idempotencyKey: "model-test"
    })

    assert.equal(transaction.validateSync(), undefined)

    transaction.amount = 0
    assert.ok(transaction.validateSync())
})
