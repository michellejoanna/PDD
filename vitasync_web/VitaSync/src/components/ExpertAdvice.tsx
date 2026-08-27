import { Sparkles } from 'lucide-react';

interface ExpertAdviceProps {
  feedback: string;
  loading?: boolean;
}

export const ExpertAdvice = ({ feedback, loading }: ExpertAdviceProps) => {
  if (loading) {
    return (
      <div className="bg-slate-50 rounded-3xl p-8 shadow-sm border border-slate-100 animate-pulse h-[400px]" />
    );
  }

  return (
    <div className="bg-slate-50 rounded-3xl p-8 shadow-sm border border-slate-100 flex flex-col justify-between h-[400px]">
      <div>
        <div className="flex items-center gap-2 mb-6">
          <div className="bg-brand-orange/10 p-2 rounded-xl">
            <Sparkles size={20} className="text-brand-orange" />
          </div>
          <h3 className="text-slate-900 font-bold text-xl">Expert Advice</h3>
        </div>
        
        <div className="relative">
          <span className="absolute -left-2 -top-4 text-6xl text-slate-200 font-serif leading-none">“</span>
          <p className="text-slate-600 leading-relaxed font-medium relative z-10 italic">
            {feedback}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 pt-6 border-t border-slate-200">
        <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-brand-orange/20">
          <img 
            src="https://images.unsplash.com/photo-1559839734-2b71f1e3c770?ixlib=rb-1.2.1&auto=format&fit=crop&w=256&q=80" 
            alt="Dr. Elena Vance" 
            className="w-full h-full object-cover"
          />
        </div>
        <div>
          <p className="text-slate-900 font-black text-sm">Dr. Elena Vance</p>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">Metabolic Specialist</p>
        </div>
      </div>
    </div>
  );
};
