import React from 'react';
import { Sparkles } from 'lucide-react';

export const AboutPage = () => {
  return (
    <div className="flex-1 bg-brand-offwhite min-h-screen p-4 md:p-10 flex items-center justify-center" data-testid="about-page">
      <div className="bg-white rounded-[2.5rem] p-12 shadow-xl shadow-slate-200/50 border border-slate-100 max-w-xl text-center">
        <div className="w-24 h-24 bg-gradient-to-br from-brand-orange to-amber-400 rounded-[2rem] mx-auto flex items-center justify-center mb-8 shadow-2xl shadow-orange-200">
          <Sparkles size={40} className="text-white" />
        </div>
        <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-4">VitaSync</h1>
        <p className="text-lg font-medium text-slate-500 leading-relaxed mb-8">
          Your intelligent health companion. VitaSync integrates seamlessly with your daily life to provide AI-driven metabolic, nutritional, and fitness insights.
        </p>
        <div className="bg-slate-50 px-6 py-4 rounded-2xl border border-slate-100 inline-block">
          <p className="text-sm font-bold tracking-widest text-slate-400 uppercase">Developed by Michelle Joanna G. in 2026.</p>
        </div>
      </div>
    </div>
  );
};
