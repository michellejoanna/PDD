import React, { useState, useEffect, useRef } from 'react';
import { 
  User, Camera, Calendar, Phone, Ruler, Weight, 
  MapPin, Globe, Loader2, Save, ArrowLeft, Heart,
  ChevronDown, CheckCircle2, AlertCircle
} from 'lucide-react';

interface ProfileData {
  username: string;
  full_name: string;
  phone: string;
  height: string;
  weight: string;
  dob: string;
  gender: string;
  nationality: string;
  region: string;
  profile_image: string;
}

const initialProfile: ProfileData = {
  username: '',
  full_name: '',
  phone: '',
  height: '',
  weight: '',
  dob: '',
  gender: '',
  nationality: '',
  region: '',
  profile_image: '',
};

export const ProfilePage = () => {
  const [profile, setProfile] = useState<ProfileData>(initialProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  
  const [dobDay, setDobDay] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobYear, setDobYear] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const userId = localStorage.getItem('current_user_id');

  useEffect(() => {
    if (!userId || userId === 'undefined' || userId === 'null' || userId === 'dev_user_123') {
      setLoading(false);
      setError("User session not found. Please log in again.");
      return;
    }
    fetchProfile();
  }, [userId]);

  const fetchProfile = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/get_profile?user_id=${userId}`);
      if (!res.ok) throw new Error('Failed to fetch profile');
      const profileData = await res.json();
      
      try {
        if (profileData.dob && typeof profileData.dob === 'string' && profileData.dob.includes('/')) {
          const parts = profileData.dob.split('/');
          setDobDay(parts[0] || '');
          setDobMonth(parts[1] || '');
          setDobYear(parts[2] || '');
        } else {
          setDobDay(''); setDobMonth(''); setDobYear('');
        }
      } catch (e) {
        console.warn('DOB parsing error:', e);
      }
      
      setProfile({
        ...initialProfile,
        ...profileData,
        username: profileData.username || '',
        full_name: profileData.full_name || '',
        phone: profileData.phone || '',
        height: profileData.height || '',
        weight: profileData.weight || '',
        dob: profileData.dob || '',
        gender: profileData.gender || '',
        nationality: profileData.nationality || '',
        region: profileData.region || '',
        profile_image: profileData.profile_image || '',
      });

      if (profileData.profile_image) {
        const imageUrl = profileData.profile_image.startsWith('http') 
          ? profileData.profile_image 
          : '/api/' + profileData.profile_image;
        setImagePreview(imageUrl);
      }
    } catch (err) {
      setError('Could not load profile data. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof ProfileData, value: string) => {
    setProfile(prev => ({ ...prev, [field]: value }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess('');

    const userId = localStorage.getItem('current_user_id');
    if (!userId || userId === 'null' || userId === 'undefined') {
      setError("Authentication Error: Missing User ID. Please log out and log back in.");
      setSaving(false);
      return;
    }

    const formData = new FormData();
    
    formData.append('user_id', userId.toString());
    formData.append('username', profile.username || '');
    formData.append('full_name', profile.full_name || '');
    formData.append('phone', profile.phone || '');
    
    formData.append('height', (profile.height && profile.height !== '') ? profile.height.toString() : '0');
    formData.append('weight', (profile.weight && profile.weight !== '') ? profile.weight.toString() : '0');
    
    if (dobDay && dobMonth && dobYear && dobDay !== 'Day' && dobMonth !== 'Month' && dobYear !== 'Year') {
      formData.append('dob', `${dobDay}/${dobMonth}/${dobYear}`);
    } else {
      formData.append('dob', '');
    }
    
    formData.append('gender', profile.gender || '');
    formData.append('nationality', profile.nationality || '');
    formData.append('region', profile.region || '');
    
    if (imageFile) {
      formData.append('profile_image', imageFile);
    }

    console.log("--- INITIATING PROFILE SAVE ---");
    for (let [key, value] of formData.entries()) {
        console.log(`${key}: '${value}'`);
    }

    try {
      const res = await fetch('/api/update_profile', {
        method: 'POST',
        body: formData,
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok) {
        let errorMsg = 'Failed to update profile. Please try again.';
        if (resData && resData.error) errorMsg = resData.error;
        else if (resData && resData.message) errorMsg = resData.message;
        throw new Error(errorMsg);
      }
      
      setSuccess(resData.message || 'Profile updated successfully!');
      setTimeout(() => setSuccess(''), 4000);
      fetchProfile(); 
    } catch (err: any) {
      setError(err.message || 'Failed to save changes. Please try again.');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // UI Helpers
  const days = Array.from({ length: 31 }, (_, i) => (i + 1).toString().padStart(2, '0'));
  const months = [
    { v: '01', l: 'January' }, { v: '02', l: 'February' }, { v: '03', l: 'March' },
    { v: '04', l: 'April' }, { v: '05', l: 'May' }, { v: '06', l: 'June' },
    { v: '07', l: 'July' }, { v: '08', l: 'August' }, { v: '09', l: 'September' },
    { v: '10', l: 'October' }, { v: '11', l: 'November' }, { v: '12', l: 'December' }
  ];
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 1950 + 1 }, (_, i) => (currentYear - i).toString());


  const parsedYear = parseInt(dobYear);
  const age = (!isNaN(parsedYear) && parsedYear >= 1900 && parsedYear <= new Date().getFullYear()) 
    ? new Date().getFullYear() - parsedYear 
    : null;

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 min-h-screen">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-brand-orange animate-spin" />
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Syncing Profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-slate-50 min-h-screen p-4 md:p-10">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
          
          {/* Header Section */}
          <div className="p-8 md:p-12 border-b border-slate-50 flex flex-col md:flex-row items-center gap-8">
            <div className="relative group">
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-slate-50 overflow-hidden bg-slate-100 shadow-inner flex items-center justify-center transition-transform duration-500 group-hover:scale-105">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User size={64} className="text-slate-300" />
                )}
              </div>
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-2 right-2 w-10 h-10 bg-brand-orange hover:bg-brand-orange-light text-white rounded-full flex items-center justify-center shadow-lg transition-all duration-300 active:scale-90 hover:rotate-12"
              >
                <Camera size={20} />
              </button>
              <input type="file" ref={fileInputRef} onChange={handleImageChange} className="hidden" accept="image/*" />
            </div>

            <div className="text-center md:text-left space-y-2">
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <h1 data-testid="profile-page" className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">My Profile</h1>
                {age !== null ? (
                  <span className="bg-orange-50 text-brand-orange text-xs font-black px-3 py-1 rounded-full border border-orange-100 w-fit mx-auto md:mx-0">
                    {age} YEARS OLD
                  </span>
                ) : (
                  <span className="bg-slate-50 text-slate-400 text-xs font-black px-3 py-1 rounded-full border border-slate-200 w-fit mx-auto md:mx-0">
                    -- YEARS OLD
                  </span>
                )}

              </div>
              <p className="text-slate-400 font-medium text-base md:text-lg max-w-md">
                Update your personal health details and biometric data.
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="p-8 md:p-12 space-y-10">
            {error && (
              <div className="bg-rose-50 border border-rose-100 text-rose-600 px-6 py-4 rounded-2xl flex items-center gap-3 animate-shake">
                <AlertCircle size={20} />
                <span className="font-bold text-sm">{error}</span>
              </div>
            )}
            {success && (
              <div className="bg-emerald-50 border border-emerald-100 text-emerald-600 px-6 py-4 rounded-2xl flex items-center gap-3 animate-fade-in">
                <CheckCircle2 size={20} />
                <span className="font-bold text-sm">{success}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Username */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <User size={12} className="text-brand-orange" />
                  Username
                </label>
                <input
                  type="text"
                  value={profile.username}
                  onChange={(e) => handleInputChange('username', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Full Name */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <User size={12} className="text-brand-orange" />
                  Full Name
                </label>
                <input
                  type="text"
                  value={profile.full_name}
                  onChange={(e) => handleInputChange('full_name', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Date of Birth */}
              <div className="space-y-2.5 md:col-span-2">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <Calendar size={12} className="text-brand-orange" />
                  Date of Birth
                </label>
                <div className="grid grid-cols-3 gap-4">
                  <div className="relative">
                    <select 
                      value={dobDay} 
                      onChange={e => setDobDay(e.target.value)}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 appearance-none pr-10"
                    >
                      <option value="">Day</option>
                      {days.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" size={16} />
                  </div>
                  <div className="relative">
                    <select 
                      value={dobMonth} 
                      onChange={e => setDobMonth(e.target.value)}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 appearance-none pr-10"
                    >
                      <option value="">Month</option>
                      {months.map(m => <option key={m.v} value={m.v}>{m.l}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" size={16} />
                  </div>
                  <div className="relative">
                    <select 
                      value={dobYear} 
                      onChange={e => setDobYear(e.target.value)}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 appearance-none pr-10"
                    >
                      <option value="">Year</option>
                      {years.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" size={16} />
                  </div>
                </div>
              </div>

              {/* Gender */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <ChevronDown size={12} className="text-brand-orange" />
                  Gender
                </label>
                <div className="relative">
                  <select
                    value={profile.gender}
                    onChange={(e) => handleInputChange('gender', e.target.value)}
                    className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900 appearance-none pr-12 cursor-pointer"
                  >
                    <option value="" disabled hidden>Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={18} />
                </div>
              </div>

              {/* Phone */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <Phone size={12} className="text-brand-orange" />
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Height */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <Ruler size={12} className="text-brand-orange" />
                  Height (cm)
                </label>
                <input
                  type="number"
                  value={profile.height}
                  onChange={(e) => handleInputChange('height', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Weight */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <Weight size={12} className="text-brand-orange" />
                  Weight (kg)
                </label>
                <input
                  type="number"
                  value={profile.weight}
                  onChange={(e) => handleInputChange('weight', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Nationality */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <Globe size={12} className="text-brand-orange" />
                  Nationality
                </label>
                <input
                  type="text"
                  value={profile.nationality}
                  onChange={(e) => handleInputChange('nationality', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>

              {/* Region */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                  <MapPin size={12} className="text-brand-orange" />
                  Region
                </label>
                <input
                  type="text"
                  value={profile.region}
                  onChange={(e) => handleInputChange('region', e.target.value)}
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-transparent focus:bg-white focus:border-brand-orange focus:ring-4 focus:ring-brand-orange/10 outline-none transition-all font-semibold text-slate-900"
                />
              </div>
            </div>

            <div className="pt-6 border-t border-slate-50 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full md:w-auto bg-brand-orange hover:bg-brand-orange-light text-white font-black px-12 py-5 rounded-2xl flex items-center justify-center gap-3 transition-all duration-300 shadow-xl shadow-orange-200/50 active:scale-[0.97] disabled:opacity-70 group"
              >
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                <span className="text-sm uppercase tracking-widest">{saving ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
