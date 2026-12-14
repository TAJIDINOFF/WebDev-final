-- Demo catalogue data (categories and books).
-- The librarian account is NOT here: src/db/init.js creates it from LIBRARIAN_EMAIL / LIBRARIAN_PASSWORD,
-- so no password is ever stored in the repository.
INSERT INTO categories (name) VALUES
  ('Fiction'), ('Science'), ('Technology'), ('History'), ('Biography');

INSERT INTO books (title, author, isbn, category_id, total_copies, available_copies, cover_url) VALUES
  ('1984', 'George Orwell', '9780451524935', 1, 3, 3, 'https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg'),
  ('A Brief History of Time', 'Stephen Hawking', '9780553380163', 2, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780553380163-M.jpg'),
  ('Clean Code', 'Robert C. Martin', '9780132350884', 3, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg'),
  ('Sapiens', 'Yuval Noah Harari', '9780062316097', 4, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780062316097-M.jpg'),
  ('Steve Jobs', 'Walter Isaacson', '9781451648539', 5, 1, 1, 'https://covers.openlibrary.org/b/isbn/9781451648539-M.jpg');
