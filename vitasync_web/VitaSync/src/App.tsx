import { useState, useEffect } from 'react';
import { SplashScreen } from './components/SplashScreen';
import { LoginPage } from './components/LoginPage';
import { SignupPage } from './components/SignupPage';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
// Unused cards have been removed
import { SettingsPage } from './components/SettingsPage';
import { ProfilePage } from './components/ProfilePage';
import { NutritionPage } from './components/NutritionPage';
import { FitnessPage } from './components/FitnessPage';
import { FoodLogPage } from './components/FoodLogPage';
import { ActivityHealthPage } from './components/ActivityHealthPage';
import { AboutPage } from './components/AboutPage';
import { SecurityPage } from './components/SecurityPage';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { type HomeData, defaultHomeData, type AppView } from './types';
import './App.css';

// ── Mock data (fallback when API unavailable) ──────────────────────────────
const getMockData = (): HomeData => ({
  health_score: 87,
  health_score_trend: 3.2,
  streak_days: 14,
  net_calories: 1840,
  net_calories_goal: 2200,
  active_burn: 620,
  active_burn_goal: 800,
  daily_steps: 8200,
  daily_steps_goal: 10000,
  ai_feedback:
    'Your metabolic flexibility is improving significantly. To optimize your recovery tonight, consider decreasing your blue light exposure 2 hours before sleep. Your glucose levels have remained stable throughout the day.',
  sleep_data: [
    { day: 'Mon', hours: 7.2, recovery: 85 },
    { day: 'Tue', hours: 6.8, recovery: 72 },
    { day: 'Wed', hours: 7.5, recovery: 90 },
    { day: 'Thu', hours: 8.0, recovery: 95 },
    { day: 'Fri', hours: 7.1, recovery: 82 },
    { day: 'Sat', hours: 8.5, recovery: 88 },
    { day: 'Sun', hours: 7.9, recovery: 92 },
  ],
  height: null,
  weight: null,
});

import { HomePage } from './components/HomePage';

// ── Placeholder pages ──────────────────────────────────────────────────────
const PlaceholderPage = ({ title, desc }: { title: string; desc: string }) => (
  <main className="flex-1 p-10 flex items-center justify-center">
    <div className="text-center">
      <div className="w-20 h-20 bg-orange-50 rounded-3xl flex items-center justify-center mx-auto mb-5">
        <span className="text-4xl">🚧</span>
      </div>
      <h2 className="text-2xl font-black text-slate-900 mb-2">{title}</h2>
      <p className="text-slate-400 font-medium max-w-xs">{desc}</p>
    </div>
  </main>
);

// ── Dashboard shell ────────────────────────────────────────────────────────
const Dashboard = ({
  userName,
  userEmail,
  onLogout,
}: {
  userName: string;
  userEmail: string;
  onLogout: () => void;
}) => {
  const [data, setData] = useState<HomeData>(defaultHomeData);
  const [loading, setLoading] = useState(true);
  const [activeSidebarPage, setActiveSidebarPage] = useState('Home');
  const [activeHeaderTab, setActiveHeaderTab] = useState('Dashboard');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const userId = localStorage.getItem('current_user_id');
      
      if (!userId || userId === 'dev_user_123' || userId === 'null') {
        console.error("User session not found");
        setLoading(false);
        return;
      }

      try {
        // Fetch Home Data and Profile in parallel
        const [homeRes, profileRes] = await Promise.all([
          fetch(`/api/get_home_data?user_id=${userId}&dev_offset=0&date=${new Date().toLocaleDateString('en-CA')}`),
          fetch(`/api/get_profile?user_id=${userId}`)
        ]);

        if (!homeRes.ok || !profileRes.ok) throw new Error('API error');
        
        const homeJson = await homeRes.json();
        const profileJson = await profileRes.json();
        
        // Merge home data with profile info (height, weight, dob)
        setData({ 
          ...defaultHomeData, 
          ...homeJson,
          daily_steps: Number(homeJson.steps_count ?? homeJson.daily_steps ?? 0),
          height: profileJson.height || homeJson.height,
          weight: profileJson.weight || homeJson.weight,
          dob: profileJson.dob || profileJson.birth_date // Backend might use dob or birth_date
        });
      } catch (err) {
        console.warn('Backend not available or fetch failed – using mock data.', err);
        setData(getMockData());
      } finally {
        setTimeout(() => setLoading(false), 700);
      }
    };
    // Reload on every return to Home, so new steps, meals and profile changes show without logging in again.
    if (activeSidebarPage === 'Home' && activeHeaderTab === 'Dashboard') fetchData();
  }, [activeSidebarPage, activeHeaderTab]);

  const handleHeaderTab = (tab: string) => {
    setActiveHeaderTab(tab);
    if (tab === 'Dashboard') setActiveSidebarPage('Home');
  };

  const renderMainContent = () => {
    // Settings tab takes priority
    if (activeHeaderTab === 'Settings') {
      return (
        <SettingsPage
          userName={userName}
          userEmail={userEmail}
          onLogout={onLogout}
        />
      );
    }
    if (activeHeaderTab === 'Reports') {
      return <PlaceholderPage title="Reports" desc="Detailed weekly and monthly health reports coming soon." />;
    }
    // Sidebar pages
    switch (activeSidebarPage) {
      case 'Home':
        return (
          <HomePage
            data={data}
            loading={loading}
            onUnlockBMI={() => {
              setActiveSidebarPage('Profile');
            }}
          />
        );
      case 'Nutrition':
        return (
          <NutritionPage 
            onGoToProfile={() => setActiveSidebarPage('Profile')} 
          />
        );
      case 'Food Log':
        return <FoodLogPage />;
      case 'Activity':
        return <ActivityHealthPage />;
      case 'Fitness':
        return (
          <FitnessPage 
            onGoToNutrition={() => setActiveSidebarPage('Nutrition')}
            onGoToProfile={() => setActiveSidebarPage('Profile')}
          />
        );
      case 'Profile':
        return <ProfilePage />;
      default:
        return null;
    }
  };

  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex bg-brand-offwhite">
      <Sidebar
        activePage={activeSidebarPage}
        onPageChange={(page) => {
          setActiveSidebarPage(page);
          setActiveHeaderTab('Dashboard');
          navigate('/');
        }}
      />
      <div className="flex-1 ml-20 md:ml-64 flex flex-col min-h-screen">
        <Header
          userName={userName}
          activeTab={activeHeaderTab}
          onTabChange={handleHeaderTab}
        />
        <Routes>
          <Route path="/about" element={<AboutPage />} />
          <Route path="/security" element={<SecurityPage />} />
          <Route path="*" element={renderMainContent()} />
        </Routes>
      </div>
    </div>
  );
};

