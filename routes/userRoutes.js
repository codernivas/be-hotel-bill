const express = require("express");
const router = express.Router();

const userController = require("../controllers/userController");
const authMiddleware = require("../middleware/authMiddleware");

const { loadActor, requireAdmin, checkId } = userController;

// every route needs a signed-in, active admin
router.use(authMiddleware, loadActor, requireAdmin);
router.param("id", checkId);

router.get("/", userController.getUsers);
router.post("/", userController.createUser);
router.get("/:id", userController.getUserById);
router.put("/:id", userController.updateUser);
router.delete("/:id", userController.deleteUser);

module.exports = router;