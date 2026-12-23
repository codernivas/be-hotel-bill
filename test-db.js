import db from "./config/db.js";

try {
    const [result] = await db.query("SELECT 1 AS connected");

    console.log("MySQL Connected Successfully!");
    console.log(result);

} catch (error) {
    console.error("Database Connection Failed:", error.message);

} finally {
    await db.end();
}