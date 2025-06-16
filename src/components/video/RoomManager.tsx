'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Plus, LogIn, Copy, Eye, EyeOff, ArrowLeft } from 'lucide-react';

interface RoomManagerProps {
  onBack: () => void;
  onJoinRoom: (roomId: string, password: string) => void;
  onCreateRoom: (roomId: string, password: string) => void;
  userProfile: any;
}

export default function RoomManager({ onBack, onJoinRoom, onCreateRoom, userProfile }: RoomManagerProps) {
  const [mode, setMode] = useState<'select' | 'join' | 'create'>('select');
  const [roomId, setRoomId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [generatedRoomId, setGeneratedRoomId] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Generate unique room ID based on user
  const generateRoomId = () => {
    const timestamp = Date.now().toString().slice(-6);
    const userPart = userProfile.anonymous_name.slice(0, 3).toUpperCase();
    return `${userPart}-${timestamp}`;
  };

  const handleCreateRoom = () => {
    if (!password.trim()) {
      alert('Please enter a password for your room');
      return;
    }

    if (password.length < 4) {
      alert('Password must be at least 4 characters');
      return;
    }

    setIsCreating(true);
    const newRoomId = generateRoomId();
    setGeneratedRoomId(newRoomId);
    
    // Simulate room creation
    setTimeout(() => {
      onCreateRoom(newRoomId, password);
    }, 1000);
  };

  const handleJoinRoom = () => {
    if (!roomId.trim()) {
      alert('Please enter a Room ID');
      return;
    }

    if (!password.trim()) {
      alert('Please enter the room password');
      return;
    }

    onJoinRoom(roomId, password);
  };

  const copyRoomId = () => {
    navigator.clipboard.writeText(generatedRoomId);
    alert('Room ID copied to clipboard!');
  };

  if (mode === 'select') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-blue-900 to-purple-900 flex flex-col">
        {/* Header */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex items-center justify-between p-6"
        >
          <motion.button
            onClick={onBack}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-white" />
          </motion.button>
          <h1 className="text-white font-bold text-xl">VELO Rooms</h1>
          <div className="w-9"></div>
        </motion.div>

        {/* Main Content */}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="grid md:grid-cols-2 gap-8 max-w-4xl w-full">
            {/* Join Room Card */}
            <motion.div
              initial={{ x: -50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              whileHover={{ scale: 1.05, rotateY: 5 }}
              onClick={() => setMode('join')}
              className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-lg rounded-3xl p-8 border border-white/30 cursor-pointer group relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="relative z-10 text-center">
                <motion.div
                  animate={{ rotate: [0, 10, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-20 h-20 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mx-auto mb-6"
                >
                  <LogIn className="h-10 w-10 text-white" />
                </motion.div>
                <h3 className="text-3xl font-black text-white mb-4">Join Room</h3>
                <p className="text-gray-300 text-lg mb-6">
                  Enter your friend's Room ID and password to join their VELO room
                </p>
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
                  <p className="text-blue-300 text-sm font-medium">
                    🔑 Need: Room ID + Password from your friend
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Create Room Card */}
            <motion.div
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              whileHover={{ scale: 1.05, rotateY: -5 }}
              onClick={() => setMode('create')}
              className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-lg rounded-3xl p-8 border border-white/30 cursor-pointer group relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="relative z-10 text-center">
                <motion.div
                  animate={{ rotate: [0, -10, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-20 h-20 bg-gradient-to-r from-emerald-500 to-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6"
                >
                  <Plus className="h-10 w-10 text-white" />
                </motion.div>
                <h3 className="text-3xl font-black text-white mb-4">Create Room</h3>
                <p className="text-gray-300 text-lg mb-6">
                  Create your own private VELO room and invite your friends
                </p>
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
                  <p className="text-emerald-300 text-sm font-medium">
                    ✨ You'll get: Unique Room ID + Set Password
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'join') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-pink-900 flex flex-col">
        {/* Header */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex items-center justify-between p-6"
        >
          <motion.button
            onClick={() => setMode('select')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-white" />
          </motion.button>
          <h1 className="text-white font-bold text-xl">Join VELO Room</h1>
          <div className="w-9"></div>
        </motion.div>

        {/* Join Form */}
        <div className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-md border border-white/20"
          >
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <LogIn className="h-8 w-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold text-white mb-2">Join Room</h2>
              <p className="text-gray-300">Enter your friend's room details</p>
            </div>

            <div className="space-y-6">
              {/* Room ID Input */}
              <div>
                <label className="block text-white text-sm font-medium mb-2">
                  Room ID
                </label>
                <input
                  type="text"
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                  placeholder="ABC-123456"
                  className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                />
              </div>

              {/* Password Input */}
              <div>
                <label className="block text-white text-sm font-medium mb-2">
                  Room Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter room password"
                    className="w-full px-4 py-3 pr-12 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Join Button */}
              <motion.button
                onClick={handleJoinRoom}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-4 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-bold text-lg hover:from-blue-600 hover:to-purple-700 transition-all shadow-lg"
              >
                🚀 Join Room
              </motion.button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  if (mode === 'create') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-blue-900 to-teal-900 flex flex-col">
        {/* Header */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex items-center justify-between p-6"
        >
          <motion.button
            onClick={() => setMode('select')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-white" />
          </motion.button>
          <h1 className="text-white font-bold text-xl">Create VELO Room</h1>
          <div className="w-9"></div>
        </motion.div>

        {/* Create Form */}
        <div className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-md border border-white/20"
          >
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-gradient-to-r from-emerald-500 to-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Plus className="h-8 w-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold text-white mb-2">Create Room</h2>
              <p className="text-gray-300">Set up your private VELO room</p>
            </div>

            <div className="space-y-6">
              {/* Your Room ID Display */}
              <div>
                <label className="block text-white text-sm font-medium mb-2">
                  Your Room ID (Auto-generated)
                </label>
                <div className="flex space-x-2">
                  <div className="flex-1 px-4 py-3 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-300 font-mono text-center">
                    {generatedRoomId || generateRoomId()}
                  </div>
                  {generatedRoomId && (
                    <motion.button
                      onClick={copyRoomId}
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      className="p-3 bg-emerald-500 rounded-xl hover:bg-emerald-600 transition-colors"
                    >
                      <Copy className="h-5 w-5 text-white" />
                    </motion.button>
                  )}
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label className="block text-white text-sm font-medium mb-2">
                  Room Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a room password"
                    className="w-full px-4 py-3 pr-12 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p className="text-gray-400 text-xs mt-1">Minimum 4 characters</p>
              </div>

              {/* Create Button */}
              <motion.button
                onClick={handleCreateRoom}
                disabled={isCreating}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 to-blue-600 text-white rounded-xl font-bold text-lg hover:from-emerald-600 hover:to-blue-700 transition-all shadow-lg disabled:opacity-50"
              >
                {isCreating ? '🔄 Creating Room...' : '🎪 Create Room'}
              </motion.button>

              {/* Instructions */}
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
                <p className="text-emerald-300 text-sm">
                  💡 Share the Room ID and Password with your friends so they can join!
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return null;
}
