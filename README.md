# Billing Software (Multi-tenant, GST ready)

One platform where many companies keep their own customers, items, invoices, payments and reports.
Each company's data is separate (every row has a `workspace_id`).

## Live
- API: https://billing-software-wor2.onrender.com (free plan: the first request after a rest can take about 50 seconds)
- App: the production domain of the project on Vercel
- Health check: `GET /api/v1/health`

## Tech
| Part | Tools |
|---|---|
| Client | React 19, Vite, React Router, Axios |
| Server | Node.js, Express 5, Sequelize 6, JWT, bcrypt, Nodemailer |
| Database | MySQL compatible (TiDB Cloud) |
| Deploy | Render (API), Vercel (client), auto deploy on push to `main` |

## Who uses it
- **Super Admin**: creates companies (workspaces), sets their look, suspends or deletes them, adds and removes company admins. Logs in at `/login`.
- **Company Admin / Staff**: works inside one company at `/login/<company-url-name>`. What they can do depends on their role (permissions per area: view, create, edit, delete). Staff can be locked to one branch.
- **Customer (portal)**: sees only their own invoices at `/portal`.

## Features
- Login, signup, forgot password with email OTP, change password, account lock after 5 wrong passwords (15 minutes)
- Workspaces with theme (colors, font, logo), roles and permissions, users, branches
- Customers (with GSTIN and state), items (HSN/SAC, unit, GST rate), GST rates
- Quotations (convert to invoice), invoices (draft, issue, cancel with a reason, PDF, print), credit notes, payments (modes and units are set in Settings)
- Auto GST: same state gives CGST + SGST, different state gives IGST
- Dashboard: sales, received, outstanding, overdue, 12 month sales vs collections, top 5 customers and items
- Reports: branch-wise, GST summary, customers, outstanding with ageing, payments by mode, B2B / B2C, item-wise, customer statement, export to Excel (CSV)
- Activity log (Settings): who issued, cancelled or paid what, and when
- Per-line discounts on invoices (discount % is taken off before GST)
- One payment from a customer shared over several unpaid invoices (oldest first)
- Custom fields on customers and items (text, number, date, dropdown, checkbox, required)
- Email an invoice to the customer, invitation email for new users
- Pagination (10 per page) and an invoice date filter

## Run it on your computer
Needs Node.js 20+ and a MySQL compatible database.

```bash
# 1. Server
cd server
npm install
# create server/.env  (see below)
npm run seed:superadmin     # creates the Super Admin from the .env values
npm run dev                 # http://localhost:5000

# 2. Client (another terminal)
cd client
npm install
# create client/.env  with:  VITE_API_URL=http://localhost:5000/api/v1
npm run dev                 # http://localhost:5173
```

`server/.env` needs these names (use your own values, never commit this file):
`PORT, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL, JWT_SECRET, SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM`

Tables are created automatically when the server starts.

## How a request is checked
```
Request → auth (JWT) → loadWorkspace (company exists, active, user is a member)
        → checkPermission(area, action) → controller → database
```

## Folders
```
server/src
  models/        Sequelize tables and their links
  routes/        URL → controller (+ permission check)
  controllers/   business logic (invoices, payments, reports ...)
  middleware/    auth, loadWorkspace, checkPermission, isSuperAdmin
  utils/         GST maths, branch scope, audit log helper
client/src
  pages/         screens (platform, shop, portal)
  components/    shared pieces (layouts, modals, pagination)
  context/       AuthContext, ShopContext
  api/axios.js   adds the token, logs out on 401
postman/         API collection
```

## Not built yet
Custom fields on invoices and quotations (only customers and items have them), PDF export of reports as a file (use Print / Save as PDF), updated Postman collection.
