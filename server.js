require("dotenv").config();

const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
// a 1 MB photo is about 1.4 MB as base64; the default limit is only 100 KB
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

const db = require("./config/db");

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/users", require("./routes/userRoutes"));

app.get("/", (req, res) => {
  res.status(200).json({ status: "success", message: "Login API Running Successfully", version: "1.0.0" });
});

app.use((req, res) => {
  res.status(404).json({ status: "error", message: "API endpoint not found" });
});

app.use((err, req, res, next) => {
  if (err.type === "entity.too.large")
    return res.status(413).json({ status: "error", message: "Photo must be an image under 1 MB" });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ status: "error", message: "Invalid JSON" });
  console.error("Server Error:", err);
  res.status(500).json({ status: "error", message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await db.query("SELECT 1");
    console.log("Database Connected Successfully");
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  } catch (error) {
    console.error("Database Connection Failed:", error.message);
    process.exit(1);
  }
}

startServer();