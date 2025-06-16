'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, UserPlus, LogIn, Play, CheckCircle } from 'lucide-react';

interface LoginFormProps {
  onLogin: (email: string, password: string) => Promise<{ error?: any }>;
  onSignUp: (email: string, password: string) => Promise<{ error?: any }>;
}

// VELO Logo Component
const VeloLogo = ({ size = 8 }) => (
  <div className="flex items-center space-x-2">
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
      <h1 className="text-3xl font-black bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-600 bg-clip-text text-transparent">
        VELO
      </h1>
      <p className="text-xs text-gray-400 -mt-1 font-medium">VIDEO + HELLO</p>
    </motion.div>
  </div>
);

export default function LoginForm({ onLogin, onSignUp }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [signupEmail, setSignupEmail] = useState('');

  const validateEmail = (email: string) => {
    return email.endsWith('@srmist.edu.in');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!validateEmail(email)) {
      setError('Please use your college email (@srmist.edu.in)');
      return;
    }

    if (isSignUp && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    
    if (isSignUp) {
      // Handle Signup
      const { error } = await onSignUp(email, password);
      
      if (error) {
        // Check if it's a rate limiting error
        if (error.message?.includes('seconds')) {
          setError(`Rate limited: ${error.message}`);
        } else if (error.message?.includes('already registered')) {
          setError('This email is already registered. Try signing in instead.');
        } else {
          setError(error.message);
        }
      } else {
        // Signup successful - show confirmation message
        setSignupSuccess(true);
        setSignupEmail(email);
        setEmail('');
        setPassword('');
        setConfirmPassword('');
      }
    } else {
      // Handle Login
      const { error } = await onLogin(email, password);
      
      if (error) {
        if (error.message?.includes('Invalid login credentials')) {
          setError('Invalid email or password. Please check your credentials.');
        } else if (error.message?.includes('Email not confirmed')) {
          setError('Please confirm your email before signing in. Check your inbox.');
        } else {
          setError(error.message);
        }
      }
    }
    
    setLoading(false);
  };

  const toggleMode = () => {
    setIsSignUp(!isSignUp);
    setError('');
    setConfirmPassword('');
    setSignupSuccess(false);
  };

  const backToLogin = () => {
    setSignupSuccess(false);
    setIsSignUp(false);
    setEmail(signupEmail);
    setError('');
  };

  // Show signup success message
  if (signupSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900 relative overflow-hidden">
        {/* Animated Background Elements */}
        <div className="absolute inset-0">
          {[...Array(3)].map((_, i) => (
            <motion.div
              key={i}
              animate={{ 
                x: [0, 100, 0],
                y: [0, -50, 0],
                scale: [1, 1.2, 1],
              }}
              transition={{ 
                duration: 10 + i * 2, 
                repeat: Infinity, 
                ease: "easeInOut",
                delay: i * 1
              }}
              className={`absolute w-32 h-32 bg-gradient-to-r from-emerald-500/10 to-blue-500/10 rounded-full blur-xl`}
              style={{
                top: `${20 + i * 20}%`,
                left: `${20 + i * 20}%`,
              }}
            />
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-md border border-white/20 relative z-10 shadow-2xl text-center"
        >
          <div className="flex items-center justify-center mb-6">
            <VeloLogo size={10} />
          </div>

          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
            className="w-20 h-20 bg-gradient-to-r from-emerald-500 to-blue-600 rounded-full flex items-center justify-center mx-auto mb-6"
          >
            <CheckCircle className="h-10 w-10 text-white" />
          </motion.div>

          <h2 className="text-2xl font-bold text-white mb-4">Check Your Email!</h2>
          
          <p className="text-gray-300 mb-2">
            We've sent a confirmation link to:
          </p>
          
          <p className="text-emerald-400 font-bold text-lg mb-6">
            {signupEmail}
          </p>

          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-6">
            <p className="text-blue-300 text-sm">
              📧 Click the link in your email to activate your VELO account
            </p>
          </div>

          <motion.button
            onClick={backToLogin}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-blue-600 text-white rounded-xl font-bold hover:from-emerald-600 hover:to-blue-700 transition-all"
          >
            Continue to Sign In
          </motion.button>

          <p className="text-gray-400 text-xs mt-4">
            Didn't receive the email? Check your spam folder or try again.
          </p>
        </motion.div>
      </div>
    );
  }

  // Regular login/signup form
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900 relative overflow-hidden">
      {/* Animated Background Elements */}
      <div className="absolute inset-0">
        {[...Array(5)].map((_, i) => (
          <motion.div
            key={i}
            animate={{ 
              x: [0, 100 + i * 30, 0],
              y: [0, -50 + i * 20, 0],
              scale: [1, 1.2, 1],
            }}
            transition={{ 
              duration: 15 + i * 3, 
              repeat: Infinity, 
              ease: "easeInOut",
              delay: i * 1.5
            }}
            className={`absolute w-40 h-40 bg-gradient-to-r ${
              i % 3 === 0 ? 'from-emerald-500/5 to-blue-500/5' :
              i % 3 === 1 ? 'from-blue-500/5 to-purple-500/5' :
              'from-purple-500/5 to-emerald-500/5'
            } rounded-full blur-xl`}
            style={{
              top: `${20 + i * 15}%`,
              left: `${10 + i * 20}%`,
            }}
          />
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-md border border-white/20 relative z-10 shadow-2xl"
      >
        {/* Logo */}
        <div className="flex items-center justify-center mb-8">
          <VeloLogo size={10} />
        </div>

        {/* Welcome Text */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-center mb-6"
        >
          <h2 className="text-2xl font-bold text-white mb-2">
            {isSignUp ? 'Join VELO' : 'Welcome Back'}
          </h2>
          <p className="text-gray-400 text-sm">
            {isSignUp ? 'Create your account and start VELOing!' : 'Sign in to continue your VELO journey'}
          </p>
        </motion.div>

        {/* Toggle Buttons - FIXED */}
        <div className="flex bg-white/5 rounded-xl p-1 mb-6 border border-white/10">
          <motion.button
            type="button"
            onClick={() => isSignUp && toggleMode()}
            className={`flex-1 py-3 px-4 rounded-lg text-sm font-bold transition-all flex items-center justify-center space-x-2 ${
              !isSignUp
                ? 'bg-gradient-to-r from-emerald-500 to-blue-600 text-white shadow-lg'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => !isSignUp && toggleMode()}
            className={`flex-1 py-3 px-4 rounded-lg text-sm font-bold transition-all flex items-center justify-center space-x-2 ${
              isSignUp
                ? 'bg-gradient-to-r from-purple-500 to-pink-600 text-white shadow-lg'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <UserPlus className="h-4 w-4" />
            <span>Sign Up</span>
          </motion.button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Email Input */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            <label className="block text-white text-sm font-medium mb-2">
              College Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@srmist.edu.in"
                className="w-full pl-10 pr-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                required
              />
            </div>
          </motion.div>

          {/* Password Input */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            <label className="block text-white text-sm font-medium mb-2">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-12 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {!isSignUp && (
              <p className="text-xs text-gray-400 mt-1">Minimum 6 characters</p>
            )}
          </motion.div>

          {/* Confirm Password Input (only for signup) */}
          {isSignUp && (
            <motion.div
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              exit={{ x: -20, opacity: 0 }}
            >
              <label className="block text-white text-sm font-medium mb-2">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your password"
                  className="w-full pl-10 pr-12 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </motion.div>
          )}

          {/* Error Message */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-red-400 text-sm text-center bg-red-500/10 border border-red-500/20 rounded-xl p-3"
            >
              ⚠️ {error}
            </motion.div>
          )}

          {/* Submit Button */}
          <motion.button
            type="submit"
            disabled={loading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`w-full py-4 bg-gradient-to-r ${
              isSignUp
                ? 'from-purple-500 to-pink-600 hover:from-purple-600 hover:to-pink-700'
                : 'from-emerald-500 to-blue-600 hover:from-emerald-600 hover:to-blue-700'
            } text-white rounded-xl font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-lg`}
          >
            {loading ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="w-6 h-6 border-2 border-white border-t-transparent rounded-full"
              />
            ) : (
              <>
                {isSignUp ? <UserPlus className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
                <span>{isSignUp ? '🚀 Join VELO' : '⚡ Start VELOing'}</span>
              </>
            )}
          </motion.button>
        </form>

        {/* Footer Text */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="text-center mt-6"
        >
          <p className="text-gray-400 text-sm">
            {isSignUp
              ? '🎓 Only SRMIST students can join VELO'
              : '🌊 Fast, friendly video conversations await'}
          </p>
        </motion.div>

        {/* Additional Info for Sign Up */}
        {isSignUp && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6 }}
            className="mt-4 p-4 bg-gradient-to-r from-emerald-500/10 to-blue-500/10 border border-emerald-500/20 rounded-xl"
          >
            <p className="text-emerald-300 text-xs text-center font-medium">
              ✨ Join thousands of students already VELOing! ✨
            </p>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
