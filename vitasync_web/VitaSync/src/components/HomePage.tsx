import React, { useState, useEffect } from 'react';
import { Flame, Droplet, Zap, Activity, Utensils } from 'lucide-react';
import { type HomeData } from '../types';
import { SleepRecoveryChart } from './SleepRecoveryChart';

export const HomePage = ({
  data,
  loading,
  onUnlockBMI,
}: {
  data: HomeData;
  loading: boolean;
  onUnlockBMI: () => void;
}) => {
  // 1. Smart Hydration Tracker
  const todayWaterKey = 'water_' + new Date().toISOString().slice(0, 10);
  const [waterLogged, setWaterLogged] = useState(0);

  const [macros, setMacros] = useState({ p: 0, c: 0, f: 0, loaded: false });
  const [profile, setProfile] = useState<any>(null);
  const [blueprintData, setBlueprintData] = useState<any>(null);

  const userId = localStorage.getItem('current_user_id');

  useEffect(() => {
    if (!userId || userId === 'undefined' || userId === 'null' || userId === 'dev_user_123') return;
    const fetchMacrosAndProfile = async () => {
      try {
        const res = await fetch(`/api/get_blueprint?user_id=${userId}&dev_offset=0`);
        if (res.ok) {
          const blueprint = await res.json();
          setBlueprintData(blueprint);
          setMacros({ loaded: true, p: 0, c: 0, f: 0 }); // the logic below calculates this synchronously
        } else {
          setMacros({ p: 0, c: 0, f: 0, loaded: true });
        }

        const profileRes = await fetch(`/api/get_profile?user_id=${userId}`);
        if (profileRes.ok) setProfile(await profileRes.json());
      } catch (err) {
        setMacros({ p: 0, c: 0, f: 0, loaded: true });
        console.error(err);
      }
    };
    fetchMacrosAndProfile();
  }, []);

  useEffect(() => {
    const savedWater = localStorage.getItem(todayWaterKey);
    if (savedWater) {
      setWaterLogged(parseInt(savedWater, 10));
    } else {
      setWaterLogged(0);
    }
  }, [todayWaterKey]);

  const handleWaterClick = (index: number) => {
    // Clicking a drop fills up to that drop (index + 1)
    // Clicking the currently highest filled drop un-fills it (allows undo)
    const newAmount = waterLogged === index + 1 ? index : index + 1;
    setWaterLogged(newAmount);
    localStorage.setItem(todayWaterKey, newAmount.toString());
  };

  // Safe Hydration Math
  const userWeight = profile?.weight ? parseFloat(profile.weight) : 70; // Fallback to 70kg
  const targetMl = userWeight * 35;
  const targetGlasses = Math.max(4, Math.round(targetMl / 250));

  // --- 1. STRICT FIX: Unified Aggregation Logic ---
  const todayKey = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const todayKeyFormatted = new Date().toISOString().slice(0, 10); // YYYY-MM-DD format check

  // 1. Sync Intake & Macros (Matches Nutrition Page EXACTLY)
  // The Nutrition page doesn't fetch a third endpoint, it uses blueprintData.logged_foods
  const allowedTypes = ['breakfast', 'lunch', 'dinner'];
  const strictMeals = (blueprintData?.nutrition_plan || []).filter((meal: any) => 
    allowedTypes.includes((meal.meal_type || '').toLowerCase())
  ).slice(0, 3);

  const completedMeals = strictMeals.filter((m: any) => (blueprintData?.logged_foods || []).includes(m.food));

  let calcIntake = completedMeals.reduce((sum: number, m: any) => sum + (parseFloat(m.calories) || 0), 0);
  if (calcIntake === 0) calcIntake = Number(data.calories || 0);
  
  // NutritionPage uses these exact macro ratios based on intake:
  let p = Math.round((calcIntake * 0.3) / 4);
  let c = Math.round((calcIntake * 0.5) / 4);
  let f = Math.round((calcIntake * 0.2) / 9);

  let calcBurn = 0;
  const workoutLogs = blueprintData?.workout_history || blueprintData?.workout_logs || blueprintData?.fitness_plan || [];

  // 2. Sync Active Burn (Matches Fitness Page)
  workoutLogs.forEach((log: any) => {
    const logDate = String(log.date || "").replace(/-/g, '');
    if (logDate === todayKey || log.date === todayKeyFormatted) {
      calcBurn += parseFloat(log.calories_burned || 0);
    }
  });

  const netCalories = calcIntake - calcBurn;
  const totalMacros = p + c + f;
  
  // Safe Math Fallbacks to prevent NaN
  const safeIntake = calcIntake || 0;
  const safeBurn = calcBurn || 0;
  const safeNet = netCalories || 0;
  const safeTotalMacros = totalMacros || 0;
  
  p = p || 0;
  c = c || 0;
  f = f || 0;

  // SVG Math (Radius 40, Circumference ~251)
  const circ = 251.2;
  const pStroke = safeTotalMacros ? (p / safeTotalMacros) * circ : 0;
  const cStroke = safeTotalMacros ? (c / safeTotalMacros) * circ : 0;
  const fStroke = safeTotalMacros ? (f / safeTotalMacros) * circ : 0;
  const cOffset = circ - pStroke;
  const fOffset = circ - pStroke - cStroke;

  let energyCardStyle = "bg-white border-2 border-slate-100 text-slate-900";
  let energyText = `${safeIntake} kcal Consumed`;
  let energyCaption = `${safeNet} kcal Net`;
  let energyTextColor = "text-slate-900";
  let energySubtitleColor = "text-slate-500";
  
  if (safeNet < 0) {
      energyText = `${safeIntake} kcal Consumed`;
      energyCaption = `${Math.abs(safeNet)} kcal Deficit`;
      energyTextColor = "text-slate-900";
  }

  // 4. BMI Status
  const bmiStatus = data?.health_status || "Calculating...";
  const healthScore = data?.health_score || 0;
  
  let bmiColor = 'text-green-500';
  let bmiRingColor = 'stroke-green-500';
  
  if (healthScore < 50) { bmiColor = 'text-red-500'; bmiRingColor = 'stroke-red-500'; }
  else if (healthScore < 75) { bmiColor = 'text-yellow-500'; bmiRingColor = 'stroke-yellow-500'; }

  const bmiPercent = Math.min(Math.max((healthScore) / 100 * 100, 0), 100);
  const bmiDashoffset = 251.2 - (251.2 * bmiPercent) / 100;

  const isProfileComplete = profile?.height && profile?.weight && (profile?.dob || profile?.birth_date);

  // 5. Dynamic Daily Streak
  const streak = data?.streak || 0;

  // 7. Today's Activity Feed (Combine Food & Workout Logs)
  const todaysFood = completedMeals.map((log: any) => ({
      id: `food-${log.id || Math.random()}`,
      type: 'food',
      title: log.food || log.food_name || 'Logged Meal',
      calories: parseFloat(log.calories || 0),
      time: log.time || 'Logged Today'
  }));

  const todaysWorkouts = workoutLogs
      .filter((log: any) => {
          const logDate = String(log.date || "").replace(/-/g, '');
          return logDate === todayKey || log.date === todayKeyFormatted;
      })
      .map((log: any) => ({
          id: `workout-${log.id || Math.random()}`,
          type: 'workout',
          title: log.exercise_type || log.exercise || 'Completed Workout',
          calories: parseFloat(log.calories_burned || 0),
          time: 'Logged Today'
      }));

  const activityFeed = [...todaysWorkouts, ...todaysFood].reverse();

  if (!data) return <div className="flex h-screen items-center justify-center text-slate-400">Loading Dashboard...</div>;

  if (loading) {
    return (
      <main className="flex-1 p-10 flex items-center justify-center min-h-[80vh]">
         <div className="flex flex-col items-center gap-4">
           <Zap className="text-brand-orange animate-pulse w-12 h-12" />
           <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Loading Dashboard...</p>
         </div>
      </main>
    );
  }

  return (
    <main className="flex-1 p-6 md:p-10 overflow-y-auto animate-in fade-in duration-500">
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-1.5">Health Analytics</h1>
          <p className="text-slate-400 font-medium text-base">
            Comprehensive overview of your daily performance and metabolic health.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-7">
        
        {/* Top Row: BMI & Streak */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          
          {/* Dynamic BMI Gauge OR Welcome Banner */}
          {!isProfileComplete ? (
            <div className="lg:col-span-5 bg-orange-50 border-2 border-brand-orange/20 rounded-[2.5rem] p-8 flex flex-col justify-center items-center text-center shadow-sm">
              <Activity className="text-brand-orange w-12 h-12 mb-4" />
              <h2 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">Welcome!</h2>
              <p className="text-slate-600 font-medium text-sm mb-6 max-w-xs">Please complete your Profile to unlock your dashboard.</p>
              <button 
                onClick={onUnlockBMI} 
                className="px-6 py-3 bg-brand-orange text-white font-bold rounded-xl shadow-md hover:bg-brand-orange-light transition-all active:scale-95"
              >
                Complete Profile
              </button>
            </div>
          ) : (
            <div className="lg:col-span-5 bg-white rounded-[2.5rem] p-8 shadow-sm border border-slate-100 flex items-center gap-8 relative overflow-hidden">
              <div className="absolute -right-6 -top-6 opacity-5 pointer-events-none">
                <Activity size={180} />
              </div>
              <div className="relative w-32 h-32 flex-shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" fill="none" className="stroke-slate-100" strokeWidth="12" />
                  <circle 
                    cx="50" cy="50" r="40" fill="none" 
                    className={`${bmiRingColor} transition-all duration-1000 ease-out`}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray="251.2"
                    strokeDashoffset={bmiDashoffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-slate-800 tracking-tighter leading-none">{healthScore}</span>
                  <span className="text-[9px] font-bold text-slate-400 uppercase">SCORE</span>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Health Status</p>
                <h2 className={`text-2xl font-black tracking-tight mb-2 ${bmiColor}`}>{bmiStatus}</h2>
              </div>
            </div>
          )}

          {/* Dynamic Daily Streak */}
          <div className="lg:col-span-7 bg-slate-900 rounded-[2.5rem] p-8 shadow-2xl shadow-slate-200 text-white flex items-center justify-between relative overflow-hidden">
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-orange-500/20 rounded-2xl flex items-center justify-center border border-orange-500/30">
                  <Flame className="text-orange-500" size={24} />
                </div>
                <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest">Consistency</p>
              </div>
              <h2 className="text-4xl font-black tracking-tight mb-2">
                {streak} Days of Consistent Logging
              </h2>
              <p className="text-slate-400 font-medium">Keep the fire burning. You're building an unstoppable habit.</p>
            </div>
            <div className="absolute right-0 top-0 bottom-0 w-1/2 opacity-20 pointer-events-none bg-gradient-to-l from-orange-500/40 to-transparent flex items-center justify-end pr-10">
              <Flame size={140} className="text-orange-500 blur-sm" />
            </div>
          </div>
        </div>

        {/* Analytics Row: Deficit, Macros, Hydration */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          
          {/* Smart Energy Deficit */}
          <div className={`rounded-[2.5rem] p-8 flex flex-col justify-between transition-all duration-500 ${energyCardStyle}`}>
            <div>
              <p className={`text-[10px] font-black uppercase tracking-widest mb-2 opacity-80 ${energySubtitleColor}`}>Daily Energy</p>
              <h3 data-testid="dashboard-calories" className={`text-4xl font-black tracking-tighter leading-none mb-3 ${energyTextColor}`}>{energyText}</h3>
              <p className={`text-sm font-medium ${energySubtitleColor}`}>{energyCaption}</p>
            </div>
            <div className="mt-6 flex items-center gap-4">
              <div className="flex-1 bg-black/10 h-2 rounded-full overflow-hidden">
                <div className="bg-current h-full rounded-full" style={{ width: `${Math.min(100, (safeIntake / 2000) * 100)}%` }} />
              </div>
              <span className="text-xs font-bold opacity-80">{safeIntake} / 2000 kcal</span>
            </div>
            <div className="mt-2 text-xs font-medium text-slate-400">
               Active Burn: {safeBurn} kcal
            </div>
          </div>

          {/* Macro Doughnut Chart */}
          <div className="bg-white rounded-[2.5rem] p-8 shadow-sm border border-slate-100 flex flex-col items-center justify-center relative">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest absolute top-8 left-8">Macros</p>
            {safeTotalMacros > 0 ? (
              <>
                <div className="relative w-32 h-32 mt-4">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    {/* Base empty ring */}
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#f1f5f9" strokeWidth="12" />
                    {/* Protein */}
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#EF4444" strokeWidth="16" strokeDasharray={`${pStroke} ${circ}`} strokeDashoffset={0} />
                    {/* Carbs */}
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#EAB308" strokeWidth="16" strokeDasharray={`${cStroke} ${circ}`} strokeDashoffset={cOffset} />
                    {/* Fats */}
                    <circle cx="50" cy="50" r="40" fill="none" stroke="#3B82F6" strokeWidth="16" strokeDasharray={`${fStroke} ${circ}`} strokeDashoffset={fOffset} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-black text-slate-800">{Math.round(safeTotalMacros)}g</span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">TOTAL</span>
                  </div>
                </div>
                <div className="flex items-center gap-4 mt-6 w-full justify-center">
                  <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-red-500"/><span className="text-xs font-bold text-slate-600">{Math.round(p)}g P</span></div>
                  <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-yellow-500"/><span className="text-xs font-bold text-slate-600">{Math.round(c)}g C</span></div>
                  <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-blue-500"/><span className="text-xs font-bold text-slate-600">{Math.round(f)}g F</span></div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center mt-6">
                <Utensils className="text-slate-200 mb-2" size={32} />
                <p className="text-sm font-bold text-slate-400">Log meals to view macros</p>
              </div>
            )}
          </div>

          {/* Smart Hydration Tracker */}
          <div className="bg-blue-50 rounded-[2.5rem] p-8 shadow-sm border border-blue-100 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Hydration</p>
                <Droplet className="text-blue-500" size={18} />
              </div>
              <h3 className="text-3xl font-black text-slate-800 tracking-tighter mb-1">
                {waterLogged * 250} ml / {((targetGlasses * 250) / 1000).toFixed(2)} L
              </h3>
              <p className="text-sm font-medium text-blue-600/80">
                ({waterLogged} of {targetGlasses} glasses)
              </p>
            </div>
            
            <div className="flex flex-wrap gap-2 mt-6">
              {Array.from({ length: targetGlasses }).map((_, idx) => {
                const isFilled = idx < waterLogged;
                return (
                  <button 
                    key={idx}
                    onClick={() => handleWaterClick(idx)}
                    className="cursor-pointer transition-transform active:scale-75 hover:scale-110"
                  >
                    <Droplet 
                      size={24} 
                      className={`transition-colors duration-300 ${isFilled ? 'fill-blue-500 text-blue-500' : 'fill-white text-blue-200'}`} 
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Daily health metrics" data-testid="dashboard-health-metrics">
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Steps</p>
            <p className="mt-2 text-2xl font-black text-slate-900" data-testid="dashboard-steps">{Number(data.daily_steps || data.steps_count || 0).toLocaleString()}</p>
          </div>
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Sleep</p>
            <p className="mt-2 text-2xl font-black text-slate-900" data-testid="dashboard-sleep">{Math.floor((data.sleep_mins || 0) / 60)}h {(data.sleep_mins || 0) % 60}m</p>
          </div>
          <div className="bg-white border border-slate-100 rounded-2xl p-5">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Workout</p>
            <p className="mt-2 text-2xl font-black text-slate-900" data-testid="dashboard-workout">{Number(data.workout_mins || 0)} min</p>
          </div>
        </section>

        {/* Bottom row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 pb-10">
          <div className="col-span-full bg-white rounded-3xl p-8 border border-slate-100 shadow-sm flex flex-col h-96">
              <div className="flex justify-between items-center mb-6 shrink-0 border-b border-slate-100 pb-4">
                  <div>
                      <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">Today's Activity</h3>
                      <p className="text-sm text-slate-500 mt-1 font-medium">Your logged meals and workouts.</p>
                  </div>
                  <div className="text-brand-orange bg-orange-50 px-4 py-1.5 rounded-full text-sm font-bold flex items-center gap-2">
                      {activityFeed.length} Items
                  </div>
              </div>

              {/* Scrollable Feed Area */}
              <div className="flex-grow overflow-y-auto pr-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                  {activityFeed.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-slate-400">
                          <svg className="w-12 h-12 mb-3 opacity-20" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>
                          <p className="font-medium">No activity logged today yet.</p>
                      </div>
                  ) : (
                      activityFeed.map((activity) => (
                          <div key={activity.id} className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:bg-white hover:shadow-sm transition-all duration-200">
                              <div className="flex items-center gap-5">
                                  {/* Dynamic Icon based on type */}
                                  <div className={`p-3.5 rounded-xl flex items-center justify-center ${activity.type === 'food' ? 'bg-orange-100 text-brand-orange' : 'bg-emerald-100 text-emerald-500'}`}>
                                      {activity.type === 'food' ? (
                                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                                      ) : (
                                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                      )}
                                  </div>
                                  <div>
                                      <h4 className="text-slate-800 font-bold capitalize text-lg">{activity.title}</h4>
                                      <span className="text-sm text-slate-500 font-medium">{activity.time}</span>
                                  </div>
                              </div>
                              <div className={`font-black text-lg ${activity.type === 'food' ? 'text-slate-600' : 'text-emerald-500'}`}>
                                  {activity.type === 'food' ? '+' : '-'}{activity.calories} kcal
                              </div>
                          </div>
                      ))
                  )}
              </div>
          </div>
        </div>
      </div>
    </main>
  );
};
