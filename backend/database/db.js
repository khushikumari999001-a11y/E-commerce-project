import pkg from "pg";

const { Pool } = pkg;

const database = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
  max: 10,
});

export async function connectDatabase() {
  if (typeof process.env.DB_PASSWORD !== "string" || !process.env.DB_PASSWORD) {
    throw new Error("DB_PASSWORD must be a non-empty string. Check backend/config/config.env");
  }

  const client = await database.connect();
  try {
    await client.query("SELECT 1");
    console.log("Database connected successfully");
  } finally {
    client.release();
  }
}

export default database;