# DRIFT Billing & Cash Memo System

A modern, responsive POS billing and inventory management application built with a **Node.js / Express** backend, **Google Sheets** (via Apps Script Web App) as its persistent database, **JWT + HttpOnly cookie** authentication, and a modular **Vanilla JavaScript** frontend.

---

## Project Structure

```
drift-billing_advance/
├── frontend/
│   ├── index.html                  # Main billing workspace & login gatekeeper
│   ├── login.html                  # Standalone sign-in page
│   ├── css/
│   │   └── style.css               # Responsive stylesheet, dark mode, auth UI & print formats
│   ├── js/
│   │   ├── auth.js                 # Client authentication manager
│   │   ├── billing.js              # Calculations, validation, tax, discounts & voice parsing
│   │   ├── script.js               # Application coordinator, auth boot & event bindings
│   │   ├── state.js                # Reactive state manager & pub/sub event bus
│   │   ├── storage.js              # Local helper utilities
│   │   ├── store.js                # Backend REST API client & CSV/JSON export helpers
│   │   └── ui.js                   # UI rendering, dialogs, UPI QR, sound effects & guided tour
│   └── assets/                     # Static assets & icons
│
├── backend/
│   ├── config/
│   │   └── sheetsDB.js             # Google Sheets Apps Script bridge & cache layer
│   ├── controllers/
│   │   ├── authController.js       # Login, logout & current user endpoints
│   │   ├── billsController.js      # Bill CRUD & automatic stock adjustment
│   │   ├── countersController.js   # Sequential bill numbering
│   │   ├── productsController.js   # Product & inventory CRUD
│   │   ├── settingsController.js   # User preferences persistence
│   │   └── shopProfileController.js# Shop details & branding
│   ├── middleware/
│   │   ├── errorHandler.js         # Centralized API error handling
│   │   ├── requireAuth.js          # JWT HttpOnly cookie verification middleware
│   │   └── requireRole.js          # Role-based access control middleware
│   ├── models/
│   │   ├── Bill.js                 # Bills sheet model & JSON serialization
│   │   ├── Counter.js              # Counters sheet model
│   │   ├── Product.js              # Products sheet model
│   │   ├── Setting.js              # Settings sheet model
│   │   ├── ShopProfile.js          # ShopProfile sheet model
│   │   └── User.js                 # Users sheet model with bcrypt password hashing
│   ├── routes/
│   │   ├── authRoutes.js           # /api/auth router (with login rate limiting)
│   │   ├── bills.js                # /api/bills router (protected)
│   │   ├── counters.js             # /api/counters router (protected)
│   │   ├── products.js             # /api/products router (protected)
│   │   ├── settings.js             # /api/settings router (protected)
│   │   └── shopProfile.js          # /api/shop-profile router (protected)
│   ├── scripts/
│   │   ├── createAdmin.js          # Admin account seeding script
│   │   └── verifyAuth.js           # Automated auth & Google Sheets verification suite
│   ├── server.js                   # Express app, security headers & static frontend server
│   ├── package.json                # Backend dependencies & scripts
│   ├── .env                        # Secret environment variables (git-ignored)
│   ├── .env.example                # Environment variable template
│   └── .gitignore                  # Backend ignore rules
│
├── .gitignore                      # Root gitignore rules
├── package.json                    # Root convenience scripts
└── README.md                       # Project documentation
```

---

## Google Sheets Database Tabs

All application data is stored in a single Google Spreadsheet organized into **6 separate tabs**:

1. `Bills` — Saved invoices, customer details, line items, taxes/discounts, and payment history
2. `Products` — Product catalog, selling price, cost price, stock quantity, and low-stock threshold
3. `Counters` — Sequential invoice numbering (e.g., `DRF-00001`)
4. `Settings` — App preferences (dark mode, sound effects, voice language, print size, tour status)
5. `ShopProfile` — Shop name, bill prefix, GSTIN, address, contact info, UPI ID, logo & brand color
6. `Users` — Authorized user accounts (`username`, bcrypt `passwordHash`, `role`, `isActive`)

---

## Getting Started

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- A Google Sheet with the **Google Apps Script Web App** deployed

### 2. Environment Configuration
Configure `backend/.env` using `backend/.env.example` as a reference:

```env
PORT=5000
NODE_ENV=development

# Google Sheets Database Bridge (Apps Script Web App)
GOOGLE_SHEETS_WEBAPP_URL=https://script.google.com/macros/s/YOUR_WEBAPP_DEPLOYMENT_ID/exec
GOOGLE_SHEETS_SECRET=YOUR_APPS_SCRIPT_SECRET

# JWT Authentication Config
JWT_SECRET=YOUR_SECURE_RANDOM_HEX_SECRET
JWT_EXPIRES_IN=8h
COOKIE_NAME=drift_auth_token

# Initial Seed Admin Credentials (used by npm run seed:admin)
ADMIN_USERNAME=admin
ADMIN_PASSWORD=YOUR_STRONG_ADMIN_PASSWORD
```

> **Security Note:** Never commit `backend/.env` to source control. It is explicitly ignored in `.gitignore`.

### 3. Installation
Install dependencies from the project root:
```bash
npm install
```

### 4. Seed the Initial Admin Account
Create or update the admin account in the `Users` Google Sheet tab using the credentials from `backend/.env`:
```bash
npm run seed:admin
```

### 5. Running the Application
Start the server from the project root:
```bash
npm start
```
*(Or from the backend directory: `cd backend && npm start`)*

Open your browser at:
**`http://localhost:5000`**

---

## Verification

Run the automated verification suite to test authentication, protected routes, static serving, and Google Sheets integration:
```bash
node backend/scripts/verifyAuth.js
```

---

## Key Features
- **Secure Authentication**: Login/logout powered by `bcrypt` password hashing, `JWT` stored in `HttpOnly` cookies, `helmet` security headers, and login rate limiting.
- **Google Sheets Storage**: Live persistence across 6 structured Google Sheet tabs with automatic header initialization.
- **Automated Inventory Control**: Product stock automatically updates when bills are created, edited, or deleted.
- **Smart Billing & POS Tools**: Quick-add product chips, customer phone ledger lookup, Bengali/English voice item entry, split payments, and live UPI QR code generation.
- **Sales Dashboard & Exports**: Revenue analytics, due payment tracking, CSV (Excel) export, and JSON backup/restore.
- **A4, A5 & 80mm Thermal Printing**: Dedicated print layouts plus PNG/WhatsApp bill sharing.
