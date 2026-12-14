// Books and categories: catalogue queries, librarian-only CRUD, validation and SQL safety.
const request = require('supertest');
const app = require('../src/app');
const { resetDb, createUser, loginAgent, query, pool, LIBRARIAN } = require('./helpers');

let librarian; let member;
beforeAll(async () => {
  await resetDb();
  await createUser('Mina Member', 'mina@test.com');
  librarian = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
  member = await loginAgent(app, 'mina@test.com');
});
afterAll(() => pool.end());

describe('GET /api/books (public catalogue)', () => {
  test('lists the 5 demo books with category names and numeric paging values', async () => {
    const res = await request(app).get('/api/books');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(5);
    expect(res.body.books[0]).toHaveProperty('category');
    expect(res.body.page).toBe(1);               // a number, not the string "1" (Express 5 query bug)
    expect(res.body.limit).toBe(12);
  });

  test('search matches title or author, case-insensitively', async () => {
    const byTitle = await request(app).get('/api/books?search=CLEAN');
    expect(byTitle.body.books.map((b) => b.title)).toEqual(['Clean Code']);
    const byAuthor = await request(app).get('/api/books?search=orwell');
    expect(byAuthor.body.books.map((b) => b.title)).toEqual(['1984']);
  });

  test('category filter', async () => {
    const res = await request(app).get('/api/books?category_id=3');
    expect(res.body.books.map((b) => b.title)).toEqual(['Clean Code']);
  });

  test('pagination returns the requested page size and the full total', async () => {
    const res = await request(app).get('/api/books?limit=2&page=2');
    expect(res.body.books).toHaveLength(2);
    expect(res.body.total).toBe(5);
    expect(res.body.page).toBe(2);
    expect(res.body.limit).toBe(2);
  });

  test('REGRESSION: available=true really hides books with no copies left (Express 5 req.query is read-only)', async () => {
    await pool.query("UPDATE books SET available_copies = 0 WHERE title = '1984'");
    const only = await request(app).get('/api/books?available=true');
    expect(only.body.books.map((b) => b.title)).not.toContain('1984');
    expect(only.body.total).toBe(4);
    const all = await request(app).get('/api/books?available=false');
    expect(all.body.total).toBe(5);
    await pool.query("UPDATE books SET available_copies = 3 WHERE title = '1984'");
  });

  test('SECURITY: SQL injection in the search text is treated as text (200, no rows, tables intact)', async () => {
    const res = await request(app).get('/api/books').query({ search: "'; DROP TABLE books; --" });
    expect(res.status).toBe(200);
    expect(res.body.books).toEqual([]);
    expect((await query('SELECT COUNT(*)::int AS n FROM books'))[0].n).toBe(5);
  });

  test('LIKE wildcards in the search are matched literally ("%" finds nothing)', async () => {
    const res = await request(app).get('/api/books?search=%25');
    expect(res.body.total).toBe(0);
  });

  test.each([
    ['limit above 50', 'limit=999'],
    ['page 0', 'page=0'],
    ['category not a number', 'category_id=abc'],
    ['available not a boolean', 'available=maybe'],
  ])('validation: %s -> 400', async (_n, qs) => {
    expect((await request(app).get('/api/books?' + qs)).status).toBe(400);
  });
});

describe('GET /api/books/:id', () => {
  test('200 for an existing book', async () => {
    const res = await request(app).get('/api/books/1');
    expect(res.status).toBe(200);
    expect(res.body.book.title).toBe('1984');
  });
  test('404 for a missing book, 400 for a bad id', async () => {
    expect((await request(app).get('/api/books/9999')).status).toBe(404);
    expect((await request(app).get('/api/books/abc')).status).toBe(400);
  });
});

