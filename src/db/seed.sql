-- Demo data (development / marking only).
-- Demo librarian: librarian@library.test / Librarian123  (bcrypt cost 12 hash below).
-- Change or remove this account before any real use.
INSERT INTO users (full_name, email, password_hash, role) VALUES
  ('Demo Librarian', 'librarian@library.test', '$2b$12$rLxxnl0Kvdu8PU4MlS/WI.s8kbsCcHBLI6Y5IlJrLcYIYALEDj4ry', 'librarian');

INSERT INTO categories (name) VALUES
  ('Fiction'), ('Science'), ('Technology'), ('History'), ('Biography');

INSERT INTO books (title, author, isbn, category_id, total_copies, available_copies, cover_url) VALUES
  ('1984', 'George Orwell', '9780451524935', 1, 3, 3, 'https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg'),
  ('A Brief History of Time', 'Stephen Hawking', '9780553380163', 2, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780553380163-M.jpg'),
  ('Clean Code', 'Robert C. Martin', '9780132350884', 3, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg'),
  ('Sapiens', 'Yuval Noah Harari', '9780062316097', 4, 2, 2, 'https://covers.openlibrary.org/b/isbn/9780062316097-M.jpg'),
  ('Steve Jobs', 'Walter Isaacson', '9781451648539', 5, 1, 1, 'https://covers.openlibrary.org/b/isbn/9781451648539-M.jpg');
