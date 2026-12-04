import { Router } from "express";
import { ObjectId } from "mongodb";
import { books, borrows } from "../config/db.js";
import { verifyJWT } from "../middleware/verifyJWT.js";

const router = Router();
const fail = (res, message, code = 400) => res.status(code).json({ message });
const BORROW_DAYS = 7;

router.post("/", verifyJWT, async (req, res) => {
  const { bookId } = req.body;
  if (!ObjectId.isValid(bookId)) return fail(res, "Invalid book id");

  const book = await books().findOne({ _id: new ObjectId(bookId) });
  if (!book) return fail(res, "Book not found", 404);

  const borrowDate = new Date();
  const returnDate = new Date(borrowDate.getTime() + BORROW_DAYS * 24 * 60 * 60 * 1000);
  const doc = {
    bookId, bookTitle: book.title, bookImage: book.image,
    userName: req.user.name, userEmail: req.user.email,
    borrowDate, returnDate,
  };

  let inserted;
  try {
    inserted = await borrows().insertOne(doc);
  } catch (err) {
    if (err.code === 11000) return fail(res, "You have already borrowed this book", 409);
    throw err;
  }

  const dec = await books().updateOne(
    { _id: book._id, copies: { $gt: 0 } },
    { $inc: { copies: -1 } }
  );
  if (dec.modifiedCount === 0) {
    await borrows().deleteOne({ _id: inserted.insertedId }); // roll back
    return fail(res, "Not Available: no copies left", 400);
  }
  res.status(201).json({ ...doc, _id: inserted.insertedId });
});

router.get("/", verifyJWT, async (req, res) => {
  const list = await borrows().find({ userEmail: req.user.email }).sort({ borrowDate: -1 }).toArray();
  res.json(list);
});

router.delete("/:id", verifyJWT, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return fail(res, "Invalid borrow id");
  const _id = new ObjectId(req.params.id);
  const borrow = await borrows().findOne({ _id });
  if (!borrow) return fail(res, "Borrow record not found", 404);
  if (borrow.userEmail !== req.user.email) return fail(res, "Not your borrow", 403);

  await borrows().deleteOne({ _id });
  await books().updateOne({ _id: new ObjectId(borrow.bookId) }, { $inc: { copies: 1 } });
  res.json({ message: "Book returned" });
});

export default router;