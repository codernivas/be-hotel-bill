
const express = require("express");
const router = express.Router();

const userController = require("../controllers/userController");
const authMiddleware = require("../middleware/authMiddleware");

// Get all users
router.get("/", authMiddleware, userController.getUsers);

// Get user by ID
router.get("/:id", authMiddleware, userController.getUserById);

// Update user
router.put("/:id", authMiddleware, userController.updateUser);

// Delete user
router.delete("/:id", authMiddleware, userController.deleteUser);

module.exports = router;
