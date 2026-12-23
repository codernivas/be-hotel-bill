
const db = require("../config/db");

// GET ALL USERS
exports.getUsers = async (req, res) => {
    try {
        const [users] = await db.execute(
            `SELECT user_id AS user_mem_id,
                    user_name,
                    user_mobile_no,
                    user_email,
                    created_at
             FROM users`
        );

        res.status(200).json({
            status: "success",
            data: users
        });

    } catch (error) {
        res.status(500).json({
            status: "error",
            message: "Unable to fetch users"
        });
    }
};


// GET USER BY ID
exports.getUserById = async (req, res) => {
    try {
        const [users] = await db.execute(
            `SELECT user_id AS user_mem_id,
                    user_name,
                    user_mobile_no,
                    user_email,
                    created_at
             FROM users WHERE user_id = ?`,
            [req.params.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "User not found"
            });
        }

        res.json({
            status: "success",
            data: users[0]
        });

    } catch (error) {
        res.status(500).json({
            status: "error",
            message: "Unable to fetch user"
        });
    }
};


// UPDATE USER
exports.updateUser = async (req, res) => {
    try {
        const { user_name, user_email, user_mobile_no } = req.body;

        if (!user_name || !user_email || !user_mobile_no) {
            return res.status(400).json({
                status: "error",
                message: "All fields are required"
            });
        }

        const [result] = await db.execute(
            `UPDATE users
             SET user_name = ?,
                 user_email = ?,
                 user_mobile_no = ?
             WHERE user_id = ?`,
            [user_name, user_email, user_mobile_no, req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                status: "error",
                message: "User not found"
            });
        }

        res.json({
            status: "success",
            message: "User updated successfully"
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                status: "error",
                message: "Email already registered"
            });
        }

        res.status(500).json({
            status: "error",
            message: "Unable to update user"
        });
    }
};


// DELETE USER
exports.deleteUser = async (req, res) => {
    try {
        const [result] = await db.execute(
            "DELETE FROM users WHERE user_id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                status: "error",
                message: "User not found"
            });
        }

        res.json({
            status: "success",
            message: "User deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            status: "error",
            message: "Unable to delete user"
        });
    }
};
