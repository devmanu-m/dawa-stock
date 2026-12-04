import { useState } from 'react';
import { useFetch } from '../useFetch.js';

const LIMIT = 15;
const TYPES = [
  ['', 'All movements'],
  ['RECEIVE', 'Received'],
  ['DISPENSE', 'Dispensed'],
  ['WRITE_OFF', 'Written off'],
];
const LABELS = { RECEIVE: 'Received', DISPENSE: 'Dispensed', WRITE_OFF: 'Written off' };

export default function HistoryPage() {
  const [type, setType] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [page, setPage] = useState(1);

  const { data: medicines } = useFetch('/medicines');

  const query = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (type) query.set('type', type);
  if (medicineId) query.set('medicineId', medicineId);
  const { data, error, loading } = useFetch(`/stock/movements?${query}`);

  return (
    <div>
      <h1>Stock history</h1>
      <p className="muted">Every receive, dispense and write-off is recorded and never edited.</p>

      <div className="card row">
        <div className="field">
          <label htmlFor="hist-type">Type</label>
          <select
            id="hist-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            {TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="hist-medicine">Medicine</label>
          <select
            id="hist-medicine"
            value={medicineId}
            onChange={(e) => {
              setMedicineId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All medicines</option>
            {(medicines || []).map((medicine) => (
              <option key={medicine.id} value={medicine.id}>
                {medicine.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {loading && !data && <p className="state-message">Loading history...</p>}
      {data && data.data.length === 0 && <p className="state-message">No movements found.</p>}

      {data && data.data.length > 0 && (
        <section className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Type</th>
                  <th>Medicine</th>
                  <th>Batch</th>
                  <th>Quantity</th>
                  <th>Reason</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((movement) => (
                  <tr key={movement.id}>
                    <td>{new Date(movement.createdAt).toLocaleString()}</td>
                    <td>{LABELS[movement.type]}</td>
                    <td>{movement.medicine.name}</td>
                    <td>{movement.batch.batchNumber}</td>
                    <td>
                      {movement.quantity} {movement.medicine.unit}
                    </td>
                    <td>{movement.reason}</td>
                    <td>{movement.user.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="row pager">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              Page {data.meta.page} of {Math.max(data.meta.totalPages, 1)} ({data.meta.total} movements)
            </span>
            <button
              type="button"
              disabled={page >= data.meta.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
    </div>
  );
}