# Attendify — HTML, CSS and JavaScript

## Run the project
1. Create the environment: `python3 -m venv .venv`
2. Install dependencies: `.venv/bin/python -m pip install -r requirements.txt`
3. Start the server: `.venv/bin/python app.py`
4. Open `http://127.0.0.1:5000`
5. Create a teacher account on the sign-in page, or sign in with an existing account.

## Structure
- `index.html` — semantic application markup
- `css/styles.css` — reusable layout, component, and responsive styles
- `login.html` — teacher demo sign-in screen
- `js/app.js` — navigation, student records, and attendance behavior
- `js/login.js` — front-end demo login session behavior

## Features
- Responsive dashboard and navigation
- Student list, search, add and delete
- Attendance marking and save
- Attendance summary and CSV export
- Sample faculty, department, subject and timetable pages
- Browser `localStorage` for demo student and attendance data

## Important
This is a front-end demo. Data is stored only in the current browser and is not shared between devices or users. The QR page is a placeholder. Before using real student data, add a backend, database, authentication, authorization, validation and secure deployment.

## Demo login
Create an account on the sign-in page, or use SQLite-backed credentials you create.
