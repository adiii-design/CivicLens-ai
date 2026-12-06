<div align="center">

# CivicLens AI

### *Transforming Civic Complaints into Transparent, Actionable Solutions*

A full-stack civic problem reporting, geospatial analytics, and public transparency platform powered by **Node.js**, **Express**, **MongoDB**, and a **Python Flask AI** service.

[![Repository](https://img.shields.io/badge/GitHub-adiii--design%2FCivicLens--ai-0F172A?style=for-the-badge&logo=github&logoColor=white)](https://github.com/adiii-design/CivicLens-ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366F1?style=for-the-badge)](LICENSE)
[![Last Commit](https://img.shields.io/github/last-commit/adiii-design/CivicLens-ai?style=for-the-badge&color=3B82F6&label=Last%20Commit)](https://github.com/adiii-design/CivicLens-ai/commits/main)
[![Languages](https://img.shields.io/badge/Stack-JS%20%7C%20Python%20%7C%20HTML%20%7C%20CSS-4F46E5?style=for-the-badge)](https://github.com/adiii-design/CivicLens-ai)
[![Status](https://img.shields.io/badge/Status-Active%20Development-10B981?style=for-the-badge)](https://github.com/adiii-design/CivicLens-ai)

[About](#about-the-project) • [Features](#key-features) • [Architecture](#system-architecture) • [Setup](#installation-and-setup) • [API Docs](#api-documentation) • [Testing](#testing)


</div>
---

## Table of Contents

- [About the Project](#about-the-project)
- [Key Features](#key-features)
- [Screenshots and Demo](#screenshots-and-demo)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Folder Structure](#project-folder-structure)
- [Installation and Setup](#installation-and-setup)
- [Environment Configuration](#environment-configuration)
- [Application Workflow](#application-workflow)
- [API Documentation](#api-documentation)
- [Database Structure](#database-structure)
- [Security](#security)
- [Testing](#testing)
- [Future Improvements](#future-improvements)
- [Contribution Guidelines](#contribution-guidelines)
- [License](#license)
- [Author and Contact](#author-and-contact)

---

## About the Project

### What is CivicLens AI?
**CivicLens AI** is a full-stack web platform built to bridge the gap between citizens and civic administrators. It combines structured issue reporting, role-based complaint resolution workflows, geospatial hotspot visualization, and a Python AI microservice into one unified system.

### The Problem It Addresses
Traditional civic grievance channels often lack real-time tracking, produce duplicate reports for the same neighborhood issue, and offer little visibility into how complaints are prioritized or resolved. Citizens rarely know whether an issue is under review, while administrators lack aggregated spatial and trend insights.

### Main Objective & High-Level Flow
CivicLens AI provides:
1. **A Citizen Workspace** to submit geo-tagged and photo-backed complaints, track them by unique Tracking ID, manage user profiles, and receive status notifications.
2. **A Public Transparency Dashboard** accessible without login to inspect aggregated resolution rates, area-wise performance, and privacy-generalized maps.
3. **An Administrator Console** with live KPIs, duplicate review, priority recommendations, Chart.js trend forecasts, and Leaflet hotspot heatmaps.
4. **A Python AI Microservice** for image and text analysis with explicit uncertainty handling and heuristic fallback when cloud inference is unavailable.

---

## Key Features

### Implemented Features

| Icon | Feature | Explanation | Practical Value |
| :--- | :--- | :--- | :--- |
| 🔐 | **JWT Authentication & RBAC** | Citizen registration, sign-in, `HttpOnly` cookie + `Bearer` token auth, and `citizen` / `admin` role middleware. | Protects citizen data and restricts administrative controls to authorized accounts. |
| 📝 | **Guided Complaint Submission** | Multi-field issue form (`report.html`) with optional Multer image upload (5 MB max), GPS/address capture, and manual category confirmation. | Ensures every report enters MongoDB with structured location and evidence metadata. |
| 🔍 | **Track Report by Tracking ID** | Real-time lookup in `complaints.html` (`GET /api/complaints/:id`) supporting case-insensitive `CIV-YYYY-NNNNN` IDs and a 5-stage `statusHistory` timeline. | Gives citizens transparent, auditable visibility from submission to resolution. |
| 👤 | **Authenticated User Profile** | Profile modal across citizen pages (`GET` / `PATCH /api/auth/me`) displaying account metadata, total submitted complaints, and editable name/phone. | Lets citizens maintain accurate contact details without exposing sensitive fields. |
| 📊 | **Public Transparency Dashboard** | Login-free dashboard (`transparency.html`) showing real MongoDB totals, resolution percentage, average resolution hours, area metrics, and generalized maps. | Builds public trust while stripping personal citizen data and internal admin notes. |
| 🧭 | **Admin Operations Console** | Dedicated `admin.html` workspace for filtering complaints, assigning departments/officers, updating statuses, and overriding priorities with audit notes. | Streamlines municipal triage and keeps an immutable status change trail. |
| 🔁 | **Smart Duplicate Detection** | Weighted similarity scoring (text, geo proximity, category, and 14-day window), one-click citizen support (`ComplaintSupport`), and admin confirm/reject. | Reduces redundant tickets and surfaces community impact on recurring issues. |
| 🗺️ | **Hotspot Detection & Heatmaps** | Spatial grid clustering (`map.html`) with `Leaflet.js` and `leaflet.heat`, plus Chart.js analytics and statistical trend forecasts (`insightsService.js`). | Highlights high-activity zones and emerging category trends for proactive planning. |
| 🤖 | **AI Image, Text & Assistant Support** | Flask `/predict` (`openai/clip-vit-large-patch14` via Hugging Face `InferenceClient` with explicit `demo-heuristic` fallback), `/analyze-text`, and a multilingual Civic Assistant (`EN`/`HI`/`MR`). | Assists citizens with reporting and tracking while never misrepresenting fallback outputs as live cloud predictions. |
| 🔔 | **Citizen Status Notifications** | Automatic notifications created when admins update status or assignment, with unread counters and mark-read controls. | Keeps reporters informed without requiring manual polling. |

### Planned vs. Implemented Distinction
- **Implemented:** All core authentication, profile, complaint submission/tracking, duplicate detection, hotspot mapping, public transparency, insights, notifications, and assistant workflows listed above.
- **Fallback Mode:** Cloud image classification requires an active `HF_TOKEN` with Hugging Face Serverless Inference Provider access; otherwise, `ai-service` automatically switches to `demo-heuristic` mode (`inferenceVerified: false`).

---

## Screenshots and Demo

> **Placeholder Notice:** Screenshot image files are not yet stored in `frontend/assets/images/`. Save `.png` captures in `frontend/assets/images/` and replace the placeholders below with standard Markdown image links (`![Label](frontend/assets/images/file.png)`).

| Screen | Placeholder Path | What It Shows |
| :--- | :--- | :--- |
| **Landing Page** | `frontend/assets/images/landing-page.png` | Public hero section, live MongoDB complaint counters (`/api/public/stats`), and portal links. |
| **Authentication Pages** | `frontend/assets/images/auth-pages.png` | Citizen sign-in (`login.html`) and registration (`register.html`) with validation and password strength meter. |
| **Citizen Dashboard** | `frontend/assets/images/citizen-dashboard.png` | Personal KPI cards, recent complaints, notifications, profile modal, and Track Report lookup (`complaints.html`). |
| **Admin Dashboard** | `frontend/assets/images/admin-dashboard.png` | Administrator KPIs, Chart.js analytics & forecasts, duplicate review, and hotspot heatmap (`map.html`). |
| **AI Functionality** | `frontend/assets/images/ai-features.png` | AI category suggestion on `report.html` and the multilingual Civic Assistant drawer (`assistant.js`). |

---

## Technology Stack

### Frontend
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-6366F1?style=for-the-badge&logo=javascript&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Chart.js](https://img.shields.io/badge/Chart.js-4.4-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Leaflet](https://img.shields.io/badge/Leaflet.js-1.9.4-199900?style=for-the-badge&logo=leaflet&logoColor=white)](https://leafletjs.com/)

### Backend
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.19-0F172A?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Mongoose](https://img.shields.io/badge/Mongoose-8.5-880000?style=for-the-badge)](https://mongoosejs.com/)
[![Axios](https://img.shields.io/badge/Axios-1.7-5A29E4?style=for-the-badge&logo=axios&logoColor=white)](https://axios-http.com/)

### AI / Machine Learning
[![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Flask-3.0+-0F172A?style=for-the-badge&logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![Hugging Face](https://img.shields.io/badge/Hugging_Face-InferenceClient-FFD21E?style=for-the-badge&logo=huggingface&logoColor=black)](https://huggingface.co/)
[![NumPy](https://img.shields.io/badge/NumPy-2.2+-013243?style=for-the-badge&logo=numpy&logoColor=white)](https://numpy.org/)
[![Pillow](https://img.shields.io/badge/Pillow-11.0+-4F46E5?style=for-the-badge)](https://python-pillow.org/)

### Database & Security
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas_%2F_Local-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![JWT](https://img.shields.io/badge/JWT-Authentication-6366F1?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![bcryptjs](https://img.shields.io/badge/bcryptjs-Password_Hashing-1E293B?style=for-the-badge)](https://www.npmjs.com/package/bcryptjs)
[![Helmet](https://img.shields.io/badge/Helmet-Security_Headers-3B82F6?style=for-the-badge)](https://helmetjs.github.io/)

### Development Tools
[![npm](https://img.shields.io/badge/npm-Package_Manager-CB3837?style=for-the-badge&logo=npm&logoColor=white)](https://www.npmjs.com/)
[![Gunicorn](https://img.shields.io/badge/Gunicorn-WSGI-499848?style=for-the-badge&logo=gunicorn&logoColor=white)](https://gunicorn.org/)
[![Git](https://img.shields.io/badge/Git-Version_Control-F05032?style=for-the-badge&logo=git&logoColor=white)](https://git-scm.com/)

---

## System Architecture

```mermaid
flowchart LR
    U["Citizen / Admin / Public Browser"] -->|"Static Pages & Fetch API"| FE["Frontend Layer\n(HTML5, CSS3, Vanilla JS, Chart.js, Leaflet)"]
    FE -->|"HTTP + JWT Cookie / Bearer\nPort 5000"| BE["Backend API Layer\n(Node.js + Express.js)"]
    BE -->|"Mongoose ODM"| DB[("MongoDB\n(Atlas or Local)")]
    BE -->|"Axios HTTP (20s timeout)\nPort 5001"| AI["Python AI Service\n(Flask + Pillow + NumPy)"]
    AI -->|"InferenceClient\n(with demo-heuristic fallback)"| HF["Hugging Face CLIP\nopenai/clip-vit-large-patch14"]
```

### Component Communication
- **Frontend Layer (`frontend/`):** Static multi-page UI calling the Express backend via `frontend/js/api.js` (`credentials: 'include'` + session `Bearer` token in non-HTTPS local dev).
- **Backend / API Layer (`backend/`):** Express server handling authentication, RBAC, Multer image storage (`backend/uploads/`), duplicate scoring, hotspot clustering, priority evaluation, insights caching, and public transparency aggregation.
- **AI Service (`ai-service/`):** Standalone Flask server invoked server-to-server by `backend/services/aiService.js` for image classification (`/predict`) and text analysis (`/analyze-text`); tokens never reach the browser.
- **Database (`MongoDB`):** Persists users, complaints, support endorsements, notifications, and atomic complaint ID counters.

---

## Project Folder Structure

```text
CivicLens-ai/
├── ai-service/                 # Python Flask AI microservice (port 5001)
│   ├── models/                 # Local model directory placeholder
│   ├── utils/                  # Image/payload validation helpers
│   ├── .env.example            # AI service environment template
│   ├── app.py                  # Flask routes (/health, /predict, /analyze-text)
│   ├── classifier.py           # Hugging Face InferenceClient + demo-heuristic fallback
│   ├── preprocessing.py        # Pillow/NumPy image normalization
│   └── requirements.txt        # Python dependencies
├── backend/                    # Node.js + Express API server (port 5000)
│   ├── config/db.js            # MongoDB connection & URI normalization
│   ├── controllers/            # Route handlers (auth, complaints, admin, public, assistant, notifications)
│   ├── middleware/             # JWT auth, admin RBAC, Multer uploads, error handler
│   ├── models/                 # Mongoose schemas (User, Complaint, ComplaintSupport, Notification)
│   ├── routes/                 # Express routers mounted under /api/*
│   ├── scripts/verifyEnv.js    # Environment & URI validation script
│   ├── services/               # AI client, similarity, hotspot, priority, insights, assistant logic
│   ├── tests/                  # Automated unit, RBAC, and live E2E test suites
│   ├── uploads/.gitkeep        # Local upload directory (user files gitignored)
│   ├── utils/adminSeed.js      # Startup admin provisioning from env vars
│   ├── package.json            # Backend dependencies & scripts
│   └── server.js               # Express entry point & protected /uploads/:filename
├── frontend/                   # Static HTML/CSS/JS client (port 8080)
│   ├── assets/                 # Icons and image placeholders
│   ├── css/                    # Design system, auth, dashboard, and responsive stylesheets
│   ├── js/                     # Modular page controllers, API client, maps, charts, assistant
│   └── *.html                  # 9 pages (index, login, register, dashboard, report, complaints, transparency, admin, map)
├── .env.example                # Root backend environment template
├── .gitignore                  # Excludes .env, node_modules, venv, logs, uploads, backups
├── LICENSE                     # MIT License
└── README.md                   # Project documentation
```

---

## Installation and Setup

### 1. Prerequisites (Windows)
- **Node.js** (v18 or higher) and **npm**
- **Python** (3.10 or higher)
- **MongoDB Atlas** cluster URI or local **MongoDB Community Server** (`127.0.0.1:27017`)

### 2. Clone Repository
```powershell
git clone https://github.com/adiii-design/CivicLens-ai.git
```

### 3. Navigate to Project Directory
```powershell
cd CivicLens-ai
```

### 4. Install Backend Dependencies
```powershell
cd backend
npm install
cd ..
```

### 5. Frontend Dependencies
No build tool or `npm install` is required for `frontend/` — it uses vanilla HTML5, CSS3, and JavaScript with CDN-loaded Chart.js and Leaflet.js.

### 6. Configure MongoDB
Create a MongoDB Atlas database (or start local `mongod` on `127.0.0.1:27017`) and copy your connection string for Step 8.

### 7. Configure AI Service
```powershell
cd ai-service
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
```

### 8. Create Environment Files
Copy the safe templates (never commit `.env` or `ai-service/.env`):
```powershell
Copy-Item .env.example .env
Copy-Item ai-service\.env.example ai-service\.env
```
Verify the backend configuration from `backend/`:
```powershell
cd backend
npm run verify:env
cd ..
```

### 9. Start Backend (Terminal 1)
```powershell
cd backend
npm start
```
Runs at `http://127.0.0.1:5000`.

### 10. Start Frontend (Terminal 2)
```powershell
python -m http.server 8080 --directory frontend
```
Open `http://127.0.0.1:8080/index.html` in your browser.

### 11. Start AI Service (Terminal 3)
```powershell
cd ai-service
.\venv\Scripts\python.exe app.py
```
Runs at `http://127.0.0.1:5001`.

---

## Environment Configuration

<details>
<summary><strong>View Safe Environment Templates (.env.example & ai-service/.env.example)</strong></summary>

**Root `.env.example`:**
```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://127.0.0.1:8080
AI_SERVICE_URL=http://127.0.0.1:5001
HF_TOKEN=
HF_MODEL_ID=openai/clip-vit-large-patch14
AI_UNCERTAINTY_THRESHOLD=0.45
SIMILARITY_WINDOW_DAYS=14
INSIGHTS_CACHE_TTL_MS=60000
NODE_ENV=development

# Optional: Secure Admin Provisioning on Startup
ADMIN_NAME=Municipal Administrator
ADMIN_EMAIL=admin@civiclens.city
ADMIN_PASSWORD=change_this_secure_password
```

**`ai-service/.env.example`:**
```env
HF_TOKEN=your_token_here
HF_MODEL_ID=openai/clip-vit-large-patch14
AI_UNCERTAINTY_THRESHOLD=0.45
FLASK_DEBUG=false
```

</details>

| Variable | Purpose |
| :--- | :--- |
| `PORT` | Port for the Express backend (`5000`). |
| `MONGODB_URI` | MongoDB Atlas SRV URI or local `mongodb://127.0.0.1:27017/civiclens_ai`. |
| `JWT_SECRET` | Cryptographic secret used to sign and verify JWT tokens. |
| `JWT_EXPIRES_IN` | JWT validity duration (e.g., `7d`). |
| `CORS_ORIGIN` | Allowed frontend origin (e.g., `http://127.0.0.1:8080`). |
| `AI_SERVICE_URL` | Base URL of the Python Flask AI microservice (`http://127.0.0.1:5001`). |
| `HF_TOKEN` | Optional Hugging Face token for cloud image inference; falls back to `demo-heuristic` if unset. |
| `HF_MODEL_ID` | Hugging Face vision model identifier (`openai/clip-vit-large-patch14`). |
| `AI_UNCERTAINTY_THRESHOLD` | Confidence cutoff (`0.45`) below which manual category review is flagged. |
| `SIMILARITY_WINDOW_DAYS` | Lookback window in days (`14`) for duplicate complaint matching. |
| `INSIGHTS_CACHE_TTL_MS` | Cache TTL in milliseconds (`60000`) for admin insights computations. |
| `NODE_ENV` | Environment mode (`development` or `production`). |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional startup admin account seed values. |
| `FLASK_DEBUG` | Controls Flask debug server mode (`false` by default). |

---

## Application Workflow

1. **User Registration & Login:** Citizens register via `register.html` (`POST /api/auth/register`), which hashes passwords with `bcryptjs` and issues a JWT. Returning users sign in via `login.html` (`POST /api/auth/login`); citizens are routed to `dashboard.html` and admins to `admin.html`.
2. **Citizen Workflow:** Citizens view personal KPIs, manage their profile (`GET`/`PATCH /api/auth/me`), submit issues on `report.html` (with optional photo AI analysis and duplicate similarity check), support existing reports, receive notifications, and track any owned report by Tracking ID on `complaints.html`.
3. **Admin Workflow:** Administrators access `admin.html` and `map.html` to filter all complaints, assign departments/officers, advance statuses, override priority recommendations, confirm/reject duplicate flags, and inspect hotspot/forecast analytics.
4. **AI Workflow:** When a photo is uploaded or text is analyzed on `report.html`, Express forwards the request to Flask (`:5001`), which runs `InferenceClient` (or `demo-heuristic` fallback) and returns category, confidence, and uncertainty flags for user confirmation.
5. **Backend & Database Interaction:** Express validates payloads, enforces JWT/RBAC middleware, writes records to MongoDB via Mongoose, invalidates insights cache on mutations, and serves read-only sanitized aggregations to `transparency.html`.

---

## API Documentation

### Authentication & User Profile (`/api/auth`)

| Method | Endpoint | Purpose | Auth | Request Format | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Create citizen account | Public (rate-limited) | JSON: `{ name, email, phone, password, confirmPassword }` | `201` with `{ token, user }` + `HttpOnly` cookie |
| `POST` | `/api/auth/login` | Sign in citizen or admin | Public (rate-limited) | JSON: `{ email, password }` | `200` with `{ token, user }` + `HttpOnly` cookie |
| `POST` | `/api/auth/logout` | Clear auth cookie | Public | None | `200` `{ success: true }` |
| `GET` | `/api/auth/me` | Get profile & complaint count | JWT | None | `200` with sanitized `user` + `totalComplaints` |
| `PATCH` | `/api/auth/me` | Update own `name` / `phone` | JWT | JSON: `{ name?, phone? }` | `200` with updated `user` |

### Complaints, Tracking & Notifications (`/api/complaints`, `/api/notifications`, `/uploads`)

| Method | Endpoint | Purpose | Auth | Request Format | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/complaints/analyze` | Classify uploaded issue image | JWT | `multipart/form-data` (`image`) | `200` `{ prediction }` (category, confidence, mode) |
| `POST` | `/api/complaints/analyze-text` | Analyze title & description | JWT | JSON: `{ title, description }` | `200` `{ analysis }` |
| `POST` | `/api/complaints/check-similar` | Check duplicates & priority | JWT | JSON: `{ title, category, address, latitude?, longitude?, description? }` | `200` `{ similarComplaints, prioritySuggestion }` |
| `POST` | `/api/complaints` | Submit new civic complaint | JWT | `multipart/form-data` or JSON (`title, category, address, description, image?`) | `201` `{ complaint }` with `CIV-YYYY-NNNNN` |
| `GET` | `/api/complaints/my` | List citizen's own complaints | JWT | Query: `page, limit, search, category, status, priority` | `200` `{ complaints, stats, pagination }` |
| `GET` | `/api/complaints/:id` | Track complaint by ID or `_id` | JWT (Owner/Admin) | Path param `:id` | `200` `{ complaint }` with `statusHistory` |
| `POST` | `/api/complaints/:id/support` | Endorse an existing complaint | JWT | Path param `:id` | `200` `{ supportCount }` (or `409` if already supported) |
| `GET` | `/uploads/:filename` | Fetch complaint image | JWT (Owner/Admin) | Path param `:filename` | `200` image file stream |
| `GET` | `/api/notifications/my` | List citizen notifications | JWT | None | `200` `{ notifications, unreadCount }` |
| `PATCH` | `/api/notifications/:id/read` | Mark notification read | JWT | Path param `:id` | `200` `{ notification }` |
| `PATCH` | `/api/notifications/read-all` | Mark all notifications read | JWT | None | `200` `{ success: true }` |

### Public Transparency, Assistant & Admin (`/api/public`, `/api/assistant`, `/api/admin`)

<details>
<summary><strong>View Public Transparency, Assistant, Admin & AI Service Endpoints</strong></summary>

| Method | Endpoint | Purpose | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Backend & MongoDB health check | Public |
| `GET` | `/api/public/stats` | Landing page totals (`total`, `resolved`, `active`) | Public |
| `GET` | `/api/public/overview` | Public resolution rate & average resolution hours | Public |
| `GET` | `/api/public/areas` | Area-wise complaint counts & resolution percentages | Public |
| `GET` | `/api/public/categories` | Category-wise resolved vs. pending breakdown | Public |
| `GET` | `/api/public/trends` | Monthly reported vs. resolved trend series | Public |
| `GET` | `/api/public/map` | Generalized area markers & heatmap points | Public |
| `GET` | `/api/public/recent` | Paginated sanitized public complaint list | Public |
| `GET` | `/api/public/export.csv` | Privacy-sanitized CSV download | Public |
| `GET` | `/api/assistant/suggestions` | Role/language prompt suggestions | JWT |
| `POST` | `/api/assistant/chat` | Citizen Civic Assistant chat | JWT |
| `POST` | `/api/assistant/admin/chat` | Admin Civic Assistant chat | JWT (Admin) |
| `GET` | `/api/admin/complaints` | Filter & paginate all complaints | JWT (Admin) |
| `PATCH` | `/api/admin/complaints/:id/status` | Update status & append `statusHistory` | JWT (Admin) |
| `PATCH` | `/api/admin/complaints/:id/assign` | Assign department or officer | JWT (Admin) |
| `GET` | `/api/admin/complaints/:id/priority` | View priority scoring factors | JWT (Admin) |
| `PATCH` | `/api/admin/complaints/:id/priority` | Override priority with reason | JWT (Admin) |
| `GET` | `/api/admin/analytics/*` | `overview`, `categories`, `status`, `monthly`, `priority`, `locations` | JWT (Admin) |
| `GET` | `/api/admin/map/complaints` | Full coordinates for admin map & heatmap | JWT (Admin) |
| `GET` | `/api/admin/duplicates` | List flagged/reviewed duplicates | JWT (Admin) |
| `PATCH` | `/api/admin/duplicates/:id/confirm` | Confirm duplicate link to primary report | JWT (Admin) |
| `PATCH` | `/api/admin/duplicates/:id/reject` | Reject duplicate flag | JWT (Admin) |
| `GET` | `/api/admin/hotspots` | List geo-clustered hotspot zones | JWT (Admin) |
| `GET` | `/api/admin/hotspots/:hotspotId` | Inspect complaints inside a hotspot | JWT (Admin) |
| `GET` | `/api/admin/insights/*` | `overview`, `forecasts`, `recommendations` | JWT (Admin) |
| `GET` | `http://127.0.0.1:5001/health` | Flask AI service & cloud status | Internal |
| `POST` | `http://127.0.0.1:5001/predict` | Image classification (`image` file) | Internal |
| `POST` | `http://127.0.0.1:5001/analyze-text` | Text keyword & severity analysis | Internal |

</details>

---

## Database Structure

CivicLens AI uses 5 MongoDB collections managed by Mongoose:

| Collection | Model File | Key Fields | Relationships |
| :--- | :--- | :--- | :--- |
| **`users`** | `backend/models/User.js` | `name`, `email` (unique), `phone`, `password` (hashed, `select: false`), `role` (`citizen` \| `admin`), `createdAt` | Referenced by `complaints.userId`, `complaintsupports.userId`, `notifications.userId` |
| **`complaints`** | `backend/models/Complaint.js` | `complaintId` (`CIV-YYYY-NNNNN`, unique), `userId`, `title`, `description`, `category`, `imageUrl`, `location` (`latitude`, `longitude`, `address`), `priority`, `status`, `assignedTo`, `adminRemarks`, `statusHistory[]`, AI & duplicate fields | Belongs to `User`; referenced by `ComplaintSupport` and duplicate `duplicateOf` |
| **`complaintsupports`** | `backend/models/ComplaintSupport.js` | `complaint`, `complaintId`, `userId`, `createdAt` | Compound unique index `{ complaint: 1, userId: 1 }` prevents duplicate votes |
| **`notifications`** | `backend/models/Notification.js` | `userId`, `complaintId`, `title`, `message`, `status`, `isRead`, `createdAt` | Indexed by `{ userId: 1, createdAt: -1 }` |
| **`counters`** | `backend/models/Complaint.js` | `_id`, `seq` | Atomic sequence generator for `CIV-YYYY-NNNNN` IDs |

---

## Security

- **Password Hashing:** `bcryptjs` with 12 salt rounds in `User.pre('save')`; `password` has `select: false` so hashes are never returned in queries.
- **JWT Authentication:** Signed with `JWT_SECRET` and configurable `JWT_EXPIRES_IN`, transmitted via `HttpOnly` cookie and validated on protected routes by `authMiddleware.js`.
- **Role-Based Authorization:** `adminMiddleware.js` restricts `/api/admin/*` and `/api/assistant/admin/chat` to `admin` users; `getComplaintById` and `/uploads/:filename` enforce owner-or-admin access.
- **Environment Protection:** `.env`, `.env.*`, and `ai-service/.env` are excluded via `.gitignore`; `.env.example` templates hold placeholders only.
- **Input & Query Validation:** Mongoose schema constraints, controller validation, `escapeRegex` for search filters, and 5 MB image type/size limits in Multer.
- **API & Production Hardening:** `helmet` headers, origin-checked `cors`, `express-rate-limit` on `/api`, `/api/auth/register`, `/api/auth/login`, and `/api/assistant/*`, plus `FLASK_DEBUG=false` by default in `ai-service/app.py`.

---

## Testing

The `backend/tests/` directory contains unit, RBAC, and live end-to-end test suites:

| Suite | Command | What It Verifies |
| :--- | :--- | :--- |
| **Environment Check** | `cd backend && npm run verify:env` | Required `.env` keys and MongoDB URI format |
| **Live E2E Suite** | `node backend/tests/e2eLiveTests.js` | Live `:5000`, `:5001`, `:8080`, MongoDB, auth, complaint submission, `/uploads` RBAC, assistant, public APIs, admin workflow |
| **Audit Fix Tests** | `node backend/tests/auditFixTests.js` | Local/Atlas MongoDB URI validator, insights cache invalidation, `/uploads` auth |
| **Phase 2–7 Suites** | `node backend/tests/phase2DuplicateTests.js` (and `phase3HotspotTests.js`, `phase4PriorityTests.js`, `phase5PublicTests.js`, `phase6InsightsTests.js`, `phase7AssistantTests.js`) | Similarity scoring, hotspot clustering, 4-level priority logic, public privacy sanitizer, trend forecasting, multilingual assistant & prompt-injection guard |

*Note: Run `e2eLiveTests.js` while the backend (`:5000`), AI service (`:5001`), and frontend (`:8080`) servers are running.*

---

## Future Improvements

- **Dedicated Vision Model Hosting:** Configure paid Hugging Face Inference Provider access or host a fine-tuned local/cloud vision model for live inference without heuristic fallback.
- **Expanded Language Support:** Add regional language packs to both the UI and Civic Assistant beyond English, Hindi, and Marathi.
- **Mobile & Offline Support:** Progressive Web App (PWA) caching and offline draft queuing for field reporting.
- **External Alerting:** Email/SMS notifications alongside in-app citizen notifications.
- **Cloud Deployment:** Containerized deployment (Docker) with HTTPS termination and managed CI/CD pipelines.

---

## Contribution Guidelines

1. Fork the repository at [CivicLens-ai](https://github.com/adiii-design/CivicLens-ai).
2. Create a feature branch:
   ```powershell
   git checkout -b feature/your-feature-name
   ```
3. Make your changes and run the relevant test suites in `backend/tests/`.
4. Commit with a clear message:
   ```powershell
   git commit -m "Describe your change"
   ```
5. Push your branch and open a Pull Request.

---

## Author and Contact

- **GitHub:** [@adiii-design](https://github.com/adiii-design)
- **Repository:** [https://github.com/adiii-design/CivicLens-ai](https://github.com/adiii-design/CivicLens-ai)

---

<div align="center">

Built with transparency and civic accountability in mind — **CivicLens AI**

[Report an Issue](https://github.com/adiii-design/CivicLens-ai/issues) • [View Repository](https://github.com/adiii-design/CivicLens-ai)

</div>
