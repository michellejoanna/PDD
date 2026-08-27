import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen = ({ onComplete }: SplashScreenProps) => {
  const [phase, setPhase] = useState<'center' | 'rising'>('center');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('rising'), 2000);
    const t2 = setTimeout(() => onComplete(), 3000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 bg-white flex items-center justify-center z-[100] overflow-hidden">
      <div
        className="flex flex-col items-center gap-6 transition-all duration-1000 ease-in-out"
        style={{
          transform: phase === 'rising' ? 'translateY(-30vh)' : 'translateY(0)',
          opacity: 1,
        }}
      >
        <div className="relative">
          <div className="w-28 h-28 bg-brand-orange rounded-[2rem] flex items-center justify-center shadow-2xl shadow-orange-200/80 transform hover:scale-105 transition-transform duration-500">
            <Heart size={52} className="text-white fill-white" />
          </div>
          <div className="absolute inset-0 rounded-[2rem] bg-brand-orange/20 animate-ping" />
        </div>
        <div className={`text-center transition-all duration-700 ${phase === 'rising' ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
          <h1 className="text-5xl font-black text-slate-900 tracking-tighter">
            Vita<span className="text-brand-orange">Sync</span>
          </h1>
          <p className="text-slate-400 font-bold text-sm mt-2 tracking-widest uppercase">Optimize Your Life</p>
        </div>
      </div>
    </div>
  );
};
