const db = require("../config/db");

// password is deliberately never selected
const SELECT_USER = `
  SELECT user_id AS user_mem_id, user_name, user_email, user_mobile_no,
         alternate_mobile_no, address, photo, role, gender, status, admin AS is_admin,
         id_proof, id_verification,
         DATE_FORMAT(dob, '%Y-%m-%d') AS dob,
         DATE_FORMAT(doj, '%Y-%m-%d') AS doj,
         DATE_FORMAT(dol, '%Y-%m-%d') AS dol,
         created_at
  FROM users`;

// no password here: users set their own through forgot/reset password
const FIELDS = [
  "user_name", "user_email", "user_mobile_no", "alternate_mobile_no", "address", "photo",
  "role", "gender", "status", "is_admin", "id_proof", "id_verification", "dob", "doj", "dol",
];
const REQUIRED = ["user_name", "user_email", "user_mobile_no"];
const MAX_LENGTH = { user_name: 100, user_email: 191, address: 500, id_verification: 50 };

const OPTIONS = {
  role: ["Manager", "Cashier", "Chef", "Waiter"],
  gender: ["Female", "Male", "Other"],
  status: ["Active", "Inactive"],
  id_proof: ["Aadhaar", "PAN", "Passport", "Driving licence", "Voter ID"],
};

const fail = (res, code, message) => res.status(code).json({ status: "error", message });
const format = (user) => ({ ...user, is_admin: Boolean(user.is_admin) });

// rejects impossible dates such as 2026-02-31
const isDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

// Picks the allowed fields that were sent, and validates them
function readBody(body = {}, allowed) {
  const data = {};
  for (const key of allowed) {
    let value = body[key];
    if (value === undefined) continue;

    if (key === "is_admin") {
      // MySQL returns 0/1, so accept those as well as true/false
      if (![true, false, 0, 1].includes(value)) return { error: "Invalid admin access value" };
      data[key] = value ? 1 : 0;
      continue;
    }
    if (value !== null && typeof value !== "string") return { error: `Invalid ${key}` };
    value = value?.trim();
    if (!value) {
      if (REQUIRED.includes(key)) return { error: `${key} is required` };
      if (key === "status") return { error: "Status is required" };
      data[key] = null;
      continue;
    }

    if (MAX_LENGTH[key] && value.length > MAX_LENGTH[key])
      return { error: `${key} must be at most ${MAX_LENGTH[key]} characters` };
    if (OPTIONS[key] && !OPTIONS[key].includes(value)) return { error: `Invalid ${key}` };
    if (["user_mobile_no", "alternate_mobile_no"].includes(key) && !/^\d{10}$/.test(value))
      return { error: "Mobile number must be 10 digits" };
    if (key === "user_email" && !/^\S+@\S+\.\S+$/.test(value)) return { error: "Invalid email" };
    if (["dob", "doj", "dol"].includes(key) && !isDate(value)) return { error: `Invalid ${key}` };
    if (key === "photo") {
      if (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(value))
        return { error: "Photo must be a PNG, JPG, WEBP or GIF image" };
      if (value.length > 1_500_000) return { error: "Photo must be an image under 1 MB" };
    }

    data[key] = value;
  }
  return { data };
}

function dbError(res, error, message) {
  console.error(error.code, error.sqlMessage || error.message);
  if (error.code === "ER_DUP_ENTRY") return fail(res, 409, "Email already registered");
  if (error.code === "ER_TRUNCATED_WRONG_VALUE") return fail(res, 400, "Invalid date");
  if (error.code === "ER_DATA_TOO_LONG") return fail(res, 400, "A value is too long");
  return fail(res, 500, message);
}

// the API says is_admin; the table column is admin
const COLUMN = { is_admin: "admin" };
const columnsOf = (data) => Object.keys(data).map((key) => COLUMN[key] || key);

