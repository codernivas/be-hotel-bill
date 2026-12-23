
const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ===================================
// USER SIGNUP
// ===================================
exports.signup = async (req, res) => {
    try {
        const {
            user_email,
            user_password,
            user_mobile_no,
            user_name
        } = req.body;

        // Validation
        if (!user_email || !user_password || !user_mobile_no || !user_name) {
            return res.status(400).json({
                status: "error",
                message: "All fields are required"
            });
        }

        if (user_password.length < 6) {
            return res.status(400).json({
                status: "error",
                message: "Password must contain at least 6 characters"
            });
        }

        // Check existing email
        const [existingUser] = await db.execute(
            "SELECT user_id FROM users WHERE user_email = ?",
            [user_email]
        );

        if (existingUser.length > 0) {
            return res.status(409).json({
                status: "error",
                message: "Email already registered"
            });
        }

        // Encrypt password
        const hashedPassword = await bcrypt.hash(user_password, 10);

        // Insert user
        const [result] = await db.execute(
            `INSERT INTO users
            (user_email, user_password, user_mobile_no, user_name)
            VALUES (?, ?, ?, ?)`,
            [user_email, hashedPassword, user_mobile_no, user_name]
        );

        return res.status(201).json({
            status: "success",
            message: "User registered successfully",
            user_mem_id: result.insertId
        });

    } catch (error) {
        console.error("Signup Error:", error);

        return res.status(500).json({
            status: "error",
            message: "Internal server error"
        });
    }
};


// ===================================
// USER LOGIN
// ===================================
exports.login = async (req, res) => {
    try {
        const { user_email, user_password } = req.body;

        if (!user_email || !user_password) {
            return res.status(400).json({
                status: "error",
                message: "Email and password are required"
            });
        }

        // Find user
        const [users] = await db.execute(
            "SELECT * FROM users WHERE user_email = ?",
            [user_email]
        );

        if (users.length === 0) {
            return res.status(401).json({
                status: "error",
                message: "Invalid email or password"
            });
        }

        const user = users[0];

        // Compare password
        const isPasswordValid = await bcrypt.compare(
            user_password,
            user.user_password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                status: "error",
                message: "Invalid email or password"
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            {
                user_mem_id: user.user_id,
                user_email: user.user_email
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "1d"
            }
        );

        // Login success response
        return res.status(200).json({
            status: "success",
            message: "Login successful",
            token: token,
            user_details: {
                user_mem_id: user.user_id,
                user_name: user.user_name,
                user_mobile_no: user.user_mobile_no,
                user_email: user.user_email
            }
        });

    } catch (error) {
        console.error("Login Error:", error);

        return res.status(500).json({
            status: "error",
            message: "Internal server error"
        });
    }
};
