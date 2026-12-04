import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';

export default function MedicinesPage() {
  const { token } = useAuth();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');

  // Wait until the user stops typing before searching
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const path = debounced ? `/medicines?search=${encodeURIComponent(debounced)}` : '/medicines';
  const { data, error, loading, reload } = useFetch(path);

  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [reorderLevel, setReorderLevel] = useState('0');
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);
    if (!name.trim() || !unit.trim()) {
      setNotice({ ok: false, text: 'Please enter a name and a unit.' });
      return;
    }
    const level = Number(reorderLevel);
    if (!Number.isInteger(level) || level < 0) {
      setNotice({ ok: false, text: 'The reorder level must be a whole number of 0 or more.' });
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/medicines', {
        method: 'POST',
        token,
        body: { name: name.trim(), unit: unit.trim(), reorderLevel: level },
      });
      setNotice({ ok: true, text: `Added ${name.trim()}.` });
      setName('');
      setUnit('');
      setReorderLevel('0');
      reload();
    } catch (err) {
      setNotice({ ok: false, text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1>Medicines</h1>

      <section className="card">
        <label htmlFor="med-search">Search medicines</label>
        <input
          id="med-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Type a name..."
        />

        {loading && !data && <p className="muted">Loading...</p>}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {data && data.length === 0 && <p className="muted">No medicines match.</p>}
        {data && data.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>In-date stock</th>
                  <th>Expired</th>
                  <th>Reorder level</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.map((medicine) => (
                  <tr key={medicine.id}>
                    <td>{medicine.name}</td>
                    <td>
                      {medicine.inDateStock} {medicine.unit}
                    </td>
                    <td>{medicine.expiredStock}</td>
                    <td>{medicine.reorderLevel}</td>
                    <td className={medicine.belowReorder ? 'bad' : ''}>
                      {medicine.belowReorder ? 'Low stock' : 'OK'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form className="card" onSubmit={handleSubmit} noValidate>
        <h2>Add a medicine</h2>
        <div className="field">
          <label htmlFor="med-name">Name</label>
          <input id="med-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="med-unit">Unit (tablets, capsules, sachets...)</label>
            <input id="med-unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="med-reorder">Reorder level</label>
            <input
              id="med-reorder"
              type="number"
              min="0"
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
            />
          </div>
        </div>
        {notice && (
          <p className={notice.ok ? 'notice success' : 'notice error'} role="status">
            {notice.text}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Adding...' : 'Add medicine'}
        </button>
      </form>
    </div>
  );
}