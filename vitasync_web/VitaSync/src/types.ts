export interface HomeData {
  health_score: number;
  health_score_trend: number;
  streak_days: number;
  net_calories: number;
  net_calories_goal: number;
  active_burn: number;
  active_burn_goal: number;
  daily_steps: number;
  daily_steps_goal: number;
  ai_feedback: string;
  sleep_data: { day: string; hours: number; recovery: number }[];
  health_status?: string;
  streak?: number;
  calories?: string;
  workout_mins?: string;
  steps_count?: number;
  sleep_mins?: number;
  height?: number | null;
  weight?: number | null;
  dob?: string | null;
}

export const defaultHomeData: HomeData = {
  health_score: 0,
  health_score_trend: 0,
  streak_days: 0,
  net_calories: 0,
  net_calories_goal: 2500,
  active_burn: 0,
  active_burn_goal: 800,
  daily_steps: 0,
  daily_steps_goal: 10000,
  ai_feedback: 'Loading personalized insights...',
  sleep_data: [],
  height: null,
  weight: null,
  dob: null,
};

export type AppView = 'splash' | 'login' | 'signup' | 'dashboard' | 'settings' | 'profile';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  time: string;
  icon: 'meal' | 'workout' | 'sleep' | 'general';
}
