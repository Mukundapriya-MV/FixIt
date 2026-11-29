# FixIt - Apartment Issue Reporting & Maintenance Management

A beginner-friendly MERN stack project for one apartment community.
Residents report problems. The apartment manager reviews them, arranges external workers (outside this website), updates progress and records maintenance expenses.

There are only two roles: **Resident** and **Apartment Manager**. Workers do not log in.

## Tech stack
- Frontend: React (Vite), HTML (JSX), CSS, JavaScript
- Backend: Node.js, Express
- Database: MongoDB with Mongoose
- Extras: bcryptjs (password hashing), JWT (login tokens), Multer (image upload)

## What you need first
- Node.js 18 or newer
- MongoDB running on your computer (https://www.mongodb.com/try/download/community) or a free MongoDB Atlas database

## Setup and run

### 1. Backend
```bash
cd server
npm install
cp .env.example .env      # on Windows: copy .env.example .env
```
Open `server/.env` and set your own values:
- `MONGO_URI` - your MongoDB address
- `JWT_SECRET` - any long random text
- `MANAGER_EMAIL` and `MANAGER_PASSWORD` - the manager's login (password at least 8 characters)

Then start it:
```bash
npm run dev
```
You should see "MongoDB connected" and "FixIt server running on http://localhost:5000".
The manager account is created automatically the first time the server starts. Sign in through **Manager login** on the home page. There is no public manager registration.

### 2. Frontend (new terminal)
```bash
cd client
npm install
npm run dev
```
Open http://localhost:5173

### 3. Try it
1. Click Register and create a resident account, then log in.
2. Report a problem (add a JPG/PNG photo if you like).
3. Log out, then log in with the manager email and password from `.env`.
4. Open the complaint, move its status step by step, add repair notes, and mark it Completed.
5. Use "Add maintenance expense" on the completed complaint.
6. Log in as the resident again, open the complaint and choose Resolved or Not Resolved.
7. As the resident, open Expenses. You can only view them.

## Complaint status workflow
Pending -> Under Review -> Work Arranged -> Work In Progress -> Completed

After Completed, the resident verifies:
- **Resolved**: complaint is closed.
- **Not Resolved**: status becomes **Reopened**, and the manager reviews it again.

The server only allows these steps in order (for example, Pending cannot jump to Completed). Repair notes are required before Completed.

## Who can do what (enforced in the backend)
| Action | Resident | Manager |
|---|---|---|
| Register / login | yes | login only |
| Submit complaint | yes | no |
| View complaints | own only | all |
| Update status, notes, completion photo | no | yes |
| Verify completed work | own only | no |
| View maintenance expenses | yes (read-only) | yes |
| Add / edit maintenance expenses | **no** | yes |

Maintenance records have no delete route at all.

## Deploy the full app

GitHub Pages can only host static files, so it cannot run this app's Express API or MongoDB connection. The included `render.yaml` deploys the React build and Express API together on Render; use MongoDB Atlas for the database.

1. Create a MongoDB Atlas cluster and database user. Allow connections from your Render service in the Atlas network access settings.
2. In Render, create a Blueprint from this GitHub repository and apply `render.yaml`.
3. When prompted, set `MONGO_URI`, `MANAGER_EMAIL`, and `MANAGER_PASSWORD`. Use the Atlas connection string and a strong manager password. Render generates `JWT_SECRET`.
4. Open the Render service URL. The client and API are served from the same origin.

Uploaded photos are stored on the service's local disk by default. Configure persistent or object storage before relying on photo uploads long-term.

## Folder structure and what each file does
```
FixIt/
├── client/                      React frontend
│   ├── index.html               Page that loads React
│   ├── vite.config.js           Dev server settings. Sends /api and /uploads to the backend
│   ├── package.json             Frontend libraries and scripts
│   └── src/
│       ├── main.jsx             Starts React and the router
│       ├── App.jsx              All pages, forms and routes (sections are labelled)
│       ├── style.css            All styling (white and light blue theme)
│       └── components/
│           └── Navbar.jsx       Top navigation bar
├── server/                      Express backend
│   ├── server.js                Setup, security checks, validation and ALL API routes
│   ├── models/
│   │   ├── User.js              Residents and the manager
│   │   ├── Complaint.js         Complaints, status, notes, resident verification
│   │   └── Maintenance.js       Maintenance records and expenses
│   ├── .env.example             Template for your secrets (copy to .env)
│   └── package.json             Backend libraries and scripts
├── .gitignore                   Keeps .env, node_modules and uploads out of Git
└── README.md
```
Two small files, `client/index.html` and `client/vite.config.js`, are required by Vite (the tool that runs React). Uploaded images are saved in `server/uploads/` (created automatically).

## API summary
| Method and path | Who | Purpose |
|---|---|---|
| POST /api/auth/register | public | Resident registration |
| POST /api/auth/login | public | Login, returns a token |
| GET /api/auth/me | logged in | Current user |
| GET /api/stats | logged in | Dashboard numbers |
| GET /api/complaints | logged in | List (resident: own, manager: all, with ?category= &status=) |
| POST /api/complaints | resident | Submit complaint |
| GET /api/complaints/:id | owner or manager | Complaint details and linked expenses |
| PUT /api/complaints/:id | manager | Update status, notes, completion photo |
| PUT /api/complaints/:id/verify | resident (owner) | Resolved or Not Resolved |
| GET /api/maintenance | logged in | Records, total and current month total |
| POST /api/maintenance | manager | Add record |
| PUT /api/maintenance/:id | manager | Edit record |

## Security notes
- Passwords are hashed with bcrypt. They are never sent back to the browser.
- Secrets live in `server/.env`, which is not committed.
- Every protected route checks the JWT token and the user's role on the server.
- Uploads accept only JPG, JPEG and PNG up to 5 MB.
