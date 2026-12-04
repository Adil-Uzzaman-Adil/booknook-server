import { MongoClient, ServerApiVersion } from "mongodb";

const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: { version: ServerApiVersion.v1, strict: false, deprecationErrors: true },
});

let db;

export async function connectDB() {
  await client.connect();
  db = client.db("booknook");
  // One user can hold one active borrow per book (No Double Borrow)
  await db.collection("borrows").createIndex({ bookId: 1, userEmail: 1 }, { unique: true });
  await db.collection("books").createIndex({ createdAt: -1 });
  console.log("MongoDB connected");
}

export const books = () => db.collection("books");
export const borrows = () => db.collection("borrows");