import { useEffect } from 'react';
import api from '../api/axios';

// The company's own extra fields for a customer or item.
//   entity = 'customer' | 'item'      fields / values / setValues live in the parent form
// Loads the field list once and (when editing) the saved answers.
export function useCustomFields(slug, entity, entityId, setFields, setValues) {
  useEffect(() => {
    let alive = true;
    api.get(`/w/${slug}/custom-fields`, { params: { entity } }).then((res) => {
      if (alive) setFields(res.data.data);
    }).catch(() => {});

    if (entityId) {
      api.get(`/w/${slug}/custom-values/${entity}/${entityId}`).then((res) => {
        if (alive) setValues(res.data.data || {});
      }).catch(() => {});
    }
    return () => { alive = false; };
  }, [slug, entity, entityId]);
}

// Which required field is still empty? (returns its name, or '')
export function missingRequired(fields, values) {
  const f = fields.find((x) => x.required && !String(values[x.id] ?? '').trim());
  return f ? f.label : '';
}

export default function CustomFieldsInputs({ fields, values, setValues }) {
  if (fields.length === 0) return null;

  function set(id, value) {
    setValues({ ...values, [id]: value });
  }

  return (
    <>
      {fields.map((f) => {
        const value = values[f.id] ?? '';
        const label = `${f.label}${f.required ? ' *' : ''}`;

        if (f.type === 'checkbox') {
          return (
            <div className="field" key={f.id}>
              <label>{label}</label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={value === 'true'}
                  onChange={(e) => set(f.id, e.target.checked ? 'true' : '')} /> Yes
              </label>
            </div>
          );
        }
        if (f.type === 'dropdown') {
          const choices = String(f.options || '').split(',').map((s) => s.trim()).filter(Boolean);
          return (
            <div className="field" key={f.id}>
              <label>{label}</label>
              <select value={value} onChange={(e) => set(f.id, e.target.value)}>
                <option value="">Select</option>
                {choices.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          );
        }
        return (
          <div className="field" key={f.id}>
            <label>{label}</label>
            <input
              type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
              step={f.type === 'number' ? 'any' : undefined}
              value={value}
              maxLength={f.type === 'text' ? 500 : undefined}
              onChange={(e) => set(f.id, e.target.value)}
            />
          </div>
        );
      })}
    </>
  );
}