// Checks that the logged-in user still exists, is active,
// and has not reset the password since the token was issued.
exports.loadActor = async (req, res, next) => {
  try {
    const id = req.user?.user_mem_id;
    if (!id) return fail(res, 401, "Please sign in");
    const [rows] = await db.execute(
      "SELECT user_id, status, admin, UNIX_TIMESTAMP(password_changed_at) AS changed_at FROM users WHERE user_id = ?",
      [id],
    );
    if (!rows.length || rows[0].status !== "Active") return fail(res, 403, "Access paused");
    if (rows[0].changed_at && req.user.iat < Number(rows[0].changed_at))
      return fail(res, 401, "Please sign in again");
    req.actor = { id: rows[0].user_id, isAdmin: Boolean(rows[0].admin) };
    next();
  } catch (error) {
    dbError(res, error, "Unable to check access");
  }
};

exports.requireAdmin = (req, res, next) =>
  req.actor.isAdmin ? next() : fail(res, 403, "Admin access required");

// "05" or "5abc" would match user 5 in MySQL but slip past the "is this me?" checks
exports.checkId = (req, res, next, id) =>
  /^[1-9]\d*$/.test(id) ? next() : fail(res, 400, "Invalid user id");

exports.getUsers = async (req, res) => {
  try {
    // sorted here: ORDER BY on rows holding large photos can run out of MySQL sort memory
    const [users] = await db.execute(SELECT_USER);
    users.sort((a, b) => String(a.user_name ?? "").localeCompare(String(b.user_name ?? "")));
    res.json({ status: "success", data: users.map(format) });
  } catch (error) {
    dbError(res, error, "Unable to fetch users");
  }
};

exports.getUserById = async (req, res) => {
  try {
    const [users] = await db.execute(`${SELECT_USER} WHERE user_id = ?`, [req.params.id]);
    if (!users.length) return fail(res, 404, "User not found");
    res.json({ status: "success", data: format(users[0]) });
  } catch (error) {
    dbError(res, error, "Unable to fetch user");
  }
};

exports.createUser = async (req, res) => {
  try {
    const { data, error } = readBody(req.body, FIELDS);
    if (error) return fail(res, 400, error);
    if (!REQUIRED.every((key) => data[key]))
      return fail(res, 400, "Name, email and mobile are required");

    // a user without a status could never sign in or reset a password
    data.status = data.status || "Active";

    // column names come only from the lists above, never from the request
    const keys = columnsOf(data);
    const [result] = await db.execute(
      `INSERT INTO users (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`,
      Object.values(data),
    );
    res.status(201).json({ status: "success", message: "User created successfully", data: { user_mem_id: result.insertId } });
  } catch (error) {
    dbError(res, error, "Unable to create user");
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { data, error } = readBody(req.body, FIELDS);
    if (error) return fail(res, 400, error);

    // stops an admin from locking themselves out
    const isSelf = String(req.actor.id) === req.params.id;
    if (isSelf && (data.status === "Inactive" || data.is_admin === 0))
      return fail(res, 400, "You can't remove your own access");

    if (!Object.keys(data).length) return fail(res, 400, "Nothing to update");

    // a pending reset link must not survive an email change
    if (data.user_email) data.reset_token_hash = null;

    const keys = columnsOf(data);
    const [result] = await db.execute(
      `UPDATE users SET ${keys.map((key) => `${key} = ?`).join(", ")} WHERE user_id = ?`,
      [...Object.values(data), req.params.id],
    );
    if (!result.affectedRows) return fail(res, 404, "User not found");
    res.json({ status: "success", message: "User updated successfully" });
  } catch (error) {
    dbError(res, error, "Unable to update user");
  }
};

exports.deleteUser = async (req, res) => {
  try {
    if (String(req.actor.id) === req.params.id) return fail(res, 400, "You can't delete yourself");
    const [result] = await db.execute("DELETE FROM users WHERE user_id = ?", [req.params.id]);
    if (!result.affectedRows) return fail(res, 404, "User not found");
    res.json({ status: "success", message: "User deleted successfully" });
  } catch (error) {
    dbError(res, error, "Unable to delete user");
  }
};