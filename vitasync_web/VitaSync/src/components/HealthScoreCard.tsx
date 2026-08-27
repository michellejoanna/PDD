import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { TrendingUp, TrendingDown, Lock } from 'lucide-react';

interface HealthScoreCardProps {
  score: number;
  trend: number;
  loading?: boolean;
  hasBMIData?: boolean; // true when height AND weight are present
  onUnlockClick?: () => void;
}

export const HealthScoreCard = ({ score, trend, loading, hasBMIData = true, onUnlockClick }: HealthScoreCardProps) => {
  const data = [
    { value: score },
    { value: 100 - score },
  ];
  const COLORS = ['#FF6B00', '#F1F5F9'];

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 flex flex-col items-center animate-pulse h-72">
        <div className="w-48 h-48 rounded-full bg-slate-100 mb-6" />
        <div className="h-5 w-32 bg-slate-100 rounded mb-2" />
        <div className="h-4 w-24 bg-slate-100 rounded" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 flex flex-col items-center relative overflow-hidden group">
      {/* OPTIMAL badge */}
      <div className="absolute top-4 right-4">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-black border border-emerald-100 tracking-widest uppercase">
          OPTIMAL STATE
        </div>
      </div>

      {/* Chart + overlay wrapper */}
      <div className="relative">
        <div className="w-52 h-52">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={68}
                outerRadius={88}
                startAngle={90}
                endAngle={450}
                paddingAngle={0}
                dataKey="value"
                stroke="none"
              >
                {data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-5xl font-black text-slate-900 leading-tight">{score}</span>
            <span className="text-slate-400 text-xs font-bold tracking-widest uppercase mt-1">/ 100</span>
          </div>
        </div>

        {/* BMI Overlay */}
        {!hasBMIData && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm rounded-full">
            <button
              onClick={onUnlockClick}
              className="flex flex-col items-center gap-2 px-4 py-3 bg-brand-orange text-white rounded-2xl text-center shadow-lg shadow-orange-200/60 hover:bg-brand-orange-light transition-all active:scale-95"
            >
              <Lock size={16} />
              <span className="text-[10px] font-black leading-tight tracking-tight">
                Unlock Accurate<br />Score: Update Profile
              </span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 text-center">
        <h3 className="text-slate-900 font-bold text-lg">Safe Health Score</h3>
        <div className={`flex items-center justify-center gap-1 mt-1 text-sm font-semibold ${trend >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
          {trend >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
          <span>{trend >= 0 ? '+' : ''}{trend}% from yesterday</span>
        </div>
      </div>
    </div>
  );
};
