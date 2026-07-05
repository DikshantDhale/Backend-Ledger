const mongoose = require("mongoose")
const transactionModel = require("../models/transaction.model")
const ledgerModel = require("../models/ledger.model")
const accountModel = require("../models/account.model")
const emailService = require("../services/email.service")
const ApiError = require("../utils/api-error")
const { normalizeAmount } = require("../utils/money")

function validateTransactionInput({ fromAccount, toAccount, amount, idempotencyKey }) {
    if (!mongoose.isObjectIdOrHexString(fromAccount)) {
        throw new ApiError(400, "fromAccount must be a valid account ID")
    }

    if (!mongoose.isObjectIdOrHexString(toAccount)) {
        throw new ApiError(400, "toAccount must be a valid account ID")
    }

    if (String(fromAccount) === String(toAccount)) {
        throw new ApiError(400, "Source and destination accounts must be different")
    }

    if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
        throw new ApiError(400, "idempotencyKey must be a non-empty string")
    }

    if (idempotencyKey.length > 200) {
        throw new ApiError(400, "idempotencyKey cannot exceed 200 characters")
    }

    if (typeof amount !== "number") {
        throw new ApiError(400, "Amount must be provided as a number")
    }
}

function validateInitialFundsInput({ toAccount, amount, idempotencyKey }) {
    if (!mongoose.isObjectIdOrHexString(toAccount)) {
        throw new ApiError(400, "toAccount must be a valid account ID")
    }

    if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
        throw new ApiError(400, "idempotencyKey must be a non-empty string")
    }

    if (idempotencyKey.length > 200) {
        throw new ApiError(400, "idempotencyKey cannot exceed 200 characters")
    }

    if (typeof amount !== "number") {
        throw new ApiError(400, "Amount must be provided as a number")
    }
}

function validateIdempotentReplay(existingTransaction, values) {
    const isSameRequest =
        String(existingTransaction.fromAccount) === String(values.fromAccount) &&
        String(existingTransaction.toAccount) === String(values.toAccount) &&
        existingTransaction.amount === values.amount &&
        existingTransaction.currency === values.currency

    if (!isSameRequest) {
        throw new ApiError(409, "Idempotency key was already used for another transaction")
    }

    if (existingTransaction.status !== "COMPLETED") {
        throw new ApiError(
            409,
            `Transaction with this idempotency key is ${existingTransaction.status}`
        )
    }
}

async function createTransaction(req, res) {
    const {
        fromAccount,
        toAccount,
        amount,
        idempotencyKey: rawIdempotencyKey
    } = req.body ?? {}

    validateTransactionInput({
        fromAccount,
        toAccount,
        amount,
        idempotencyKey: rawIdempotencyKey
    })

    const idempotencyKey = rawIdempotencyKey.trim()
    const session = await mongoose.startSession()
    let transaction
    let normalizedAmount
    let currency
    let responseStatus = 201
    let responseMessage = "Transaction completed successfully"
    let shouldSendEmail = false

    try {
        await session.withTransaction(async () => {
            const [ fromUserAccount, toUserAccount ] = await Promise.all([
                accountModel.findOne({
                    _id: fromAccount,
                    user: req.user._id
                }).session(session),
                accountModel.findById(toAccount).session(session)
            ])

            if (!fromUserAccount) {
                throw new ApiError(404, "Source account not found")
            }

            if (!toUserAccount) {
                throw new ApiError(404, "Destination account not found")
            }

            if (fromUserAccount.currency !== toUserAccount.currency) {
                throw new ApiError(400, "Accounts must use the same currency")
            }

            currency = fromUserAccount.currency

            try {
                normalizedAmount = normalizeAmount(amount, currency)
            } catch (error) {
                throw new ApiError(400, error.message)
            }

            const existingTransaction = await transactionModel.findOne({
                idempotencyKey
            }).session(session)

            if (existingTransaction) {
                validateIdempotentReplay(existingTransaction, {
                    fromAccount,
                    toAccount,
                    amount: normalizedAmount,
                    currency
                })

                transaction = existingTransaction
                responseStatus = 200
                responseMessage = "Transaction already processed"
                return
            }

            if (
                fromUserAccount.status !== "ACTIVE" ||
                toUserAccount.status !== "ACTIVE"
            ) {
                throw new ApiError(
                    400,
                    "Both accounts must be ACTIVE to process a transaction"
                )
            }

            /*
             * Every debit updates the source account inside the transaction.
             * Concurrent transactions touching the same source account cause
             * a MongoDB write conflict; withTransaction retries with a fresh
             * balance snapshot instead of allowing both debits to succeed.
             */
            const lockResult = await accountModel.updateOne(
                {
                    _id: fromUserAccount._id,
                    user: req.user._id,
                    status: "ACTIVE"
                },
                { $inc: { transactionVersion: 1 } },
                { session }
            )

            if (lockResult.matchedCount !== 1) {
                throw new ApiError(409, "Source account changed; please retry")
            }

            const balance = await fromUserAccount.getBalance({ session })

            if (balance < normalizedAmount) {
                throw new ApiError(
                    400,
                    `Insufficient balance. Current balance is ${balance} ${currency}`
                )
            }

            transaction = new transactionModel({
                fromAccount,
                toAccount,
                amount: normalizedAmount,
                currency,
                idempotencyKey,
                status: "PENDING"
            })

            await transaction.save({ session })

            await ledgerModel.create([
                {
                    account: fromAccount,
                    amount: normalizedAmount,
                    currency,
                    transaction: transaction._id,
                    type: "DEBIT"
                },
                {
                    account: toAccount,
                    amount: normalizedAmount,
                    currency,
                    transaction: transaction._id,
                    type: "CREDIT"
                }
            ], { session, ordered: true })

            transaction.status = "COMPLETED"
            await transaction.save({ session })
            shouldSendEmail = true
        })
    } finally {
        await session.endSession()
    }

    res.status(responseStatus).json({
        message: responseMessage,
        transaction
    })

    if (shouldSendEmail) {
        emailService.sendTransactionEmail(
            req.user.email,
            req.user.name,
            normalizedAmount,
            toAccount,
            currency
        )
    }
}

