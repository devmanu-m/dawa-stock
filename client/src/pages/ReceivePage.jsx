import { useState } from 'react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';

// Tomorrow as YYYY-MM-DD in the user's own time zone
function tomorrow() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

export default function ReceivePage() {
  const { token } = useAuth();
  const { data: medicines, error: loadError, loading } = useFetch('/medicines');

  const [medicineId, setMedicineId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);

    const units = Number(quantity);
    if (!medicineId) return setNotice({ ok: false, text: 'Please choose a medicine.' });
    if (!batchNumber.trim()) return setNotice({ ok: false, text: 'Please enter the batch number.' });
    if (!Number.isInteger(units) || units < 1) {
      return setNotice({ ok: false, text: 'The quantity must be a whole number of 1 or more.' });
    }
    if (!expiryDate) return setNotice({ ok: false, text: 'Please choose the expiry date.' });
    if (expiryDate < tomorrow()) {
      return setNotice({ ok: false, text: 'That expiry date has already passed.' });
    }

    setSubmitting(true);
    try {
      const batch = await apiRequest('/batches', {
        method: 'POST',
        token,
        body: {
          medicineId: Number(medicineId),
          batchNumber: batchNumber.trim(),
          quantity: units,
          expiryDate,
        },
      });
      setNotice({
        ok: true,
        text: `Received ${batch.quantity} ${batch.medicine.unit} of ${batch.medicine.name}, batch ${batch.batchNumber}.`,
      });
      setBatchNumber('');
      setQuantity('');
      setExpiryDate('');
    } catch (err) {
      setNotice({ ok: false, text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      <h1>Receive stock</h1>

      <div className="field">
        <label htmlFor="rec-medicine">Medicine</label>
        <select id="rec-medicine" value={medicineId} onChange={(e) => setMedicineId(e.target.value)}>
          <option value="">{loading ? 'Loading...' : 'Choose a medicine'}</option>
          {(medicines || []).map((medicine) => (
            <option key={medicine.id} value={medicine.id}>
              {medicine.name}
            </option>
          ))}
        </select>
      </div>
      {loadError && <p className="notice error">{loadError}</p>}

      <div className="field">
        <label htmlFor="rec-batch">Batch number</label>
        <input id="rec-batch" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor="rec-qty">Quantity</label>
          <input
            id="rec-qty"
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="rec-expiry">Expiry date</label>
          <input
            id="rec-expiry"
            type="date"
            min={tomorrow()}
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
          />
        </div>
      </div>

      {notice && (
        <p className={notice.ok ? 'notice success' : 'notice error'} role="status">
          {notice.text}
        </p>
      )}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Saving...' : 'Receive stock'}
      </button>
    </form>
  );
}