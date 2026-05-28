import React, { useEffect, useState } from 'react';
import { carbonAPI } from '../api/carbon';
import './HistoryModal.css';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SavedTrip {
  id: string;
  carbonSaved: number;
  distance: number;
  storedAt: string;
  route: {
    summary: {
      distanceKm: number;
    }
  };
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ isOpen, onClose }) => {
  const [history, setHistory] = useState<SavedTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchHistory();
    }
  }, [isOpen]);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await carbonAPI.getUserCarbonCredits();
      if (data.success) {
        setHistory(data.credits);
      } else {
        setError(data.error || 'Failed to fetch history');
      }
    } catch (err: any) {
      setError(err.error || 'Connection failed');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="history-modal-overlay" onClick={onClose}>
      <div className="history-modal-content" onClick={e => e.stopPropagation()}>
        <div className="history-header">
          <h2>📜 My Credits History</h2>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <div className="history-body">
          {loading ? (
            <div className="history-loading">
              <div className="spinner"></div>
              <p>Fetching your data from MongoDB...</p>
            </div>
          ) : error ? (
            <div className="history-error">
              <p>❌ {error}</p>
              <button onClick={fetchHistory}>Retry</button>
            </div>
          ) : history.length === 0 ? (
            <div className="history-empty">
              <div className="empty-icon">🍃</div>
              <h3>No savings recorded yet</h3>
              <p>Generate a route and click "Store Credits" to see your impact here!</p>
            </div>
          ) : (
            <div className="history-list">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Distance (km)</th>
                    <th>Credits Earned</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((trip) => (
                    <tr key={trip.id}>
                      <td>{new Date(trip.storedAt).toLocaleDateString()}</td>
                      <td>{trip.distance.toFixed(1)}</td>
                      <td className="carbon-value">{trip.carbonSaved.toFixed(0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="history-footer">
          <div className="total-stats">
            <span>Total Credits Earned: </span>
            <span className="total-value">
              {history.reduce((sum, trip) => sum + trip.carbonSaved, 0).toFixed(0)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
