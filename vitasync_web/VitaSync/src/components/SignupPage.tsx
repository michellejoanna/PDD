import { useState } from 'react';
import { Eye, EyeOff, Heart, Loader2, CheckCircle2, XCircle } from 'lucide-react';

interface SignupPageProps {
  onSignupSuccess: (userId: string, name: string, email: string) => void;
  onGoToLogin: () => void;
}

const NAME_REGEX = /^[a-zA-Z\s]+$/;
const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])[A-Za-z\d!@#$%^&*(),.?":{}|<>]{6,8}$/;

interface CheckItemProps {
  label: string;
  valid: boolean;
}

const CheckItem = ({ label, valid }: CheckItemProps) => (
  <div className="flex items-center gap-2">
    {valid
      ? <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
      : <XCircle size={14} className="text-rose-400 flex-shrink-0" />}
    <span className={`text-xs font-medium ${valid ? 'text-emerald-600' : 'text-slate-500'}`}>{label}</span>
  </div>
);

export const SignupPage = ({ onSignupSuccess, onGoToLogin }: SignupPageProps) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({ fullName: false, email: false, password: false, confirm: false });

  // Password checklist
  const checks = {
    length: password.length >= 6 && password.length <= 8,
    caseAndLower: /(?=.*[a-z])(?=.*[A-Z])/.test(password),
    numberSpecial: /(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/.test(password),
    noSpaces: password.length > 0 && !/\s/.test(password),
  };

  const nameError = touched.fullName && !NAME_REGEX.test(fullName) ? 'Only letters allowed (no spaces).' : '';
  const emailError = touched.email && !EMAIL_REGEX.test(email) ? 'Must be a gmail.com, saveetha.com, or mail.com address.' : '';
  const passwordError = touched.password && !PASSWORD_REGEX.test(password) ? 'Password does not meet requirements.' : '';
  const confirmError = touched.confirm && password !== confirmPassword ? 'Passwords do not match.' : '';

  const isFormValid =
    NAME_REGEX.test(fullName) &&
    EMAIL_REGEX.test(email) &&
    PASSWORD_REGEX.test(password) &&
    password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Set all fields to touched so errors show up immediately
    setTouched({ fullName: true, email: true, password: true, confirm: true });

    console.log("Signup Debug:", { 
      fullName: `"${fullName}"`, 
      email: `"${email}"`, 
      passwordLength: password.length, 
      confirmLength: confirmPassword.length 
    });

    // Explicit checks for each field
    if (!fullName || fullName.trim().length === 0) {
      setError("Full Name is required.");
      return;
    }
    if (!email || email.trim().length === 0) {
      setError("Email address is required.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }
    if (!confirmPassword) {
      setError("Please confirm your password.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // Check regex-based validity
    const isNowValid = 
      NAME_REGEX.test(fullName.trim()) && 
      EMAIL_REGEX.test(email.trim()) && 
      PASSWORD_REGEX.test(password);

    if (!isNowValid) {
      setError('Please ensure all fields meet the requirements shown in red.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name: fullName.trim(),
          fullName: fullName.trim(), 
          full_name: fullName.trim(),
          email: email.trim(), 
          password: password.trim() 
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setError('Email already exists! Please login.');
      } else if (!res.ok) {
        setError(data.message || 'Signup failed. Please try again.');
      } else {
        const userId = data.user_id || data.id;
        const userName = data.fullName || data.name || fullName;
        localStorage.setItem('current_user_id', userId);
        localStorage.setItem('user_name', userName);
        localStorage.setItem('user_email', email);
        onSignupSuccess(userId, userName, email);
      }
    } catch {
      setError('Unable to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center px-4 py-12 overflow-y-auto">
      {/* Logo Section */}
      <div className="mb-10 flex flex-col items-center gap-3">
        <div className="w-14 h-14 bg-brand-orange rounded-2xl flex items-center justify-center shadow-xl shadow-orange-100/80">
          <Heart size={28} className="text-white fill-white" />
        </div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Vita<span className="text-brand-orange">Sync</span>
        </h1>
      </div>

      <div className="w-full max-w-[440px] bg-white p-10 rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-black text-slate-900">Create Account</h2>
          <p className="text-slate-400 mt-2 font-medium text-sm">Start your journey to optimal health</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Full Name</label>
            <input
              type="text"
              data-testid="signup-name"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, fullName: true }))}
              placeholder="Your name"
              className={`w-full px-5 py-4 rounded-2xl border transition-all font-semibold focus:outline-none focus:ring-4 ${nameError ? 'border-rose-100 bg-rose-50 text-rose-900 focus:ring-rose-100' : 'border-slate-100 bg-slate-50 text-slate-900 focus:ring-brand-orange/10 focus:border-brand-orange'}`}
            />
            {nameError && <p className="text-rose-500 text-[10px] font-bold mt-1.5 ml-2 uppercase tracking-wider">{nameError}</p>}
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Email Address</label>
            <input
              type="email"
              data-testid="signup-email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, email: true }))}
              placeholder="you@email.com"
              className={`w-full px-5 py-4 rounded-2xl border transition-all font-semibold focus:outline-none focus:ring-4 ${emailError ? 'border-rose-100 bg-rose-50 text-rose-900 focus:ring-rose-100' : 'border-slate-100 bg-slate-50 text-slate-900 focus:ring-brand-orange/10 focus:border-brand-orange'}`}
            />
            {emailError && <p className="text-rose-500 text-[10px] font-bold mt-1.5 ml-2 uppercase tracking-wider">{emailError}</p>}
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Password</label>
            <div className="relative">
              <input
                data-testid="signup-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                onBlur={() => setTouched(t => ({ ...t, password: true }))}
                placeholder="••••••••"
                className={`w-full px-5 py-4 rounded-2xl border transition-all font-semibold focus:outline-none focus:ring-4 pr-14 ${passwordError ? 'border-rose-100 bg-rose-50 text-rose-900 focus:ring-rose-100' : 'border-slate-100 bg-slate-50 text-slate-900 focus:ring-brand-orange/10 focus:border-brand-orange'}`}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                data-testid="signup-password-toggle"
                onClick={() => setShowPassword(p => !p)}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-brand-orange transition-colors"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            {(password.length > 0 || touched.password) && (
              <div className="mt-4 bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2">
                <CheckItem label="6–8 Characters" valid={checks.length} />
                <CheckItem label="1 Upper & 1 Lowercase" valid={checks.caseAndLower} />
                <CheckItem label="Number & Special Char" valid={checks.numberSpecial} />
                <CheckItem label="No Spaces Allowed" valid={checks.noSpaces} />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 ml-1">Confirm Password</label>
            <div className="relative">
              <input
                data-testid="signup-confirm"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                onBlur={() => setTouched(t => ({ ...t, confirm: true }))}
                placeholder="••••••••"
                className={`w-full px-5 py-4 rounded-2xl border transition-all font-semibold focus:outline-none focus:ring-4 pr-14 ${confirmError ? 'border-rose-100 bg-rose-50 text-rose-900 focus:ring-rose-100' : 'border-slate-100 bg-slate-50 text-slate-900 focus:ring-brand-orange/10 focus:border-brand-orange'}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm(p => !p)}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-brand-orange transition-colors"
              >
                {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            {confirmError && <p className="text-rose-500 text-[10px] font-bold mt-1.5 ml-2 uppercase tracking-wider">{confirmError}</p>}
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
            data-testid="signup-submit"
            disabled={loading}
            className="w-full bg-brand-orange hover:bg-brand-orange-light text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 transition-all duration-300 shadow-xl shadow-orange-200/50 active:scale-[0.97] disabled:opacity-70 mt-2"
          >
            {loading && <Loader2 size={22} className="animate-spin" />}
            <span className="text-sm uppercase tracking-widest">{loading ? 'Creating...' : 'Create Account'}</span>
          </button>
        </form>

        <p className="text-center text-slate-400 text-sm mt-8 font-bold">
          Already a member?{' '}
          <button 
            type="button"
            data-testid="go-to-login"
            onClick={onGoToLogin} 
            className="text-brand-orange hover:text-brand-orange-light transition-colors underline underline-offset-4 decoration-2"
          >
            Login Now
          </button>
        </p>
      </div>
    </div>
  );
};
