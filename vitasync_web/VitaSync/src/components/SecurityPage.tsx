import React, { useState } from 'react';
import { Shield, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const SecurityPage = () => {
  const [step, setStep] = useState(1);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  
  const navigate = useNavigate();

  const handleVerifyCurrentPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
        setError('Please enter your current password.');
        return;
    }
    setError('');

    const userEmail = localStorage.getItem('user_email');
    if (!userEmail) {
        setError('Session expired. Please log in again.');
        return;
    }

    setLoading(true);
    try {
        // Use the /login proxy route to secretly and securely verify the password
        // without triggering the strict backend change_password validations early!
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: userEmail, password: currentPassword })
        });

        if (res.ok) {
            setError('');
            setStep(2); // Successfully verified, swap to Step 2
        } else {
            setError('Incorrect current password. Please try again.');
        }
    } catch (error) {
        console.error("Verification Error:", error);
        setError('Network error. Please check your connection.');
    } finally {
        setLoading(false);
    }
  };

  const handleSubmitNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) {
        setError('Please fill out all password fields.');
        return;
    }
    setError('');

    // Strict Frontend Regex (Must match the backend exactly)
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])[A-Za-z\d!@#$%^&*(),.?":{}|<>]{6,8}$/;

    if (!passwordRegex.test(newPassword)) {
        setError('New password must be 6-8 chars, with 1 uppercase, 1 lowercase, 1 number, and 1 special symbol.');
        return;
    }
    if (newPassword !== confirmPassword) {
        setError('New passwords do not match.');
        return;
    }

    const userId = localStorage.getItem('current_user_id');
    if (!userId) {
        setError('Session expired. Please log in again.');
        return;
    }

    setLoading(true);
    try {
        // Proxy route bypassing browser CORS
        const res = await fetch('/api/change_password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                user_id: parseInt(userId, 10), 
                current_password: currentPassword, 
                new_password: newPassword 
            })
        });

        if (res.ok) {
            setShowSuccessModal(true);
            return;
        }

        const data = await res.json().catch(() => ({}));
        setError(data.message || 'Failed to update password.');

    } catch (error) {
        console.error("Submission Error Caught:", error);
        setError('Update failed due to a network or server error.');
    } finally {
        setLoading(false);
    }
  };

  return (
    <div className="flex-1 bg-slate-50 min-h-screen p-4 md:p-10 flex flex-col items-center" data-testid="security-page">
      <div className="w-full max-w-lg mt-10">
          <div className="bg-white rounded-[2.5rem] p-10 md:p-12 shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden relative">
              
              {/* Step 2 Back Button */}
              {step === 2 && (
                  <button 
                      onClick={() => { setStep(1); setError(''); setNewPassword(''); setConfirmPassword(''); }}
                      className="absolute top-8 left-8 text-slate-400 hover:text-brand-orange flex items-center gap-2 font-bold text-xs uppercase tracking-widest transition-colors"
                  >
                      <ArrowLeft size={16} /> Back
                  </button>
              )}

              <div className={`flex items-center gap-4 mb-8 ${step === 2 ? 'mt-8' : ''}`}>
                  <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-500 shrink-0">
                      <Shield size={32} />
                  </div>
                  <div>
                      <h1 className="text-3xl font-black text-slate-900 tracking-tight">Security</h1>
                      <p className="text-slate-500 font-medium mt-1">Change your account password</p>
                  </div>
              </div>

              {error && (
                <div className="bg-rose-50 border border-rose-100 text-rose-600 px-6 py-4 rounded-2xl flex items-center gap-3 mb-6 animate-shake">
                  <AlertCircle size={20} className="shrink-0" />
                  <span className="font-bold text-sm">{error}</span>
                </div>
              )}

              {/* Step 1: Verify Current Password */}
              {step === 1 && (
                  <form onSubmit={handleVerifyCurrentPassword} className="space-y-6 animate-fade-in">
                      <div className="space-y-2.5">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1 block">Current Password</label>
                          <div className="relative">
                              <input 
                                  type={showCurrent ? "text" : "password"} 
                                  value={currentPassword}
                                  onChange={(e) => setCurrentPassword(e.target.value)}
                                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-slate-900 pr-12"
                                  required
                              />
                              <button 
                                  type="button" 
                                  onClick={() => setShowCurrent(!showCurrent)}
                                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                              >
                                  {showCurrent ? <EyeOff size={20} /> : <Eye size={20} />}
                              </button>
                          </div>
                      </div>
                      
                      <button 
                          type="submit" 
                          disabled={loading || !currentPassword}
                          className="w-full bg-slate-900 hover:bg-black text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 transition-all duration-300 shadow-xl shadow-slate-200 active:scale-[0.98] disabled:opacity-70 mt-4"
                      >
                          {loading ? <Loader2 className="animate-spin w-5 h-5" /> : <>Verify Identity <ArrowRight size={20} /></>}
                      </button>
                  </form>
              )}

              {/* Step 2: New Password */}
              {step === 2 && (
                  <form onSubmit={handleSubmitNewPassword} className="space-y-6 animate-fade-in">
                      <div className="space-y-2.5">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1 block">New Password</label>
                          <div className="relative">
                              <input 
                                  type={showNew ? "text" : "password"} 
                                  value={newPassword}
                                  onChange={(e) => setNewPassword(e.target.value)}
                                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 pr-12"
                                  required
                              />
                              <button 
                                  type="button" 
                                  onClick={() => setShowNew(!showNew)}
                                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                              >
                                  {showNew ? <EyeOff size={20} /> : <Eye size={20} />}
                              </button>
                          </div>
                          <p className="text-xs text-slate-400 font-medium ml-2">Must be 6-8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char.</p>
                      </div>

                      <div className="space-y-2.5">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1 block">Confirm New Password</label>
                          <div className="relative">
                              <input 
                                  type={showConfirm ? "text" : "password"} 
                                  value={confirmPassword}
                                  onChange={(e) => setConfirmPassword(e.target.value)}
                                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 pr-12"
                                  required
                              />
                              <button 
                                  type="button" 
                                  onClick={() => setShowConfirm(!showConfirm)}
                                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                              >
                                  {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
                              </button>
                          </div>
                      </div>
                      
                      <button 
                          type="submit" 
                          disabled={loading || !newPassword || !confirmPassword}
                          className="w-full bg-brand-orange hover:bg-brand-orange-light text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 transition-all duration-300 shadow-xl shadow-orange-200/50 active:scale-[0.98] disabled:opacity-70 mt-4"
                      >
                          {loading ? <Loader2 className="animate-spin w-5 h-5" /> : <>Update Password <CheckCircle2 size={20} /></>}
                      </button>
                  </form>
              )}
          </div>
      </div>

      {showSuccessModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fade-in">
              <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl flex flex-col items-center text-center border border-slate-100 transform transition-all scale-100">
                  {/* Success Checkmark Icon */}
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mb-6 shadow-inner">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                  </div>

                  <h3 className="text-2xl font-extrabold text-slate-900 mb-2">Success!</h3>
                  <p className="text-slate-500 font-medium mb-8">
                      Your password has been securely updated.
                  </p>

                  {/* Close & Navigate Back Button */}
                  <button 
                      onClick={() => navigate(-1)} 
                      className="w-full py-3.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors duration-200"
                  >
                      Close & Return
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};
