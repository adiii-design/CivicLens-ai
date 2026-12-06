<div align="center">

# CivicLens AI

### *Transforming Civic Complaints into Transparent, Actionable Solutions.*

An AI-powered civic complaint management, geospatial analytics, and public transparency platform connecting citizens with civic authorities.

[![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-6366F1?style=for-the-badge&logo=javascript&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Node.js](https://img.shields.io/badge/Node.js-Express.js-3B82F6?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.19-1E293B?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Python](https://img.shields.io/badge/Python-Flask_AI-4F46E5?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas_%2F_Mongoose-0F172A?style=for-the-badge&logo=mongodb&logoColor=47A248)](https://www.mongodb.com/atlas)
[![HTML5](https://img.shields.io/badge/HTML5-Frontend-3157D5?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-Responsive_UI-6366F1?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![GitHub](https://img.shields.io/badge/GitHub-CivicLens--AI-0F172A?style=for-the-badge&logo=github&logoColor=white)](https://github.com/adiii-design/CivicLens-AI)

</div>

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Key Features](#2-key-features)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [Project Folder Structure](#5-project-folder-structure)
6. [Installation and Execution Guide](#6-installation-and-execution-guide)
7. [Application Preview](#7-application-preview)
8. [API Documentation](#8-api-documentation)
9. [Database Design](#9-database-design)
10. [Security](#10-security)
11. [Future Enhancements](#11-future-enhancements)
12. [Project Roadmap](#12-project-roadmap)
13. [Contribution and License](#13-contribution-and-license)

---

## 1. Project Overview

### The Problem
Traditional civic complaint channels rely on fragmented phone calls, paper forms, or opaque web forms where citizens rarely receive a tracking reference or visibility into resolution progress. Meanwhile, civic administrators struggle with duplicate reports, manual categorization, and limited geospatial visibility into recurring neighborhood problems.

### Why Tracking and Transparency Matter
Clear complaint tracking builds accountability: citizens can verify when a report is received, reviewed, assigned, or resolved, while open area-level statistics help communities see how civic issues are prioritized and addressed over time.

### How CivicLens AI Addresses This
**CivicLens AI** is a full-stack prototype platform designed to streamline civic issue reporting, administrative triage, and public accountability:
- **Citizens** can register, submit geo-tagged and photo-backed complaints, track complaints by Tracking ID, manage their profile, receive status notifications, and query a multilingual Civic Assistant.
- **Administrators** can inspect live KPIs, review duplicate suggestions, visualize complaint hotspots on an interactive map, update statuses/assignments/priorities with audit history, and review trend forecasts.
- **The Public** can view aggregated, privacy-safe resolution metrics on a login-free Public Transparency Dashboard.

> **Note:** CivicLens AI is an academic and hackathon software project. It is not affiliated with, deployed by, or integrated into any official government system.

---

## 2. Key Features

### Implemented Functionality

| Feature | Description | Status |
| :--- | :--- | :--- |
| **1. Citizen Registration & Login** | Account creation and sign-in with client- and server-side validation, password strength meter, and duplicate email protection. | Implemented |
| **2. Secure JWT Authentication** | Stateless JWT authentication delivered via `HttpOnly` cookies (with `Bearer` header support in local development) and role-based access control (`citizen` / `admin`). | Implemented |
| **3. Civic Complaint Submission** | Guided reporting form with optional image upload (Multer), location coordinates/address, AI category suggestion, and pre-submission duplicate similarity check. | Implemented |
| **4. Complaint Tracking** | Dedicated **Track Report by Tracking ID** lookup (`CIV-YYYY-NNNNN`) backed by MongoDB, plus a 5-stage status timeline (`Submitted` → `Under Review` → `Assigned` → `In Progress` → `Resolved`). | Implemented |
| **5. Complaint Management Dashboard** | Admin console for filtering complaints, assigning departments/officers, updating statuses, overriding priority with audit notes, and confirming/rejecting duplicate flags. | Implemented |
| **6. Public Transparency Dashboard** | Login-free dashboard displaying real MongoDB totals, resolution rates, average resolution time, category/monthly charts, area-wise performance, and a privacy-generalized map. | Implemented |
| **7. Complaint Status Monitoring** | Automatic citizen notifications generated on status/assignment changes, with unread counters and mark-as-read controls. | Implemented |
| **8. User Profile Management** | Authenticated profile modal across citizen pages displaying account details, creation date, total submitted complaints, and editable name/phone persisted in MongoDB. | Implemented |
| **9. AI-Powered Civic Assistance** | Python Flask microservice for image classification (`openai/clip-vit-large-patch14` via Hugging Face `InferenceClient` with automatic `demo-heuristic` fallback) and text analysis, plus a role-aware Civic Assistant drawer in English, Hindi, and Marathi. | Implemented (with Cloud AI fallback) |
| **10. Interactive Civic Visualization** | Chart.js analytics/trend charts and Leaflet.js + `leaflet.heat` geospatial hotspot and public area maps. | Implemented |

> **Cloud AI Note:** Real image inference via Hugging Face Serverless Inference Providers requires a valid `HF_TOKEN` with provider access. When `HF_TOKEN` is absent or unavailable, the Flask service explicitly reports `mode: "demo-heuristic"` (`inferenceVerified: false`) so heuristic fallback results are never misrepresented as cloud model predictions.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript, Chart.js 4, Leaflet.js 1.9.4, `leaflet.heat` |
| **Backend** | Node.js, Express.js 4, Mongoose 8, `jsonwebtoken`, `bcryptjs`, Multer, Helmet, CORS, `express-rate-limit`, `cookie-parser`, Axios |
| **Database** | MongoDB Atlas (or local MongoDB instance via Mongoose) |
| **AI Service** | Python, Flask, `huggingface_hub`, Pillow, NumPy, `python-dotenv`, Gunicorn |
| **Authentication** | JSON Web Tokens (JWT) + `bcryptjs` password hashing |

---

## 4. System Architecture

```mermaid
flowchart TD
    U["Citizen / Administrator"] --> FE["Frontend (HTML5, CSS3, JavaScript)"]
    FE -->|"HTTP + JWT Cookie / Bearer"| BE["Node.js + Express Backend (Port 5000)"]
    BE --> AUTH["Authentication & User Profile"]
    BE --> COMP["Complaint Management & Tracking"]
    BE --> PUB["Public Transparency APIs"]
    BE --> ADM["Admin Analytics, Hotspots & Insights"]
    AUTH --> DB[("MongoDB Atlas")]
    COMP --> DB
    PUB --> DB
    ADM --> DB
    BE -->|"HTTP /predict & /analyze-text"| AI["Python Flask AI Service (Port 5001)"]
    AI --> HF["Hugging Face InferenceClient / Heuristic Fallback"]
```

### Layer Responsibilities
- **Frontend (`frontend/`)**: Static multi-page web application serving citizen, public transparency, and administrator interfaces; renders Chart.js charts, Leaflet maps, profile/tracking modals, and the Civic Assistant drawer.
- **Node.js + Express Backend (`backend/`)**: Handles JWT authentication, role-based authorization, file uploads, duplicate similarity scoring, hotspot clustering, priority recommendation, predictive insights caching, and all REST API endpoints.
- **MongoDB Atlas (`backend/models/`)**: Stores users, complaints (with embedded `statusHistory`), duplicate support records, and citizen notifications.
- **Python Flask AI Service (`ai-service/`)**: Performs image preprocessing and classification (`/predict`) as well as keyword/severity text analysis (`/analyze-text`), returning structured confidence and prediction-mode metadata to the Node.js backend.

---

## 5. Project Folder Structure

```text
CivicLens-AI/
├── ai-service/
│   ├── models/
│   │   └── .gitkeep
│   ├── utils/
│   │   ├── __init__.py
│   │   └── validation.py
│   ├── app.py
│   ├── classifier.py
│   ├── preprocessing.py
│   └── requirements.txt
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── adminController.js
│   │   ├── assistantController.js
│   │   ├── authController.js
│   │   ├── complaintController.js
│   │   ├── notificationController.js
│   │   └── publicController.js
│   ├── middleware/
│   │   ├── adminMiddleware.js
│   │   ├── authMiddleware.js
│   │   ├── errorMiddleware.js
│   │   └── uploadMiddleware.js
│   ├── models/
│   │   ├── Complaint.js
│   │   ├── ComplaintSupport.js
│   │   ├── Notification.js
│   │   └── User.js
│   ├── routes/
│   │   ├── adminRoutes.js
│   │   ├── assistantRoutes.js
│   │   ├── authRoutes.js
│   │   ├── complaintRoutes.js
│   │   ├── notificationRoutes.js
│   │   └── publicRoutes.js
│   ├── scripts/
│   │   └── verifyEnv.js
│   ├── services/
│   │   ├── aiService.js
│   │   ├── assistantService.js
│   │   ├── hotspotService.js
│   │   ├── insightsService.js
│   │   ├── priorityService.js
│   │   └── similarityService.js
│   ├── tests/
│   │   ├── auditFixTests.js
│   │   ├── e2eLiveTests.js
│   │   ├── phase2DuplicateTests.js
│   │   ├── phase3HotspotTests.js
│   │   ├── phase4PriorityTests.js
│   │   ├── phase5PublicTests.js
│   │   ├── phase6InsightsTests.js
│   │   └── phase7AssistantTests.js
│   ├── utils/
│   │   └── adminSeed.js
│   ├── package.json
│   └── server.js
│
├── frontend/
│   ├── assets/
│   │   ├── icons/
│   │   └── images/
│   ├── css/
│   │   ├── auth.css
│   │   ├── dashboard.css
│   │   ├── responsive.css
│   │   └── style.css
│   ├── js/
│   │   ├── analytics.js
│   │   ├── api.js
│   │   ├── assistant.js
│   │   ├── auth.js
│   │   ├── dashboard.js
│   │   ├── main.js
│   │   ├── map.js
│   │   ├── report.js
│   │   └── transparency.js
│   ├── admin.html
│   ├── complaints.html
│   ├── dashboard.html
│   ├── index.html
│   ├── login.html
│   ├── map.html
│   ├── register.html
│   ├── report.html
│   └── transparency.html
│
├── .env.example
├── .gitignore
└── README.md
```

---

## 6. Installation and Execution Guide

### Prerequisites (Windows)
- **Node.js** (v18+ recommended) and **npm**
- **Python** (3.10+ recommended)
- **MongoDB Atlas** account (or a local MongoDB Community Server running on `127.0.0.1:27017`)

### Step 1: Clone the Repository
```powershell
git clone https://github.com/adiii-design/CivicLens-AI.git
```

### Step 2: Enter the Project Directory
```powershell
cd CivicLens-AI
```

### Step 3: Configure Environment Variables
Create a root `.env` file from `.env.example`:
```powershell
Copy-Item .env.example .env
```

Open `.env` and fill in your values (never commit `.env` to Git):

| Variable | Purpose |
| :--- | :--- |
| `PORT` | Express backend port (default `5000`) |
| `MONGODB_URI` | MongoDB Atlas or local MongoDB connection string |
| `JWT_SECRET` | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | Token expiration duration (e.g., `7d`) |
| `CORS_ORIGIN` | Allowed frontend origin (e.g., `http://127.0.0.1:8080`) |
| `AI_SERVICE_URL` | Python Flask AI service URL (default `http://127.0.0.1:5001`) |
| `HF_TOKEN` | Optional Hugging Face token for cloud CLIP inference |
| `HF_MODEL_ID` | Hugging Face model ID (default `openai/clip-vit-large-patch14`) |
| `AI_UNCERTAINTY_THRESHOLD` | Confidence threshold below which manual review is flagged (default `0.45`) |
| `SIMILARITY_WINDOW_DAYS` | Day window for duplicate complaint matching (default `14`) |
| `INSIGHTS_CACHE_TTL_MS` | Cache duration for admin insights in milliseconds (default `60000`) |
| `NODE_ENV` | Runtime mode (`development` or `production`) |
| `ADMIN_NAME` | Optional default admin display name seeded on startup |
| `ADMIN_EMAIL` | Optional default admin email seeded on startup |
| `ADMIN_PASSWORD` | Optional default admin password seeded on startup |

### Step 4: Install Backend Dependencies
```powershell
cd backend
npm install
```

### Step 5: Verify Environment Configuration
```powershell
npm run verify:env
```

### Step 6: Start the Backend Server
```powershell
npm start
```
The Express server starts on `http://127.0.0.1:5000`.

### Step 7: Launch the Frontend (New Terminal)
The frontend uses static HTML, CSS, and JavaScript (there is no `npm run dev` build step). Serve `frontend/` from the project root using Python's built-in HTTP server:
```powershell
cd CivicLens-AI
python -m http.server 8080 --directory frontend
```
Open **`http://127.0.0.1:8080/index.html`** in your browser.

### Step 8: Configure and Start the Python AI Service (New Terminal)
```powershell
cd CivicLens-AI\ai-service
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```
The Flask AI service starts on `http://127.0.0.1:5001`.

---

## 7. Application Preview

> **Placeholder Notice:** Screenshot assets have not been captured yet. To add real previews, save `.png` screenshots inside `frontend/assets/images/` and replace the placeholder blocks below with `![Label](frontend/assets/images/filename.png)`.

| View | Preview Placeholder | Description |
| :--- | :--- | :--- |
| **Home Page** | `Pending: frontend/assets/images/home-page.png` | Landing page with live public complaint counts and navigation to Citizen/Public portals. |
| **Login & Registration** | `Pending: frontend/assets/images/auth-pages.png` | Citizen sign-in and registration forms with validation and password strength meter. |
| **Citizen Dashboard** | `Pending: frontend/assets/images/citizen-dashboard.png` | Personal KPIs, recent complaints table, status notifications, and profile modal. |
| **Complaint Submission** | `Pending: frontend/assets/images/report-issue.png` | Photo upload, AI category suggestion, location picker, and pre-submit duplicate check. |
| **Track Complaint** | `Pending: frontend/assets/images/track-complaint.png` | Tracking ID lookup panel (`complaints.html`) showing live status and timeline from MongoDB. |
| **Public Transparency Dashboard** | `Pending: frontend/assets/images/transparency-dashboard.png` | Login-free resolution stats, category/monthly charts, area performance, and generalized map. |
| **Admin Dashboard** | `Pending: frontend/assets/images/admin-dashboard.png` | Admin KPIs, interactive hotspot heatmap, duplicate review, priority override, and trend forecasts. |

---

## 8. API Documentation

### Health & System
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Backend service and MongoDB connection status | No |
| `GET` | `/uploads/:filename` | Serve complaint image attachment to owner or admin | Yes (JWT) |

### Authentication APIs (`/api/auth`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register a new citizen account and issue JWT | No (Rate-limited) |
| `POST` | `/api/auth/login` | Authenticate citizen/admin and issue JWT | No (Rate-limited) |
| `POST` | `/api/auth/logout` | Clear authentication cookie | No |

### User Profile APIs (`/api/auth`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/me` | Fetch authenticated user's profile and total complaints count | Yes (JWT) |
| `PATCH` | `/api/auth/me` | Update authenticated user's `name` and `phone` | Yes (JWT) |

### Complaint & Tracking APIs (`/api/complaints`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/complaints/analyze` | Analyze uploaded complaint image via Flask AI service | Yes (JWT) |
| `POST` | `/api/complaints/analyze-text` | Analyze complaint title and description via Flask AI service | Yes (JWT) |
| `POST` | `/api/complaints/check-similar` | Check for nearby/similar complaints and priority suggestion | Yes (JWT) |
| `POST` | `/api/complaints` | Submit a new civic complaint (with optional image) | Yes (JWT) |
| `GET` | `/api/complaints/my` | List authenticated citizen's complaints with filters & pagination | Yes (JWT) |
| `GET` | `/api/complaints/:id` | Track complaint by Tracking ID (`CIV-...`) or MongoDB `_id` | Yes (JWT, Owner/Admin) |
| `POST` | `/api/complaints/:id/support` | Support an existing complaint once (`ComplaintSupport`) | Yes (JWT) |

### Citizen Notification & Assistant APIs
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/notifications/my` | Get citizen notifications and unread count | Yes (JWT) |
| `PATCH` | `/api/notifications/:id/read` | Mark a single notification as read | Yes (JWT) |
| `PATCH` | `/api/notifications/read-all` | Mark all notifications as read | Yes (JWT) |
| `GET` | `/api/assistant/suggestions` | Fetch role- and language-aware prompt suggestions | Yes (JWT) |
| `POST` | `/api/assistant/chat` | Citizen AI Assistant conversation endpoint | Yes (JWT) |
| `POST` | `/api/assistant/admin/chat` | Admin AI Assistant conversation endpoint | Yes (Admin) |

### Public Transparency APIs (`/api/public`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/public/stats` | Landing page complaint totals (`total`, `resolved`, `active`) | No |
| `GET` | `/api/public/overview` | Aggregated public overview metrics and resolution rate | No |
| `GET` | `/api/public/areas` | Area-wise complaint breakdown and resolution percentages | No |
| `GET` | `/api/public/categories` | Category-wise resolved vs. pending counts | No |
| `GET` | `/api/public/trends` | Monthly reported vs. resolved trend series | No |
| `GET` | `/api/public/map` | Generalized area markers and heatmap points (privacy-safe) | No |
| `GET` | `/api/public/recent` | Paginated public complaint summaries | No |
| `GET` | `/api/public/export.csv` | Privacy-sanitized CSV export endpoint | No |

### Admin APIs (`/api/admin`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/complaints` | List/filter all complaints for administrative review | Yes (Admin) |
| `PATCH` | `/api/admin/complaints/:id/status` | Update complaint status and append audit history | Yes (Admin) |
| `PATCH` | `/api/admin/complaints/:id/assign` | Assign complaint to a department or officer | Yes (Admin) |
| `GET` | `/api/admin/complaints/:id/priority` | View priority score factors and recommendation details | Yes (Admin) |
| `PATCH` | `/api/admin/complaints/:id/priority` | Override complaint priority with explanation | Yes (Admin) |
| `GET` | `/api/admin/analytics/overview` | Admin KPI summary | Yes (Admin) |
| `GET` | `/api/admin/analytics/categories` | Category distribution analytics | Yes (Admin) |
| `GET` | `/api/admin/analytics/status` | Status breakdown analytics | Yes (Admin) |
| `GET` | `/api/admin/analytics/monthly` | Monthly complaint volume analytics | Yes (Admin) |
| `GET` | `/api/admin/analytics/priority` | Priority distribution analytics | Yes (Admin) |
| `GET` | `/api/admin/analytics/locations` | Top affected areas/locations | Yes (Admin) |
| `GET` | `/api/admin/map/complaints` | Complaint coordinates for admin map & heatmap | Yes (Admin) |
| `GET` | `/api/admin/duplicates` | List flagged duplicate complaints | Yes (Admin) |
| `PATCH` | `/api/admin/duplicates/:id/confirm` | Confirm duplicate link to primary complaint | Yes (Admin) |
| `PATCH` | `/api/admin/duplicates/:id/reject` | Reject duplicate flag | Yes (Admin) |
| `GET` | `/api/admin/hotspots` | Detect geospatial complaint hotspot zones | Yes (Admin) |
| `GET` | `/api/admin/hotspots/:hotspotId` | Inspect complaints within a specific hotspot | Yes (Admin) |
| `GET` | `/api/admin/insights/overview` | Historical civic insights overview | Yes (Admin) |
| `GET` | `/api/admin/insights/forecasts` | Statistical trend forecasts | Yes (Admin) |
| `GET` | `/api/admin/insights/recommendations` | Grounded operational recommendations | Yes (Admin) |

### Python Flask AI Service APIs (`ai-service/app.py`, Port `5001`)
| Method | Route | Purpose | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | AI service status, model ID, and cloud inference readiness | Internal |
| `POST` | `/predict` | Classify uploaded civic issue image into 7 categories | Internal |
| `POST` | `/analyze-text` | Analyze complaint title & description for category/severity | Internal |

---

## 9. Database Design

CivicLens AI uses MongoDB with Mongoose schemas defined in `backend/models/`:

1. **`users` (`User.js`)**
   - Stores citizen and administrator accounts: `name`, `email` (unique, lowercase), `phone`, `password` (bcrypt-hashed, `select: false`), `role` (`citizen` | `admin`), `createdAt`.
2. **`complaints` (`Complaint.js`)**
   - Stores civic reports: `complaintId` (`CIV-YYYY-NNNNN`, unique), `userId` (ref `User`), `title`, `description`, `category`, `imageUrl`, `location` (`latitude`, `longitude`, `address`), `priority`, `recommendedPriority`, `status`, `assignedTo`, `adminRemarks`, `statusHistory[]`, AI metadata (`aiCategory`, `aiConfidence`, `aiPredictionStatus`, `aiSummary`), duplicate metadata (`isDuplicate`, `duplicateOf`, `duplicateReviewStatus`, `supportCount`), and timestamps.
3. **`complaintsupports` (`ComplaintSupport.js`)**
   - Tracks citizen support endorsements (`complaint` ref `Complaint`, `complaintId`, `userId` ref `User`) with a compound unique index on `{ complaint: 1, userId: 1 }` to prevent duplicate votes.
4. **`notifications` (`Notification.js`)**
   - Stores citizen status alerts (`userId` ref `User`, `complaintId`, `title`, `message`, `status`, `isRead`, `createdAt`).
5. **`counters` (`Complaint.js`)**
   - Atomic sequence counter used by `Complaint.generateUniqueComplaintId()` to generate sequential `CIV-YYYY-NNNNN` tracking IDs.

---

## 10. Security

The following security controls are implemented and verified in the codebase:
- **JWT Authentication:** Tokens signed with `JWT_SECRET` and verified by `protect` middleware via `HttpOnly` cookie or `Authorization: Bearer` header.
- **Password Hashing:** `bcryptjs` with 12 salt rounds in `User.pre('save')`; password fields are excluded from queries by default (`select: false`).
- **Role-Based Access Control (RBAC):** `requireAdmin` middleware restricts `/api/admin/*` and `/api/assistant/admin/chat` to `admin` accounts; complaint tracking and `/uploads/:filename` enforce owner-or-admin authorization.
- **Environment Variable Protection:** `.env` and `ai-service/.env` are listed in `.gitignore`, and `.env.example` contains placeholders only.
- **HTTP Hardening & Rate Limiting:** `helmet` security headers, origin-checked `cors` configuration, `express-rate-limit` on `/api`, `/api/auth/register`, `/api/auth/login`, and `/api/assistant/*`.
- **Input Validation & Privacy Sanitization:** Mongoose schema validation, controller field checks, regex escaping on search queries, and public endpoint stripping of citizen PII and internal `adminRemarks`.

---

## 11. Future Enhancements

The following improvements are planned for future iterations:
- **Production Cloud AI Vision:** Upgrading Hugging Face Inference Provider billing/tier or hosting a dedicated fine-tuned vision model for 100% live image classification without heuristic fallback.
- **Expanded Multilingual Support:** Extending the Civic Assistant and UI translations beyond English, Hindi, and Marathi.
- **Mobile-First / PWA Experience:** Offline-capable complaint drafting and push notifications on mobile devices.
- **Advanced Geospatial & Seasonal Analytics:** Multi-year seasonal trend modeling and automated SLA escalation rules.
- **Automated Email / SMS Alerts:** Integrating transactional email or SMS notifications alongside in-app alerts.

---

## 12. Project Roadmap

- [x] Project foundation & repository structure
- [x] Responsive multi-page frontend (HTML5, CSS3, Vanilla JS)
- [x] Node.js & Express REST backend
- [x] MongoDB / Mongoose schemas & connectivity
- [x] JWT authentication, RBAC & user profile management
- [x] Complaint submission, tracking by ID, notifications & duplicate support
- [x] Public Transparency Dashboard (charts, area metrics & generalized map)
- [x] Python Flask AI service (`openai/clip-vit-large-patch14` + `demo-heuristic` fallback) & Civic Assistant
- [x] Automated unit, RBAC, and live E2E test suites (`backend/tests/`)
- [ ] Cloud deployment (Backend, Frontend, AI Service) & production HTTPS configuration

---

## 13. Contribution and License

### Contribution Workflow
1. Fork the repository on GitHub.
2. Create a feature branch (`git checkout -b feature/your-feature-name`).
3. Commit your changes with clear messages (`git commit -m "Add feature description"`).
4. Push to your branch (`git push origin feature/your-feature-name`).
5. Open a Pull Request describing the changes and test results.

### License
No root `LICENSE` file is currently present in the repository (a final repository-wide license is yet to be selected; `backend/package.json` lists `MIT`).
