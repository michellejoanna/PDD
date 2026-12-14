import { useState, useRef, useEffect } from 'react';
import { Bell, Sparkles, X, Send, Utensils, Dumbbell, Moon, Info, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Notification } from '../types';

interface HeaderProps {
  userName: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

  // Removed Mock Notifications and NotifIcon

interface ChatMessage {
  role: 'user' | 'ai';
  content: string;
}

export const Header = ({ userName, activeTab, onTabChange }: HeaderProps) => {
  const [showAI, setShowAI] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { role: 'ai', content: `Hi ${userName || 'there'}! 👋 I'm your VitaSync AI. Ask me anything about your health, nutrition, or fitness.` }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Profile Dropdown and Modals State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const initial = userName ? userName.charAt(0).toUpperCase() : 'U';
  const userId = localStorage.getItem('current_user_id');
  const navigate = useNavigate();

  const menuRef = useRef<HTMLDivElement>(null);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleDeleteAccount = async () => {
      if (deleteConfirmText !== 'DELETE') return;
      const res = await fetch('/api/delete_account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: userId })
      });
      if (res.ok) {
          localStorage.clear();
          window.location.reload();
      } else {
          const data = await res.json();
          alert(data.message);
      }
  };

  const handleLogout = () => {
      localStorage.clear();
      window.location.reload();
  };

