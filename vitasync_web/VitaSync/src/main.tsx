import { StrictMode, Component } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BrowserRouter } from 'react-router-dom'

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-10 text-center">
          <h1 className="text-4xl font-black text-slate-900 mb-4">Oops!</h1>
          <p className="text-slate-500 mb-8 max-w-sm">Something went wrong while loading VitaSync. Please refresh the page.</p>
          <button 
            onClick={() => window.location.reload()}
            className="px-8 py-3 bg-brand-orange text-white font-black rounded-2xl shadow-xl shadow-orange-200"
          >
            Refresh App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
