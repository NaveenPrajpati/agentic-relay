# Ask your documents

Upload your own files and ask questions about them. Every answer comes from what
you uploaded, with numbered citations you can tap to see the exact passage it
used. If your documents don't cover the question, it says so instead of guessing.

---

## Add your documents

In the sidebar, under **Documents**:

- **Upload PDF / Text / Docx / Image** picks a file from your device. Images are
  read with text recognition (OCR), so a photo or scan of a page works, up to
  2 MB. An image with no readable text is turned away rather than added empty.
- **Paste a URL** and tap **Add** to bring in a web page.

Documents are processed in the background, and can be searched once processing
finishes. The bin icon next to a document deletes it, along with everything
indexed from it.

Your documents are private. Your questions only ever search your own files.

## Ask a question

Type into the box at the bottom and send. The answer appears as it's written.

**Choose what to search.** Tap documents in the sidebar to limit the search to
just those. With none selected, it searches all of your documents.

**Citations.** Answers carry markers like **[1]** and **[2]**. Tap one to see the
passage it came from: the document, the page (where there is one), and the text
itself. The count under an answer says how many sources it actually used.

**Grounded or not.** Every answer is labelled. **Grounded Answer** means it is
supported by your documents. **Not grounded** means your documents don't cover the
question, so it tells you that instead of making something up. That is the
assistant working as intended, not an error. Try uploading the document that does
cover it, or widening the search to all documents.

**Follow-ups.** Keep asking in the same conversation. **New Query** in the sidebar
starts a fresh one, and your earlier conversations are listed below it. Delete
any of them with the bin icon.

## See how it found the answer

The screen shows what happened behind each answer:

- **RAG Pipeline** fills in step by step as the answer is produced: understanding
  your question, checking for a saved answer, searching your documents,
  re-ranking the best passages, checking that they actually answer the question,
  writing the answer, and saving it. Each step shows how long it took. Steps that
  weren't needed are marked as skipped.
- **Cached** appears on an answer served instantly because you asked something
  very close before, over the same documents. The time shown under each answer is
  how long it took.
- **Insights** (beside the chat on wide screens; tap **Insights** to open it
  otherwise) shows the top sources for the last answer, the details of the query
  (which documents were searched, and whether evaluation was on), and the
  evaluation scores.

## Score an answer

Turn on **Evaluate** next to the send button to have each answer graded:

| Score | What it tells you |
|---|---|
| Retrieval precision | How many of the passages it found were actually relevant |
| Recall | How completely those passages covered the answer |
| Hallucination rate | How much of the answer is *not* supported by your documents (0 is best) |

The grading is done by an AI judge, so treat the scores as a guide rather than
exact measurements. Answers take a little longer while it's on.

---

## Good to know

- **It only knows what you've uploaded.** It won't answer from general knowledge,
  which is what makes the citations trustworthy.
- **Exact terms work too.** Searching finds passages by meaning *and* by exact
  words, so names, IDs and codes are found even when they appear only once.
- **The best passages come first.** Results are re-ranked so the most relevant
  passage leads the answer.
