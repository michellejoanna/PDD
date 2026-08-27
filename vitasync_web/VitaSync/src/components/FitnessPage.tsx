import React, { useState, useEffect, useRef } from 'react';
import {
  Dumbbell, Play, CheckCircle2, Loader2,
  ChevronRight, X, Activity, Timer, Flame,
  Trophy, Calendar, AlertCircle, Target, Sparkles,
  ArrowRight, Pause, Square, Minus, Volume2, VolumeX
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Exercise {
  name: string;
  target_reps: number | string;
}

interface FitnessPlanDay {
  day: string;
  exercises: Exercise[];
}

interface BlueprintData {
  fitness_plan: any[];
  workout_history: any[];
  days_active: number;
  needs_checkin?: boolean;
}

interface FitnessPageProps {
  onGoToNutrition: () => void;
  onGoToProfile: () => void;
}

type PageState = 'loading' | 'profile_locked' | 'empty_plan' | 'active' | 'lockout' | 'victory';

interface ExerciseDemoInfo {
  name: string;
  category: string;
  muscles: string;
  steps: string[];
  tips: string;
}

const EXERCISE_DEMO_LIBRARY: Record<string, ExerciseDemoInfo> = {
  'jumping jacks': {
    name: 'Jumping Jacks',
    category: 'Cardio & Full Body',
    muscles: 'Calves, Deltoids, Core',
    steps: [
      'Stand upright with feet together and arms at your sides.',
      'Jump up while spreading legs shoulder-width apart and raising arms overhead.',
      'Jump back to starting position quickly with light landings.'
    ],
    tips: 'Keep core engaged and land softly on the balls of your feet.'
  },
  'squats': {
    name: 'Squats',
    category: 'Lower Body Strength',
    muscles: 'Quadriceps, Glutes, Hamstrings',
    steps: [
      'Stand with feet shoulder-width apart, toes slightly turned out.',
      'Inhale as you bend knees and lower hips back like sitting into a chair.',
      'Lower until thighs are parallel to floor, keeping chest up.',
      'Drive through heels to return to standing position.'
    ],
    tips: 'Ensure knees stay aligned over toes and do not cave inward.'
  },
  'push-ups': {
    name: 'Push-ups',
    category: 'Upper Body Power',
    muscles: 'Pectorals, Triceps, Anterior Deltoids',
    steps: [
      'Start in a high plank position with hands slightly wider than shoulders.',
      'Lower chest towards floor by bending elbows at a 45-degree angle.',
      'Push firmly through palms back up to full extension.'
    ],
    tips: 'Maintain a straight line from head to heels; avoid arching lower back.'
  },
  'russian twists': {
    name: 'Russian Twists',
    category: 'Core & Obliques',
    muscles: 'Obliques, Rectus Abdominis',
    steps: [
      'Sit on floor, knees bent, feet lifted slightly off ground.',
      'Lean torso back 45 degrees into a V-sit posture.',
      'Twist torso slowly side to side, touching hands to floor near hips.'
    ],
    tips: 'Rotate from torso rather than swinging arms for maximum oblique activation.'
  },
  'high knees': {
    name: 'High Knees',
    category: 'Cardio & Conditioning',
    muscles: 'Hip Flexors, Quadriceps, Core',
    steps: [
      'Stand tall with feet hip-width apart.',
      'Run in place while driving knees up towards chest height.',
      'Pump arms rhythmically in opposition to leg motion.'
    ],
    tips: 'Stay light on your toes and keep torso upright without leaning back.'
  },
  'lunges': {
    name: 'Lunges',
    category: 'Lower Body Unilateral',
    muscles: 'Quadriceps, Glutes, Hamstrings',
    steps: [
      'Step forward with one leg and lower hips until both knees bend to 90 degrees.',
      'Keep front knee directly over ankle and back knee hovering off floor.',
      'Push through front heel to return to standing position.'
    ],
    tips: 'Keep chest lifted and torso vertical throughout the movement.'
  },
  'plank hold': {
    name: 'Plank Hold',
    category: 'Core & Body Stabilization',
    muscles: 'Transverse Abdominis, Core, Shoulders',
    steps: [
      'Place forearms on floor with elbows directly under shoulders.',
      'Extend legs back with feet hip-width apart.',
      'Hold body in rigid, straight line from head to heels.'
    ],
    tips: 'Squeeze glutes and brace core tightly; breathe steadily.'
  },
  'mountain climbers': {
    name: 'Mountain Climbers',
    category: 'Cardio & Core Burst',
    muscles: 'Abdominals, Shoulders, Hip Flexors',
    steps: [
      'Begin in a high plank position with shoulders directly over wrists.',
      'Drive right knee forward toward chest, then quickly switch legs in running motion.',
      'Maintain steady cadence while keeping hips level.'
    ],
    tips: 'Avoid bouncing hips upward; maintain strong shoulder engagement.'
  },
  'crunches': {
    name: 'Crunches',
    category: 'Upper Abdominal Focus',
    muscles: 'Rectus Abdominis',
    steps: [
      'Lie flat on back with knees bent and feet flat on floor.',
      'Place hands behind head gently with elbows wide.',
      'Exhale and curl upper back off floor toward knees, squeezing abs.'
    ],
    tips: 'Do not pull on neck; focus on lifting shoulder blades using abdominal strength.'
  },
  'tricep dips': {
    name: 'Tricep Dips',
    category: 'Upper Body Isolation',
    muscles: 'Triceps, Upper Chest, Shoulders',
    steps: [
      'Sit on edge of chair/bench, hands placed next to hips.',
      'Slide hips off edge with legs extended forward.',
      'Bend elbows to 90 degrees lowering hips, then push back up.'
    ],
    tips: 'Keep back close to edge and shoulders pulled down away from ears.'
  },
  'leg raises': {
    name: 'Leg Raises',
    category: 'Lower Abdominal Focus',
    muscles: 'Lower Rectus Abdominis, Hip Flexors',
    steps: [
      'Lie flat on back with legs straight and hands under lower back.',
      'Slowly lift legs toward ceiling until perpendicular to floor.',
      'Lower legs back down under control without letting feet touch ground.'
    ],
    tips: 'Keep lower back pressed firmly into floor throughout movement.'
  },
  'calf raises': {
    name: 'Calf Raises',
    category: 'Lower Body Endurance',
    muscles: 'Gastrocnemius, Soleus',
    steps: [
      'Stand upright with feet hip-width apart on flat surface.',
      'Press up through balls of feet to lift heels as high as possible.',
      'Pause briefly at top, then lower heels slowly back down.'
    ],
    tips: 'Maintain balance by focusing eyes forward and squeezing calves at peak.'
  },
  'glute bridges': {
    name: 'Glute Bridges',
    category: 'Posterior Chain Strength',
    muscles: 'Gluteus Maximus, Hamstrings',
    steps: [
      'Lie on back with knees bent and feet flat on floor hip-width apart.',
      'Drive through heels to lift hips toward ceiling until knees, hips, shoulders line up.',
      'Squeeze glutes tightly at top for 2 seconds, then lower slowly.'
    ],
    tips: 'Avoid hyperextending lower back at peak height.'
  },
  'bicycle crunches': {
    name: 'Bicycle Crunches',
    category: 'Oblique & Core Dynamic',
    muscles: 'Obliques, Upper & Lower Abs',
    steps: [
      'Lie on back with hands behind head and legs lifted off floor at 90 degrees.',
      'Bring right elbow across body to left knee while extending right leg out straight.',
      'Alternate sides in smooth, fluid pedaling motion.'
    ],
    tips: 'Perform movement with slow control rather than fast rushing.'
  },
  'superman hold': {
    name: 'Superman Hold',
    category: 'Back & Posterior Chain',
    muscles: 'Erector Spinae, Glutes, Upper Back',
    steps: [
      'Lie face down on stomach with arms extended straight overhead.',
      'Simultaneously lift chest, arms, and legs off floor as high as comfortable.',
      'Hold position while breathing steadily, then lower under control.'
    ],
    tips: 'Keep neck neutral by looking down toward floor, not up.'
  },
  'wall sit': {
    name: 'Wall Sit',
    category: 'Isometric Quad Endurance',
    muscles: 'Quadriceps, Glutes, Calves',
    steps: [
      'Stand with back flat against a wall, feet shoulder-width apart.',
      'Slide down wall until knees are bent to 90 degrees parallel to floor.',
      'Hold position with back flat against wall for target duration.'
    ],
    tips: 'Distribute weight evenly through heels and keep thighs parallel to floor.'
  },
  'burpees': {
    name: 'Burpees',
    category: 'Full Body Conditioning',
    muscles: 'Full Body, Chest, Quads, Core',
    steps: [
      'From standing position, drop into a squat and place hands on floor.',
      'Jump feet back into a high plank position, perform a push-up.',
      'Jump feet forward to hands and explosively jump straight up with hands overhead.'
    ],
    tips: 'Pace yourself evenly; land softly when jumping back down.'
  }
};

const DAILY_EXERCISE_ROUTINES: Record<number, { exercise: string; target_reps: number; duration_mins: number }[]> = {
  0: [ // Day 1 - Cardio & Core
    { exercise: 'Jumping Jacks', target_reps: 20, duration_mins: 10 },
    { exercise: 'High Knees', target_reps: 20, duration_mins: 10 },
    { exercise: 'Russian Twists', target_reps: 15, duration_mins: 10 },
    { exercise: 'Plank Hold', target_reps: 15, duration_mins: 10 }
  ],
  1: [ // Day 2 - Lower Body Focus
    { exercise: 'Squats', target_reps: 15, duration_mins: 10 },
    { exercise: 'Lunges', target_reps: 12, duration_mins: 10 },
    { exercise: 'Calf Raises', target_reps: 20, duration_mins: 10 },
    { exercise: 'Glute Bridges', target_reps: 15, duration_mins: 10 }
  ],
  2: [ // Day 3 - Upper Body Focus
    { exercise: 'Push-ups', target_reps: 10, duration_mins: 10 },
    { exercise: 'Tricep Dips', target_reps: 12, duration_mins: 10 },
    { exercise: 'Arm Circles', target_reps: 20, duration_mins: 10 },
    { exercise: 'Shoulder Press', target_reps: 12, duration_mins: 10 }
  ],
  3: [ // Day 4 - Core & Abs Focus
    { exercise: 'Crunches', target_reps: 15, duration_mins: 10 },
    { exercise: 'Leg Raises', target_reps: 12, duration_mins: 10 },
    { exercise: 'Mountain Climbers', target_reps: 20, duration_mins: 10 },
    { exercise: 'Bicycle Crunches', target_reps: 15, duration_mins: 10 }
  ],
  4: [ // Day 5 - Full Body Workout
    { exercise: 'Burpees', target_reps: 10, duration_mins: 10 },
    { exercise: 'Squat Jumps', target_reps: 12, duration_mins: 10 },
    { exercise: 'Push-up Tap', target_reps: 12, duration_mins: 10 },
    { exercise: 'Jumping Jacks', target_reps: 25, duration_mins: 10 }
  ],
  5: [ // Day 6 - Mobility & Endurance
    { exercise: 'Side Lunges', target_reps: 12, duration_mins: 10 },
    { exercise: 'Wall Sit', target_reps: 15, duration_mins: 10 },
    { exercise: 'Superman Hold', target_reps: 12, duration_mins: 10 },
    { exercise: 'Incline Push-ups', target_reps: 12, duration_mins: 10 }
  ],
  6: [ // Day 7 - Gentle Recovery & Flexibility
    { exercise: 'Cat-Cow Stretch', target_reps: 12, duration_mins: 10 },
    { exercise: 'Child Pose Stretch', target_reps: 15, duration_mins: 10 },
    { exercise: 'Gentle Squats', target_reps: 10, duration_mins: 10 },
    { exercise: 'Oblique Crunches', target_reps: 15, duration_mins: 10 }
  ]
};

export const FitnessPage = ({ onGoToNutrition, onGoToProfile }: FitnessPageProps) => {
  const [state, setState] = useState<PageState>('loading');
  const [data, setData] = useState<BlueprintData | null>(null);
  const [profile, setProfile] = useState<any>(null);
  // --- ISOLATED GOAL FETCH ---
  const [activeGoal, setActiveGoal] = useState<any>(null);

  // Interactive Timeline & Exercise Stepper State
  const [selectedDateOffset, setSelectedDateOffset] = useState<number>(0);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);

  // Demo Modal State
  const [showDemoModal, setShowDemoModal] = useState<boolean>(false);
  const [demoExerciseKey, setDemoExerciseKey] = useState<string>('squats');

  // Stopwatch & Voice Over States
  const [showWorkoutModal, setShowWorkoutModal] = useState(false);
  const [isStopwatchActive, setIsStopwatchActive] = useState(false);
  const [isSessionEnded, setIsSessionEnded] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [repsCompleted, setRepsCompleted] = useState<number>(0);
  const [logging, setLogging] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState<boolean>(true);
  
  const calcCals = Math.round((elapsedSeconds / 60) * 4 + (repsCompleted * 0.5));

  const timerRef = useRef<any>(null);
  const userId = localStorage.getItem('current_user_id');

  const speakText = (text: string) => {
    if (!isVoiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.80; // Slower, articulate, natural pace
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        const selectedVoice = voices.find(v => 
          v.lang.includes('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Karen') || v.name.includes('Daniel') || v.name.includes('Alex'))
        ) || voices.find(v => v.lang.startsWith('en'));
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
      }

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("Voice speech error:", e);
    }
  };

  // 1-Minute Rest Break States & Timer
  const [isResting, setIsResting] = useState<boolean>(false);
  const [restSeconds, setRestSeconds] = useState<number>(60);
  const restTimerRef = useRef<any>(null);

  const startRestBreak = (nextExerciseName?: string) => {
    setIsResting(true);
    setRestSeconds(60);
    const nextName = nextExerciseName || 'the next exercise';
    speakText(`Rest time! Take a 1-minute break to hydrate and recover before ${nextName}.`);

    if (restTimerRef.current) clearInterval(restTimerRef.current);
    restTimerRef.current = setInterval(() => {
      setRestSeconds(prev => {
        if (prev <= 1) {
          clearInterval(restTimerRef.current);
          setIsResting(false);
          speakText(`Rest finished! Moving to ${nextName}.`);
          return 0;
        }
        if (prev === 30) {
          speakText("30 seconds of rest remaining.");
        }
        if (prev === 10) {
          speakText("10 seconds left. Get ready!");
        }
        return prev - 1;
      });
    }, 1000);
  };

  const skipRestBreak = (nextExerciseName?: string) => {
    if (restTimerRef.current) clearInterval(restTimerRef.current);
    setIsResting(false);
    setRestSeconds(0);
    const nextName = nextExerciseName || 'the next exercise';
    speakText(`Rest skipped. Moving to ${nextName}.`);
  };

  useEffect(() => {
    if (!userId || userId === 'undefined' || userId === 'null' || userId === 'dev_user_123') {
      return;
    }
    fetchInitialData();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (restTimerRef.current) clearInterval(restTimerRef.current);
    };
  }, [userId, refreshTrigger]);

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

      const isProfileComplete = profileData?.height && profileData?.weight && (profileData?.dob || profileData?.birth_date);
      
      if (!isProfileComplete) {
        setState('profile_locked');
      } else if (!validActiveGoal || !blueprintData || !blueprintData.fitness_plan || blueprintData.fitness_plan.length === 0) {
        setState('empty_plan');
      } else if (blueprintData.needs_checkin) {
        setState('lockout');
      } else {
        setState('active');
      }
    } catch (err) {
      console.error('Fetch Error:', err);
      setState('empty_plan');
    }
  };

  // DB Workaround Parser with Active Exercise Fallback
  const parseWorkout = (dateString: string, historicalIndex: number) => {
    const history = data?.workout_history || [];
    let planExercise = data?.fitness_plan?.[historicalIndex] as any;
    
    // Fallback if exercise is Rest or 0 target
    if (!planExercise || !planExercise.exercise || planExercise.exercise.toLowerCase().includes('rest') || !planExercise.target_reps || parseInt((planExercise.target_reps || '0').toString(), 10) === 0) {
      const validEx = data?.fitness_plan?.find((ex: any) => ex.exercise && !ex.exercise.toLowerCase().includes('rest') && parseInt((ex.target_reps || '0').toString(), 10) > 0);
      planExercise = validEx || { exercise: 'Jumping Jacks', target_reps: 30 };
    }

    const targetExercise = planExercise?.exercise || 'Jumping Jacks';
    const targetRepsRaw = parseInt((planExercise?.target_reps || '20').toString(), 10) || 20;
    let targetReps = Math.max(10, Math.min(targetRepsRaw, 25));
    
    // Find all logs for the given date
    const dayLogs = history.filter(h => (h.log_date === dateString || h.date === dateString));
    
    // Filter matching exercises
    const matchingLogs = dayLogs.filter(log => (log.exercise_type || log.exercise || '').toLowerCase().includes(targetExercise.toLowerCase()));
    
    let totalRepsDone = 0;
    let totalCalsBurned = 0;
    
    matchingLogs.forEach(log => {
      totalCalsBurned += log.calories_burned || 0;
      const exerciseStr = log.exercise_type || log.exercise || '';
      const match = exerciseStr.match(/\[(\d+)\//);
      if (match) {
        totalRepsDone += parseInt(match[1], 10);
      }
    });

    const isRest = false; // Always offer active exercise
    let status = 'missed';
    if (totalRepsDone >= targetReps && targetReps > 0) {
      status = 'completed';
    } else if (totalRepsDone > 0 && totalRepsDone < targetReps) {
      status = 'partial';
    } else {
      status = 'missed';
    }
    
    return { status, reps: totalRepsDone, target: targetReps, name: targetExercise, calories: totalCalsBurned, isRest };
  };

  const getTimelineDays = () => {
    const daysActive = data?.days_active || 0;
    const dayIndex = daysActive % 7;
    
    return Array.from({ length: 7 }).map((_, index) => {
      const offset = dayIndex - index;
      const dateObj = new Date();
      dateObj.setDate(dateObj.getDate() - offset);
      const dateString = dateObj.toISOString().split('T')[0];

      const shortDay = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
      const displayDate = `${shortDay} ${dateObj.getDate()}`;

      let status = 'future';
      let parsed = { status: 'future', reps: 0, target: 0, name: '', calories: 0, isRest: false };
      
      if (index === dayIndex) {
        parsed = parseWorkout(dateString, index);
        status = parsed.status === 'missed' ? 'today' : parsed.status;
      } else if (index < dayIndex) {
        parsed = parseWorkout(dateString, index);
        status = parsed.status;
      } else {
        let planExercise = data?.fitness_plan?.[index] as any;
        if (!planExercise || !planExercise.exercise || planExercise.exercise.toLowerCase().includes('rest')) {
          planExercise = data?.fitness_plan?.find((ex: any) => ex.exercise && !ex.exercise.toLowerCase().includes('rest')) || { exercise: 'Jumping Jacks', target_reps: 30 };
        }
        const exName = planExercise?.exercise || 'Jumping Jacks';
        parsed = { 
          status: 'future', 
          reps: 0, 
          target: parseInt((planExercise?.target_reps || '30').toString(), 10) || 30, 
          name: exName, 
          calories: 0, 
          isRest: false 
        };
      }

      return { planDayIndex: index, offset, dateString, displayDate, status, parsed, index, dayIndex };
    });
  };

  // Stopwatch Logic with Voice Over Announcements
  const startStopwatch = (exerciseName?: string, targetRepsCount?: number) => {
    setIsStopwatchActive(true);
    const exName = exerciseName || 'workout';
    const tgt = targetRepsCount || 30;
    speakText(`Starting live session for ${exName}. Target goal is ${tgt} reps. Let's get moving!`);

    timerRef.current = setInterval(() => {
      setElapsedSeconds(prev => {
        const nextSec = prev + 1;
        if (nextSec > 0 && nextSec % 60 === 0) {
          const mins = nextSec / 60;
          speakText(`You have been working out for ${mins} minute${mins > 1 ? 's' : ''}. Keep going!`);
        }
        return nextSec;
      });
    }, 1000);
  };

  const pauseStopwatch = () => {
    setIsStopwatchActive(false);
    if (timerRef.current) clearInterval(timerRef.current);
    speakText("Session paused.");
  };

  const endSession = () => {
    pauseStopwatch();
    setIsSessionEnded(true);
    
    const dayIndex = (data?.days_active || 0) % 7;
    let activeWorkout = data?.fitness_plan?.[dayIndex] as any;
    if (!activeWorkout || !activeWorkout.exercise || activeWorkout.exercise.toLowerCase().includes('rest')) {
      activeWorkout = data?.fitness_plan?.find((ex: any) => ex.exercise && !ex.exercise.toLowerCase().includes('rest')) || { exercise: 'Jumping Jacks', target_reps: 30 };
    }
    const target = parseInt(activeWorkout?.target_reps?.toString() || '30', 10);
    const todayKey = new Date().toISOString().split('T')[0];
    const parsedToday = parseWorkout(todayKey, dayIndex);
    const remainingReps = Math.max(0, target - parsedToday.reps);
    
    setRepsCompleted(remainingReps > 0 ? remainingReps : 0);
    const mins = Math.max(1, Math.ceil(elapsedSeconds / 60));
    speakText(`Session completed in ${mins} minute${mins > 1 ? 's' : ''}. Please enter your completed reps and save.`);
  };

  const resetModal = () => {
    pauseStopwatch();
    setShowWorkoutModal(false);
    setIsSessionEnded(false);
    setElapsedSeconds(0);
    setRepsCompleted(0);
  };

  const handleSaveWorkout = async () => {
    try {
      setLogging(true);
      const currentUserId = localStorage.getItem('current_user_id');
      if (!currentUserId) {
        console.error("Save Failed: No User ID found in localStorage.");
        alert("Session error: Please log in again.");
        return;
      }

      const dayIdx = (data?.days_active || 0) % 7;
      const dayRoutine = DAILY_EXERCISE_ROUTINES[dayIdx] || DAILY_EXERCISE_ROUTINES[0];

      const rawPlanExercises = (data?.fitness_plan || []).filter(
        (ex: any) => ex.exercise && !ex.exercise.toLowerCase().includes('rest')
      );

      const uniqueMap = new Map<string, any>();
      const combined = rawPlanExercises.length > 0 ? rawPlanExercises : dayRoutine;
      combined.forEach((item: any) => {
        const name = item.exercise.trim();
        const key = name.toLowerCase();
        if (!uniqueMap.has(key)) {
          const rawTgt = parseInt((item.target_reps || '15').toString(), 10) || 15;
          const realisticTarget = Math.max(10, Math.min(rawTgt, 25));
          uniqueMap.set(key, { ...item, exercise: name, target_reps: realisticTarget });
        }
      });
      const activeRoutine = Array.from(uniqueMap.values());

      const safeStepIndex = Math.max(0, Math.min(currentStepIndex, activeRoutine.length - 1));
      const activeWorkout = activeRoutine[safeStepIndex];

      const exerciseName = activeWorkout?.exercise || 'Jumping Jacks';
      const targetRepsRaw = parseInt((activeWorkout?.target_reps || '15').toString(), 10) || 15;
      const target = Math.max(10, Math.min(targetRepsRaw, 25));
      const cals = calcCals || 0;
      const mins = Math.max(1, Math.ceil(elapsedSeconds / 60));

      const payload = {
        user_id: parseInt(currentUserId, 10),
        calories_burned: cals,
        workout_mins: mins,
        exercise_type: `${exerciseName} [${repsCompleted}/${target}]`
      };

      console.log("Sending Workout Payload:", payload);

      const response = await fetch('/api/log_workout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Server error: ${response.status}`);
      }

      console.log("Workout successfully saved to database!");

      // Optimistic UI state update so completed reps & calories update instantly on screen
      const now = new Date();
      const yr = now.getFullYear();
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const dy = String(now.getDate()).padStart(2, '0');
      const todayLocalKey = `${yr}${mo}${dy}`;

      const newLogItem = {
        date: todayLocalKey,
        exercise: `${exerciseName} [${repsCompleted}/${target}]`,
        calories_burned: cals,
        duration_mins: mins
      };

      setData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          workout_history: [...(prev.workout_history || []), newLogItem]
        };
      });

      setRefreshTrigger(prev => prev + 1);
      setShowWorkoutModal(false);
      setElapsedSeconds(0);
      setRepsCompleted(0);
      setIsSessionEnded(false);
      setSelectedDateOffset(0);

      // Trigger 1-Minute Rest Break before next step
      const nextIndex = (safeStepIndex + 1) % activeRoutine.length;
      const nextExerciseObj = activeRoutine[nextIndex];
      setCurrentStepIndex(nextIndex);
      startRestBreak(nextExerciseObj?.exercise);

    } catch (error: any) {
      console.error("CRITICAL SAVE ERROR:", error);
      alert(`Failed to save workout: ${error.message}`);
    } finally {
      setLogging(false);
    }
  };

  const formatStopwatch = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const renderContent = () => {
    if (state === 'loading') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh]">
          <Loader2 className="w-12 h-12 text-brand-orange animate-spin mb-4" />
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Loading Fitness Blueprint...</p>
        </div>
      );
    }

    if (state === 'profile_locked') {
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
    }

    if (state === 'empty_plan') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
          <div className="w-24 h-24 bg-slate-100 rounded-[2.5rem] flex items-center justify-center mb-8 shadow-sm">
            <Dumbbell className="text-slate-300 w-12 h-12" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 mb-4 tracking-tight">No Active Protocol</h1>
          <p className="text-slate-500 font-medium max-w-md mb-10 leading-relaxed">
            Please head to the Nutrition page to set your new health goal.
          </p>
          <button onClick={onGoToNutrition} className="px-10 py-5 bg-brand-orange text-white font-black rounded-3xl shadow-2xl hover:bg-brand-orange-light transition-all active:scale-95 flex items-center gap-3">
            Go to Nutrition <Target size={20} />
          </button>
        </div>
      );
    }

    if (state === 'active') {
      const dayIdx = (data?.days_active || 0) % 7;
      const dayRoutine = DAILY_EXERCISE_ROUTINES[dayIdx] || DAILY_EXERCISE_ROUTINES[0];

      // Build unique, non-repeating exercise routine list for today
      const rawPlanExercises = (data?.fitness_plan || []).filter(
        (ex: any) => ex.exercise && !ex.exercise.toLowerCase().includes('rest')
      );

      const uniqueMap = new Map<string, any>();
      const combined = rawPlanExercises.length > 0 ? rawPlanExercises : dayRoutine;
      combined.forEach((item: any) => {
        const name = item.exercise.trim();
        const key = name.toLowerCase();
        if (!uniqueMap.has(key)) {
          const rawTgt = parseInt((item.target_reps || '15').toString(), 10) || 15;
          const realisticTarget = Math.max(10, Math.min(rawTgt, 25));
          uniqueMap.set(key, { ...item, exercise: name, target_reps: realisticTarget });
        }
      });

      const activeRoutine = Array.from(uniqueMap.values());

      const safeStepIndex = Math.max(0, Math.min(currentStepIndex, activeRoutine.length - 1));
      const activeWorkout = activeRoutine[safeStepIndex];

      const currentWeek = Math.floor((data?.days_active || 0) / 7) + 1;
      const timelineDays = getTimelineDays();
      const selectedDayObj = timelineDays.find(d => d.offset === selectedDateOffset);
      const isHistory = selectedDateOffset > 0;

      // 1. Get today's date keys (matching both Local YYYYMMDD and UTC YYYYMMDD)
      const now = new Date();
      const yr = now.getFullYear();
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const dy = String(now.getDate()).padStart(2, '0');
      const todayLocalKey = `${yr}${mo}${dy}`;
      const todayUTCKey = now.toISOString().slice(0, 10).replace(/-/g, '');
      const todayDashKey = `${yr}-${mo}-${dy}`;

      // 2. Aggregate all rows for today
      let totalRepsDone = 0;
      let totalCalsBurned = 0;
      const activeExerciseName = (activeWorkout?.exercise || "").toLowerCase().trim();

      data?.workout_history?.forEach(log => {
        const logDateRaw = String(log.date || log.log_date || '').replace(/-/g, '');
        const logExerciseString = (log.exercise || log.exercise_type || "").toLowerCase();

        const isLogToday = (
          logDateRaw === todayLocalKey ||
          logDateRaw === todayUTCKey ||
          log.date === todayDashKey ||
          log.date === `${yr}-${mo}-${dy}`
        );

        if (isLogToday) {
          // ALWAYS add calories burned for any workout logged today
          totalCalsBurned += (log.calories_burned || 0);

          // Sum reps completed today for active exercise
          if (logExerciseString.includes(activeExerciseName) || (activeExerciseName.length > 3 && logExerciseString.includes(activeExerciseName.slice(0, 4)))) {
            const match = logExerciseString.match(/\[(\d+)\//);
            if (match) {
              totalRepsDone += parseInt(match[1], 10);
            } else if (log.reps) {
              totalRepsDone += parseInt(String(log.reps), 10);
            }
          }
        }
      });

      console.log(`Step ${safeStepIndex + 1}/${activeRoutine.length} - ${activeWorkout.exercise}: Completed ${totalRepsDone} reps.`);

      // 3. Calculate fixed target & dynamic remaining (clamped to realistic range: 10-25 reps)
      const targetRepsRaw = parseInt(activeWorkout?.target_reps?.toString() || '20', 10);
      const targetReps = Math.max(10, Math.min(targetRepsRaw, 25));
      const remainingReps = Math.max(0, targetReps - totalRepsDone);
      const isCompleted = targetReps > 0 && remainingReps === 0;

      // Calculate SVG Progress Math
      const displayCalories = isHistory ? (selectedDayObj?.parsed?.calories || 0) : totalCalsBurned;

      const progressPercent = Math.min((displayCalories / 500) * 100, 100);
      const strokeDashoffset = 283 - (283 * progressPercent) / 100;

      return (
        <div className="max-w-xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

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
                {activeGoal?.goal_type ? `${activeGoal.goal_type} • ${activeGoal.target_value}${activeGoal.goal_type.toLowerCase().includes('weight') ? 'kg' : ''}` : 'Health Goal • Target Active'}
              </h2>

            </div>
          </div>

          {/* 7-Day Interactive Timeline */}
          <div className="bg-white rounded-[2.5rem] p-8 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">7-Day Timeline</h2>
                <p className="text-slate-400 font-medium text-xs">Track your weekly performance (Week {currentWeek}).</p>
              </div>
            </div>

            <div className="flex justify-between items-center gap-2">
              {timelineDays.map((day, idx) => {
                let ringColor = "border-slate-200 text-slate-400";

                if (day.status === 'today') ringColor = "border-2 border-brand-orange bg-orange-50 text-brand-orange";
                else if (day.status === 'completed') ringColor = "bg-green-100 text-green-700 border-2 border-green-500";
                else if (day.status === 'partial') ringColor = "bg-yellow-100 text-yellow-700 border-2 border-yellow-400";
                else if (day.status === 'missed') ringColor = "bg-red-100 text-red-700 border-2 border-red-200";
                else if (day.status === 'rest') ringColor = "bg-slate-100 text-slate-500 border-2 border-slate-300";

                const isSelected = selectedDateOffset === day.offset;
                const isFuture = day.index > day.dayIndex;

                return (
                  <button
                    key={idx}
                    disabled={isFuture}
                    onClick={() => setSelectedDateOffset(day.offset)}
                    className={`flex flex-col items-center gap-2 transition-transform hover:scale-110 active:scale-95 disabled:opacity-50 disabled:hover:scale-100`}
                  >
                    <span className={`text-[10px] font-black uppercase ${isFuture ? 'text-slate-300' : 'text-slate-500'}`}>
                      {day.displayDate}
                    </span>
                    <div className={`w-10 h-10 md:w-12 md:w-12 rounded-full flex items-center justify-center font-black text-sm transition-all duration-300 ${ringColor} ${isSelected ? 'ring-4 ring-slate-200 ring-offset-2 scale-110' : ''}`}>
                      {day.status === 'completed' && <CheckCircle2 size={16} />}
                      {day.status === 'partial' && <Minus size={16} />}
                      {day.status === 'missed' && <X size={16} />}
                      {(day.status === 'today' || day.status === 'future') && (idx + 1)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Step-by-Step Exercise Stepper Card */}
          {!isHistory ? (
            <div className="bg-slate-900 rounded-[2.5rem] p-10 text-white shadow-2xl shadow-slate-200 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform duration-700">
                <Dumbbell size={120} />
              </div>

              <div className="relative z-10">
                {/* Step Header & Controls */}
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <span className="text-[11px] font-black text-brand-orange uppercase tracking-[0.2em] bg-brand-orange/10 px-3 py-1.5 rounded-full border border-brand-orange/20">
                    Step {safeStepIndex + 1} of {activeRoutine.length}
                  </span>

                  <div className="flex items-center gap-2">
                    <button 
                      disabled={safeStepIndex === 0}
                      onClick={() => {
                        const prevStep = Math.max(0, safeStepIndex - 1);
                        setCurrentStepIndex(prevStep);
                        speakText(`Previous exercise: ${activeRoutine[prevStep].exercise}. Target is ${activeRoutine[prevStep].target_reps} reps.`);
                      }}
                      className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-xl text-xs font-bold disabled:opacity-30 hover:bg-slate-700 active:scale-95 transition-all"
                    >
                      ← Prev
                    </button>

                    <button 
                      disabled={safeStepIndex === activeRoutine.length - 1}
                      onClick={() => {
                        const nextStep = Math.min(activeRoutine.length - 1, safeStepIndex + 1);
                        setCurrentStepIndex(nextStep);
                        speakText(`Next exercise: ${activeRoutine[nextStep].exercise}. Target is ${activeRoutine[nextStep].target_reps} reps.`);
                      }}
                      className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-xl text-xs font-bold disabled:opacity-30 hover:bg-slate-700 active:scale-95 transition-all"
                    >
                      Next →
                    </button>

                    <button 
                      onClick={() => speakText(`Step ${safeStepIndex + 1} of ${activeRoutine.length}: ${activeWorkout?.exercise}. Fixed target is ${targetReps} reps. You have completed ${totalRepsDone} reps with ${remainingReps} remaining.`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-orange/20 border border-brand-orange/30 text-brand-orange rounded-full text-xs font-bold hover:bg-brand-orange/30 transition-all active:scale-95"
                      title="Play Voice Over"
                    >
                      <Volume2 size={14} /> Voice
                    </button>
                  </div>
                </div>

                {/* Stepper Progress Bar */}
                <div className="flex items-center gap-2 mb-6">
                  {activeRoutine.map((item: any, idx: number) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setCurrentStepIndex(idx);
                        speakText(`Selected step ${idx + 1}: ${item.exercise}. Target is ${item.target_reps} reps.`);
                      }}
                      className={`h-2 flex-1 rounded-full transition-all ${
                        idx === safeStepIndex 
                          ? 'bg-brand-orange shadow-lg shadow-orange-500/50 scale-105' 
                          : idx < safeStepIndex 
                          ? 'bg-emerald-500' 
                          : 'bg-slate-800'
                      }`}
                      title={`Step ${idx + 1}: ${item.exercise}`}
                    />
                  ))}
                </div>

                <h1 className="text-4xl font-black mb-8 tracking-tight max-w-xs capitalize">
                  {activeWorkout?.exercise || 'Jumping Jacks'}
                </h1>

                {/* 3-Column Rep Tracking Display: Fixed Target | Completed | Remaining */}
                <div className="grid grid-cols-3 gap-3 bg-white/10 p-5 rounded-2xl backdrop-blur-md border border-white/10 text-center mb-10">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Fixed Target</p>
                    <p className="font-black text-2xl text-white">{targetReps} <span className="text-xs font-normal text-slate-400">Reps</span></p>
                  </div>
                  <div className="border-x border-white/10 px-2">
                    <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1">Completed</p>
                    <p className="font-black text-2xl text-emerald-400">{totalRepsDone} <span className="text-xs font-normal text-emerald-400/70">Reps</span></p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-brand-orange uppercase tracking-wider mb-1">Remaining</p>
                    <p className="font-black text-2xl text-brand-orange">{remainingReps} <span className="text-xs font-normal text-brand-orange/70">Reps</span></p>
                  </div>
                </div>

                {!isCompleted ? (
                  <button
                    onClick={() => {
                      setShowWorkoutModal(true);
                      speakText(`Starting session for Step ${safeStepIndex + 1}: ${activeWorkout?.exercise || 'Jumping Jacks'}. Target is ${targetReps} reps.`);
                    }}
                    className="w-full px-8 py-5 bg-brand-orange hover:bg-orange-500 text-white font-black rounded-3xl shadow-2xl flex items-center justify-center gap-4 transition-all active:scale-95"
                  >
                    <Play size={24} className="fill-current" />
                    <span>{totalRepsDone > 0 ? `RESUME STEP ${safeStepIndex + 1}` : `START STEP ${safeStepIndex + 1}`}</span>
                  </button>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="w-full px-8 py-5 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-black rounded-3xl flex items-center justify-center gap-4">
                      <CheckCircle2 size={32} />
                      <span className="text-xl">STEP {safeStepIndex + 1} COMPLETED</span>
                    </div>

                    {safeStepIndex < activeRoutine.length - 1 && (
                      <button
                        onClick={() => {
                          const nextIdx = safeStepIndex + 1;
                          setCurrentStepIndex(nextIdx);
                          speakText(`Moving to step ${nextIdx + 1}: ${activeRoutine[nextIdx].exercise}. Target is ${activeRoutine[nextIdx].target_reps} reps.`);
                        }}
                        className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-brand-orange font-black rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-95"
                      >
                        Proceed to Step {safeStepIndex + 2} ({activeRoutine[safeStepIndex + 1].exercise}) <ArrowRight size={18} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className={`bg-white rounded-[2.5rem] p-10 border-2 shadow-xl relative overflow-hidden ${selectedDayObj?.parsed?.isRest ? 'border-slate-200 bg-slate-50' : 'border-slate-100'}`}>
              <div className="flex items-center justify-between mb-8">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">{selectedDayObj?.dateString}</p>
                  <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                    {selectedDayObj?.parsed?.isRest ? 'Rest Day' : selectedDayObj?.parsed?.name}
                  </h1>
                </div>
                {!selectedDayObj?.parsed?.isRest && (
                  <>
                    {selectedDayObj?.status === 'completed' && <CheckCircle2 size={48} className="text-green-500" />}
                    {selectedDayObj?.status === 'partial' && <Minus size={48} className="text-yellow-500" />}
                    {selectedDayObj?.status === 'missed' && <X size={48} className="text-red-500" />}
                  </>
                )}
              </div>

              {!selectedDayObj?.parsed?.isRest ? (
                <div className="flex items-center gap-6">
                  <div className="bg-slate-50 rounded-2xl p-6 flex-1 text-center">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Reps Completed</p>
                    <p className="text-3xl font-black text-slate-800">{selectedDayObj?.parsed?.reps || 0} <span className="text-slate-300 text-lg">/ {selectedDayObj?.parsed?.target || 0}</span></p>
                    <p className={`text-sm font-bold mt-2 ${selectedDayObj?.status === 'completed' ? 'text-green-600' :
                        selectedDayObj?.status === 'partial' ? 'text-yellow-600' :
                          'text-red-600'
                      }`}>
                      {selectedDayObj?.status === 'completed' && `Completed ${selectedDayObj?.parsed?.reps}/${selectedDayObj?.parsed?.target} Reps`}
                      {selectedDayObj?.status === 'partial' && `Partially Completed ${selectedDayObj?.parsed?.reps}/${selectedDayObj?.parsed?.target} Reps`}
                      {selectedDayObj?.status === 'missed' && `Missed 0/${selectedDayObj?.parsed?.target} Reps`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-6">
                  <div className="bg-slate-100 rounded-2xl p-6 flex-1 text-center border border-slate-200">
                    <p className="text-sm font-bold text-slate-500">Recovery is just as important as training.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dark Analytics Card (Calories Burned) */}
          <div className="bg-[#161B26] text-white rounded-[2.5rem] p-8 shadow-xl flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-2">
                {isHistory ? 'HISTORICAL CALORIES' : 'TODAY\'S CALORIES'} BURNED
              </p>
              <div className="flex items-end gap-2">
                <div className="text-5xl font-black tracking-tighter">{displayCalories}</div>
                <span className="text-slate-500 font-bold mb-1">kcal</span>
              </div>
            </div>

            {/* Circular SVG Progress */}
            <div className="relative w-24 h-24">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="45" fill="none" stroke="#2D3748" strokeWidth="10" />
                <circle
                  cx="50" cy="50" r="45" fill="none" stroke="#F97316" strokeWidth="10"
                  strokeDasharray="283"
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <Flame className="text-brand-orange" size={24} />
              </div>
            </div>
          </div>

        </div>
      );
    }

    if (state === 'lockout') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in zoom-in duration-700">
          <div className="w-24 h-24 bg-rose-100 rounded-[2.5rem] flex items-center justify-center mb-8 shadow-xl shadow-rose-100/50">
            <AlertCircle className="text-rose-500 w-12 h-12" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">Weekly Check-in Required</h1>
          <p className="text-slate-500 font-medium max-w-md mb-10 leading-relaxed">
            Please complete your AI calibration to unlock your fitness schedule.
          </p>
          <button
            onClick={onGoToNutrition}
            className="px-10 py-5 bg-brand-orange text-white font-black rounded-3xl shadow-2xl shadow-orange-200 hover:bg-brand-orange-light transition-all active:scale-95 flex items-center gap-3"
          >
            Go to Check-in <ArrowRight size={20} />
          </button>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="flex-1 bg-brand-offwhite min-h-screen p-4 md:p-10">
      <AnimatePresence mode="wait">
        <motion.div key={state} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="h-full">
          {renderContent()}
        </motion.div>
      </AnimatePresence>

      {/* Sleek Web Logger Modal (Stopwatch UI/UX) */}
      {showWorkoutModal && (
        <div className="fixed inset-0 backdrop-blur-md bg-slate-900/90 flex items-center justify-center z-50 p-4">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-800 rounded-3xl p-8 border border-slate-700 w-full max-w-sm shadow-2xl">
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-brand-orange rounded-full animate-pulse" />
                <span className="text-brand-orange font-bold text-xs uppercase tracking-widest">Live Session</span>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => {
                    const nextVoice = !isVoiceEnabled;
                    setIsVoiceEnabled(nextVoice);
                    if (nextVoice) speakText("Voice over enabled.");
                  }} 
                  className={`p-2 rounded-xl border transition-all ${isVoiceEnabled ? 'bg-brand-orange/20 border-brand-orange/40 text-brand-orange' : 'bg-slate-700/50 border-slate-600 text-slate-400'}`}
                  title={isVoiceEnabled ? "Voice Over ON" : "Voice Over OFF"}
                >
                  {isVoiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
                <button onClick={resetModal} className="text-slate-400 hover:text-white"><X size={24} /></button>
              </div>
            </div>

            {!isSessionEnded ? (
              <div className="flex flex-col items-center">
                {/* The Stopwatch */}
                <h1 className="text-6xl text-white font-mono text-center mb-10 tracking-tighter">
                  {formatStopwatch(elapsedSeconds)}
                </h1>

                {/* Controls */}
                <div className="flex items-center justify-center gap-4 w-full mb-8">
                  {!isStopwatchActive ? (
                    <button onClick={() => startStopwatch()} className="flex-1 py-4 bg-brand-orange text-white rounded-2xl font-black flex justify-center items-center gap-2 active:scale-95 transition-all">
                      <Play size={20} className="fill-current" /> START
                    </button>
                  ) : (
                    <button onClick={pauseStopwatch} className="flex-1 py-4 bg-slate-700 text-white rounded-2xl font-black flex justify-center items-center gap-2 active:scale-95 transition-all">
                      <Pause size={20} className="fill-current" /> PAUSE
                    </button>
                  )}
                  <button onClick={endSession} disabled={elapsedSeconds === 0 && !isStopwatchActive} className="flex-1 py-4 bg-rose-500/20 text-rose-500 rounded-2xl font-black flex justify-center items-center gap-2 disabled:opacity-30 active:scale-95 transition-all border border-rose-500/30">
                    <Square size={20} className="fill-current" /> END SESSION
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col animate-in fade-in zoom-in duration-300">
                <h2 className="text-2xl font-black text-white text-center mb-6">Log Workout</h2>

                <div className="space-y-4 mb-8">
                  <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-700">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 block">Reps Completed</label>
                    <input
                      type="number"
                      value={repsCompleted}
                      onChange={(e) => setRepsCompleted(Number(e.target.value))}
                      className="w-full bg-transparent text-3xl font-black text-white outline-none"
                    />
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-700">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 block">Est. Calories Burned</label>
                    <div className="text-3xl font-bold text-brand-orange">{calcCals} kcal</div>
                  </div>
                </div>

                <button
                  onClick={(e) => { e.preventDefault(); handleSaveWorkout(); }}
                  disabled={logging}
                  className="w-full py-5 bg-brand-orange text-white rounded-2xl font-black flex justify-center items-center gap-3 active:scale-95 transition-all disabled:opacity-50"
                >
                  {logging ? <Loader2 className="animate-spin" size={24} /> : <>Save <CheckCircle2 size={20} /></>}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* 1-Minute Rest Break Modal */}
      {isResting && (
        <div className="fixed inset-0 backdrop-blur-lg bg-slate-950/90 flex items-center justify-center z-50 p-4">
          <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 rounded-3xl p-8 border border-slate-800 w-full max-w-sm text-center shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Timer size={100} className="text-brand-orange" />
            </div>

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-16 h-16 bg-brand-orange/20 border border-brand-orange/40 rounded-full flex items-center justify-center text-brand-orange mb-4 animate-bounce">
                <Timer size={32} />
              </div>

              <span className="text-xs font-black text-brand-orange uppercase tracking-widest mb-1">Recovery Break</span>
              <h2 className="text-2xl font-black text-white mb-6">Rest & Hydrate (1 Min)</h2>

              {/* 60s Rest Countdown Display */}
              <div className="text-6xl font-black font-mono text-white tracking-tight mb-6 bg-slate-800/80 w-full py-6 rounded-2xl border border-slate-700">
                0:{restSeconds.toString().padStart(2, '0')}
              </div>

              <p className="text-xs font-medium text-slate-400 mb-8">
                Take a deep breath and sip water. The next exercise will start automatically when rest completes.
              </p>

              <button
                onClick={() => skipRestBreak()}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white font-black rounded-2xl border border-slate-700 transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                Skip Rest & Start Next <ArrowRight size={18} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
