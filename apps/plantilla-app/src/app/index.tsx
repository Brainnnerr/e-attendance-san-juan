import { useState } from 'react';
import SplashScreen from '@/screens/SplashScreen';
import LoginScreen from '@/screens/LoginScreen';
import MainDashboard from '@/screens/MainDashboard';

export default function Index() {
  const [showSplash, setShowSplash] = useState(true);
  const [member, setMember] = useState<any>(null);

  const handleLoginSuccess = (m: any) => {
    console.log('[LOGIN SUCCESS]', m?.plantilla_code, '-', m?.full_name, `(${m?.category})`);
    setMember(m);
  };

  const handleLogout = () => {
    console.log('[LOGOUT]', member?.plantilla_code);
    setMember(null);
  };

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (!member) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
  <MainDashboard
    member={member}
    onLogout={handleLogout}
    onMemberUpdate={(updated: any) => setMember(updated)}
  />
);
}