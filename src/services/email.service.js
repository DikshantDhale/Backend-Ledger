const nodemailer = require("nodemailer")
const { formatCurrencyAmount } = require("../utils/money")

const emailEnabled = process.env.EMAIL_ENABLED === "true"
const requiredEmailVariables = [
    "EMAIL_USER",
    "CLIENT_ID",
    "CLIENT_SECRET",
    "REFRESH_TOKEN"
]
const missingEmailVariables = requiredEmailVariables.filter(
    (variable) => !process.env[ variable ]
)

let transporter = null

if (!emailEnabled) {
    console.log("Email notifications are disabled")
} else if (missingEmailVariables.length > 0) {
    console.warn(
        `Email notifications are disabled. Missing: ${missingEmailVariables.join(", ")}`
    )
} else {
    transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            type: "OAuth2",
            user: process.env.EMAIL_USER,
            clientId: process.env.CLIENT_ID,
            clientSecret: process.env.CLIENT_SECRET,
            refreshToken: process.env.REFRESH_TOKEN
        }
    })

    transporter.verify()
        .then(() => {
            console.log("Email server is ready to send messages")
        })
        .catch((error) => {
            console.warn(`Email server is unavailable: ${error.message}`)
        })
}

async function sendEmail(to, subject, text, html) {
    if (!transporter) {
        return
    }

    try {
        const info = await transporter.sendMail({
            from: `"Backend Ledger" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
            html
        })

        console.log(`Email sent: ${info.messageId}`)
    } catch (error) {
        console.warn(`Email could not be sent: ${error.message}`)
    }
}

function queueEmail(to, subject, text, html) {
    setImmediate(() => {
        void sendEmail(to, subject, text, html)
    })
}

function sendRegistrationEmail(userEmail, name) {
    const subject = "Welcome to Backend Ledger!"
    const text = `Hello ${name},\n\nThank you for registering at Backend Ledger. We're excited to have you on board!\n\nBest regards,\nThe Backend Ledger Team`
    const html = `<p>Hello ${name},</p><p>Thank you for registering at Backend Ledger. We're excited to have you on board!</p><p>Best regards,<br>The Backend Ledger Team</p>`

    queueEmail(userEmail, subject, text, html)
}

function sendTransactionEmail(userEmail, name, amount, toAccount, currency) {
    const formattedAmount = formatCurrencyAmount(amount, currency)
    const subject = "Transaction Successful!"
    const text = `Hello ${name},\n\nYour transaction of ${formattedAmount} to account ${toAccount} was successful.\n\nBest regards,\nThe Backend Ledger Team`
    const html = `<p>Hello ${name},</p><p>Your transaction of ${formattedAmount} to account ${toAccount} was successful.</p><p>Best regards,<br>The Backend Ledger Team</p>`

    queueEmail(userEmail, subject, text, html)
}

function sendTransactionFailureEmail(userEmail, name, amount, toAccount, currency) {
    const formattedAmount = formatCurrencyAmount(amount, currency)
    const subject = "Transaction Failed"
    const text = `Hello ${name},\n\nWe regret to inform you that your transaction of ${formattedAmount} to account ${toAccount} has failed. Please try again later.\n\nBest regards,\nThe Backend Ledger Team`
    const html = `<p>Hello ${name},</p><p>We regret to inform you that your transaction of ${formattedAmount} to account ${toAccount} has failed. Please try again later.</p><p>Best regards,<br>The Backend Ledger Team</p>`

    queueEmail(userEmail, subject, text, html)
}

module.exports = {
    sendRegistrationEmail,
    sendTransactionEmail,
    sendTransactionFailureEmail
}
