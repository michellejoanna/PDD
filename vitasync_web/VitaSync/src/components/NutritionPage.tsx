import React, { useState, useEffect } from 'react';
import { 
  Utensils, Flame, CheckCircle2, Loader2, 
  Wind, Target, ChevronRight, X, Activity, HeartPulse,
  Scale, Calendar, AlertCircle, Trash2, Trophy, Sparkles,
  MessageSquare, History, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Meal {
  id: string;
  food: string;
  description: string;
  time: string;
  calories: number;
  macros?: { p: number; c: number; f: number };
  meal_type?: string;
}

interface BlueprintData {
  consumed_calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  nutrition_plan: Meal[];
  logged_foods: string[];
  goal_type?: string;
  target_weight?: string;
  needs_checkin?: boolean;
}

type PageState = 'loading' | 'profile_locked' | 'goal_setup' | 'active' | 'lockout' | 'victory';

interface NutritionPageProps {
  onGoToProfile: () => void;
}

export const NutritionPage = ({ onGoToProfile }: NutritionPageProps) => {
  const [state, setState] = useState<PageState>('loading');
  const [data, setData] = useState<BlueprintData | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [activeGoal, setActiveGoal] = useState<any>(null);

  const [victory, setVictory] = useState(false);
  const [showFeasibilityModal, setShowFeasibilityModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [feasibilityLoading, setFeasibilityLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [goal, setGoal] = useState('');
  const [target, setTarget] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [checkInReport, setCheckInReport] = useState('');
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [showBreathing, setShowBreathing] = useState(false);
  const [logError, setLogError] = useState('');

  const userId = localStorage.getItem('current_user_id');

  useEffect(() => {
    if (!userId || userId === 'undefined' || userId === 'null' || userId === 'dev_user_123') {
      return;
    }
    fetchInitialData();
  }, [userId]);

  const fetchInitialData = async () => {
    setState('loading');
    try {
      const [goalRes, profileRes, blueprintRes] = await Promise.all([
        fetch(`/api/get_active_goal?user_id=${userId}`).catch(() => null),
        fetch(`/api/get_profile?user_id=${userId}`).catch(() => null),
        fetch(`/api/get_blueprint?user_id=${userId}&dev_offset=0`).catch(() => null)
      ]);

      if (!profileRes || !profileRes.ok) {
        throw new Error('Failed to fetch profile data');
      }

      const profileData = await profileRes.json();
      
      let blueprintData = null;
      if (blueprintRes && blueprintRes.ok) {
          blueprintData = await blueprintRes.json();
      }
      
      let validActiveGoal = null;
      if (goalRes && goalRes.ok) {
          const goalData = await goalRes.json();
          if (goalData.status === 'success') {
              validActiveGoal = goalData;
              setActiveGoal(goalData);
          } else {
              setActiveGoal(null);
          }
      } else {
          setActiveGoal(null);
      }

      setProfile(profileData);
      setData(blueprintData);

      if (validActiveGoal?.is_achieved) {
        setVictory(true);
        setState('victory');
        return;
      }

      const isProfileComplete = profileData?.height && profileData?.weight && (profileData?.dob || profileData?.birth_date);
      
      if (!isProfileComplete) {
        setState('profile_locked');
      } else if (!validActiveGoal || !blueprintData || !blueprintData.nutrition_plan || blueprintData.nutrition_plan.length === 0) {
        setState('goal_setup');
      } else if (blueprintData.needs_checkin) {
        setState('lockout');
      } else {
        setState('active');
      }
    } catch (err) {
      console.error('Fetch Error:', err);
      setState('goal_setup');
    }
  };

  const handleCheckFeasibility = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeasibilityLoading(true);
    try {
      const res = await fetch('/api/check_feasibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          goal_type: goal,
          target: target,
          start_date: new Date().toISOString().split('T')[0]
        })
      });

      const result = await res.json();
      if (result.is_feasible) {
        setShowFeasibilityModal(false);
        setShowConfirmModal(true);
      } else {
        alert(result.feedback || result.message || "Goal might not be feasible with current metrics. Try a different target.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFeasibilityLoading(false);
    }
  };

  const handleFinalConfirm = async () => {
    if (confirmText.toLowerCase() === 'yes') {
      localStorage.setItem('vitaSyncGoal', goal);
      localStorage.setItem('vitaSyncTarget', target);
      setShowConfirmModal(false);
      await fetchInitialData();
    }
  };

  const handleCancelGoal = async () => {
    if (deleteConfirm.toLowerCase() === 'delete') {
      setActionLoading(true);
      try {
        const res = await fetch('/api/cancel_goal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: userId })
        });
        if (res.ok) {
          localStorage.removeItem('vitaSyncGoal');
          localStorage.removeItem('vitaSyncTarget');
          setData(null);
          setVictory(false);
          setShowDeleteModal(false);
          setState('goal_setup');
          setGoal('');
          setTarget('');
          setConfirmText('');
          setDeleteConfirm('');
        }
      } catch (err) {
        console.error(err);
      } finally {
        setActionLoading(false);
      }
    }
  };

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await fetch('/api/weekly_update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          user_id: userId,
          report: checkInReport 
        })
      });
      const result = await res.json();
      if (result.goal_achieved) {
        setVictory(true);
        setState('victory');
      } else {
        await fetchInitialData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogMeal = (meal: Meal) => {
    setSelectedMeal(meal);
    setShowLogModal(true);
    setImageFile(null);
    setLogError('');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageFile || !selectedMeal) return;

    setAnalyzing(true);
    const formData = new FormData();
    formData.append('user_id', userId);
    formData.append('image', imageFile);
    formData.append('expected_food', selectedMeal.food);

    try {
      const res = await fetch('/api/analyze_food', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 429 || errData.error === 'quota_exceeded') {
          setLogError("AI Limit Reached: Daily quota exceeded. Please try again tomorrow.");
        } else if (errData.error === 'mismatch' || errData.message?.includes('mismatch')) {
          setLogError("Food Mismatch: The uploaded image does not match the requested blueprint meal. Please upload the correct dish.");
        } else {
          setLogError(errData.error || errData.message || "Failed to analyze food. Please try again or check network.");
        }
        return;
      }
      
      setShowLogModal(false);
      await fetchInitialData();
    } catch (err) {
      console.error(err);
      setLogError('Failed to analyze food. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const renderContent = () => {
    if (showBreathing) {
      return <BreathingScreen onBack={() => setShowBreathing(false)} />;
    }

    switch (state) {
      case 'loading':
        return (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh]">
            <Loader2 className="w-12 h-12 text-brand-orange animate-spin mb-4" />
            <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Synchronizing VitaSync...</p>
          </div>
        );

      case 'profile_locked':
        return (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
            <div className="w-24 h-24 bg-orange-100 rounded-[2.5rem] flex items-center justify-center mb-8 shadow-xl shadow-orange-100/50">
              <Activity className="text-brand-orange w-12 h-12" />
            </div>
            <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">Profile Incomplete</h1>
            <p className="text-slate-500 font-medium max-w-md mb-10 leading-relaxed">
              Please complete your profile parameters to generate your health blueprint.
            </p>
            <button 
              onClick={onGoToProfile}
              className="px-10 py-5 bg-brand-orange text-white font-black rounded-3xl shadow-2xl shadow-orange-200 hover:bg-brand-orange-light transition-all active:scale-95 flex items-center gap-3"
            >
              Update Profile <ChevronRight size={20} />
            </button>
          </div>
        );

      case 'goal_setup':
        return (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
            <div className="w-24 h-24 bg-orange-100 rounded-[2.5rem] flex items-center justify-center mb-8 shadow-xl shadow-orange-100/50">
              <HeartPulse className="text-brand-orange w-12 h-12" />
            </div>
            <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">Your Personal Coach Awaits</h1>
            <p className="text-slate-500 font-medium max-w-md mb-10 leading-relaxed">
              Your profile is ready. Now, let's define your destination to generate your optimized nutrition blueprint.
            </p>
            <button 
              onClick={() => setShowFeasibilityModal(true)}
              className="px-10 py-5 bg-brand-orange text-white font-black rounded-3xl shadow-2xl shadow-orange-200 hover:bg-brand-orange-light transition-all active:scale-95 flex items-center gap-3"
            >
              Set Your Health Goal <Target size={20} />
            </button>
          </div>
        );

      case 'lockout':
        return (
          <div className="max-w-xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="bg-slate-900 rounded-[3rem] p-10 text-white text-center shadow-2xl shadow-slate-200">
              <div className="w-20 h-20 bg-brand-orange/20 rounded-full flex items-center justify-center text-brand-orange mx-auto mb-6">
                <AlertCircle size={48} />
              </div>
              <h1 className="text-3xl font-black mb-3">Week Complete!</h1>
              <p className="text-slate-400 font-medium">Your schedule is locked. AI calibration is mandatory.</p>
            </div>

            <div className="bg-white rounded-[3rem] p-10 shadow-xl border border-slate-100">
              <form onSubmit={handleSubmitCheckIn} className="space-y-8">
                <div className="space-y-4">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Weekly AI Check-In Report</label>
                  <textarea 
                    placeholder="How was your week? Any concerns or changes needed? (e.g., 'Make it non-veg')"
                    value={checkInReport}
                    onChange={(e) => setCheckInReport(e.target.value)}
                    className="w-full h-40 p-6 bg-slate-50 border-2 border-transparent focus:border-brand-orange focus:bg-white rounded-[2rem] text-slate-900 font-bold outline-none transition-all resize-none placeholder:text-slate-300"
                    required
                  />
                </div>

                <div className="bg-orange-50 border border-orange-100 rounded-2xl p-6 flex items-start gap-4">
                  <AlertCircle className="text-brand-orange shrink-0" size={24} />
                  <p className="text-slate-700 font-medium text-sm">
                    <span className="font-black text-brand-orange block mb-1 uppercase tracking-widest text-[10px]">Important</span>
                    Please update your weight in the Profile tab before submitting for an accurate recalibration!
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="w-full bg-brand-orange hover:bg-brand-orange-light text-white font-black py-6 rounded-[2rem] flex items-center justify-center gap-3 transition-all shadow-2xl shadow-orange-100 disabled:opacity-30"
                >
                  {actionLoading ? <Loader2 className="animate-spin" size={24} /> : <>Submit & Recalibrate <ChevronRight size={20} /></>}
                </button>
              </form>
            </div>
          </div>
        );

      case 'victory':
        return (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in zoom-in duration-700">
            <div className="relative mb-10">
              <div className="w-32 h-32 bg-emerald-100 rounded-[3rem] flex items-center justify-center shadow-2xl shadow-emerald-100">
                <Trophy className="text-emerald-500 w-16 h-16" />
              </div>
              <motion.div 
                animate={{ scale: [1, 1.2, 1] }} 
                transition={{ repeat: Infinity, duration: 2 }}
                className="absolute -top-4 -right-4 w-12 h-12 bg-white rounded-full shadow-lg flex items-center justify-center text-brand-orange"
              >
                <Sparkles size={24} />
              </motion.div>
            </div>
            <h1 className="text-5xl font-black text-slate-900 mb-4 tracking-tighter">Goal Achieved!</h1>
            <p className="text-slate-500 font-medium max-w-sm mb-10 text-lg leading-relaxed">
              Incredible work! You've successfully completed your metabolic phase. Ready for the next milestone?
            </p>
            <button 
              onClick={() => setShowDeleteModal(true)}
              className="px-12 py-6 bg-slate-900 text-white font-black rounded-3xl shadow-2xl hover:bg-black transition-all active:scale-95 flex items-center gap-3 uppercase tracking-widest text-xs"
            >
              Start a New Goal <Target size={20} />
            </button>
          </div>
        );

      case 'active':
        if (!data) return null;

        // Filter out AI-hallucinated snacks. Keep only core meals, max 3.
        const allowedTypes = ['breakfast', 'lunch', 'dinner'];
        const strictMeals = data?.nutrition_plan?.filter(meal => 
          allowedTypes.includes((meal.meal_type || '').toLowerCase())
        ).slice(0, 3) || [];

        const completedMeals = strictMeals.filter(m => (data.logged_foods || []).includes(m.food));
        const activeCals = completedMeals.reduce((sum, m) => sum + (m.calories || 0), 0);
        const activeProtein = Math.round((activeCals * 0.3) / 4);
        const activeCarbs = Math.round((activeCals * 0.5) / 4);

        const calorieProgress = Math.min((activeCals / 2000) * 100, 100);
        const proteinProgress = Math.min((activeProtein / 120) * 100, 100);
        const carbsProgress = Math.min((activeCarbs / 150) * 100, 100);

        return (
          <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
              {/* ACTIVE PROTOCOL CARD */}
              <div className="bg-slate-900 rounded-3xl p-6 shadow-lg border border-slate-800 flex items-center gap-5 relative overflow-hidden">
                  {/* Decorative background glow */}
                  <div className="absolute -right-10 -top-10 w-40 h-40 bg-brand-orange/10 rounded-full blur-3xl pointer-events-none"></div>

                  <div className="w-14 h-14 bg-slate-800/80 rounded-2xl flex items-center justify-center shrink-0 border border-slate-700/50 z-10">
                      <svg className="w-7 h-7 text-brand-orange" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                  </div>

                  <div className="z-10">
                      <div className="text-brand-orange text-xs font-bold tracking-wider uppercase mb-1">
                          Active Protocol
                      </div>
                      <h2 className="text-white text-2xl font-extrabold capitalize">
                          {activeGoal?.goal_type ? `${activeGoal.goal_type} • ${activeGoal.target_value}${activeGoal.goal_type.toLowerCase().includes('weight') ? 'kg' : ''}` : 'Health Goal • Target Unset'}
                      </h2>
                  </div>
              </div>

              {/* Breathing Card */}
              <div 
                onClick={() => setShowBreathing(true)}
                className="w-full bg-purple-50 border border-purple-100 rounded-[2.5rem] p-8 flex items-center justify-between group cursor-pointer hover:bg-purple-100 transition-all shadow-sm"
              >
                <div className="flex items-center gap-5">
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-brand-purple shadow-sm shrink-0">
                    <Wind size={32} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-brand-purple uppercase tracking-widest mb-1">Stress Relief & Focus</p>
                    <p className="text-slate-900 font-black text-xl">Mindful Breathing</p>
                  </div>
                </div>
                <ChevronRight className="text-brand-purple/40 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </div>

            {/* Macro Summary - CLICKABLE TO DELETE */}
            <div 
              onClick={() => setShowDeleteModal(true)}
              className="bg-white rounded-[2.5rem] p-10 shadow-xl shadow-slate-100 border border-slate-100 cursor-pointer group hover:border-brand-orange/30 transition-all relative"
            >
              <div className="absolute top-10 right-10 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="bg-rose-50 p-3 rounded-xl text-rose-500 flex items-center gap-2 font-black text-[10px] uppercase tracking-widest">
                  <Trash2 size={16} /> Wipe & Restart
                </div>
              </div>

              <div className="flex items-center justify-between mb-10">
                <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
                  Macro Summary
                  <span className="w-2 h-2 bg-brand-orange rounded-full" />
                </h2>
                <div className="flex items-center gap-2 text-slate-400 font-bold text-sm">
                  <Calendar size={16} /> Today
                </div>
              </div>

              <div className="space-y-10">
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <p className="font-bold text-slate-500 uppercase tracking-[0.15em] text-xs">Daily Calories</p>
                    <p className="font-black text-slate-900 text-2xl">
                      {activeCals} <span className="text-slate-300 text-base font-bold">/ 2000 kcal</span>
                    </p>
                  </div>
                  <div className="h-5 bg-slate-50 rounded-full overflow-hidden border border-slate-100 p-1">
                    <div 
                      className="h-full bg-brand-orange rounded-full transition-all duration-1000 shadow-[0_0_15px_rgba(255,107,0,0.4)]" 
                      style={{ width: `${calorieProgress}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="flex justify-between items-end mb-3">
                      <p className="font-bold text-slate-500 uppercase tracking-widest text-[11px]">Protein</p>
                      <p className="font-black text-slate-800">
                        {activeProtein}g <span className="text-slate-300 text-xs">/ 120g</span>
                      </p>
                    </div>
                    <div className="h-3 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                      <div 
                        className="h-full bg-orange-700 rounded-full transition-all duration-1000" 
                        style={{ width: `${proteinProgress}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-end mb-3">
                      <p className="font-bold text-slate-500 uppercase tracking-widest text-[11px]">Carbs</p>
                      <p className="font-black text-slate-800">
                        {activeCarbs}g <span className="text-slate-300 text-xs">/ 150g</span>
                      </p>
                    </div>
                    <div className="h-3 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                      <div 
                        className="h-full bg-yellow-500 rounded-full transition-all duration-1000" 
                        style={{ width: `${carbsProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Today's Blueprint */}
            <div className="space-y-6 pb-20">
              <div className="flex items-center justify-between px-2">
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">Today's Blueprint</h2>
                <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400">
                  <Utensils size={20} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {strictMeals.map((meal, idx) => {
                  const isLogged = (data?.logged_foods || []).includes(meal.food);
                  
                  // Time-based deadline logic
                  let mealState: 'COMPLETED' | 'PENDING' | 'MISSED' = 'PENDING';
                  if (isLogged) {
                    mealState = 'COMPLETED';
                  } else {
                    const [time, modifier] = meal.time.split(' ');
                    let [hours, minutes] = time.split(':').map(Number);
                    if (modifier === 'PM' && hours < 12) hours += 12;
                    if (modifier === 'AM' && hours === 12) hours = 0;
                    
                    const mealTime = new Date();
                    mealTime.setHours(hours, minutes, 0, 0);
                    
                    if (new Date() > mealTime) {
                      mealState = 'MISSED';
                    }
                  }

                  return (
                    <div 
                      key={idx}
                      className={`group bg-white p-6 rounded-[2rem] border-2 transition-all duration-300 flex flex-col md:flex-row items-center gap-6 ${
                        mealState === 'COMPLETED' 
                          ? 'border-emerald-100 bg-emerald-50/20' 
                          : mealState === 'MISSED'
                          ? 'border-rose-200 bg-rose-50/10 opacity-80'
                          : 'border-slate-50 hover:border-brand-orange hover:shadow-2xl hover:shadow-orange-100/50'
                      }`}
                    >
                      <div className={`w-20 h-20 rounded-2xl flex items-center justify-center flex-shrink-0 transition-all duration-500 ${
                        mealState === 'COMPLETED' 
                          ? 'bg-emerald-100 text-emerald-600 scale-110' 
                          : mealState === 'MISSED'
                          ? 'bg-rose-100 text-rose-500'
                          : 'bg-slate-50 text-slate-300 group-hover:bg-orange-50 group-hover:text-brand-orange'
                      }`}>
                        {mealState === 'COMPLETED' ? <CheckCircle2 size={40} /> : <Utensils size={40} />}
                      </div>

                      <div className="flex-1 text-center md:text-left min-w-0">
                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 mb-2">
                          <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${
                            mealState === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : mealState === 'MISSED' ? 'bg-rose-100 text-rose-700' : 'bg-orange-100 text-brand-orange'
                          }`}>
                            {meal.time}
                          </span>
                          <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1 rounded-full text-slate-500">
                            <Flame size={12} className="fill-current" />
                            <span className="text-[10px] font-black">{meal.calories} kcal</span>
                          </div>
                        </div>
                        <h3 className={`text-xl font-black text-slate-900 mb-1 ${mealState === 'COMPLETED' ? 'line-through text-slate-400 opacity-60' : mealState === 'MISSED' ? 'line-through text-rose-900/40' : ''}`}>
                          {meal.food}
                        </h3>
                        <p className={`text-sm font-medium text-slate-400 line-clamp-2 ${mealState === 'COMPLETED' ? 'line-through opacity-40' : mealState === 'MISSED' ? 'line-through opacity-30' : ''}`}>
                          {meal.description}
                        </p>
                      </div>

                      {mealState === 'PENDING' && (
                        <button 
                          onClick={() => handleLogMeal(meal)}
                          className="w-full md:w-auto px-8 py-4 bg-brand-orange hover:bg-brand-orange-light text-white font-black text-xs uppercase tracking-[0.2em] rounded-2xl shadow-lg shadow-orange-100 transition-all hover:-translate-y-1 active:translate-y-0"
                        >
                          Log Meal
                        </button>
                      )}
                      
                      {mealState === 'COMPLETED' && (
                        <div className="flex items-center gap-2 text-emerald-600 font-black text-xs uppercase tracking-widest">
                          <CheckCircle2 size={16} /> Completed
                        </div>
                      )}

                      {mealState === 'MISSED' && (
                        <div className="text-rose-500 font-black text-xs uppercase tracking-widest flex flex-col items-center md:items-end gap-1">
                          <span className="bg-rose-500 text-white px-3 py-1 rounded-lg">MISSED - CALORIES LOST</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="flex-1 bg-brand-offwhite min-h-screen p-4 md:p-10">
      <AnimatePresence mode="wait">
        <motion.div
          key={state}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.4 }}
          className="h-full"
        >
          {renderContent()}
        </motion.div>
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl z-[150] flex items-center justify-center p-4">
          <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="bg-white w-full max-w-md rounded-[3rem] p-10 text-center">
            <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 size={40} />
            </div>
            <h3 className="text-3xl font-black text-slate-900 mb-2">Wipe & Restart?</h3>
            <p className="text-slate-500 font-medium mb-8">This will permanently delete your current blueprint and goal data. This action cannot be undone.</p>
            <div className="space-y-6">
              <input 
                type="text" 
                placeholder="Type 'delete' to confirm"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                className="w-full px-6 py-5 bg-slate-50 border-2 border-slate-100 focus:border-rose-500 focus:bg-white rounded-2xl text-center font-black outline-none transition-all"
              />
              <div className="flex gap-4">
                <button onClick={() => setShowDeleteModal(false)} className="flex-1 py-4 font-black text-slate-400">Cancel</button>
                <button 
                  onClick={handleCancelGoal}
                  disabled={deleteConfirm.toLowerCase() !== 'delete' || actionLoading}
                  className="flex-[2] bg-rose-500 text-white font-black py-4 rounded-2xl shadow-xl shadow-rose-200 disabled:opacity-20"
                >
                  {actionLoading ? <Loader2 className="animate-spin mx-auto" size={20} /> : "Wipe Goal"}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Feasibility Modal */}
      {showFeasibilityModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xl z-[100] flex items-center justify-center p-4">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white w-full max-w-lg rounded-[3rem] p-10 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-brand-orange" />
            <div className="flex justify-between items-center mb-10">
              <div>
                <h3 className="text-3xl font-black text-slate-900 tracking-tight">Set Your Goal</h3>
                <p className="text-slate-400 font-medium text-sm mt-1">Our AI will check feasibility instantly.</p>
              </div>
              <button onClick={() => setShowFeasibilityModal(false)} className="p-3 hover:bg-slate-50 rounded-2xl text-slate-300 hover:text-slate-600 transition-colors">
                <X size={24} />
              </button>
            </div>
            <form onSubmit={handleCheckFeasibility} className="space-y-8">
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Primary Goal</label>
                  <div className="relative group">
                    <Target className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-orange transition-colors" size={20} />
                    <input 
                      type="text" placeholder="e.g., Lose Weight, Build Muscle"
                      value={goal} onChange={(e) => setGoal(e.target.value)}
                      className="w-full pl-14 pr-6 py-5 bg-slate-50 border-2 border-transparent focus:border-brand-orange focus:bg-white rounded-2xl text-slate-900 font-bold outline-none transition-all"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Target Weight (kg)</label>
                  <div className="relative group">
                    <Scale className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-orange transition-colors" size={20} />
                    <input 
                      type="text" placeholder="e.g., 75"
                      value={target} onChange={(e) => setTarget(e.target.value)}
                      className="w-full pl-14 pr-6 py-5 bg-slate-50 border-2 border-transparent focus:border-brand-orange focus:bg-white rounded-2xl text-slate-900 font-bold outline-none transition-all"
                      required
                    />
                  </div>
                </div>
              </div>
              <button type="submit" disabled={feasibilityLoading || !goal || !target} className="w-full bg-slate-900 hover:bg-black text-white font-black py-6 rounded-[2rem] flex items-center justify-center gap-3 transition-all shadow-2xl disabled:opacity-30 group">
                {feasibilityLoading ? <Loader2 className="animate-spin" size={24} /> : <><span>Run Feasibility Check</span><ChevronRight size={20} /></>}
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-brand-orange/90 backdrop-blur-2xl z-[110] flex items-center justify-center p-4">
          <motion.div initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bg-white w-full max-w-md rounded-[3rem] p-12 text-center">
            <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mx-auto mb-8">
              <CheckCircle2 size={48} />
            </div>
            <h3 className="text-3xl font-black text-slate-900 mb-4 tracking-tight">Goal Achievable!</h3>
            <p className="text-slate-500 font-medium mb-10 leading-relaxed">Shall I create your Master Blueprint? This will calibrate your meals and macros perfectly.<span className="block mt-4 text-slate-900 font-black">Type 'yes' to proceed.</span></p>
            <div className="space-y-6">
              <input type="text" placeholder="Type 'yes' or 'no'" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="w-full px-6 py-5 bg-slate-50 border-2 border-slate-100 focus:border-brand-orange focus:bg-white rounded-2xl text-center text-xl font-black outline-none transition-all" />
              <div className="flex gap-4">
                <button onClick={() => setShowConfirmModal(false)} className="flex-1 py-5 rounded-2xl font-black text-slate-400">Cancel</button>
                <button onClick={handleFinalConfirm} disabled={confirmText.toLowerCase() !== 'yes'} className="flex-[2] bg-brand-orange text-white font-black py-5 rounded-2xl shadow-xl disabled:opacity-20 transition-all">Generate Blueprint</button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Log Meal Modal */}
      {showLogModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xl z-[100] flex items-center justify-center p-4">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white w-full max-w-md rounded-[3rem] p-10 text-center relative overflow-hidden">
            <div className="flex justify-between items-center mb-8 text-left">
              <div><h3 className="text-2xl font-black text-slate-900 tracking-tight">Log {selectedMeal?.food}</h3><p className="text-slate-400 font-medium text-xs mt-1">AI Scan & Verify</p></div>
              <button onClick={() => setShowLogModal(false)} className="p-2 hover:bg-slate-50 rounded-xl text-slate-300"><X size={24} /></button>
            </div>
            <form onSubmit={handleAnalyze} className="space-y-8">
              <div className="bg-orange-50 border border-orange-100 rounded-2xl p-6 text-left"><p className="text-[10px] font-black text-brand-orange uppercase tracking-widest mb-1">Instruction</p><p className="text-slate-900 font-bold text-sm">Please take a clear photo of your meal to verify nutrients.</p></div>
              {logError && <div className="text-rose-600 bg-rose-50 p-4 rounded-xl font-bold text-sm text-left">{logError}</div>}
              <div className="space-y-4">
                <input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] || null)} className="w-full text-sm text-slate-500 file:mr-4 file:py-3 file:px-6 file:rounded-2xl file:border-0 file:text-xs file:font-black file:bg-brand-orange file:text-white hover:file:bg-brand-orange-light cursor-pointer" required />
              </div>
              <button type="submit" disabled={analyzing || !imageFile} className="w-full bg-slate-900 hover:bg-black text-white font-black py-5 rounded-2xl flex items-center justify-center gap-3 transition-all disabled:opacity-30">
                {analyzing ? <><Loader2 className="animate-spin" size={20} /><span className="uppercase tracking-widest text-xs">Analyzing with AI...</span></> : <><Activity size={20} /><span className="uppercase tracking-widest text-xs">Analyze & Verify</span></>}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

const BreathingScreen = ({ onBack }: { onBack: () => void }) => {
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(105); // 1:45
  const [phase, setPhase] = useState("Ready to begin");

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isSessionActive) {
      setPhase("BREATHE IN...");
      // Must use functional state update to avoid stale closures!
      interval = setInterval(() => {
        setPhase(prev => prev === "BREATHE IN..." ? "BREATHE OUT..." : "BREATHE IN...");
      }, 5000);
    } else {
      setPhase("Ready to begin");
    }
    return () => clearInterval(interval);
  }, [isSessionActive]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isSessionActive && timeRemaining > 0) {
      timer = setInterval(() => {
        setTimeRemaining(prev => {
          if (prev <= 1) {
            setIsSessionActive(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isSessionActive, timeRemaining]);

  const toggleSession = () => {
    if (isSessionActive) {
      setIsSessionActive(false);
      setTimeRemaining(105);
      setPhase("Ready to begin");
    } else {
      setIsSessionActive(true);
      setTimeRemaining(105);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  let orbClass = "scale-100 opacity-80 shadow-none";
  if (isSessionActive) {
    if (phase === "BREATHE IN...") {
      orbClass = "scale-[1.5] shadow-[0_0_100px_rgba(249,115,22,0.6)]";
    } else if (phase === "BREATHE OUT...") {
      orbClass = "scale-[0.8] shadow-[0_0_20px_rgba(249,115,22,0.3)]";
    }
  }

  return (
    <div className="fixed inset-0 bg-slate-900 z-[200] flex flex-col items-center justify-between p-10 animate-in fade-in duration-500">
      {/* Header */}
      <div className="w-full flex items-center">
        <button 
          onClick={onBack}
          className="text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft size={32} />
        </button>
      </div>

      {/* Lotus Animation */}
      <div className="relative flex flex-col items-center justify-center flex-1 w-full">
        
        {/* Typography */}
        <h2 className="absolute top-10 text-3xl font-light tracking-[0.2em] text-slate-200 transition-opacity duration-1000 text-center z-10">
          {phase}
        </h2>

        {/* The Glowing Orb */}
        <div 
          className={`w-48 h-48 rounded-full bg-gradient-to-tr from-brand-orange to-amber-400 transition-all duration-[5000ms] ease-in-out ${orbClass}`}
        />
      </div>

      {/* Glassmorphism Controls */}
      <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700/50 rounded-3xl p-6 mb-8 w-11/12 max-w-sm mx-auto flex flex-col items-center">
        <div className="text-4xl font-extralight text-white font-mono mb-6">
          {formatTime(timeRemaining)}
        </div>

        <button 
          onClick={toggleSession}
          className={`w-full py-4 rounded-xl font-bold uppercase tracking-widest transition-all active:scale-95 ${
            !isSessionActive 
              ? "bg-brand-orange text-white" 
              : "bg-transparent border border-brand-orange text-brand-orange"
          }`}
        >
          {isSessionActive ? 'END SESSION' : 'START SESSION'}
        </button>
      </div>
    </div>
  );
};
