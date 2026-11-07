// Author: forsearch | Updated: 2026-11-01
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/app.css';
import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import AuthPage from './components/AuthPage';
import MigrationWizard from './components/MigrationWizard';
import { fetchMe, SessionUser } from './services/authClient';
import { AlertProvider } from './components/GlobalAlert';

// 登录门：未登录展示完整登录页，登录后进入应用；支持本地离线预览参数
function AuthGate() {
  const isLocalPreview =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      window.location.search.includes('studio_preview=1'));

  const [user, setUser] = useState<SessionUser | null | undefined>(
    isLocalPreview
      ? { id: 'admin_local', email: 'admin@manga.local', role: 'admin', status: 'active' }
      : undefined
  );

  useEffect(() => {
    if (isLocalPreview) return;
    fetchMe().then(setUser);
  }, [isLocalPreview]);

  if (user === undefined) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#0b0b0e]">
        <div className="w-8 h-8 border-2 border-cyan-400/30 border-t-cyan-300 rounded-full animate-spin" />
      </div>
    );
  }
  if (!user) {
    return <AuthPage onAuthed={(u) => setUser(u)} />;
  }
  return (
    <>
      <App />
      <MigrationWizard user={user} />
    </>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <AlertProvider>
      <AuthGate />
    </AlertProvider>
  </React.StrictMode>
);
