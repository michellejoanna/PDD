import { useState, useEffect } from 'react';
import { Eye, EyeOff, Heart, Loader2 } from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (userId: string, name: string, email: string) => void;
  onGoToSignup: () => void;
}

export const LoginPage = ({ onLoginSuccess, onGoToSignup }: LoginPageProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);

  // Fade-in on mount
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(t);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Submitting with:", { email, password });

    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: password.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Invalid email or password. Please try again.');
      } else {
        localStorage.setItem('current_user_id', data.user_id || data.id);
        localStorage.setItem('user_name', data.name || 'User');
        localStorage.setItem('user_email', email);
        onLoginSuccess(data.user_id || data.id, data.name || 'User', email);
      }
    } catch {
      setError('Unable to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#FAFAFA] flex flex-col items-center justify-center px-4 transition-all duration-1000 ease-out"
      style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(20px)' }}
    >
      {/* Logo Section - Positioned to align with Splash rising animation */}
      <div className="mb-12 flex flex-col items-center gap-4">
        <div className="w-16 h-16 bg-brand-orange rounded-2xl flex items-center justify-center shadow-xl shadow-orange-100/80">
          <Heart size={32} className="text-white fill-white" />
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
          Vita<span className="text-brand-orange">Sync</span>
        </h1>
      </div>

      {/* Login Card */}
      <div className="w-full max-w-[400px] bg-white p-10 rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100">
        <div className="text-center mb-10">
          <h2 className="text-2xl font-black text-slate-900">Welcome Back</h2>
          <p className="text-slate-400 mt-2 font-medium text-sm">Log in to sync your health data</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Email Address</label>
            <input
              type="email"
              data-testid="login-email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
              className="w-full px-5 py-4 rounded-2xl border border-slate-100 bg-slate-50 text-slate-900 font-semibold placeholder:text-slate-300 focus:outline-none focus:ring-4 focus:ring-brand-orange/10 focus:border-brand-orange transition-all"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Password</label>
            <div className="relative">
              <input
                data-testid="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full px-5 py-4 rounded-2xl border border-slate-100 bg-slate-50 text-slate-900 font-semibold placeholder:text-slate-300 focus:outline-none focus:ring-4 focus:ring-brand-orange/10 focus:border-brand-orange transition-all pr-14"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                data-testid="login-password-toggle"
                onClick={() => setShowPassword(p => !p)}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-brand-orange transition-colors"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="animate-shake">
              <p className="text-rose-500 text-xs font-bold bg-rose-50 border border-rose-100 rounded-xl px-4 py-3 text-center">
                {error}
              </p>
            </div>
          )}

          <button
            type="submit"
            data-testid="login-submit"
            disabled={loading}
            className="w-full bg-brand-orange hover:bg-brand-orange-light text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 transition-all duration-300 shadow-xl shadow-orange-200/50 active:scale-[0.97] disabled:opacity-70"
          >
            {loading ? <Loader2 size={22} className="animate-spin" /> : null}
            <span className="text-sm uppercase tracking-widest">{loading ? 'Verifying...' : 'Login Now'}</span>
          </button>
        </form>

        <p className="text-center text-slate-400 text-sm mt-8 font-bold">
          New here?{' '}
          <button
            type="button"
            data-testid="go-to-signup"
            onClick={onGoToSignup}
            className="text-brand-orange hover:text-brand-orange-light transition-colors underline underline-offset-4 decoration-2"
          >
            Create Account
          </button>
        </p>
      </div>
    </div>
  );
};
