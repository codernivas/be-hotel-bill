const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const { sendResetEmail } = require("../utils/sendEmail");

const fail = (res, code, message) => res.status(code).json({ status: "error", message });
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const isValidPassword = (p) => typeof p === "string" && p.length >= 8 && Buffer.byteLength(p) <= 72;

exports.signup = async (req, res) => {
    try {
        const { user_email, user_password, user_mobile_no, user_name } = req.body || {};

        if (!user_email || !user_password || !user_mobile_no || !user_name) {
            return fail(res, 400, "All fields are required");
        }
        if (!isValidPassword(user_password)) {
            return fail(res, 400, "Password must be 8 to 72 characters");
        }

        const [existing] = await db.execute("SELECT user_id FROM users WHERE user_email = ?", [user_email]);
        if (existing.length) return fail(res, 409, "Email already registered");

        const hashedPassword = await bcrypt.hash(user_password, 12);

        // admin is never taken from the request on a public route
        const [result] = await db.execute(
            `INSERT INTO users (user_email, user_password, user_mobile_no, user_name, admin, status)
             VALUES (?, ?, ?, ?, 0, 'Active')`,
            [user_email, hashedPassword, user_mobile_no, user_name]
        );

        return res.status(201).json({
            status: "success",
            message: "User registered successfully",
            user_mem_id: result.insertId,
            admin: false
        });
    } catch (error) {
        console.error("Signup Error:", error);
        return fail(res, 500, "Internal server error");
    }
};

exports.login = async (req, res) => {
    try {
        const { user_email, user_password } = req.body || {};

        if (!user_email || !user_password) {
            return fail(res, 400, "Email and password are required");
        }

        const [users] = await db.execute(
            `SELECT user_id, user_name, user_email, user_mobile_no, user_password, admin, status, photo
             FROM users WHERE user_email = ?`,
            [user_email]
        );
        const user = users[0];

        // user_password is NULL until the user sets one through the reset link
        if (!user || !user.user_password || !(await bcrypt.compare(String(user_password), user.user_password))) {
            return fail(res, 401, "Invalid email or password");
        }
        if (user.status !== "Active") return fail(res, 403, "Access paused");

        const token = jwt.sign(
            { user_mem_id: user.user_id, user_email: user.user_email, admin: Boolean(user.admin) },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
        );

        return res.status(200).json({
            status: "success",
            message: "Login successful",
            token,
            user_details: {
                user_mem_id: user.user_id,
                user_name: user.user_name,
                user_mobile_no: user.user_mobile_no,
                user_email: user.user_email,
                user_img: user.photo || null,
                admin: Boolean(user.admin),
            }
        });
    } catch (error) {
        console.error("Login Error:", error);
        return fail(res, 500, "Internal server error");
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { user_email } = req.body || {};
        if (typeof user_email !== "string" || !user_email.trim()) {
            return fail(res, 400, "Email is required");
        }
        const email = user_email.trim();
        const token = crypto.randomBytes(32).toString("hex");

        // only the hash is stored; the condition allows one email per minute
        const [result] = await db.execute(
            `UPDATE users
             SET reset_token_hash = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 15 MINUTE)
             WHERE user_email = ? AND status = 'Active'
               AND (reset_token_expires IS NULL
                    OR reset_token_expires < DATE_ADD(NOW(), INTERVAL 14 MINUTE))`,
            [hashToken(token), email]
        );

        if (result.affectedRows) {
            // not awaited, so response time doesn't depend on the mail server
            sendResetEmail(email, `${process.env.FRONTEND_URL}/reset-password?token=${token}`)
                .catch((error) => console.error("Reset Email Error:", error.message));
        }

        // same reply whether or not the email exists
        return res.json({
            status: "success",
            message: "If that email is registered, a reset link has been sent"
        });
    } catch (error) {
        console.error("Forgot Password Error:", error);
        return fail(res, 500, "Internal server error");
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { token, new_password } = req.body || {};
        if (typeof token !== "string" || !token) return fail(res, 400, "Token is required");
        if (!isValidPassword(new_password)) return fail(res, 400, "Password must be 8 to 72 characters");

        const hashedPassword = await bcrypt.hash(new_password, 12);

        // one statement, so a token can only be used once
        const [result] = await db.execute(
            `UPDATE users
             SET user_password = ?, password_changed_at = NOW(),
                 reset_token_hash = NULL, reset_token_expires = NULL
             WHERE reset_token_hash = ? AND reset_token_expires > NOW() AND status = 'Active'`,
            [hashedPassword, hashToken(token)]
        );

        if (!result.affectedRows) return fail(res, 400, "Invalid or expired reset link");
        return res.json({ status: "success", message: "Password reset successfully" });
    } catch (error) {
        console.error("Reset Password Error:", error);
        return fail(res, 500, "Internal server error");
    }
};