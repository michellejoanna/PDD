import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

interface SleepData {
  day: string;
  hours: number;
  recovery: number;
}

interface SleepRecoveryChartProps {
  data: SleepData[];
  loading?: boolean;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-4 shadow-xl border border-slate-100 rounded-2xl">
        <p className="font-bold text-slate-900 mb-2">{label}</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-brand-orange" />
            <p className="text-sm text-slate-600">Sleep: <span className="font-bold text-slate-900">{payload[0].value}h</span></p>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-brand-purple" />
            <p className="text-sm text-slate-600">Recovery: <span className="font-bold text-slate-900">{payload[1].value}%</span></p>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const SleepRecoveryChart = ({ data, loading }: SleepRecoveryChartProps) => {
  if (loading || !data.length) {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 animate-pulse h-[350px]" />
    );
  }

  return (
    <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 flex flex-col h-[400px]">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h3 className="text-slate-900 font-bold text-xl">Sleep & Recovery</h3>
          <p className="text-slate-400 text-sm font-medium">Weekly overlap analytics</p>
        </div>
        <button className="text-brand-orange font-bold text-sm hover:underline transition-all">
          See Trends
        </button>
      </div>

      <div className="flex-1 w-full -ml-6">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#FF6B00" stopOpacity={0.15}/>
                <stop offset="95%" stopColor="#FF6B00" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="colorRecovery" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.15}/>
                <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
            <XAxis 
              dataKey="day" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#94A3B8', fontSize: 12, fontWeight: 600 }}
              dy={10}
            />
            <YAxis hide />
            <Tooltip content={<CustomTooltip />} />
            <Area 
              type="monotone" 
              dataKey="hours" 
              stroke="#FF6B00" 
              strokeWidth={3}
              fillOpacity={1} 
              fill="url(#colorHours)" 
            />
            <Area 
              type="monotone" 
              dataKey="recovery" 
              stroke="#8B5CF6" 
              strokeWidth={3}
              fillOpacity={1} 
              fill="url(#colorRecovery)" 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
