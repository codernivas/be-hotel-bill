const express = require("express");
const rateLimit = require("express-rate-limit");
const authController = require("../controllers/authController");

const router = express.Router();

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { status: "error", message: "Too many attempts, try again later" }
});

router.post("/signup", limiter, authController.signup);
router.post("/login", limiter, authController.login);
router.post("/forgot-password", limiter, authController.forgotPassword);
router.post("/reset-password", limiter, authController.resetPassword);

module.exports = router;