async function createInitialFundsTransaction(req, res) {
    const {
        toAccount,
        amount,
        idempotencyKey: rawIdempotencyKey
    } = req.body ?? {}

    validateInitialFundsInput({
        toAccount,
        amount,
        idempotencyKey: rawIdempotencyKey
    })

    const idempotencyKey = rawIdempotencyKey.trim()
    const session = await mongoose.startSession()
    let transaction
    let responseStatus = 201
    let responseMessage = "Initial funds transaction completed successfully"

    try {
        await session.withTransaction(async () => {
            const toUserAccount = await accountModel.findById(toAccount).session(session)

            if (!toUserAccount) {
                throw new ApiError(404, "Destination account not found")
            }

            if (toUserAccount.status !== "ACTIVE") {
                throw new ApiError(400, "Destination account must be ACTIVE")
            }

            let normalizedAmount

            try {
                normalizedAmount = normalizeAmount(amount, toUserAccount.currency)
            } catch (error) {
                throw new ApiError(400, error.message)
            }

            const fromUserAccount = await accountModel.findOne({
                user: req.user._id,
                currency: toUserAccount.currency,
                status: "ACTIVE"
            }).session(session)

            if (!fromUserAccount) {
                throw new ApiError(
                    400,
                    `System user needs an ACTIVE ${toUserAccount.currency} account`
                )
            }

            if (String(fromUserAccount._id) === String(toUserAccount._id)) {
                throw new ApiError(400, "System and destination accounts must be different")
            }

            const existingTransaction = await transactionModel.findOne({
                idempotencyKey
            }).session(session)

            if (existingTransaction) {
                validateIdempotentReplay(existingTransaction, {
                    fromAccount: fromUserAccount._id,
                    toAccount,
                    amount: normalizedAmount,
                    currency: toUserAccount.currency
                })

                transaction = existingTransaction
                responseStatus = 200
                responseMessage = "Initial funds transaction already processed"
                return
            }

            await accountModel.updateOne(
                { _id: fromUserAccount._id, status: "ACTIVE" },
                { $inc: { transactionVersion: 1 } },
                { session }
            )

            transaction = new transactionModel({
                fromAccount: fromUserAccount._id,
                toAccount,
                amount: normalizedAmount,
                currency: toUserAccount.currency,
                idempotencyKey,
                status: "PENDING"
            })

            await transaction.save({ session })

            await ledgerModel.create([
                {
                    account: fromUserAccount._id,
                    amount: normalizedAmount,
                    currency: toUserAccount.currency,
                    transaction: transaction._id,
                    type: "DEBIT"
                },
                {
                    account: toAccount,
                    amount: normalizedAmount,
                    currency: toUserAccount.currency,
                    transaction: transaction._id,
                    type: "CREDIT"
                }
            ], { session, ordered: true })

            transaction.status = "COMPLETED"
            await transaction.save({ session })
        })
    } finally {
        await session.endSession()
    }

    return res.status(responseStatus).json({
        message: responseMessage,
        transaction
    })
}

module.exports = {
    createTransaction,
    createInitialFundsTransaction
}
