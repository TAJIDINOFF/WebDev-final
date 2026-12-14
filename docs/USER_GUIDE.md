# User guide

The Library Management System has two kinds of users:
- **Member**: browses the catalogue, borrows and returns books, sees own history and fines.
- **Librarian**: manages books, categories, members and all loans.

Rules that apply to everyone: a loan lasts **14 days**; every day overdue adds a fine of **£0.50** (both
are configurable by the administrator); you cannot borrow a book with no free copies, and you cannot borrow
while you still hold an overdue book.

> Screenshots use demo data; books without a cover image show the blue "No cover" placeholder, on the live site the real covers are shown.

## For members

### 1. Register and log in
Open **Register**, enter your name, e-mail and a password (at least 8 characters with a letter and a number),
and confirm the password. The form checks your input before sending it.

![Register form with validation](images/02-register.png)

After registering you are logged in. Next time use **Log in**. **Log out** is in the top-right corner.

### 2. Browse and search the catalogue
The home page lists all books. Type in the search box (title or author), pick a category, or tick
**Available**. The list updates without reloading the page. Use the page buttons at the bottom for more results.

![Catalogue](images/01-catalogue.png)

On a phone the layout adapts automatically:

![Catalogue on a phone](images/06-mobile-catalogue.png)

### 3. Borrow a book
Click a book's title to open its page, then press **Borrow**. The due date is shown after borrowing.

![Book details](images/04-book-details.png)
![After borrowing](images/03-borrowed.png)

### 4. See and return your loans
**My loans** shows every book you have borrowed, its due date, status (On loan, Overdue, Returned) and fine.
Press **Return** when you give the book back. The fine is calculated at that moment.

![My loans](images/05-my-loans.png)

### 5. Dark mode
Press the 🌙 / ☀️ button in the navigation bar to switch between light and dark mode. The first time, the site
follows your device's setting; after that it remembers your choice in this browser.

![Dark mode](images/10-dark-catalogue.png)

### 6. Edit your profile
Open **Profile** (click your name) to change your name or e-mail, or to set a new password. Changing the
password needs your current password.

## For librarians

Log in with the librarian account. A **Librarian** menu appears in the navigation bar.

### Dashboard
Shows counts (books, members, active and overdue loans, fines), the list of overdue loans with a
**Mark returned** button, and recent activity.

![Dashboard](images/07-librarian-dashboard.png)

### Books
Search the list, press **+ Add book** to create one, **Edit** to change it, **Delete** to remove it.
A book that has loan history cannot be deleted (the system tells you why).

![Edit book](images/08-librarian-edit-book.png)

### Categories
Add, rename or delete categories. Deleting a category keeps its books; they just become uncategorised.

### Loans
All loans with a status filter (All, On loan, Overdue, Returned). Use **Mark returned** when a member hands a
book back at the desk.

![Loans](images/09-librarian-loans.png)

### Members
List and search all registered users and see how many loans each has.

## Messages you may see
| Message | Meaning |
|---|---|
| Invalid email or password | wrong login details (deliberately not more specific) |
| No copies of this book are available | every copy is on loan; try again later |
| You have overdue loans. Please return them before borrowing again | return the overdue book before borrowing another |
| Too many failed attempts | too many failed logins; wait 15 minutes |
| You do not have permission to do this / view this page | it is for librarians only |