describe('write access is librarian-only', () => {
  const book = { title: 'Dune', author: 'Frank Herbert', isbn: '9780441013593', category_id: 1, total_copies: 4 };

  test('anonymous -> 401, member -> 403 (create, update, delete)', async () => {
    expect((await request(app).post('/api/books').send(book)).status).toBe(401);
    expect((await member.post('/api/books').send(book)).status).toBe(403);
    expect((await member.put('/api/books/1').send(book)).status).toBe(403);
    expect((await member.delete('/api/books/1')).status).toBe(403);
    expect((await member.post('/api/categories').send({ name: 'Hack' })).status).toBe(403);
  });

  test('librarian creates a book (201); available copies start equal to total', async () => {
    const res = await librarian.post('/api/books').send(book);
    expect(res.status).toBe(201);
    expect(res.body.book).toMatchObject({ title: 'Dune', total_copies: 4, available_copies: 4, category: 'Fiction' });
  });

  test('duplicate ISBN -> 409; unknown category -> 400', async () => {
    expect((await librarian.post('/api/books').send({ ...book, title: 'Dune 2' })).status).toBe(409);
    expect((await librarian.post('/api/books').send({ title: 'X', author: 'Y', category_id: 999 })).status).toBe(400);
  });

  test.each([
    ['missing title', { author: 'Z' }],
    ['title too long', { title: 'a'.repeat(201), author: 'Z' }],
    ['negative copies', { title: 'T', author: 'Z', total_copies: -1 }],
    ['cover URL with javascript: scheme (XSS vector)', { title: 'T', author: 'Z', cover_url: 'javascript:alert(1)' }],
    ['cover URL that is not a URL', { title: 'T', author: 'Z', cover_url: 'not a url' }],
  ])('validation: %s -> 400', async (_n, body) => {
    expect((await librarian.post('/api/books').send(body)).status).toBe(400);
  });

  test('SECURITY: stored HTML in a title is returned as plain JSON text (the UI renders it with textContent)', async () => {
    const xss = '<img src=x onerror=alert(1)>';
    const res = await librarian.post('/api/books').send({ title: xss, author: 'Tester' });
    expect(res.status).toBe(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.book.title).toBe(xss);
    await librarian.delete('/api/books/' + res.body.book.id);
  });

  test('changing total copies shifts available copies; cannot drop below copies on loan', async () => {
    const [dune] = await query("SELECT id FROM books WHERE isbn = '9780441013593'");
    await pool.query('UPDATE books SET available_copies = 2 WHERE id = $1', [dune.id]);   // 2 of 4 are out
    const base = { title: 'Dune', author: 'Frank Herbert', isbn: '9780441013593', category_id: 1 };

    const up = await librarian.put('/api/books/' + dune.id).send({ ...base, total_copies: 6 });
    expect(up.status).toBe(200);
    expect(up.body.book).toMatchObject({ total_copies: 6, available_copies: 4 });          // +2 on both

    const tooLow = await librarian.put('/api/books/' + dune.id).send({ ...base, total_copies: 1 });
    expect(tooLow.status).toBe(409);
  });

  test('PUT on a missing book -> 404', async () => {
    expect((await librarian.put('/api/books/9999').send({ title: 'T', author: 'A' })).status).toBe(404);
  });

  test('a book with loan history cannot be deleted (409); without history it can (204, then 404)', async () => {
    const [mina] = await query("SELECT id FROM users WHERE email = 'mina@test.com'");
    await pool.query("INSERT INTO loans (user_id, book_id, due_date) VALUES ($1, 2, CURRENT_DATE + 14)", [mina.id]);
    expect((await librarian.delete('/api/books/2')).status).toBe(409);

    const created = await librarian.post('/api/books').send({ title: 'Temp', author: 'T' });
    expect((await librarian.delete('/api/books/' + created.body.book.id)).status).toBe(204);
    expect((await librarian.delete('/api/books/' + created.body.book.id)).status).toBe(404);
  });
});

describe('categories', () => {
  test('public list; librarian can create, rename (409 on duplicate) and delete', async () => {
    expect((await request(app).get('/api/categories')).body.categories.length).toBe(5);

    const created = await librarian.post('/api/categories').send({ name: 'Poetry' });
    expect(created.status).toBe(201);
    const id = created.body.category.id;
    expect((await librarian.post('/api/categories').send({ name: 'Poetry' })).status).toBe(409);
    expect((await librarian.put('/api/categories/' + id).send({ name: 'Poems' })).body.category.name).toBe('Poems');
    expect((await librarian.post('/api/categories').send({ name: 'x' })).status).toBe(400);

    expect((await librarian.delete('/api/categories/' + id)).status).toBe(204);
    expect((await librarian.delete('/api/categories/' + id)).status).toBe(404);
  });

  test('deleting a category keeps its books (category becomes empty)', async () => {
    const cat = (await librarian.post('/api/categories').send({ name: 'Temporary' })).body.category;
    const book = (await librarian.post('/api/books').send({ title: 'Orphan', author: 'A', category_id: cat.id })).body.book;
    await librarian.delete('/api/categories/' + cat.id);
    const after = await request(app).get('/api/books/' + book.id);
    expect(after.status).toBe(200);
    expect(after.body.book.category_id).toBeNull();
  });
});
