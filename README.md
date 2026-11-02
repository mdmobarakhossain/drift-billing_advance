# DRIFT Billing & Cash Memo System

A professional, responsive billing and inventory management POS application with a Node.js/Express backend, MongoDB Atlas integration, and modular vanilla JavaScript frontend.

---

## Project Structure

```
drift-billing/
├── frontend/
│   ├── index.html          # Main HTML document
│   ├── css/
│   │   └── style.css       # Clean, modern, responsive stylesheet & print formats
│   ├── js/
│   │   ├── script.js       # Application coordinator & event bindings
│   │   ├── ui.js           # UI rendering, toasts, dialogs, sound & tour
│   │   ├── billing.js      # Calculations, validation, stock movements, tax & voice
│   │   ├── state.js        # Reactive state manager & pub/sub event bus
│   │   └── store.js        # MongoDB Atlas REST API client & persistence
│   └── assets/             # Static assets & icons
│
├── backend/
│   ├── config/
│   │   └── database.js     # Mongoose connection to MongoDB Atlas
│   ├── controllers/
│   │   ├── billsController.js        # Bill CRUD & stock differential logic
│   │   ├── countersController.js     # Atomic sequential bill numbering
│   │   ├── productsController.js     # Inventory & product CRUD
│   │   ├── settingsController.js     # User preferences persistence
│   │   └── shopProfileController.js  # Store details & branding
│   ├── middleware/
│   │   └── errorHandler.js           # Centralized API error handling
│   ├── models/
│   │   ├── Bill.js                   # Bill schema with compound indexes
│   │   ├── Counter.js                # Atomic sequence counter schema
│   │   ├── Product.js                # Product schema with text index
│   │   ├── Setting.js                # Key-value settings schema
│   │   └── ShopProfile.js            # Shop branding and profile schema
│   ├── routes/
│   │   ├── bills.js                  # /api/bills router
│   │   ├── counters.js               # /api/counters router
│   │   ├── products.js               # /api/products router
│   │   ├── settings.js               # /api/settings router
│   │   └── shopProfile.js            # /api/shop-profile router
│   ├── server.js           # Express app & static asset server
│   ├── package.json        # Backend dependencies & npm scripts
│   ├── .env                # Secret environment variables (git-ignored)
│   ├── .env.example        # Environment variable template
│   └── .gitignore          # Backend-specific ignore rules
│
├── .gitignore              # Root gitignore rules
├── package.json            # Root convenience scripts
└── README.md               # Project documentation
```

---

## Getting Started

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- MongoDB Atlas cluster connection string

### 2. Environment Configuration
Ensure your `backend/.env` file is properly configured with your MongoDB Atlas credentials:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<DB_USERNAME>:<DB_PASSWORD>@clusterdrift.3xbpkwc.mongodb.net/
DATABASE_NAME=drift_billing
```

> **Security Note:** Never commit `backend/.env` to source control. It is explicitly ignored in `.gitignore`.

### 3. Installation
Install dependencies:
```bash
npm install
```
*(Or inside the backend directory: `cd backend && npm install`)*

### 4. Running the Application
From the root directory:
```bash
npm start
```
Or from the backend directory:
```bash
cd backend
npm start
```

The application will be live at:
**`http://localhost:5000`**

---

## Features
- **Modern Responsive UI**: Fully responsive across mobile (320px–480px), tablet (768px), and desktop (1024px+).
- **Smart Collapsible Navbar**: Smoothly hides when scrolling down and reveals when scrolling up or hovering at the top.
- **MongoDB Atlas Integration**: Permanent cloud storage for bills, products, settings, and shop details.
- **Atomic Sequential Bill Numbers**: Unique sequential numbering (e.g., `DRF-00001`, `DRF-00002`) guaranteed via atomic MongoDB operations.
- **Automated Inventory Control**: Product stock quantities automatically increment/decrement on bill creations, updates, and cancellations.
- **A4 & 80mm Thermal Printing**: Dedicated print stylesheet formatted for full-page invoices and thermal receipt printers.
