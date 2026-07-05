require("dotenv").config()

const app = require("./src/app")
const connectToDB = require("./src/config/db")

const PORT = process.env.PORT || 3000

async function startServer() {
    try {
        await connectToDB()

        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
        })
    } catch (error) {
        console.error(`Error connecting to DB: ${error.message}`)
        process.exitCode = 1
    }
}

startServer()
