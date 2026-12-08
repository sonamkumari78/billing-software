const { CustomField, CustomValue, Customer, Item } = require('../models');
const checkPermission = require('../middleware/checkPermission');
const { clean } = require('../utils/validate');

const ENTITIES = ['customer', 'item'];
const TYPES = ['text', 'number', 'date', 'dropdown', 'checkbox'];
const AREA = { customer: 'customers', item: 'items' };   // which permission area guards the data
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function choicesOf(field) {
  return String(field.options || '').split(',').map((s) => s.trim()).filter(Boolean);
}

// ---------- Field definitions ----------

// GET /w/:slug/custom-fields?entity=customer  (any member: the forms need it, active fields only)
async function listActive(req, res) {
  const where = { workspaceId: req.workspace.id, isActive: true };
  if (ENTITIES.includes(req.query.entity)) where.entity = req.query.entity;
  const fields = await CustomField.findAll({ where, order: [['id', 'ASC']] });
  res.json({ success: true, data: fields });
}

// GET /w/:slug/settings/custom-fields  (Settings: all fields, also the turned off ones)
async function listAll(req, res) {
  const fields = await CustomField.findAll({ where: { workspaceId: req.workspace.id }, order: [['entity', 'ASC'], ['id', 'ASC']] });
  res.json({ success: true, data: fields });
}

// Check what the admin typed. Returns { data } or { error }
function readField(body) {
  const entity = clean(body.entity);
  const label = clean(body.label).slice(0, 60);
  const type = clean(body.type);
  const required = Boolean(body.required);
  const options = clean(body.options).slice(0, 500);

  if (!ENTITIES.includes(entity)) return { error: 'Choose where the field is used (Customers or Items)' };
  if (!label) return { error: 'Field name is required' };
  if (!TYPES.includes(type)) return { error: 'Choose a field type' };
  if (type === 'dropdown' && options.split(',').map((s) => s.trim()).filter(Boolean).length < 2) {
    return { error: 'A dropdown needs at least 2 choices, separated by commas' };
  }
  return { data: { entity, label, type, required: type === 'checkbox' ? false : required, options: type === 'dropdown' ? options : null } };
}

// POST /w/:slug/settings/custom-fields
async function createField(req, res) {
  const result = readField(req.body || {});
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  const dup = await CustomField.findOne({
    where: { workspaceId: req.workspace.id, entity: result.data.entity, label: result.data.label },
  });
  if (dup) return res.status(400).json({ success: false, message: 'A field with this name already exists' });

  const field = await CustomField.create({ ...result.data, workspaceId: req.workspace.id });
  res.status(201).json({ success: true, message: 'Field added', data: field });
}

// PUT /w/:slug/settings/custom-fields/:id   (name, choices, required, on/off. The type cannot change.)
async function updateField(req, res) {
  const field = await CustomField.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!field) return res.status(404).json({ success: false, message: 'Field not found' });

  const b = req.body || {};
  const label = b.label !== undefined ? clean(b.label).slice(0, 60) : field.label;
  if (!label) return res.status(400).json({ success: false, message: 'Field name is required' });

  const changes = { label };
  if (b.required !== undefined && field.type !== 'checkbox') changes.required = Boolean(b.required);
  if (b.isActive !== undefined) changes.isActive = Boolean(b.isActive);
  if (field.type === 'dropdown' && b.options !== undefined) {
    const options = clean(b.options).slice(0, 500);
    if (options.split(',').map((s) => s.trim()).filter(Boolean).length < 2) {
      return res.status(400).json({ success: false, message: 'A dropdown needs at least 2 choices, separated by commas' });
    }
    changes.options = options;
  }
  await field.update(changes);
  res.json({ success: true, message: 'Field updated', data: field });
}

// DELETE /w/:slug/settings/custom-fields/:id  (its saved answers go too)
async function deleteField(req, res) {
  const field = await CustomField.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!field) return res.status(404).json({ success: false, message: 'Field not found' });
  await CustomValue.destroy({ where: { fieldId: field.id, workspaceId: req.workspace.id } });
  await field.destroy();
  res.json({ success: true, message: 'Field deleted' });
}

// ---------- Values (the answers) ----------

// Same permission check the routes use, called by hand (the area depends on the entity)
function guard(req, res, action, run) {
  const entity = req.params.entity;
  if (!ENTITIES.includes(entity)) {
    return res.status(404).json({ success: false, message: 'Unknown type' });
  }
  // checkPermission does not wait for `run`, so any crash inside it is caught here (never an unhandled rejection)
  return checkPermission(AREA[entity], action)(req, res, () => {
    Promise.resolve(run()).catch((err) => {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ success: false, message: 'Server error' });
    });
  });
}

async function recordExists(req, entity, id) {
  const Model = entity === 'customer' ? Customer : Item;
  return Model.findOne({ where: { id, workspaceId: req.workspace.id }, attributes: ['id'] });
}

// GET /w/:slug/custom-values/:entity/:entityId  →  { fieldId: value }
function getValues(req, res) {
  return guard(req, res, 'view', async () => {
    const { entity, entityId } = req.params;
    if (!(await recordExists(req, entity, entityId))) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }
    const rows = await CustomValue.findAll({ where: { workspaceId: req.workspace.id, entity, entityId } });
    res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.fieldId, r.value])) });
  });
}

// PUT /w/:slug/custom-values/:entity/:entityId   body: { values: { fieldId: value } }
function saveValues(req, res) {
  return guard(req, res, 'edit', async () => {
    const { entity, entityId } = req.params;
    if (!(await recordExists(req, entity, entityId))) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    const fields = await CustomField.findAll({ where: { workspaceId: req.workspace.id, entity, isActive: true } });
    const sent = (req.body && req.body.values) || {};
    const clear = [];
    const save = [];

    for (const f of fields) {
      let value = sent[f.id] === undefined || sent[f.id] === null ? '' : String(sent[f.id]).trim();
      if (f.type === 'checkbox') value = value === 'true' ? 'true' : '';

      if (!value) {
        if (f.required) return res.status(400).json({ success: false, message: `"${f.label}" is required` });
        clear.push(f.id);
        continue;
      }
      if (f.type === 'number' && Number.isNaN(Number(value))) {
        return res.status(400).json({ success: false, message: `"${f.label}" must be a number` });
      }
      if (f.type === 'date' && !DATE_REGEX.test(value)) {
        return res.status(400).json({ success: false, message: `"${f.label}" must be a date` });
      }
      if (f.type === 'dropdown' && !choicesOf(f).includes(value)) {
        return res.status(400).json({ success: false, message: `"${f.label}": choose one of the listed options` });
      }
      save.push({ f, value: value.slice(0, 500) });
    }

    if (clear.length) {
      await CustomValue.destroy({ where: { workspaceId: req.workspace.id, entity, entityId, fieldId: clear } });
    }
    for (const { f, value } of save) {
      const existing = await CustomValue.findOne({ where: { fieldId: f.id, entityId } });
      if (existing) await existing.update({ value });
      else await CustomValue.create({ workspaceId: req.workspace.id, fieldId: f.id, entity, entityId, value });
    }
    res.json({ success: true, message: 'Saved' });
  });
}

module.exports = { listActive, listAll, createField, updateField, deleteField, getValues, saveValues };
