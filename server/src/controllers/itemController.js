const { Op } = require('sequelize');
const { Item, TaxRate } = require('../models');
const { clean } = require('../utils/validate');

const TYPES = ['goods', 'service'];

// Read + check the form. Returns { data } or { error }
async function readItem(body, workspaceId) {
  const name = clean(body.name);
  const type = clean(body.type) || 'goods';
  const hsnCode = clean(body.hsnCode);
  const unit = clean(body.unit) || 'pcs';
  const salePrice = Number(body.salePrice);
  const taxRateId = body.taxRateId ? Number(body.taxRateId) : null;
  const description = clean(body.description);

  if (!name) return { error: 'Item name is required' };
  if (!TYPES.includes(type)) return { error: 'Type must be goods or service' };
  if (hsnCode && !/^[0-9]{4,8}$/.test(hsnCode)) return { error: 'HSN/SAC code must be 4 to 8 digits' };
  if (unit.length > 20) return { error: 'Unit is too long (max 20)' };
  if (body.salePrice === '' || body.salePrice === undefined || Number.isNaN(salePrice) || salePrice < 0) {
    return { error: 'Price must be a number, 0 or more' };
  }

  // The GST rate must belong to THIS shop
  if (taxRateId) {
    const tax = await TaxRate.findOne({ where: { id: taxRateId, workspaceId } });
    if (!tax) return { error: 'Selected GST rate not found' };
  }

  return {
    data: {
      name,
      type,
      hsnCode: hsnCode || null,
      unit,
      salePrice: Math.round(salePrice * 100) / 100,
      taxRateId,
      description: description || null,
    },
  };
}

function findItem(req) {
  return Item.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
}

// GET /w/:slug/items?q=soap
async function listItems(req, res) {
  const q = clean(req.query.q);
  const where = { workspaceId: req.workspace.id };

  if (q) {
    where[Op.or] = [
      { name: { [Op.like]: `%${q}%` } },
      { hsnCode: { [Op.like]: `%${q}%` } },
    ];
  }

  const items = await Item.findAll({
    where,
    include: [{ model: TaxRate, attributes: ['id', 'name', 'rate'] }], // join → item.TaxRate
    order: [['name', 'ASC']],
    limit: 500,
  });
  res.json({ success: true, data: items });
}

// POST /w/:slug/items
async function createItem(req, res) {
  const { data, error } = await readItem(req.body || {}, req.workspace.id);
  if (error) return res.status(400).json({ success: false, message: error });

  const item = await Item.create({ ...data, workspaceId: req.workspace.id });
  res.status(201).json({ success: true, message: 'Item added', data: item });
}

// PUT /w/:slug/items/:id
async function updateItem(req, res) {
  const item = await findItem(req);
  if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

  const { data, error } = await readItem(req.body || {}, req.workspace.id);
  if (error) return res.status(400).json({ success: false, message: error });

  await item.update(data);
  res.json({ success: true, message: 'Item updated', data: item });
}

// DELETE /w/:slug/items/:id
async function deleteItem(req, res) {
  const item = await findItem(req);
  if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

  await item.destroy();
  res.json({ success: true, message: 'Item deleted' });
}

module.exports = { listItems, createItem, updateItem, deleteItem };