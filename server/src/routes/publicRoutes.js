const express = require('express');
const { Workspace } = require('../models');
const { getTheme } = require('../config/theme');
const { getCatalogue } = require('../config/fonts');

const router = express.Router();

// GET /api/v1/public/fonts  (no login needed)
router.get('/fonts', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ success: true, data: getCatalogue() });
});

// GET /api/v1/public/workspaces/zomato  → name + look, so the login page can wear the company's colors
router.get('/workspaces/:slug', async (req, res) => {
  const workspace = await Workspace.findOne({ where: { slug: req.params.slug, status: 'active' } });
  if (!workspace) return res.status(404).json({ success: false, message: 'Company not found' });

  res.json({
    success: true,
    workspace: { name: workspace.name, slug: workspace.slug, theme: getTheme(workspace.theme) },
  });
});

module.exports = router;