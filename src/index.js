import "dotenv/config";           
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import booksRoutes from "./routes/books.routes.js";
import borrowsRoutes from "./routes/borrows.routes.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL.split(",") }));
app.use(express.json());

let dbReady;
app.use(async (req, res, next) => {
  try {
    dbReady ??= connectDB();
    await dbReady;
    next();
  } catch (err) {
    dbReady = undefined;
    next(err);
  }
});

app.get("/", (req, res) => res.json({ message: "BookNook API is running" }));
app.use("/books", booksRoutes);
app.use("/borrows", borrowsRoutes);

app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Server error" });
});

// run a normal server only on your computer, not on Vercel
if (!process.env.VERCEL) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`API on :${port}`));
}

export default app;