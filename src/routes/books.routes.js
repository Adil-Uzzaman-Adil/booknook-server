import { Router } from "express";
import { ObjectId } from "mongodb";
import { books, borrows } from "../config/db.js";
import { verifyJWT } from "../middleware/verifyJWT.js";

const router = Router();
const CATEGORIES = ["Fiction", "Science", "History", "Kids", "Others"];
const fail = (res, message, code = 400) => res.status(code).json({ message });

router.get("/", async (req, res) => {
  const { limit, owner, category, search } = req.query;
  const filter = {};
  if (owner) filter.ownerEmail = owner;
  if (category && category !== "All") filter.category = category;
  if (search) {
    filter.title = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  }
  let cursor = books().find(filter).sort({ createdAt: -1 });
  const n = parseInt(limit);
  if (n > 0) cursor = cursor.limit(Math.min(n, 100));
  res.json(await cursor.toArray());
});

router.get("/:id", verifyJWT, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return fail(res, "Invalid book id");
  const book = await books().findOne({ _id: new ObjectId(req.params.id) });
  if (!book) return fail(res, "Book not found", 404);
  res.json(book);
});

router.post("/", verifyJWT, async (req, res) => {
  const { title, author, category, image, description, totalCopies } = req.body;
  const copies = Number(totalCopies);
  if (!title?.trim() || !author?.trim() || !image || !description?.trim())
    return fail(res, "All fields are required");
  if (!CATEGORIES.includes(category)) return fail(res, "Invalid category");
  if (!Number.isInteger(copies) || copies < 1) return fail(res, "Total copies must be at least 1");

  const doc = {
    title: title.trim(), author: author.trim(), category, image,
    description: description.trim(),
    totalCopies: copies, copies,
    ownerName: req.user.name, ownerEmail: req.user.email,
    createdAt: new Date(),
  };
  const result = await books().insertOne(doc);
  res.status(201).json({ ...doc, _id: result.insertedId });
});

router.patch("/:id", verifyJWT, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return fail(res, "Invalid book id");
  const _id = new ObjectId(req.params.id);
  const book = await books().findOne({ _id });
  if (!book) return fail(res, "Book not found", 404);
  if (book.ownerEmail !== req.user.email) return fail(res, "You can only edit your own books", 403);

  const { title, author, category, image, description, totalCopies } = req.body;
  const update = {};
  if (title?.trim()) update.title = title.trim();
  if (author?.trim()) update.author = author.trim();
  if (image) update.image = image;
  if (description?.trim()) update.description = description.trim();
  if (category) {
    if (!CATEGORIES.includes(category)) return fail(res, "Invalid category");
    update.category = category;
  }
  if (totalCopies !== undefined) {
    const total = Number(totalCopies);
    const borrowed = book.totalCopies - book.copies;
    if (!Number.isInteger(total) || total < 1 || total < borrowed)
      return fail(res, `Total copies cannot be less than ${Math.max(borrowed, 1)}`);
    update.totalCopies = total;
    update.copies = total - borrowed;
  }
  if (!Object.keys(update).length) return fail(res, "Nothing to update");

  await books().updateOne({ _id }, { $set: update });
  res.json({ message: "Book updated" });
});

router.delete("/:id", verifyJWT, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return fail(res, "Invalid book id");
  const _id = new ObjectId(req.params.id);
  const book = await books().findOne({ _id });
  if (!book) return fail(res, "Book not found", 404);
  if (book.ownerEmail !== req.user.email) return fail(res, "You can only delete your own books", 403);

  await books().deleteOne({ _id });
  await borrows().deleteMany({ bookId: req.params.id });
  res.json({ message: "Book deleted" });
});

export default router;