function isE2ERun() {
  return new URLSearchParams(window.location.search).get('e2e') === '1';
}

function initialView(): AppView {
  if (!isE2ERun()) return 'splash';
  const storedId = localStorage.getItem('current_user_id');
  const storedName = localStorage.getItem('user_name');
  return storedId && storedName ? 'dashboard' : 'login';
}

// ── Root App ───────────────────────────────────────────────────────────────
function App() {
  const [view, setView] = useState<AppView>(initialView);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');

  // Check persisted session
  useEffect(() => {
    const storedId = localStorage.getItem('current_user_id');
    const storedName = localStorage.getItem('user_name');
    const storedEmail = localStorage.getItem('user_email');
    
    if (storedId && storedName && storedEmail) {
      setUserName(storedName);
      setUserEmail(storedEmail);
      const timer = setTimeout(() => setView('dashboard'), isE2ERun() ? 0 : 2500);
      return () => clearTimeout(timer);
    } else if (isE2ERun()) {
      setView('login');
    }
  }, []);

  const handleSplashComplete = () => {
    const storedId = localStorage.getItem('current_user_id');
    const storedName = localStorage.getItem('user_name');
    if (storedId && storedName) {
      setView('dashboard');
    } else {
      setView('login');
    }
  };

  const handleLoginSuccess = (userId: string, name: string, email: string) => {
    setUserName(name);
    setUserEmail(email);
    localStorage.setItem('user_email', email);
    setView('dashboard');
  };

  const handleSignupSuccess = (userId: string, name: string, email: string) => {
    setUserName(name);
    setUserEmail(email);
    localStorage.setItem('user_email', email);
    setView('dashboard');
  };

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();
    setUserName('');
    setUserEmail('');
    setView('login');
  };

  return (
    <>
      {view === 'splash' && <SplashScreen onComplete={handleSplashComplete} />}

      {view === 'login' && (
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onGoToSignup={() => setView('signup')}
        />
      )}

      {view === 'signup' && (
        <SignupPage
          onSignupSuccess={handleSignupSuccess}
          onGoToLogin={() => setView('login')}
        />
      )}

      {view === 'dashboard' && (
        <Dashboard
          userName={userName}
          userEmail={userEmail}
          onLogout={handleLogout}
        />
      )}

      {/* Fallback to prevent blank page */}
      {!['splash', 'login', 'signup', 'dashboard'].includes(view) && (
        <div className="min-h-screen flex items-center justify-center bg-white">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-800">Something went wrong</h2>
            <button onClick={() => setView('login')} className="mt-4 text-brand-orange font-bold">Return to Login</button>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