  const sendMessage = async () => {
    const msg = chatInput.trim();
    if (!msg) return;
    setChatMessages(prev => [...prev, { role: 'user', content: msg }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/ask_ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, user_id: localStorage.getItem('current_user_id') }),
      });
      const data = await res.json();
      setChatMessages(prev => [...prev, { role: 'ai', content: data.reply || data.message || 'I am here to help!' }]);
    } catch {
      setChatMessages(prev => [...prev, { role: 'ai', content: "I'm having trouble connecting right now. Please try again shortly!" }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <>
      <header className="h-20 bg-white border-b border-slate-100 flex items-center justify-between px-10 sticky top-0 z-40">
        {/* Left empty to push controls to the right */}
        <div className="flex gap-10 h-full items-center">
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-3">
          {/* AI Sparkle */}
          <button
            type="button"
            data-testid="header-ai"
            onClick={() => setShowAI(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-400 text-white text-sm font-bold shadow-md shadow-orange-200/50 hover:shadow-lg hover:shadow-orange-200/70 transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
          >
            <Sparkles size={16} />
            <span className="hidden sm:inline">VitaSync AI</span>
          </button>

          {/* Profile Dropdown */}
          <div className="relative" ref={menuRef}>
            <button 
              type="button"
              data-testid="header-profile-menu"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="w-10 h-10 rounded-full bg-brand-orange flex items-center justify-center text-white font-black text-sm cursor-pointer hover:ring-2 hover:ring-brand-orange/30 transition-all"
            >
              {initial}
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 top-14 w-48 bg-white rounded-xl shadow-lg border border-slate-100 overflow-hidden z-50">
                <ul className="py-2 text-sm text-slate-700 font-medium">
                  <li>
                    <button data-testid="header-about" className="w-full text-left px-4 py-2 hover:bg-slate-50" onClick={() => { setIsMenuOpen(false); navigate('/about'); }}>About</button>
                  </li>
                  <li>
                    <button data-testid="header-change-password" className="w-full text-left px-4 py-2 hover:bg-slate-50" onClick={() => { setIsMenuOpen(false); navigate('/security'); }}>Change Password</button>
                  </li>
                  <li>
                    <button data-testid="header-logout" className="w-full text-left px-4 py-2 hover:bg-slate-50 text-rose-500" onClick={() => { setIsMenuOpen(false); setIsLogoutModalOpen(true); }}>Logout</button>
                  </li>
                  <li>
                    <button className="w-full text-left px-4 py-2 hover:bg-slate-50 text-rose-600 font-bold" onClick={() => { setIsMenuOpen(false); setIsDeleteModalOpen(true); }}>Delete Account</button>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Logout Modal */}
      {isLogoutModalOpen && (
        <div className="bg-slate-900/50 backdrop-blur-sm fixed inset-0 z-50 flex items-center justify-center">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-sm text-center">
            <h2 className="text-2xl font-black text-slate-900 mb-4">Are you sure you want to log out?</h2>
            <div className="flex gap-4 mt-8">
              <button onClick={() => setIsLogoutModalOpen(false)} className="flex-1 py-3 font-bold text-slate-500 hover:text-slate-800 transition-colors">Cancel</button>
              <button data-testid="header-confirm-logout" onClick={handleLogout} className="flex-1 py-3 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl shadow-md transition-all">Yes, Logout</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {isDeleteModalOpen && (
        <div className="bg-slate-900/50 backdrop-blur-sm fixed inset-0 z-50 flex items-center justify-center">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-md">
            <h2 className="text-2xl font-black text-rose-500 mb-4">Delete Account</h2>
            <p className="text-slate-600 font-medium mb-6">This action cannot be undone. All your health data will be permanently wiped. Type <strong className="text-slate-900">DELETE</strong> to confirm.</p>
            <input 
              type="text" 
              value={deleteConfirmText} 
              onChange={(e) => setDeleteConfirmText(e.target.value)} 
              placeholder="Type DELETE"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 transition-all mb-8" 
            />
            <div className="flex gap-4">
              <button onClick={() => setIsDeleteModalOpen(false)} className="flex-1 py-3 font-bold text-slate-500 hover:text-slate-800 transition-colors">Cancel</button>
              <button 
                onClick={handleDeleteAccount} 
                disabled={deleteConfirmText !== 'DELETE'}
                className="flex-1 py-3 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl shadow-md transition-all disabled:opacity-30 disabled:hover:bg-rose-500"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Drawer Overlay */}
      {showAI && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="flex-1 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowAI(false)}
          />
          {/* Drawer Panel */}
          <div className="w-[420px] bg-white h-full flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-orange-500 to-amber-400">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
                  <Sparkles size={18} className="text-white" />
                </div>
                <div>
                  <p className="font-black text-white text-sm">VitaSync AI</p>
                  <p className="text-white/70 text-xs font-medium">Your health companion</p>
                </div>
              </div>
              <button
                type="button"
                data-testid="header-ai-close"
                onClick={() => setShowAI(false)}
                className="w-8 h-8 bg-white/20 rounded-xl flex items-center justify-center text-white hover:bg-white/30 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'ai' && (
                    <div className="w-7 h-7 bg-gradient-to-br from-orange-400 to-amber-400 rounded-xl flex items-center justify-center mr-2 flex-shrink-0 mt-1">
                      <Sparkles size={12} className="text-white" />
                    </div>
                  )}
                  <div
                    className={`max-w-[75%] px-4 py-3 rounded-2xl text-sm leading-relaxed font-medium whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-brand-orange text-white rounded-br-sm'
                        : 'bg-white text-slate-700 border border-slate-100 shadow-sm rounded-bl-sm'
                    }`}
                  >
                    {msg.role === 'ai'
                      ? msg.content.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <strong key={j} className="font-semibold text-slate-900">{part}</strong> : part))
                      : msg.content}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="w-7 h-7 bg-gradient-to-br from-orange-400 to-amber-400 rounded-xl flex items-center justify-center mr-2 flex-shrink-0">
                    <Sparkles size={12} className="text-white" />
                  </div>
                  <div className="bg-white border border-slate-100 shadow-sm rounded-2xl rounded-bl-sm px-4 py-3">
                    <Loader2 size={16} className="animate-spin text-brand-orange" />
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t border-slate-100 bg-white">
              <div className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendMessage()}
                  placeholder="Ask about your health..."
                  className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-orange/30 focus:border-brand-orange transition-all"
                />
                <button
                  onClick={sendMessage}
                  disabled={!chatInput.trim() || chatLoading}
                  className="w-11 h-11 bg-brand-orange hover:bg-brand-orange-light text-white rounded-2xl flex items-center justify-center transition-all shadow-md shadow-orange-200/50 disabled:opacity-50 active:scale-95"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
