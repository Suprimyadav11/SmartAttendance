[smart_attendance_readme.md](https://github.com/user-attachments/files/37080595/smart_attendance_readme.md)
# Smart Attendance System

A web-based biometric attendance system powered by **face-api.js** for real-time facial recognition, **Node.js / Express** for the backend, and **Supabase** for database and face image storage.

---

## Features

- **Facial Recognition Attendance:** Real-time webcam scanning using `face-api.js` (tiny face detector, 68-point landmarks, and face recognition models).
- **Admin Portal (`/admin`):** Manage teachers, assign subjects dynamically, and update or remove student records.
- **Teacher Portal (`/login`, `/dashboard`, `/attendance`, `/register`):**
  - Register new students with face capture (authorized by teacher credentials).
  - Conduct live facial recognition attendance filtered by batch and subject.
  - Mark manual attendance overrides with recorded reasons.
  - View daily present/absent breakdowns.
- **Student Portal (`/student-login`, `/student-dashboard`):**
  - View student profile and live subject-wise attendance breakdown.
  - Automatically reflects new subjects added from the Admin Panel.

---

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript, `face-api.js`
- **Backend:** Node.js, Express
- **Database & Storage:** Supabase (PostgreSQL + Storage bucket `student-faces`)
- **Deployment:** Vercel

---

## Project Structure

```text
smartAttendance/
├── public/
│   ├── models/          # face-api.js pretrained model files
│   ├── view/            # HTML pages (index, admin, login, register, attendance, dashboards)
│   └── manifest.json
├── server.js            # Express backend & API routes
├── package.json
├── package-lock.json
├── vercel.json          # Vercel serverless routing config
├── .gitignore
└── README.md
```

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**  
   Create a `.env` file in the root folder next to `server.js`:
   ```env
   SUPABASE_URL=your_supabase_project_url
   SUPABASE_KEY=your_supabase_key
   ADMIN_EMAIL=your_admin_email
   ADMIN_PASSWORD=your_admin_password
   ```

3. **Start the server**
   ```bash
   node server.js
   ```
   Open `http://localhost:3000` in your browser.

---

## Deployment on Vercel

1. Push the repository to GitHub (excluding `.env` and `node_modules/`).
2. Import the repository into [Vercel](https://vercel.com).
3. Add the 4 environment variables (`SUPABASE_URL`, `SUPABASE_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) in **Project Settings → Environment Variables**.
4. Deploy — Vercel automatically serves the app over HTTPS using `vercel.json`.

---

## Main Routes

| Route | Description |
| :--- | :--- |
| `/` | Home page |
| `/admin` | Admin management panel |
| `/login` | Teacher login |
| `/dashboard` | Teacher attendance dashboard |
| `/register` | Student face registration |
| `/attendance` | Live facial recognition scanner |
| `/student-login` | Student login |
| `/student-dashboard` | Student attendance overview |
