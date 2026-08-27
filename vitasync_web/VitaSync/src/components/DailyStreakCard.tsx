import { Flame, ChevronRight } from 'lucide-react';

interface DailyStreakCardProps {
  streak: number;
  loading?: boolean;
}

export const DailyStreakCard = ({ streak, loading }: DailyStreakCardProps) => {
  if (loading) {
    return (
      <div className="bg-brand-orange rounded-3xl p-8 shadow-lg animate-pulse h-full" />
    );
  }

  return (
    <div className="bg-brand-orange rounded-3xl p-8 shadow-lg shadow-orange-200/50 text-white flex flex-col justify-between h-full relative overflow-hidden group">
      <div className="absolute -right-8 -top-8 w-48 h-48 bg-white/10 rounded-full blur-3xl group-hover:bg-white/20 transition-all duration-500" />
      
      <div className="flex justify-between items-start relative z-10">
        <div>
          <h3 className="text-white/80 font-bold text-lg mb-1 uppercase tracking-wider text-sm">Daily Streak</h3>
          <p className="text-6xl font-black">{streak} days</p>
          <p className="text-white/70 mt-2 font-medium">Days of Consistent Logging</p>
        </div>
        <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md">
          <Flame size={32} className="fill-white" />
        </div>
      </div>

      <button className="mt-8 bg-white/10 hover:bg-white/20 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 transition-all duration-300 backdrop-blur-md border border-white/10 group/btn">
        <span>View All Milestones</span>
        <ChevronRight size={18} className="group-hover/btn:translate-x-1 transition-transform" />
      </button>
    </div>
  );
};
