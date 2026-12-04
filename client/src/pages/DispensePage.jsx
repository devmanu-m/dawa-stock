import { useState } from 'react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';

export default function DispensePage() {
  const { token } = useAuth();
  const { data: medicines, error: loadError, loading, reload } = useFetch('/medicines');

  const [medicineId, setMedicineId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notice, setNotice] = useState(null);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const selected = (medicines || []).find((medicine) => String(medicine.id) === medicineId);

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);
    setResult(null);

    const units = Number(quantity);
    if (!medicineId) return setNotice({ ok: false, text: 'Please choose a medicine.' });
    if (!Number.isInteger(units) || units < 1) {
      return setNotice({ ok: false, text: 'The quantity must be a whole number of 1 or more.' });
    }

    setSubmitting(true);
    try {
      const dispensed = await apiRequest('/stock/dispense', {
        method: 'POST',
        token,
        body: { medicineId: Number(medicineId), quantity: units },
      });
      setResult(dispensed);
      setQuantity('');
      reload(); // refresh the stock figures
    } catch (err) {
      setNotice({ ok: false, text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <form className="card form-card" onSubmit={handleSubmit} noValidate>
        <h1>Dispense</h1>
        <p className="muted">
          Stock is taken from the batch that expires first. Expired stock is never used.
        </p>

        <div className="field">
          <label htmlFor="disp-medicine">Medicine</label>
          <select
            id="disp-medicine"
            value={medicineId}
            onChange={(e) => setMedicineId(e.target.value)}
          >
            <option value="">{loading ? 'Loading...' : 'Choose a medicine'}</option>
            {(medicines || []).map((medicine) => (
              <option key={medicine.id} value={medicine.id}>
                {medicine.name}
              </option>
            ))}
          </select>
        </div>
        {loadError && <p className="notice error">{loadError}</p>}
        {selected && (
          <p className="muted">
            In-date stock: {selected.inDateStock} {selected.unit}
          </p>
        )}

        <div className="field">
          <label htmlFor="disp-qty">Quantity</label>
          <input
            id="disp-qty"
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>

        {notice && (
          <p className={notice.ok ? 'notice success' : 'notice error'} role="alert">
            {notice.text}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Dispensing...' : 'Dispense'}
        </button>
      </form>

      {result && (
        <section className="card" role="status">
          <h2>
            Dispensed {result.total} {result.unit} of {result.medicine}
          </h2>
          <ul>
            {result.lines.map((line) => (
              <li key={line.batchId}>
                {line.quantity} from batch <strong>{line.batchNumber}</strong> (expires{' '}
                {new Date(line.expiryDate).toLocaleDateString()})
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}