import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AnalyticsCardProps {
  title: string;
  value: string | number;
  unit: string;
  goal: number;
  current: number;
  badge: string;
  colorClass: string;
  loading?: boolean;
}

export const AnalyticsCard = ({ 
  title, 
  value, 
  unit, 
  goal, 
  current, 
  badge, 
  colorClass,
  loading 
}: AnalyticsCardProps) => {
  const percentage = Math.min(Math.round((current / goal) * 100), 100);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 animate-pulse h-48" />
    );
  }

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 flex flex-col justify-between hover:shadow-md transition-all duration-300 group">
      <div className="flex justify-between items-start">
        <h3 className="text-slate-400 font-bold text-sm uppercase tracking-wider">{title}</h3>
        <span className={cn(
          "px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase border transition-colors",
          colorClass === 'orange' && "bg-orange-50 text-orange-600 border-orange-100",
          colorClass === 'purple' && "bg-purple-50 text-purple-600 border-purple-100",
          colorClass === 'green' && "bg-emerald-50 text-emerald-600 border-emerald-100"
        )}>
          {badge}
        </span>
      </div>

      <div className="my-4">
        <p className="text-3xl font-black text-slate-900">
          {value} <span className="text-sm font-bold text-slate-400 uppercase ml-1">{unit}</span>
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex justify-between items-end text-xs">
          <span className="text-slate-500 font-bold">{percentage}% Goal</span>
          <span className="text-slate-400 font-medium">Goal: {goal} {unit}</span>
        </div>
        <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div 
            className={cn(
              "h-full transition-all duration-1000 ease-out",
              colorClass === 'orange' && "bg-brand-orange",
              colorClass === 'purple' && "bg-brand-purple",
              colorClass === 'green' && "bg-brand-green"
            )}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
};
