const ApiError = require("../utils/api-error")

function notFoundMiddleware(req, res) {
    res.status(404).json({
        message: "Route not found"
    })
}

function errorMiddleware(error, req, res, next) {
    if (res.headersSent) {
        return next(error)
    }

    if (error instanceof ApiError) {
        return res.status(error.statusCode).json({
            message: error.message
        })
    }

    if (error?.name === "ValidationError") {
        return res.status(400).json({
            message: Object.values(error.errors)
                .map((validationError) => validationError.message)
                .join(", ")
        })
    }

    if (error?.name === "CastError") {
        return res.status(400).json({
            message: `Invalid ${error.path}`
        })
    }

    if (error?.code === 11000) {
        return res.status(409).json({
            message: "A record with the same unique value already exists"
        })
    }

    console.error(error)

    return res.status(500).json({
        message: "Internal server error"
    })
}

module.exports = {
    errorMiddleware,
    notFoundMiddleware
}
