import { useState } from 'react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';

const formatDate = (value) => new Date(value).toLocaleDateString();

function BatchTable({ title, batches, empty, tone }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {batches.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Batch</th>
                <th>Quantity</th>
                <th>Expires</th>
                <th>Days left</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((batch) => (
                <tr key={batch.batchId}>
                  <td>{batch.medicine}</td>
                  <td>{batch.batchNumber}</td>
                  <td>
                    {batch.quantity} {batch.unit}
                  </td>
                  <td>{formatDate(batch.expiryDate)}</td>
                  <td className={tone}>{batch.daysLeft <= 0 ? 'Expired' : batch.daysLeft}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { token } = useAuth();
  const { data, error, loading, reload } = useFetch('/stock/dashboard');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  async function writeOffExpired() {
    if (!window.confirm('Write off every expired batch? This is recorded in the history.')) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest('/stock/write-off/expired', { method: 'POST', token });
      setNotice({ ok: true, text: `Wrote off ${result.units} units from ${result.batches} batch(es).` });
      reload();
    } catch (err) {
      setNotice({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <p className="state-message">Loading dashboard...</p>;
  if (error && !data) {
    return (
      <div className="state-message error" role="alert">
        <p>{error}</p>
        <button type="button" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }

  const { counts, expired, expiringSoon, lowStock } = data;

  return (
    <div>
      <h1>Dashboard</h1>

      <div className="stats">
        <div className="stat danger">
          <strong>{counts.expired}</strong> expired
        </div>
        <div className="stat warn">
          <strong>{counts.within30Days}</strong> expire within 30 days
        </div>
        <div className="stat">
          <strong>{counts.within60Days}</strong> within 60 days
        </div>
        <div className="stat">
          <strong>{counts.within90Days}</strong> within 90 days
        </div>
        <div className="stat danger">
          <strong>{counts.lowStock}</strong> low stock
        </div>
      </div>

      {notice && (
        <p className={notice.ok ? 'notice success' : 'notice error'} role="status">
          {notice.text}
        </p>
      )}

      <BatchTable title="Expired stock" batches={expired} empty="Nothing has expired." tone="bad" />
      {expired.length > 0 && (
        <button type="button" className="danger-button" onClick={writeOffExpired} disabled={busy}>
          {busy ? 'Writing off...' : 'Write off all expired stock'}
        </button>
      )}

      <BatchTable
        title="Expiring within 30 days"
        batches={expiringSoon.within30Days}
        empty="Nothing expires in the next 30 days."
        tone="bad"
      />
      <BatchTable
        title="Expiring in 31 to 60 days"
        batches={expiringSoon.within60Days}
        empty="Nothing expires in this window."
        tone="warn-text"
      />
      <BatchTable
        title="Expiring in 61 to 90 days"
        batches={expiringSoon.within90Days}
        empty="Nothing expires in this window."
        tone="warn-text"
      />

      <section className="card">
        <h2>Low stock</h2>
        {lowStock.length === 0 ? (
          <p className="muted">Every medicine is above its reorder level.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>In date</th>
                  <th>Reorder level</th>
                </tr>
              </thead>
              <tbody>
                {lowStock.map((medicine) => (
                  <tr key={medicine.id}>
                    <td>{medicine.name}</td>
                    <td className="bad">
                      {medicine.inDateStock} {medicine.unit}
                    </td>
                    <td>{medicine.reorderLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}