'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import LoginForm from '@/components/auth/LoginForm';
import OnboardingForm from '@/components/auth/OnboardingForm';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import Badge, { RankBadge, StatusBadge, NotificationBadge, AchievementBadge, getUserAchievements, getUserRank } from '@/components/ui/Badge';
import GroupRoom from '@/components/group/GroupRoom';
import NGLMode from '@/components/ngl/NGLMode';
import WaveCoins from '@/components/WaveCoins';
import VideoCall from '@/components/video/VideoCall';
import RoomManager from '@/components/video/RoomManager';
import { supabase } from '@/lib/supabase';
import { Video, Users, Sparkles, Globe, Zap, Play, MessageCircle, Heart, Star, Moon, Sun, Trophy, Crown, Bell, Settings, Coins } from 'lucide-react';

// VELO Logo Component
const VeloLogo = ({ size = 8 }) => (
  <div className="flex items-center space-x-1">
    <motion.div
      animate={{ 
        scale: [1, 1.1, 1],
        rotate: [0, 360, 0]
      }}
      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      className={`relative w-${size} h-${size} bg-gradient-to-br from-emerald-400 via-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg`}
    >
      <motion.div
        animate={{ scale: [0.8, 1, 0.8] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="absolute inset-2 bg-white/20 rounded-lg flex items-center justify-center"
      >
        <Play className={`h-${size/2} w-${size/2} text-white fill-current`} />
      </motion.div>
      <div className="absolute -top-1 -right-1 w-3 h-3 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full animate-pulse" />
    </motion.div>
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex flex-col"
    >
      <h1 className={`text-${size > 6 ? '3xl' : 'xl'} font-black bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-600 bg-clip-text text-transparent`}>
        VELO
      </h1>
      {size > 6 && (
        <p className="text-xs text-gray-400 -mt-1 font-medium">VIDEO + HELLO</p>
      )}
    </motion.div>
  </div>
);

// Main App Content Component
function AppContent() {
  const { user, loading, signInWithEmail } = useAuth();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [authUser, setAuthUser] = useState<any>(null);
  
  // Dark Mode State
  const [darkMode, setDarkMode] = useState(false);
  
  // UPDATED: Added 'wavecoins' and 'ngl' features
  const [currentFeature, setCurrentFeature] = useState<'dashboard' | 'grouprooms' | 'ngl' | 'wavecoins' | 'quickvelo' | 'roommanager'>('dashboard');
  
  // Video Chat State
  const [showVideoCall, setShowVideoCall] = useState(false);
  const [showRoomManager, setShowRoomManager] = useState(false);
  const [videoCallType, setVideoCallType] = useState<'quick' | 'room'>('quick');
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [currentRoomPassword, setCurrentRoomPassword] = useState<string | null>(null);

  // Previous users for request feature
  const [previousUsers, setPreviousUsers] = useState<string[]>([]);

  // User Stats for Badge System
  const [userStats, setUserStats] = useState({
    totalConnections: 25,
    totalMessages: 150,
    joinDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    reconnectRequests: 12,
    totalSessions: 45
  });

  // Notification state
  const [notifications, setNotifications] = useState(3);

  // Toast Hook
  const { success, error: showError, info, warning } = useToast();

  // Proper state management for onboarding
  useEffect(() => {
    console.log('=== PAGE STATE CHECK ===');
    console.log('User:', user);
    console.log('Loading:', loading);
    console.log('ShowOnboarding:', showOnboarding);

    const checkAuthState = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      console.log('Session in page:', session?.user?.id);
      
      if (session?.user && !user && !loading) {
        console.log('Setting onboarding true - authenticated but no profile');
        setAuthUser(session.user);
        setShowOnboarding(true);
      } else if (user) {
        console.log('Setting onboarding false - user profile loaded');
        setShowOnboarding(false);
        setAuthUser(null);
        loadUserStats(user.id);
        success('Welcome back!', `Good to see you again, ${user.anonymous_name}! 🎉`);
      } else if (!session?.user) {
        console.log('No session user - hiding onboarding');
        setShowOnboarding(false);
        setAuthUser(null);
      }
    };
    
    if (!loading) {
      checkAuthState();
    }
  }, [user, loading, success]);

  // Load User Stats for Badge System
  const loadUserStats = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_stats')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (data) {
        setUserStats({
          totalConnections: data.total_connections || 25,
          totalMessages: data.total_call_duration_minutes || 150,
          joinDate: new Date(data.last_active_at || Date.now() - 30 * 24 * 60 * 60 * 1000),
          reconnectRequests: Math.floor(data.total_connections / 5) || 12,
          totalSessions: data.total_sessions || 45
        });
      }
    } catch (error) {
      console.error('Error loading user stats:', error);
    }
  };

  const handleLogin = async (email: string, password: string) => {
    const result = await signInWithEmail(email, password);
    if (!result.error) {
      success('Login Successful!', 'Welcome to VELO! 🚀');
    } else {
      showError('Login Failed', result.error.message);
    }
    return result;
  };

  const handleSignUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
    });
    
    if (!error) {
      info('Check Your Email', 'We sent you a verification link! 📧');
    } else {
      showError('Sign Up Failed', error.message);
    }
    
    return { error };
  };

  // Dark Mode Toggle Function
  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
    info('Theme Changed', `Switched to ${darkMode ? 'Light' : 'Dark'} mode! ${darkMode ? '☀️' : '🌙'}`);
  };

  // Test Toast Function
  const testToast = () => {
    const toasts = [
      () => success('Success!', 'This is a success message! ✅'),
      () => showError('Error!', 'This is an error message! ❌'),
      () => info('Info!', 'This is an info message! ℹ️'),
      () => warning('Warning!', 'This is a warning message! ⚠️')
    ];
    
    const randomToast = toasts[Math.floor(Math.random() * toasts.length)];
    randomToast();
  };

  // handleOnboardingComplete
  const handleOnboardingComplete = async (data: {
    year: number;
    gender: 'male' | 'female' | 'other';
    anonymousName: string;
  }) => {
    if (!authUser) {
      console.error('No authenticated user found');
      showError('Error', 'No authenticated user found. Please try logging in again.');
      return;
    }

    try {
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      if (existingProfile) {
        console.log('Profile already exists, redirecting...');
        setShowOnboarding(false);
        window.location.reload();
        return;
      }

      const profileData = {
        id: authUser.id,
        email: authUser.email,
        year: data.year,
        gender: data.gender,
        anonymous_name: data.anonymousName,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: result, error } = await supabase
        .from('profiles')
        .insert(profileData)
        .select();

      if (error) {
        console.error('Profile creation failed:', error);
        if (error.code === '23505') {
          setShowOnboarding(false);
          window.location.reload();
        } else {
          showError('Profile Creation Failed', error.message);
        }
        return;
      }

      if (result && result.length > 0) {
        console.log('Profile created successfully');
        success('Profile Created!', 'Welcome to VELO! Let\'s start connecting! 🎉');
        setShowOnboarding(false);
        window.location.reload();
      }
      
    } catch (err) {
      console.error('Unexpected error:', err);
      showError('Unexpected Error', `${err}`);
    }
  };

  // Video Call Functions
  const startQuickVELO = () => {
    console.log('Starting Quick VELO...');
    setVideoCallType('quick');
    setCurrentRoomId(null);
    setCurrentRoomPassword(null);
    setShowVideoCall(true);
    info('Starting Quick VELO', 'Finding you an amazing connection! 🚀');
  };

  const showRoomOptions = () => {
    console.log('Showing VELO Room options...');
    setShowRoomManager(true);
    info('Room Manager', 'Create or join private rooms! 🏠');
  };

  const handleJoinRoom = (roomId: string, password: string) => {
    console.log('Joining room:', roomId);
    setVideoCallType('room');
    setCurrentRoomId(roomId);
    setCurrentRoomPassword(password);
    setShowRoomManager(false);
    setShowVideoCall(true);
    success('Joining Room', `Connecting to room ${roomId}! 🚪`);
  };

  const handleCreateRoom = (roomId: string, password: string) => {
    console.log('Creating room:', roomId);
    setVideoCallType('room');
    setCurrentRoomId(roomId);
    setCurrentRoomPassword(password);
    setShowRoomManager(false);
    setShowVideoCall(true);
    success('Room Created!', `Your room ${roomId} is ready! 🎪`);
  };

  const endVideoCall = () => {
    console.log('Ending video call...');
    setShowVideoCall(false);
    setCurrentRoomId(null);
    setCurrentRoomPassword(null);
    info('Call Ended', 'Thanks for using VELO! 👋');
  };

  const backFromRoomManager = () => {
    console.log('Back from room manager...');
    setShowRoomManager(false);
  };

  const handleNextUser = () => {
    console.log('Finding next user...');
    if (currentRoomId && !previousUsers.includes(currentRoomId)) {
      setPreviousUsers(prev => [...prev.slice(-4), currentRoomId!]);
    }
    info('Finding Next Match', 'Looking for your next connection! 🔄');
  };

  const handleRequestPrevious = () => {
    console.log('Requesting previous users...');
    if (previousUsers.length > 0) {
      info('Previous Users', `You have ${previousUsers.length} previous connections available! 👥`);
    } else {
      warning('No Previous Users', 'Try the Next button first to build your connection history! 🔍');
    }
  };

  console.log('https://velo-signaling-server.onrender.com');
  console.log('Loading:', loading);
  console.log('ShowOnboarding:', showOnboarding);
  console.log('User exists:', !!user);
  console.log('CurrentFeature:', currentFeature);
  console.log('ShowVideoCall:', showVideoCall);
  console.log('ShowRoomManager:', showRoomManager);

  // Show Video Call if active
  if (showVideoCall) {
    return (
      <VideoCall
        onEndCall={endVideoCall}
        onNextUser={handleNextUser}
        onRequestPrevious={handleRequestPrevious}
        roomId={currentRoomId || undefined}
        isQuickCall={videoCallType === 'quick'}
        userProfile={user!}
      />
    );
  }

  // Show Room Manager if active
  if (showRoomManager) {
    return (
      <RoomManager
        onBack={backFromRoomManager}
        onJoinRoom={handleJoinRoom}
        onCreateRoom={handleCreateRoom}
        userProfile={user}
      />
    );
  }

  // Show Wave Coins if active
  if (currentFeature === 'wavecoins') {
    return (
      <WaveCoins
        userProfile={user!}
        onBack={() => setCurrentFeature('dashboard')}
        darkMode={darkMode}
      />
    );
  }

  // Show Group Rooms if active
  if (currentFeature === 'grouprooms') {
    return (
      <GroupRoom
        userProfile={user!}
        onLeaveRoom={() => setCurrentFeature('dashboard')}
        darkMode={darkMode}
      />
    );
  }

  // Show NGL Mode if active
  if (currentFeature === 'ngl') {
    return (
      <NGLMode
        userProfile={user!}
        onBack={() => setCurrentFeature('dashboard')}
        darkMode={darkMode}
      />
    );
  }

  // Loading state with cool animation
  if (loading) {
    console.log('Rendering loading state');
    return (
      <div className={`min-h-screen flex items-center justify-center transition-colors duration-300 ${
        darkMode 
          ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
          : 'bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900'
      }`}>
        <motion.div className="text-center">
          <VeloLogo size={12} />
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full mx-auto mt-4"
          />
          <p className="text-white mt-4 font-medium">Loading VELO...</p>
        </motion.div>
      </div>
    );
  }

  // Show onboarding if user authenticated but no profile
  if (showOnboarding) {
    console.log('Rendering onboarding form');
    return <OnboardingForm onComplete={handleOnboardingComplete} />;
  }

  // Show login if no user
  if (!user) {
    console.log('Rendering login form');
    return <LoginForm onLogin={handleLogin} onSignUp={handleSignUp} />;
  }

  // Get user achievements and rank
  const userAchievements = getUserAchievements(userStats);
  const userRank = getUserRank(userStats.totalConnections);

  // Main Dashboard for authenticated users
  console.log('Rendering main dashboard for user:', user.anonymous_name);
  return (
    <div className={`min-h-screen relative overflow-hidden transition-colors duration-300 ${
      darkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
        : 'bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900'
    }`}>
      {/* Animated Background Elements */}
      <div className="absolute inset-0">
        {/* Floating Orbs */}
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            animate={{ 
              x: [0, 100 + i * 20, 0],
              y: [0, -100 + i * 30, 0],
              scale: [1, 1.2, 1],
            }}
            transition={{ 
              duration: 15 + i * 5, 
              repeat: Infinity, 
              ease: "easeInOut",
              delay: i * 2
            }}
            className={`absolute w-32 h-32 bg-gradient-to-r ${
              darkMode 
                ? (i % 3 === 0 ? 'from-gray-500/10 to-gray-600/10' :
                   i % 3 === 1 ? 'from-gray-600/10 to-gray-700/10' :
                   'from-gray-700/10 to-gray-500/10')
                : (i % 3 === 0 ? 'from-emerald-500/10 to-blue-500/10' :
                   i % 3 === 1 ? 'from-blue-500/10 to-purple-500/10' :
                   'from-purple-500/10 to-emerald-500/10')
            } rounded-full blur-xl`}
            style={{
              top: `${20 + i * 15}%`,
              left: `${10 + i * 15}%`,
            }}
          />
        ))}
      </div>

      {/* UPDATED: Header with Wave Coins, Dark Mode Toggle & Enhanced Badges */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="relative z-10 p-6 flex items-center justify-between"
      >
        <VeloLogo size={8} />
        <div className="flex items-center space-x-4">
          {/* NEW: Wave Coins Button */}
          <motion.button
            onClick={() => setCurrentFeature('wavecoins')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className={`p-3 rounded-full transition-colors shadow-lg ${
              darkMode 
                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30' 
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
            }`}
            title="Wave Coins - Virtual Currency"
          >
            <Coins className="h-5 w-5" />
          </motion.button>

          {/* Test Toast Button */}
          <motion.button
            onClick={testToast}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className={`p-3 rounded-full transition-colors shadow-lg ${
              darkMode 
                ? 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-400 border border-purple-500/30' 
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
            }`}
            title="Test Notifications"
          >
            <NotificationBadge count={notifications}>
              <Bell className="h-5 w-5" />
            </NotificationBadge>
          </motion.button>

          {/* Dark Mode Toggle Button */}
          <motion.button
            onClick={toggleDarkMode}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className={`p-3 rounded-full transition-colors shadow-lg ${
              darkMode 
                ? 'bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 border border-yellow-500/30' 
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
            }`}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </motion.button>

          {/* Enhanced User Profile with ALL Badges */}
          <motion.div 
            whileHover={{ scale: 1.05 }}
            className={`text-right backdrop-blur-sm rounded-lg p-4 border transition-colors ${
              darkMode 
                ? 'bg-gray-800/50 border-gray-600/30' 
                : 'bg-white/10 border-white/20'
            }`}
          >
            <div className="flex items-center space-x-3">
              <div className="text-right">
                {/* Name and Status */}
                <div className="flex items-center space-x-2 justify-end mb-1">
                  <p className="text-white font-bold text-lg">{user.anonymous_name}</p>
                  <StatusBadge status="online" />
                </div>
                
                {/* Year, Gender and Rank */}
                <div className="flex items-center space-x-2 justify-end mb-2">
                  <p className={`text-sm font-medium ${
                    darkMode ? 'text-blue-400' : 'text-emerald-400'
                  }`}>Year {user.year} • {user.gender}</p>
                  <RankBadge connections={userStats.totalConnections} showTitle={false} />
                </div>
                
                {/* Achievement Badges */}
                <div className="flex items-center space-x-1 justify-end flex-wrap gap-1">
                  {userAchievements.slice(0, 3).map((achievement) => (
                    <AchievementBadge 
                      key={achievement} 
                      achievement={achievement}
                      unlocked={true}
                    />
                  ))}
                  {userAchievements.length > 3 && (
                    <Badge
                      variant="solid"
                      size="sm"
                      color="bg-gray-500"
                      title={`+${userAchievements.length - 3}`}
                    />
                  )}
                  <Badge
                    variant="solid"
                    size="sm"
                    color="bg-green-500"
                    title="Beta Tester"
                    icon={Trophy}
                  />
                </div>
              </div>
              
              <motion.div
                whileHover={{ scale: 1.1, rotate: 360 }}
                transition={{ duration: 0.3 }}
                className="w-12 h-12 bg-gradient-to-r from-emerald-500 to-blue-600 rounded-full flex items-center justify-center shadow-lg relative"
              >
                <Users className="h-6 w-6 text-white" />
                {userStats.totalConnections > 0 && (
                  <NotificationBadge count={userStats.totalConnections}>
                    <div></div>
                  </NotificationBadge>
                )}
              </motion.div>
            </div>
          </motion.div>
        </div>
      </motion.header>

      {/* Main Content */}
      <div className="relative z-10 container mx-auto px-6 py-12">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-center mb-12"
        >
          <motion.h2 
            className="text-5xl md:text-7xl font-black text-white mb-6"
            animate={{ 
              textShadow: [
                '0 0 20px rgba(16, 185, 129, 0.5)',
                '0 0 40px rgba(59, 130, 246, 0.5)',
                '0 0 20px rgba(139, 92, 246, 0.5)',
                '0 0 20px rgba(16, 185, 129, 0.5)',
              ]
            }}
            transition={{ duration: 4, repeat: Infinity }}
          >
            Ready to{' '}
            <motion.span
              animate={{ 
                color: [
                  '#10B981',
                  '#3B82F6', 
                  '#8B5CF6',
                  '#EC4899',
                  '#10B981'
                ]
              }}
              transition={{ duration: 3, repeat: Infinity }}
              className="font-black"
            >
              VELO
            </motion.span>
            ?
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className={`text-2xl max-w-3xl mx-auto font-medium ${
              darkMode ? 'text-gray-300' : 'text-gray-300'
            }`}
          >
            <Heart className="inline h-6 w-6 text-red-500 mx-2" />
            Fast, Friendly, and Fun video conversations with your college peers
            <Star className="inline h-6 w-6 text-yellow-500 mx-2" />
          </motion.p>
        </motion.div>

        {/* UPDATED: Main 3 Cards - Quick VELO, Group Rooms, NGL Mode */}
        <div className="grid md:grid-cols-1 lg:grid-cols-3 gap-8 max-w-6xl mx-auto mb-16">
          {/* Quick VELO Card */}
          <motion.div
            initial={{ x: -50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.4 }}
            whileHover={{ 
              scale: 1.05, 
              rotateY: 5,
              boxShadow: "0 25px 50px rgba(16, 185, 129, 0.3)"
            }}
            className={`backdrop-blur-lg rounded-3xl p-8 border cursor-pointer group relative overflow-hidden transition-colors ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30' 
                : 'bg-white/15 border-white/30'
            }`}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <motion.div
                  animate={{ rotate: [0, 15, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <Video className="h-16 w-16 text-emerald-400 group-hover:text-emerald-300 transition-colors" />
                </motion.div>
                <motion.div
                  animate={{ scale: [1, 1.3, 1], opacity: [1, 0.5, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-4 h-4 bg-green-500 rounded-full shadow-lg"
                />
              </div>
              <h3 className="text-3xl font-black text-white mb-4">Quick VELO</h3>
              <p className={`mb-6 text-lg ${
                darkMode ? 'text-gray-300' : 'text-gray-300'
              }`}>
                Jump into instant video chats with amazing people
              </p>
              <motion.button
                onClick={startQuickVELO}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 to-blue-600 text-white rounded-xl font-bold text-lg hover:from-emerald-600 hover:to-blue-700 transition-all shadow-lg"
              >
                🚀 Start VELOing
              </motion.button>
            </div>
          </motion.div>

          {/* Group Rooms Card */}
          <motion.div
            initial={{ x: 0, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.6 }}
            whileHover={{ 
              scale: 1.05, 
              rotateY: -5,
              boxShadow: "0 25px 50px rgba(59, 130, 246, 0.3)"
            }}
            className={`backdrop-blur-lg rounded-3xl p-8 border cursor-pointer group relative overflow-hidden transition-colors ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30' 
                : 'bg-white/15 border-white/30'
            }`}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <motion.div
                  animate={{ rotate: [0, -15, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <Users className="h-16 w-16 text-blue-400 group-hover:text-blue-300 transition-colors" />
                </motion.div>
                <motion.div
                  animate={{ 
                    rotate: [0, 180, 360],
                    scale: [1, 1.2, 1]
                  }}
                  transition={{ duration: 3, repeat: Infinity }}
                >
                  <Sparkles className="h-8 w-8 text-yellow-400" />
                </motion.div>
              </div>
              <h3 className="text-3xl font-black text-white mb-4">Group Rooms</h3>
              <p className={`mb-6 text-lg ${
                darkMode ? 'text-gray-300' : 'text-gray-300'
              }`}>
                Join topic-based rooms with multiple people
              </p>
              <motion.button
                onClick={() => setCurrentFeature('grouprooms')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="w-full py-4 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-bold text-lg hover:from-blue-600 hover:to-purple-700 transition-all shadow-lg"
              >
                🏛️ Explore Groups
              </motion.button>
            </div>
          </motion.div>

          {/* NEW: NGL Mode Card (Moved from bottom to top) */}
          <motion.div
            initial={{ x: 50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.8 }}
            whileHover={{ 
              scale: 1.05, 
              rotateY: 5,
              boxShadow: "0 25px 50px rgba(236, 72, 153, 0.3)"
            }}
            className={`backdrop-blur-lg rounded-3xl p-8 border cursor-pointer group relative overflow-hidden transition-colors ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30' 
                : 'bg-white/15 border-white/30'
            }`}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-pink-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <motion.div
                  animate={{ rotate: [0, -10, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <MessageCircle className="h-16 w-16 text-pink-400 group-hover:text-pink-300 transition-colors" />
                </motion.div>
                <motion.div
                  animate={{ 
                    scale: [1, 1.3, 1],
                    opacity: [1, 0.7, 1]
                  }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <Heart className="h-8 w-8 text-red-400" />
                </motion.div>
              </div>
              <h3 className="text-3xl font-black text-white mb-4">NGL Mode</h3>
              <p className={`mb-6 text-lg ${
                darkMode ? 'text-gray-300' : 'text-gray-300'
              }`}>
                Send and receive anonymous questions & messages
              </p>
              <motion.button
                onClick={() => setCurrentFeature('ngl')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="w-full py-4 bg-gradient-to-r from-pink-500 to-rose-600 text-white rounded-xl font-bold text-lg hover:from-pink-600 hover:to-rose-700 transition-all shadow-lg"
              >
                💬 Ask Anonymously
              </motion.button>
            </div>
          </motion.div>
        </div>

        {/* UPDATED: Single Private Rooms Feature (Removed other 3 features) */}
        <motion.div
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="max-w-2xl mx-auto"
        >
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.8 }}
            whileHover={{ scale: 1.05, y: -5 }}
            onClick={showRoomOptions}
            className={`text-center p-8 backdrop-blur-sm rounded-3xl border transition-all cursor-pointer ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30 hover:border-gray-500/40' 
                : 'bg-white/10 border-white/20 hover:border-white/40'
            }`}
          >
            <motion.div
              whileHover={{ rotate: 360 }}
              transition={{ duration: 0.5 }}
              className="w-20 h-20 bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg"
            >
              <Globe className="h-10 w-10 text-white" />
            </motion.div>
            <h4 className="text-white font-bold text-2xl mb-4">Private Rooms</h4>
            <p className={`text-lg leading-relaxed ${
              darkMode ? 'text-gray-400' : 'text-gray-400'
            }`}>
              Create private rooms and invite friends for group video fun
            </p>
          </motion.div>
        </motion.div>

        {/* Footer CTA */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="text-center mt-16"
        >
          <motion.p 
            animate={{ 
              color: ['#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#10B981']
            }}
            transition={{ duration: 4, repeat: Infinity }}
            className="text-xl font-bold mb-4"
          >
            🌟 Welcome to the future of college connections! 🌟
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}

// Main App Component wrapped with ToastProvider
export default function Home() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
