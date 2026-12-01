import { config } from "dotenv";
import fs from "fs";
import { v2 as cloudinary } from "cloudinary";
import { connectDatabase } from "./database/db.js";
import { createTable } from "./utils/createTable.js";

config({ path: "./config/config.env" });

fs.mkdirSync("./uploads", { recursive: true });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLIENT_NAME,
  api_key: process.env.CLOUDINARY_CLIENT_API,
  api_secret: process.env.CLOUDINARY_CLIENT_SECRET,
});

if (!process.env.JWT_SECRET_KEY) {
  console.error("JWT_SECRET_KEY is missing in config.env");
  process.exit(1);
}

try {
  await connectDatabase();
  await createTable();
} catch (error) {
  console.error("Database connection error:", error);
  process.exit(1);
}

const { default: app } = await import("./app.js");

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection:", err);
  process.exit(1);
});