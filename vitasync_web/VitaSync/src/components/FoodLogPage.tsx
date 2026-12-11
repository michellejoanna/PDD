import { useEffect, useState } from 'react';
import { Apple, Pencil, Plus, Trash2 } from 'lucide-react';

interface FoodLog {
  id: number;
  date: string;
  food_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  meal_type: string;
}

interface FoodForm {
  food_name: string;
  calories: string;
  protein_g: string;
  carbs_g: string;
  fats_g: string;
  meal_type: string;
  date: string;
}

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyForm = (): FoodForm => ({
  food_name: '',
  calories: '',
  protein_g: '',
  carbs_g: '',
  fats_g: '',
  meal_type: 'breakfast',
  date: localDate(),
});

export const FoodLogPage = () => {
  const userId = localStorage.getItem('current_user_id');
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [form, setForm] = useState<FoodForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadLogs = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/food_logs?user_id=${encodeURIComponent(userId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to load food history.');
      setLogs(data.food_logs || []);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load food history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const fetchInitialLogs = async () => {
      if (!userId) return;
      try {
        const response = await fetch(`/api/food_logs?user_id=${encodeURIComponent(userId)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to load food history.');
        if (active) {
          setLogs(data.food_logs || []);
          setError('');
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load food history.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchInitialLogs();
    return () => { active = false; };
  }, [userId]);

  const updateForm = (field: keyof FoodForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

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
      const response = await fetch(editingId ? `/api/food_logs/${editingId}` : '/api/food_logs', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          ...form,
          calories: Number(form.calories),
          protein_g: Number(form.protein_g || 0),
          carbs_g: Number(form.carbs_g || 0),
          fats_g: Number(form.fats_g || 0),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to save this food log.');
      setNotice(editingId ? 'Food entry updated.' : 'Food entry added.');
      setForm(emptyForm());
      setEditingId(null);
      await loadLogs();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this food log.');
    } finally {
      setSaving(false);
    }
  };

  const editLog = (log: FoodLog) => {
    setForm({
      food_name: log.food_name,
      calories: String(log.calories),
      protein_g: String(log.protein_g),
      carbs_g: String(log.carbs_g),
      fats_g: String(log.fats_g),
      meal_type: log.meal_type,
      date: log.date,
    });
    setEditingId(log.id);
    setNotice('');
    setError('');
  };

  const deleteLog = async (logId: number) => {
    if (!userId) return;
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/food_logs/${logId}?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to delete this food log.');
      setNotice('Food entry deleted.');
      if (editingId === logId) {
        setEditingId(null);
        setForm(emptyForm());
      }
      await loadLogs();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this food log.');
    }
  };

  const todaysLogs = logs.filter((log) => log.date === localDate());
  const caloriesToday = todaysLogs.reduce((sum, log) => sum + log.calories, 0);
  const macrosToday = todaysLogs.reduce((totals, log) => ({
    protein: totals.protein + log.protein_g,
    carbs: totals.carbs + log.carbs_g,
    fats: totals.fats + log.fats_g,
  }), { protein: 0, carbs: 0, fats: 0 });
  const formatMacro = (value: number) => Math.round(value * 10) / 10;

  return (
    <main className="flex-1 p-6 md:p-10 overflow-y-auto" data-testid="food-log-page">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-700"><Apple size={24} /></div>
          <div>
            <h1 className="text-3xl font-black text-slate-900">Food Log</h1>
            <p className="text-slate-500">Record meals and review daily nutrition totals.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6" aria-labelledby="food-form-title">
            <h2 id="food-form-title" className="text-xl font-bold text-slate-900 mb-5">{editingId ? 'Edit Food Entry' : 'Add Food Entry'}</h2>
            <form onSubmit={submitForm} className="space-y-4" data-testid="food-log-form">
              <label className="block text-sm font-semibold text-slate-700">Food name
                <input required maxLength={100} value={form.food_name} onChange={(event) => updateForm('food_name', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-name" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-semibold text-slate-700">Calories
                  <input required type="number" min="0" step="1" value={form.calories} onChange={(event) => updateForm('calories', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-calories" />
                </label>
                <label className="text-sm font-semibold text-slate-700">Meal type
                  <select value={form.meal_type} onChange={(event) => updateForm('meal_type', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-meal-type">
                    <option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snack">Snack</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-semibold text-slate-700">Protein (g)
                  <input type="number" min="0" step="0.1" value={form.protein_g} onChange={(event) => updateForm('protein_g', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-protein" />
                </label>
                <label className="text-sm font-semibold text-slate-700">Carbs (g)
                  <input type="number" min="0" step="0.1" value={form.carbs_g} onChange={(event) => updateForm('carbs_g', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-carbs" />
                </label>
                <label className="text-sm font-semibold text-slate-700">Fat (g)
                  <input type="number" min="0" step="0.1" value={form.fats_g} onChange={(event) => updateForm('fats_g', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-fat" />
                </label>
              </div>
              <label className="block text-sm font-semibold text-slate-700">Date
                <input required type="date" value={form.date} onChange={(event) => updateForm('date', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" data-testid="food-date" />
              </label>
              {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
              <div className="flex gap-3">
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 font-bold text-white disabled:opacity-60" data-testid="food-save">
                  {editingId ? <Pencil size={16} /> : <Plus size={16} />}{saving ? 'Saving...' : editingId ? 'Update Entry' : 'Add Entry'}
                </button>
                {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm()); }} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-700">Cancel Edit</button>}
              </div>
            </form>
          </section>

          <section className="min-w-0 bg-white border border-slate-200 rounded-xl p-6" aria-labelledby="food-history-title">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 id="food-history-title" className="text-xl font-bold text-slate-900">Food History</h2>
                <p className="text-sm text-slate-500">Today's calories: <strong data-testid="calories-today">{caloriesToday}</strong> kcal</p>
                <p className="text-xs text-slate-500" data-testid="macros-today">Protein {formatMacro(macrosToday.protein)}g · Carbs {formatMacro(macrosToday.carbs)}g · Fat {formatMacro(macrosToday.fats)}g</p>
              </div>
              <button type="button" onClick={() => void loadLogs()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">Refresh</button>
            </div>
            {loading ? <p role="status">Loading food history...</p> : logs.length === 0 ? <p data-testid="food-empty-state" className="rounded-lg bg-slate-50 p-5 text-slate-500">No food entries yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm" data-testid="food-history-table">
                  <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Food</th><th className="py-3 pr-3">Meal</th><th className="py-3 pr-3">Calories</th><th className="py-3">Actions</th></tr></thead>
                  <tbody>{logs.map((log) => <tr key={log.id} className="border-b border-slate-100" data-testid={`food-row-${log.id}`}>
                    <td className="py-3 pr-3 whitespace-nowrap">{log.date}</td><td className="py-3 pr-3 font-semibold">{log.food_name}</td><td className="py-3 pr-3 capitalize">{log.meal_type}</td><td className="py-3 pr-3">{log.calories} kcal</td>
                    <td className="py-3"><div className="flex gap-2"><button type="button" aria-label={`Edit ${log.food_name}`} onClick={() => editLog(log)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100" data-testid={`food-edit-${log.id}`}><Pencil size={16} /></button><button type="button" aria-label={`Delete ${log.food_name}`} onClick={() => void deleteLog(log.id)} className="rounded-md p-2 text-rose-700 hover:bg-rose-50" data-testid={`food-delete-${log.id}`}><Trash2 size={16} /></button></div></td>
                  </tr>)}</tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};