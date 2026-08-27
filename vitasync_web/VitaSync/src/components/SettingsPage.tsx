import { useState } from 'react';
import {
  Bell, Info, Lock, LogOut, Trash2, ChevronRight,
  CheckCircle2, XCircle, Eye, EyeOff, Loader2, Sliders
} from 'lucide-react';

interface SettingsPageProps {
  userName: string;
  userEmail: string;
  onLogout: () => void;
}

// ── Password checklist (same rules as Signup) ──────────────────────────────
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])[A-Za-z\d!@#$%^&*(),.?":{}|<>]{6,8}$/;

const CheckItem = ({ label, valid }: { label: string; valid: boolean }) => (
  <div className="flex items-center gap-2">
    {valid
      ? <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
      : <XCircle size={14} className="text-rose-400 flex-shrink-0" />}
    <span className={`text-xs font-medium ${valid ? 'text-emerald-600' : 'text-slate-500'}`}>{label}</span>
  </div>
);

// ── Tab content components ─────────────────────────────────────────────────
const AppFeaturesTab = () => {
  const [steps, setSteps] = useState(true);
  const [sleep, setSleep] = useState(true);
  const [nutrition, setNutrition] = useState(false);

  const Toggle = ({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) => (
    <div className="flex items-center justify-between py-4 border-b border-slate-100 last:border-0">
      <span className="font-medium text-slate-700 text-sm">{label}</span>
      <button
        onClick={onChange}
        className={`w-12 h-6 rounded-full transition-all duration-300 relative ${value ? 'bg-brand-orange' : 'bg-slate-200'}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all duration-300 ${value ? 'left-6' : 'left-0.5'}`} />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-black text-slate-900 mb-1">App Features</h3>
        <p className="text-sm text-slate-400 font-medium">Control which features are active in your dashboard.</p>
      </div>
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <Toggle value={steps} onChange={() => setSteps(p => !p)} label="Daily Step Tracking" />
        <Toggle value={sleep} onChange={() => setSleep(p => !p)} label="Sleep & Recovery Analysis" />
        <Toggle value={nutrition} onChange={() => setNutrition(p => !p)} label="Nutrition Logging" />
        <Toggle value={true} onChange={() => {}} label="AI Health Insights" />
      </div>
    </div>
  );
};

const NotificationsTab = () => {
  const [meal, setMeal] = useState(true);
  const [workout, setWorkout] = useState(true);
  const [weekly, setWeekly] = useState(false);

  const Toggle = ({ value, onChange, label, desc }: { value: boolean; onChange: () => void; label: string; desc: string }) => (
    <div className="flex items-start justify-between py-4 border-b border-slate-100 last:border-0 gap-4">
      <div>
        <p className="font-semibold text-slate-800 text-sm">{label}</p>
        <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
      </div>
      <button
        onClick={onChange}
        className={`w-12 h-6 rounded-full transition-all duration-300 relative flex-shrink-0 mt-0.5 ${value ? 'bg-brand-orange' : 'bg-slate-200'}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all duration-300 ${value ? 'left-6' : 'left-0.5'}`} />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-black text-slate-900 mb-1">Notifications</h3>
        <p className="text-sm text-slate-400 font-medium">Manage your notification preferences.</p>
      </div>
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <Toggle value={meal} onChange={() => setMeal(p => !p)} label="Meal Reminders" desc="Reminders to log your breakfast, lunch, and dinner." />
        <Toggle value={workout} onChange={() => setWorkout(p => !p)} label="Workout Motivation" desc="Daily nudges to hit your activity goals." />
        <Toggle value={weekly} onChange={() => setWeekly(p => !p)} label="Weekly Summary" desc="A recap of your health performance every Sunday." />
      </div>
    </div>
  );
};

const AboutTab = () => (
  <div className="space-y-6">
    <div>
      <h3 className="text-lg font-black text-slate-900 mb-1">About VitaSync</h3>
      <p className="text-sm text-slate-400 font-medium">Application information & version details.</p>
    </div>
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4">
      {[
        ['App Name', 'VitaSync – Health Optimizer'],
        ['Version', '1.0.0'],
        ['Build', '2026.05.07'],
        ['Developer', 'VitaSync Team'],
        ['Contact', 'support@vitasync.app'],
        ['License', 'Private – All rights reserved'],
      ].map(([k, v]) => (
        <div key={k} className="flex justify-between items-center text-sm border-b border-slate-50 pb-3 last:border-0 last:pb-0">
          <span className="text-slate-400 font-medium">{k}</span>
          <span className="font-semibold text-slate-800">{v}</span>
        </div>
      ))}
    </div>
  </div>
);

const ChangePasswordTab = () => {
  const [current, setCurrent] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [touched, setTouched] = useState({ current: false, new: false, confirm: false });

  const checks = {
    length: newPass.length >= 6 && newPass.length <= 8,
    caseAndLower: /(?=.*[a-z])(?=.*[A-Z])/.test(newPass),
    numberSpecial: /(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/.test(newPass),
    noSpaces: newPass.length > 0 && !/\s/.test(newPass),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ current: true, new: true, confirm: true });
    setError('');
    setSuccess('');
    if (!PASSWORD_REGEX.test(newPass)) return setError('New password does not meet the requirements.');
    if (newPass !== confirm) return setError('Passwords do not match.');
    setLoading(true);
    try {
      const res = await fetch('/api/change_password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: localStorage.getItem('current_user_id'),
          current_password: current,
          new_password: newPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.message || 'Failed to change password.');
      else setSuccess('Password changed successfully!');
    } catch {
      setError('Unable to connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const PasswordInput = ({
    label, value, onChange, show, onToggle, onBlur, placeholder
  }: {
    label: string; value: string; onChange: (v: string) => void;
    show: boolean; onToggle: () => void; onBlur: () => void; placeholder: string;
  }) => (
    <div>
      <label className="block text-sm font-bold text-slate-700 mb-1.5">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 font-medium placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-orange/30 focus:border-brand-orange transition-all pr-11"
        />
        <button type="button" onClick={onToggle} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-orange transition-colors">
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-black text-slate-900 mb-1">Change Password</h3>
        <p className="text-sm text-slate-400 font-medium">Ensure your account stays secure.</p>
      </div>
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4">
        <PasswordInput
          label="Current Password" value={current} onChange={setCurrent}
          show={showCurrent} onToggle={() => setShowCurrent(p => !p)}
          onBlur={() => setTouched(t => ({ ...t, current: true }))} placeholder="••••••••"
        />
        <PasswordInput
          label="New Password" value={newPass} onChange={setNewPass}
          show={showNew} onToggle={() => setShowNew(p => !p)}
          onBlur={() => setTouched(t => ({ ...t, new: true }))} placeholder="••••••••"
        />
        {/* Checklist */}
        {(newPass.length > 0 || touched.new) && (
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-1.5">
            <CheckItem label="6–8 Characters" valid={checks.length} />
            <CheckItem label="1 Uppercase & 1 Lowercase letter" valid={checks.caseAndLower} />
            <CheckItem label="1 Number & 1 Special character" valid={checks.numberSpecial} />
            <CheckItem label="No spaces allowed" valid={checks.noSpaces} />
          </div>
        )}
        <PasswordInput
          label="Confirm New Password" value={confirm} onChange={setConfirm}
          show={showConfirm} onToggle={() => setShowConfirm(p => !p)}
          onBlur={() => setTouched(t => ({ ...t, confirm: true }))} placeholder="••••••••"
        />
        {error && <p className="text-rose-500 text-sm font-semibold bg-rose-50 border border-rose-100 rounded-xl px-4 py-3">{error}</p>}
        {success && <p className="text-emerald-600 text-sm font-semibold bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3">{success}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-brand-orange hover:bg-brand-orange-light text-white font-black py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md shadow-orange-200/50 active:scale-[0.98] disabled:opacity-70"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          {loading ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
};

// ── Main Settings Page ─────────────────────────────────────────────────────
type SettingsTab = 'App Features' | 'Notifications' | 'About' | 'Change Password' | 'Logout' | 'Delete Account';

const TABS: { label: SettingsTab; icon: React.ReactNode; danger?: boolean }[] = [
  { label: 'App Features', icon: <Sliders size={16} /> },
  { label: 'Notifications', icon: <Bell size={16} /> },
  { label: 'About', icon: <Info size={16} /> },
  { label: 'Change Password', icon: <Lock size={16} /> },
  { label: 'Logout', icon: <LogOut size={16} />, danger: true },
  { label: 'Delete Account', icon: <Trash2 size={16} />, danger: true },
];

export const SettingsPage = ({ userName, userEmail, onLogout }: SettingsPageProps) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('App Features');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleTabClick = (tab: SettingsTab) => {
    if (tab === 'Logout') { onLogout(); return; }
    if (tab === 'Delete Account') { setShowDeleteConfirm(true); return; }
    setActiveTab(tab);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'App Features': return <AppFeaturesTab />;
      case 'Notifications': return <NotificationsTab />;
      case 'About': return <AboutTab />;
      case 'Change Password': return <ChangePasswordTab />;
      default: return null;
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const userId = localStorage.getItem('current_user_id');
      if (userId) {
        await fetch('/api/delete_account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: userId })
        });
      }
    } catch (e) {
      console.error('Failed to delete account', e);
    } finally {
      setShowDeleteConfirm(false);
      onLogout();
    }
  };

  return (
    <div className="p-10 max-w-5xl mx-auto">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-1">Settings</h1>
        <p className="text-slate-400 font-medium">Manage your account and preferences.</p>
      </div>

      {/* Profile banner */}
      <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex items-center gap-5 mb-6">
        <div className="w-16 h-16 rounded-2xl bg-brand-orange flex items-center justify-center text-white font-black text-2xl shadow-md shadow-orange-200/50">
          {(userName || 'U')[0].toUpperCase()}
        </div>
        <div>
          <p className="font-black text-slate-900 text-lg">{userName}</p>
          <p className="text-slate-400 text-sm font-medium">{userEmail}</p>
        </div>
        <div className="ml-auto">
          <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 text-xs font-black tracking-wider uppercase">
            Active
          </span>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-12 gap-6">
        {/* Left: Menu */}
        <div className="col-span-4">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            {TABS.map((tab) => (
              <button
                key={tab.label}
                onClick={() => handleTabClick(tab.label)}
                className={`w-full flex items-center justify-between px-5 py-4 text-left transition-all duration-150 group border-b border-slate-50 last:border-0 ${
                  activeTab === tab.label && !tab.danger
                    ? 'bg-orange-50 text-brand-orange'
                    : tab.danger
                    ? 'text-rose-500 hover:bg-rose-50'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={activeTab === tab.label && !tab.danger ? 'text-brand-orange' : ''}>{tab.icon}</span>
                  <span className="font-semibold text-sm">{tab.label}</span>
                </div>
                {!tab.danger && (
                  <ChevronRight size={14} className={`transition-transform ${activeTab === tab.label ? 'text-brand-orange' : 'text-slate-300 group-hover:text-slate-500'}`} />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Content */}
        <div className="col-span-8">
          {renderContent()}
        </div>
      </div>

      {/* Delete Confirm Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl">
            <div className="w-14 h-14 bg-rose-100 rounded-2xl flex items-center justify-center mb-5">
              <Trash2 size={24} className="text-rose-500" />
            </div>
            <h3 className="text-xl font-black text-slate-900 mb-2">Delete Account</h3>
            <p className="text-slate-500 text-sm font-medium mb-6">
              This action is permanent and cannot be undone. All your health data will be erased.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-3 rounded-2xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                className="flex-1 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-sm transition-all shadow-md shadow-rose-200/50"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
