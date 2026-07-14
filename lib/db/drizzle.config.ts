import { defineConfig } from "drizzle-kit";
import path from "path";

// Load .env from workspace root (Node 20.12+ built-in)
try {
  process.loadEnvFile(path.resolve(__dirname, "../../.env"));
} catch {
  // Ignore if .env doesn't exist (e.g. CI/CD where env vars are set directly)
}

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
