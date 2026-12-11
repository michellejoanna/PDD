import React from 'react';
import { Activity, Home, Utensils, Dumbbell, User, Apple } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  isActive?: boolean;
  onClick?: () => void;
}

const NavItem = ({ icon, label, isActive, onClick }: NavItemProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={isActive ? 'page' : undefined}
    aria-label={label}
    data-testid={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
    className={cn(
      'w-full text-left flex items-center justify-center md:justify-start gap-3 px-2 md:px-6 py-3.5 cursor-pointer transition-all duration-200 group select-none',
      isActive
        ? 'bg-orange-50 border-l-4 border-brand-orange text-slate-900'
        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 border-l-4 border-transparent'
    )}
  >
    <div className={cn('transition-colors', isActive ? 'text-brand-orange' : 'group-hover:text-brand-orange')}>
      {icon}
    </div>
    <span className="hidden md:block font-semibold text-sm">{label}</span>
  </button>
);

interface SidebarProps {
  activePage: string;
  onPageChange: (page: string) => void;
}

const NAV_ITEMS = [
  { label: 'Home', icon: <Home size={20} /> },
  { label: 'Nutrition', icon: <Utensils size={20} /> },
  { label: 'Food Log', icon: <Apple size={20} /> },
  { label: 'Fitness', icon: <Dumbbell size={20} /> },
  { label: 'Activity', icon: <Activity size={20} /> },
  { label: 'Profile', icon: <User size={20} /> },
];

export const Sidebar = ({ activePage, onPageChange }: SidebarProps) => {
  return (
    <aside className="fixed left-0 top-0 h-screen w-20 md:w-64 bg-white border-r border-slate-100 flex flex-col z-50 shadow-sm">
      {/* Logo */}
      <div className="p-4 md:p-7 md:pb-5">
        <div className="flex items-center justify-center md:justify-start gap-3">
          <div className="w-9 h-9 bg-brand-orange rounded-xl flex items-center justify-center shadow-md shadow-orange-200/50">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="white" stroke="none">
              <path d="M12 21.593c-5.63-5.539-11-10.297-11-14.402 0-3.791 3.068-5.191 5.281-5.191 1.312 0 4.151.501 5.719 4.457 1.59-3.968 4.464-4.447 5.726-4.447 2.54 0 5.274 1.621 5.274 5.181 0 4.069-5.136 8.625-11 14.402z"/>
            </svg>
          </div>
          <div className="hidden md:block">
            <h1 className="text-xl font-black text-slate-900 leading-tight">
              Vita<span className="text-brand-orange">Sync</span>
            </h1>
            <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">Health Optimizer</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 mt-2">
        <p className="hidden md:block px-6 py-2 text-[10px] font-black text-slate-300 tracking-widest uppercase">Main Menu</p>
        {NAV_ITEMS.map(item => (
          <NavItem
            key={item.label}
            icon={item.icon}
            label={item.label}
            isActive={activePage === item.label}
            onClick={() => onPageChange(item.label)}
          />
        ))}
      </nav>


    </aside>
  );
};
