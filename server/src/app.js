const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { sequelize } = require('./models');
const { ensureColumns } = require('./config/migrate');


const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '3mb' })); // read JSON body (pictures of the invoice template are big)

// Test route
app.get('/api/v1/health', (req, res) => {
  res.json({ success: true, message: 'Billing server is running' });
});


// Routes
app.use('/api/v1/auth', require('./routes/authRoutes'));
app.use('/api/v1/platform', require('./routes/platformRoutes'));
app.use('/api/v1/public', require('./routes/publicRoutes'));
require('./config/fonts').startFontRefresh();
app.use('/api/v1/portal', require('./routes/portalRoutes'));
app.use('/api/v1/w/:slug', require('./routes/workspaceRoutes'));

// 404 for unknown APIs
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API not found' });
});

// Error handler (any crash in a route comes here)


app.use((err, req, res, next) => {
  // Broken JSON in the request body → user's mistake, not a server crash
    if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'The picture is too large. Use a smaller one.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON in request body' });
  }
  console.error(err);
  res.status(500).json({ success: false, message: 'Server error' });
});

// Start server only after the database connects
const PORT = process.env.PORT || 5000;

sequelize
  .authenticate()
  .then(() => {
    console.log('Database connected');
    return sequelize.sync(); // creates tables if they don't exist
  })
  .then(() => ensureColumns()) // adds new columns to old tables
  .then(() => {
    console.log(' Tables ready');
    app.listen(PORT, (err) => {
      if (err) return console.error(`Port ${PORT} is busy — the server is already running in another terminal.`);
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error(' Startup failed:', err.message);
  });