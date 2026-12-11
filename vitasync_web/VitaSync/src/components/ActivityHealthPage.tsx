import { useEffect, useState } from 'react';
import { Activity, Pencil, Plus, Trash2 } from 'lucide-react';

type HealthMetric = 'steps' | 'sleep_mins' | 'workout_mins';

interface HealthLog {
  id: number;
  date: string;
  metric: HealthMetric;
  value: number;
}

interface HealthForm {
  date: string;
  metric: HealthMetric;
  value: string;
}

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyForm = (): HealthForm => ({ date: localDate(), metric: 'steps', value: '' });
const labels: Record<HealthMetric, string> = { steps: 'Steps', sleep_mins: 'Sleep (minutes)', workout_mins: 'Workout (minutes)' };

export const ActivityHealthPage = () => {
  const userId = localStorage.getItem('current_user_id');
  const [logs, setLogs] = useState<HealthLog[]>([]);
  const [form, setForm] = useState<HealthForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadLogs = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/health_logs?user_id=${encodeURIComponent(userId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to load activity history.');
      setLogs(data.health_logs || []);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load activity history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const fetchInitialLogs = async () => {
      if (!userId) return;
      try {
        const response = await fetch(`/api/health_logs?user_id=${encodeURIComponent(userId)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to load activity history.');
        if (active) {
          setLogs(data.health_logs || []);
          setError('');
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load activity history.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchInitialLogs();
    return () => { active = false; };
  }, [userId]);

  const submitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId) {
      setError('Your session has expired. Please log in again.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(editingId ? `/api/health_logs/${editingId}` : '/api/health_logs', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, date: form.date, metric: form.metric, value: Number(form.value) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to save this activity log.');
      setNotice(editingId ? 'Activity entry updated.' : 'Activity entry added.');
      setEditingId(null);
      setForm(emptyForm());
      await loadLogs();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this activity log.');
    } finally {
      setSaving(false);
    }
  };

  const editLog = (log: HealthLog) => {
    setForm({ date: log.date, metric: log.metric, value: String(log.value) });
    setEditingId(log.id);
    setNotice('');
    setError('');
  };

  const deleteLog = async (logId: number) => {
    if (!userId) return;
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/health_logs/${logId}?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to delete this activity log.');
      setNotice('Activity entry deleted.');
      if (editingId === logId) {
        setEditingId(null);
        setForm(emptyForm());
      }
      await loadLogs();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this activity log.');
    }
  };

  const todaysTotal = (metric: HealthMetric) => logs
    .filter((log) => log.date === localDate() && log.metric === metric)
    .reduce((sum, log) => sum + log.value, 0);

  return (
    <main className="flex-1 p-6 md:p-10 overflow-y-auto" data-testid="activity-health-page">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-sky-50 rounded-xl flex items-center justify-center text-sky-700"><Activity size={24} /></div>
          <div><h1 className="text-3xl font-black text-slate-900">Activity &amp; Health</h1><p className="text-slate-500">Track daily movement, sleep, and workouts.</p></div>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Today's health totals">
          {(['steps', 'sleep_mins', 'workout_mins'] as HealthMetric[]).map((metric) => <div key={metric} className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-sm font-semibold text-slate-500">{labels[metric]}</p><p className="mt-2 text-2xl font-black text-slate-900" data-testid={`total-${metric}`}>{todaysTotal(metric)}{metric === 'steps' ? '' : ' min'}</p>
          </div>)}
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)] gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6" aria-labelledby="activity-form-title">
            <h2 id="activity-form-title" className="text-xl font-bold text-slate-900 mb-5">{editingId ? 'Edit Activity Entry' : 'Add Daily Entry'}</h2>
            <form onSubmit={submitForm} className="space-y-4" data-testid="activity-form">
              <label className="block text-sm font-semibold text-slate-700">Metric
                <select value={form.metric} onChange={(event) => setForm((current) => ({ ...current, metric: event.target.value as HealthMetric }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="activity-metric">
                  <option value="steps">Steps</option><option value="sleep_mins">Sleep (minutes)</option><option value="workout_mins">Workout (minutes)</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-700">Value
                <input required type="number" min="0" step="1" value={form.value} onChange={(event) => setForm((current) => ({ ...current, value: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="activity-value" />
              </label>
              <label className="block text-sm font-semibold text-slate-700">Date
                <input required type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="activity-date" />
              </label>
              {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
              <div className="flex gap-3">
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 font-bold text-white disabled:opacity-60" data-testid="activity-save">
                  {editingId ? <Pencil size={16} /> : <Plus size={16} />}{saving ? 'Saving...' : editingId ? 'Update Entry' : 'Add Entry'}
                </button>
                {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm()); }} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-700">Cancel Edit</button>}
              </div>
            </form>
          </section>

          <section className="min-w-0 bg-white border border-slate-200 rounded-xl p-6" aria-labelledby="activity-history-title">
            <div className="flex items-center justify-between gap-4 mb-5"><div><h2 id="activity-history-title" className="text-xl font-bold text-slate-900">Activity History</h2><p className="text-sm text-slate-500">Each record is stored against your account and date.</p></div><button type="button" onClick={() => void loadLogs()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">Refresh</button></div>
            {loading ? <p role="status">Loading activity history...</p> : logs.length === 0 ? <p data-testid="activity-empty-state" className="rounded-lg bg-slate-50 p-5 text-slate-500">No activity entries yet.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm" data-testid="activity-history-table">
                <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Metric</th><th className="py-3 pr-3">Value</th><th className="py-3">Actions</th></tr></thead>
                <tbody>{logs.map((log) => <tr key={log.id} className="border-b border-slate-100" data-testid={`activity-row-${log.id}`}>
                  <td className="py-3 pr-3 whitespace-nowrap">{log.date}</td><td className="py-3 pr-3">{labels[log.metric]}</td><td className="py-3 pr-3">{log.value}</td>
                  <td className="py-3"><div className="flex gap-2"><button type="button" aria-label={`Edit ${labels[log.metric]} entry`} onClick={() => editLog(log)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100" data-testid={`activity-edit-${log.id}`}><Pencil size={16} /></button><button type="button" aria-label={`Delete ${labels[log.metric]} entry`} onClick={() => void deleteLog(log.id)} className="rounded-md p-2 text-rose-700 hover:bg-rose-50" data-testid={`activity-delete-${log.id}`}><Trash2 size={16} /></button></div></td>
                </tr>)}</tbody>
              </table></div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};