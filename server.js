
// ==========================================
// SERVER CONFIGURATION
// ==========================================

require("dotenv").config();

const express = require("express");
const cors = require("cors");

const app = express();


// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


// ==========================================
// DATABASE CONNECTION
// ==========================================

const db = require("./config/db");


// ==========================================
// API ROUTES
// ==========================================

// Authentication APIs
app.use("/api/auth", require("./routes/authRoutes"));

// User CRUD APIs
app.use("/api/users", require("./routes/userRoutes"));


// ==========================================
// DEFAULT API
// ==========================================

app.get("/", (req, res) => {
    res.status(200).json({
        status: "success",
        message: "Login API Running Successfully",
        version: "1.0.0"
    });
});


// ==========================================
// 404 ROUTE
// ==========================================

app.use((req, res) => {
    res.status(404).json({
        status: "error",
        message: "API endpoint not found"
    });
});


// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
    console.error("Server Error:", err);

    res.status(500).json({
        status: "error",
        message: "Internal server error"
    });
});


// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // Verify database connection
        await db.query("SELECT 1");

        console.log("Database Connected Successfully");

        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Database Connection Failed:", error.message);
        process.exit(1);
    }
}

startServer();
