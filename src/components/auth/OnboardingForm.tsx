'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { User, Calendar, Users, Shuffle, Play, Sparkles, Zap, Heart } from 'lucide-react';

interface OnboardingFormProps {
  onComplete: (data: {
    year: number;
    gender: 'male' | 'female' | 'other';
    anonymousName: string;
  }) => Promise<void>;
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

const veloNames = [
  'VeloStar', 'QuickChat', 'SpeedTalk', 'FastFriend', 'TurboCall',
  'RapidConnect', 'SwiftMeet', 'ZoomBuddy', 'FlashTalk', 'NitroChat',
  'VelocityPal', 'RocketMeet', 'BlitzCall', 'DashConnect', 'VeloVibes',
  'InstantBuddy', 'QuickVibes', 'SpeedyPal', 'FastTrack', 'VeloWave'
];

export default function OnboardingForm({ onComplete }: OnboardingFormProps) {
  const [year, setYear] = useState<number>(1);
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [anonymousName, setAnonymousName] = useState(
    veloNames[Math.floor(Math.random() * veloNames.length)]
  );
  const [loading, setLoading] = useState(false);

  const generateRandomName = () => {
    const randomName = veloNames[Math.floor(Math.random() * veloNames.length)];
    setAnonymousName(randomName);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      await onComplete({ year, gender, anonymousName });
    } catch (error) {
      console.error('Onboarding failed:', error);
    }
    
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900 relative overflow-hidden">
      {/* Animated Background Elements */}
      <div className="absolute inset-0">
        {[...Array(4)].map((_, i) => (
          <motion.div
            key={i}
            animate={{ 
              x: [0, 80 + i * 25, 0],
              y: [0, -60 + i * 15, 0],
              scale: [1, 1.3, 1],
            }}
            transition={{ 
              duration: 12 + i * 3, 
              repeat: Infinity, 
              ease: "easeInOut",
              delay: i * 2
            }}
            className={`absolute w-32 h-32 bg-gradient-to-r ${
              i % 3 === 0 ? 'from-emerald-500/8 to-blue-500/8' :
              i % 3 === 1 ? 'from-blue-500/8 to-purple-500/8' :
              'from-purple-500/8 to-emerald-500/8'
            } rounded-full blur-xl`}
            style={{
              top: `${15 + i * 20}%`,
              left: `${15 + i * 18}%`,
            }}
          />
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-md border border-white/20 relative z-10 shadow-2xl"
      >
        {/* Logo */}
        <div className="flex items-center justify-center mb-8">
          <VeloLogo size={10} />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl font-bold text-white mb-3">
            <Sparkles className="inline h-6 w-6 text-yellow-400 mr-2" />
            Almost There!
            <Heart className="inline h-6 w-6 text-red-400 ml-2" />
          </h2>
          <p className="text-gray-400 text-sm">
            Complete your VELO profile to start making amazing connections
          </p>
        </motion.div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Year Selection */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            <label className="flex items-center text-white text-sm font-bold mb-3">
              <Calendar className="h-5 w-5 mr-2 text-emerald-400" />
              Current Year
            </label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
            >
              <option value={1} className="bg-gray-800 text-white">🎓 1st Year</option>
              <option value={2} className="bg-gray-800 text-white">📚 2nd Year</option>
              <option value={3} className="bg-gray-800 text-white">🔬 3rd Year</option>
              <option value={4} className="bg-gray-800 text-white">🎯 4th Year</option>
            </select>
          </motion.div>

          {/* Gender Selection */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            <label className="flex items-center text-white text-sm font-bold mb-3">
              <Users className="h-5 w-5 mr-2 text-blue-400" />
              Gender
            </label>
            <div className="grid grid-cols-3 gap-3">
              {([
                { value: 'male', emoji: '👨', label: 'Male' },
                { value: 'female', emoji: '👩', label: 'Female' },
                { value: 'other', emoji: '🧑', label: 'Other' }
              ] as const).map((option) => (
                <motion.button
                  key={option.value}
                  type="button"
                  onClick={() => setGender(option.value)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className={`py-3 px-4 rounded-xl text-sm font-bold transition-all flex flex-col items-center space-y-1 ${
                    gender === option.value
                      ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white shadow-lg'
                      : 'bg-white/10 text-gray-300 hover:bg-white/20 border border-white/20'
                  }`}
                >
                  <span className="text-lg">{option.emoji}</span>
                  <span>{option.label}</span>
                </motion.button>
              ))}
            </div>
          </motion.div>

          {/* Anonymous Name */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
          >
            <label className="flex items-center text-white text-sm font-bold mb-3">
              <User className="h-5 w-5 mr-2 text-purple-400" />
              VELO Username
            </label>
            <div className="flex space-x-3">
              <input
                type="text"
                value={anonymousName}
                onChange={(e) => setAnonymousName(e.target.value)}
                className="flex-1 px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                placeholder="Enter your VELO name"
                required
              />
              <motion.button
                type="button"
                onClick={generateRandomName}
                whileHover={{ scale: 1.1, rotate: 180 }}
                whileTap={{ scale: 0.9 }}
                className="px-4 py-3 bg-gradient-to-r from-yellow-500 to-orange-500 rounded-xl text-white hover:from-yellow-600 hover:to-orange-600 transition-all shadow-lg"
                title="Generate cool VELO name"
              >
                <Shuffle className="h-5 w-5" />
              </motion.button>
            </div>
            <p className="text-xs text-gray-400 mt-2 flex items-center">
              <Zap className="h-3 w-3 mr-1" />
              This name will be shown to other VELOers
            </p>
          </motion.div>

          {/* Submit Button */}
          <motion.button
            type="submit"
            disabled={loading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="w-full py-4 bg-gradient-to-r from-emerald-500 via-blue-500 to-purple-600 text-white rounded-xl font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed hover:from-emerald-600 hover:via-blue-600 hover:to-purple-700 transition-all shadow-lg flex items-center justify-center space-x-2"
          >
            {loading ? (
              <>
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="w-6 h-6 border-2 border-white border-t-transparent rounded-full"
                />
                <span>Setting up your VELO...</span>
              </>
            ) : (
              <>
                <Play className="h-5 w-5" />
                <span>🚀 Start VELOing!</span>
              </>
            )}
          </motion.button>
        </form>

        {/* Fun Stats */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-6 p-4 bg-gradient-to-r from-emerald-500/10 via-blue-500/10 to-purple-500/10 border border-white/20 rounded-xl"
        >
          <p className="text-center text-white text-sm font-medium">
            ✨ Join <span className="text-emerald-400 font-bold">5,000+</span> students already VELOing! ✨
          </p>
          <div className="flex justify-center space-x-4 mt-2 text-xs text-gray-400">
            <span>⚡ Fast</span>
            <span>🔐 Anonymous</span>
            <span>🎯 College-only</span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
