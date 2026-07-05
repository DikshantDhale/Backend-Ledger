const mongoose = require("mongoose")
const ledgerModel = require("./ledger.model")
const { normalizeCurrency } = require("../utils/money")

const accountSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: [ true, "Account must be associated with a user" ],
        index: true
    },
    status: {
        type: String,
        enum: {
            values: [ "ACTIVE", "FROZEN", "CLOSED" ],
            message: "Status can be either ACTIVE, FROZEN or CLOSED",
        },
        default: "ACTIVE"
    },
    currency: {
        type: String,
        required: [ true, "Currency is required for creating an account" ],
        trim: true,
        uppercase: true,
        validate: {
            validator: (currency) => {
                try {
                    normalizeCurrency(currency)
                    return true
                } catch {
                    return false
                }
            },
            message: "Currency must be a three-letter code such as INR or USD"
        },
        default: "INR"
    },
    transactionVersion: {
        type: Number,
        default: 0,
        select: false
    }
}, {
    timestamps: true,
    toJSON: {
        transform: (document, returnedObject) => {
            delete returnedObject.transactionVersion
            return returnedObject
        }
    }
})

accountSchema.index({ user: 1, status: 1 })

accountSchema.methods.getBalance = async function ({ session } = {}) {

    const balanceAggregation = ledgerModel.aggregate([
        { $match: { account: this._id } },
        {
            $group: {
                _id: null,
                totalDebit: {
                    $sum: {
                        $cond: [
                            { $eq: [ "$type", "DEBIT" ] },
                            "$amount",
                            0
                        ]
                    }
                },
                totalCredit: {
                    $sum: {
                        $cond: [
                            { $eq: [ "$type", "CREDIT" ] },
                            "$amount",
                            0
                        ]
                    }
                }
            }
        },
        {
            $project: {
                _id: 0,
                balance: { $subtract: [ "$totalCredit", "$totalDebit" ] }
            }
        }
    ])

    if (session) {
        balanceAggregation.session(session)
    }

    const balanceData = await balanceAggregation

    if (balanceData.length === 0) {
        return 0
    }

    return balanceData[ 0 ].balance

}


const accountModel = mongoose.model("account", accountSchema)



module.exports = accountModel
