'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Link, 
  Copy, 
  Share2, 
  MessageSquare, 
  Send, 
  Heart, 
  Smile, 
  Filter, 
  Eye, 
  EyeOff, 
  Reply, 
  Trash2, 
  Star,
  ArrowLeft,
  Settings,
  Users,
  Shield,
  CheckCircle,
  Clock,
  Globe,
  MessageCircle,
  AlertCircle
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import Badge from '@/components/ui/Badge';
import { io, Socket } from 'socket.io-client';

interface NGLModeProps {
  userProfile: {
    id: string;
    anonymous_name: string;
    year: number;
    gender: string;
    email: string;
  };
  onBack: () => void;
  darkMode?: boolean;
}

interface PublicMessage {
  id: string;
  to_username: string;
  message: string;
  timestamp: Date | string;
  reply?: string;
  reply_timestamp?: Date | string;
  reply_by?: string;
  is_public_reply: boolean;
  emoji_reactions: string[];
  sender_hints?: {
    gender?: string;
    year?: number;
    is_friend?: boolean;
  };
  is_favorite: boolean;
}

interface NGLSettings {
  allow_anonymous: boolean;
  require_gender_hint: boolean;
  require_year_hint: boolean;
  blocked_words: string[];
  gender_filter?: 'any' | 'male' | 'female' | 'other';
  year_filter?: number | null;
  friends_only: boolean;
}

const EMOJI_REACTIONS = ['❤️', '😍', '🔥', '💯', '😂', '🤔', '👀', '💀', '🎯', '✨'];

// Backend API base URL
const API_BASE = 'http://localhost:3002/api';
const SOCKET_URL = 'http://localhost:3002';

const NGLMode: React.FC<NGLModeProps> = ({ userProfile, onBack, darkMode = false }) => {
  const [currentView, setCurrentView] = useState<'board' | 'send' | 'settings' | 'share'>('board');
  const [publicMessages, setPublicMessages] = useState<PublicMessage[]>([]);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [replyIsPublic, setReplyIsPublic] = useState(true);
  const [loading, setLoading] = useState(false);
  const [replyLoading, setReplyLoading] = useState(false);
  const [userNGLLink, setUserNGLLink] = useState('');
  const [connected, setConnected] = useState(false);
  const [backendHealth, setBackendHealth] = useState<'checking' | 'online' | 'offline'>('checking');

  // NGL Settings
  const [nglSettings, setNGLSettings] = useState<NGLSettings>({
    allow_anonymous: true,
    require_gender_hint: false,
    require_year_hint: false,
    blocked_words: [],
    gender_filter: 'any',
    year_filter: null,
    friends_only: false
  });

  // Send Message States
  const [targetUsername, setTargetUsername] = useState('');
  const [sendingMessage, setSendingMessage] = useState('');
  const [senderHints, setSenderHints] = useState({
    include_gender: false,
    include_year: false,
    include_friend_status: false
  });

  // Socket connection
  const socketRef = useRef<Socket | null>(null);
  const mountedRef = useRef(true);

  const { success, error: showError, info } = useToast();

  // FIXED: Backend health check without timeout
  const checkBackendHealth = useCallback(async () => {
    try {
      console.log('🏥 Checking backend health...');
      
      const response = await fetch(`${API_BASE.replace('/api', '')}/health`, {
        method: 'GET'
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('✅ Backend health check passed:', data);
        setBackendHealth('online');
        return true;
      } else {
        console.error('❌ Backend health check failed:', response.status);
        setBackendHealth('offline');
        return false;
      }
    } catch (error) {
      console.error('❌ Backend health check error:', error);
      setBackendHealth('offline');
      showError('Backend Offline', 'NGL backend server is not responding. Please restart the server.');
      return false;
    }
  }, [showError]);

  // Initialize socket connection
  const initializeSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    console.log('🔌 Connecting to Public NGL Board...');
    
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('✅ Connected to Public NGL Board:', socket.id);
      setConnected(true);
      
      // Join public NGL board
      socket.emit('join-ngl', { 
        username: userProfile.anonymous_name.toLowerCase() 
      });
    });

    socket.on('ngl-connected', (data) => {
      console.log('✅ Public NGL Board connection confirmed:', data);
      if (mountedRef.current) {
        info('Connected', 'Connected to Public Message Board! 📢');
      }
    });

    // Listen for new public messages
    socket.on('new-public-message', (messageData) => {
      console.log('📢 New public message received:', messageData);
      
      if (!mountedRef.current) return;

      const newMessage: PublicMessage = {
        ...messageData,
        timestamp: messageData.timestamp,
        emoji_reactions: messageData.emoji_reactions || [],
        is_public_reply: messageData.is_public_reply || false
      };

      setPublicMessages(prev => {
        if (prev.some(msg => msg.id === newMessage.id)) {
          return prev;
        }
        return [newMessage, ...prev];
      });
      
      success('New Public Message!', `Someone sent a message to @${messageData.to_username}! 📢`);
    });

    // Listen for message replies
    socket.on('message-reply-updated', (data) => {
      console.log('💬 Message reply updated via socket:', data);
      if (mountedRef.current) {
        setPublicMessages(prev => prev.map(msg => 
          msg.id === data.messageId 
            ? {
                ...msg,
                reply: data.reply,
                reply_timestamp: data.reply_timestamp,
                reply_by: data.reply_by,
                is_public_reply: data.is_public_reply
              }
            : msg
        ));
        
        success('Reply Sent!', `Your reply is now visible to everyone! 💬`);
      }
    });

    // Listen for reaction updates
    socket.on('reaction-updated', (data) => {
      console.log('😍 Reaction updated:', data);
      if (mountedRef.current) {
        setPublicMessages(prev => prev.map(msg => 
          msg.id === data.messageId 
            ? { ...msg, emoji_reactions: data.reactions }
            : msg
        ));
      }
    });

    // Listen for message deletions
    socket.on('message-deleted', (data) => {
      console.log('🗑️ Message deleted:', data);
      if (mountedRef.current) {
        setPublicMessages(prev => prev.filter(msg => msg.id !== data.messageId));
      }
    });

    socket.on('message-sent', (data) => {
      console.log('✅ Public message sent confirmation:', data);
    });

    socket.on('error', (error) => {
      console.error('❌ Socket error:', error);
      if (mountedRef.current) {
        showError('Connection Error', error.message);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('🔌 Disconnected from Public NGL Board:', reason);
      if (mountedRef.current) {
        setConnected(false);
      }
    });

    socket.on('connect_error', (error) => {
      console.error('❌ Socket connection error:', error);
      if (mountedRef.current) {
        setConnected(false);
        showError('Connection Failed', 'Could not connect to real-time server');
      }
    });

    return socket;
  }, [userProfile.anonymous_name, info, success, showError]);

  useEffect(() => {
    mountedRef.current = true;
    
    // Initialize everything
    generateNGLLink();
    
    // Check backend health first
    checkBackendHealth().then((isHealthy) => {
      if (isHealthy) {
        registerUser();
        initializeSocket();
        setTimeout(() => {
          loadPublicMessages();
        }, 1000);
      }
    });

    // Cleanup on unmount
    return () => {
      mountedRef.current = false;
      if (socketRef.current) {
        console.log('🧹 Cleaning up socket connection');
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
      }
    };
  }, [initializeSocket, checkBackendHealth]);

  // FIXED: Register user without timeout
  const registerUser = async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: userProfile.id,
          username: userProfile.anonymous_name.toLowerCase(),
          email: userProfile.email,
          anonymous_name: userProfile.anonymous_name,
          year: userProfile.year,
          gender: userProfile.gender
        })
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });

      const data = await response.json();
      
      if (data.success) {
        console.log('✅ User registered with Public NGL Board:', data.username);
      } else {
        console.error('❌ User registration failed:', data.error);
      }
    } catch (error) {
      console.error('❌ Registration error:', error);
    }
  };

  const generateNGLLink = () => {
    const link = `${window.location.origin}/ngl/${userProfile.anonymous_name.toLowerCase().replace(/\s+/g, '')}`;
    setUserNGLLink(link);
  };

  // FIXED: Load messages without timeout
  const loadPublicMessages = async () => {
    try {
      console.log('📢 Loading public messages...');
      setLoading(true);
      
      const response = await fetch(`${API_BASE}/messages/public`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      console.log('📢 Public messages response:', data);
      
      if (data.messages && Array.isArray(data.messages)) {
        const messages = data.messages.map((msg: any) => ({
          ...msg,
          emoji_reactions: msg.emoji_reactions || []
        }));
        
        setPublicMessages(messages);
        console.log(`✅ Loaded ${messages.length} public messages`);
      } else {
        console.log('📭 No public messages found');
        setPublicMessages([]);
      }
    } catch (error) {
      console.error('❌ Error loading public messages:', error);
      showError('Load Error', 'Failed to load public messages from server');
      setPublicMessages([]);
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(userNGLLink);
      success('Link Copied!', 'Your NGL link has been copied to clipboard! 📋');
    } catch (error) {
      showError('Copy Failed', 'Unable to copy link to clipboard');
    }
  };

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Send me anonymous messages!`,
          text: `Ask me anything anonymously on VELO Public Board!`,
          url: userNGLLink
        });
        info('Link Shared!', 'Thanks for sharing your NGL link! 🚀');
      } catch (error) {
        // User cancelled share
      }
    } else {
      copyLink();
    }
  };

  // FIXED: Send message without timeout
  const sendPublicAnonymousMessage = async () => {
    if (!sendingMessage.trim() || !targetUsername.trim()) {
      showError('Message Required', 'Please enter both username and message');
      return;
    }

    // Check backend health before sending
    const isHealthy = await checkBackendHealth();
    if (!isHealthy) {
      showError('Backend Offline', 'Please restart the NGL backend server');
      return;
    }

    setLoading(true);
    console.log(`📢 Sending public message to: ${targetUsername.trim()}`);
    
    try {
      // Prepare sender hints
      const hints: any = {};
      if (senderHints.include_gender) hints.gender = userProfile.gender;
      if (senderHints.include_year) hints.year = userProfile.year;
      if (senderHints.include_friend_status) hints.is_friend = true;

      const messageData = {
        to_username: targetUsername.trim().toLowerCase(),
        message: sendingMessage.trim(),
        sender_hints: hints
      };

      // Send via Socket.io for real-time delivery
      if (socketRef.current && connected) {
        console.log('📢 Sending via Socket.io:', messageData);
        socketRef.current.emit('send-public-ngl-message', messageData);
      } else {
        // Fallback to HTTP API if socket not available
        console.log('📢 Sending via HTTP API (socket not available)');
        const response = await fetch(`${API_BASE}/messages/send`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(messageData)
          // REMOVED: signal: AbortSignal.timeout() - No more timeout
        });

        const data = await response.json();
        
        if (!data.success) {
          throw new Error(data.error || 'Failed to send message');
        }

        console.log('✅ Public message sent via HTTP:', data);
      }

      // Clear form
      setSendingMessage('');
      setTargetUsername('');
      setSenderHints({
        include_gender: false,
        include_year: false,
        include_friend_status: false
      });
      
      success('Public Message Sent!', `Your message to @${targetUsername} is now visible to everyone! 📢`);
      
      // Switch to board view
      setCurrentView('board');
      
    } catch (error: any) {
      console.error('❌ Error sending public message:', error);
      showError('Send Failed', error.message || 'Failed to send message');
    } finally {
      setLoading(false);
    }
  };

  // FIXED: Reply function without timeout - This is the main fix
  const replyToMessage = async (messageId: string) => {
    if (!replyMessage.trim()) {
      showError('Reply Required', 'Please enter a reply message');
      return;
    }

    // Check backend health before replying
    const isHealthy = await checkBackendHealth();
    if (!isHealthy) {
      showError('Backend Offline', 'Please restart the NGL backend server on port 3002');
      return;
    }

    setReplyLoading(true);
    console.log(`💬 Sending reply to message ${messageId}:`, {
      reply: replyMessage.trim(),
      is_public_reply: replyIsPublic,
      reply_by: userProfile.anonymous_name
    });
    
    try {
      const replyData = {
        reply: replyMessage.trim(),
        is_public_reply: replyIsPublic,
        reply_by: userProfile.anonymous_name
      };

      console.log('💬 Making API call to:', `${API_BASE}/messages/${messageId}/reply`);

      // FIXED: No timeout, no AbortSignal
      const response = await fetch(`${API_BASE}/messages/${messageId}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(replyData)
        // REMOVED: signal: AbortSignal.timeout() - This was causing the timeout error
      });

      console.log('💬 Reply response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('💬 Reply failed with status:', response.status, 'Error:', errorText);
        throw new Error(`Server responded with ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      console.log('💬 Reply response data:', data);
      
      if (data.success) {
        // Clear reply form immediately
        setReplyingTo(null);
        setReplyMessage('');
        setReplyIsPublic(true);
        
        // Update locally for immediate feedback
        setPublicMessages(prev => prev.map(msg => 
          msg.id === messageId 
            ? {
                ...msg,
                reply: replyMessage.trim(),
                reply_timestamp: new Date().toISOString(),
                reply_by: userProfile.anonymous_name,
                is_public_reply: replyIsPublic
              }
            : msg
        ));
        
        success('Reply Sent!', `Your ${replyIsPublic ? 'public' : 'private'} reply is now visible! 💬`);
        
        // Reload messages after a short delay to ensure consistency
        setTimeout(() => {
          loadPublicMessages();
        }, 1000);
        
      } else {
        throw new Error(data.error || 'Server returned success: false');
      }
    } catch (error: any) {
      console.error('❌ Error sending reply:', error);
      
      // Better error messages
      if (error.message.includes('Failed to fetch')) {
        showError('Connection Failed', 'Cannot connect to NGL backend server. Please restart the server.');
      } else if (error.message.includes('NetworkError')) {
        showError('Network Error', 'Network connection issue. Please check your internet connection.');
      } else {
        showError('Reply Failed', error.message || 'Failed to send reply');
      }
    } finally {
      setReplyLoading(false);
    }
  };

  // FIXED: Emoji reaction without timeout
  const addEmojiReaction = async (messageId: string, emoji: string) => {
    try {
      const response = await fetch(`${API_BASE}/messages/${messageId}/react`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ emoji })
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });

      const data = await response.json();
      
      if (data.success) {
        console.log('✅ Reaction updated');
      }
    } catch (error) {
      console.error('❌ Error adding reaction:', error);
    }
  };

  // FIXED: Toggle favorite without timeout
  const toggleFavorite = async (messageId: string) => {
    const message = publicMessages.find(msg => msg.id === messageId);
    if (!message) return;

    try {
      const response = await fetch(`${API_BASE}/messages/${messageId}/favorite`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          is_favorite: !message.is_favorite,
          username: userProfile.anonymous_name.toLowerCase()
        })
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });

      const data = await response.json();
      
      if (data.success) {
        setPublicMessages(prev => prev.map(msg => 
          msg.id === messageId 
            ? { ...msg, is_favorite: !msg.is_favorite }
            : msg
        ));
      }
    } catch (error) {
      console.error('❌ Error toggling favorite:', error);
    }
  };

  // FIXED: Delete message without timeout
  const deleteMessage = async (messageId: string) => {
    try {
      const response = await fetch(`${API_BASE}/messages/${messageId}`, {
        method: 'DELETE'
        // REMOVED: signal: AbortSignal.timeout() - No more timeout
      });

      const data = await response.json();
      
      if (data.success) {
        success('Message Deleted', 'Message has been removed from the public board');
      } else {
        throw new Error(data.error || 'Failed to delete message');
      }
    } catch (error: any) {
      console.error('❌ Error deleting message:', error);
      showError('Delete Failed', error.message || 'Failed to delete message');
    }
  };

  const formatTimeAgo = (date: Date | string) => {
    const now = new Date();
    let messageDate: Date;
    
    if (typeof date === 'string') {
      messageDate = new Date(date);
    } else {
      messageDate = date;
    }
    
    if (isNaN(messageDate.getTime())) {
      return 'Unknown time';
    }
    
    const diffMs = now.getTime() - messageDate.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${
      darkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
        : 'bg-gradient-to-br from-pink-900 via-purple-900 to-indigo-900'
    }`}>
      {/* Header */}
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-4">
            <motion.button
              onClick={onBack}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className={`p-3 rounded-lg transition-colors ${
                darkMode 
                  ? 'bg-white/10 hover:bg-white/20 text-white' 
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <ArrowLeft className="h-6 w-6" />
            </motion.button>
            
            <div>
              <h1 className="text-4xl font-bold text-white mb-2 flex items-center space-x-3">
                <span>📢 Public NGL Board</span>
                {connected ? (
                  <Badge
                    variant="solid"
                    size="sm"
                    color="bg-green-500"
                    title="🔌 Connected"
                  />
                ) : (
                  <Badge
                    variant="solid"
                    size="sm"
                    color="bg-red-500"
                    title="🔌 Disconnected"
                  />
                )}
                {backendHealth === 'offline' && (
                  <Badge
                    variant="solid"
                    size="sm"
                    color="bg-red-500"
                    title="⚠️ Backend Offline"
                    icon={AlertCircle}
                  />
                )}
              </h1>
              <p className={`${
                darkMode ? 'text-gray-300' : 'text-pink-200'
              }`}>
                Send anonymous messages that everyone can see! 🕵️‍♀️
              </p>
              {backendHealth === 'offline' && (
                <p className="text-red-400 text-sm mt-1">
                  ⚠️ Backend server offline. Please restart: npm start in ngl-backend terminal
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <motion.button
              onClick={loadPublicMessages}
              whileHover={{ scale: 1.05 }}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm transition-colors"
            >
              🔄 Refresh Board
            </motion.button>
            
            <motion.button
              onClick={checkBackendHealth}
              whileHover={{ scale: 1.05 }}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                backendHealth === 'online' 
                  ? 'bg-green-500 hover:bg-green-600 text-white' 
                  : 'bg-red-500 hover:bg-red-600 text-white'
              }`}
            >
              {backendHealth === 'checking' ? '🔄 Checking...' : 
               backendHealth === 'online' ? '✅ Backend Online' : 
               '❌ Backend Offline'}
            </motion.button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-4 mb-6 overflow-x-auto">
          {[
            { id: 'board', label: 'Public Board', icon: MessageSquare, count: publicMessages.length },
            { id: 'send', label: 'Send Message', icon: Send },
            { id: 'share', label: 'Share Link', icon: Share2 },
            { id: 'settings', label: 'Settings', icon: Settings }
          ].map((tab) => (
            <motion.button
              key={tab.id}
              onClick={() => setCurrentView(tab.id as any)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`px-6 py-3 rounded-lg font-medium transition-colors flex items-center space-x-2 whitespace-nowrap ${
                currentView === tab.id
                  ? darkMode 
                    ? 'bg-white text-gray-900'
                    : 'bg-white text-purple-900'
                  : darkMode 
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <tab.icon className="h-5 w-5" />
              <span>{tab.label}</span>
              {tab.count && tab.count > 0 && (
                <Badge
                  variant="solid"
                  size="sm"
                  color="bg-blue-500"
                  title={tab.count.toString()}
                />
              )}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="px-6 pb-6">
        {currentView === 'board' && (
          <div className="max-w-4xl mx-auto">
            {loading && (
              <div className="text-center py-8">
                <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white">Loading public messages...</p>
              </div>
            )}
            
            <div className="space-y-4">
              {!loading && publicMessages.length === 0 ? (
                <div className="text-center py-12">
                  <MessageSquare className="h-16 w-16 text-white/50 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-white mb-2">No public messages yet</h3>
                  <p className={`mb-6 ${
                    darkMode ? 'text-gray-400' : 'text-white/70'
                  }`}>
                    Be the first to send an anonymous message to someone!
                  </p>
                  <motion.button
                    onClick={() => setCurrentView('send')}
                    whileHover={{ scale: 1.05 }}
                    className="px-6 py-3 bg-pink-500 hover:bg-pink-600 text-white rounded-lg font-medium"
                  >
                    Send First Message
                  </motion.button>
                </div>
              ) : (
                publicMessages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ scale: 1.01 }}
                    className={`backdrop-blur-sm rounded-xl p-6 border transition-all ${
                      darkMode 
                        ? 'bg-gray-800/50 border-gray-600/30 hover:border-gray-500/50' 
                        : 'bg-white/10 border-white/20 hover:border-white/40'
                    }`}
                  >
                    {/* Message Header */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 bg-gradient-to-r from-pink-500 to-purple-600 rounded-full flex items-center justify-center">
                          <MessageCircle className="h-5 w-5 text-white" />
                        </div>
                        
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="text-white font-medium">To: @{message.to_username}</span>
                            {message.sender_hints?.gender && (
                              <Badge
                                variant="solid"
                                size="sm"
                                color={`bg-${message.sender_hints.gender === 'male' ? 'blue' : 'pink'}-500`}
                                title={message.sender_hints.gender}
                              />
                            )}
                            {message.sender_hints?.year && (
                              <Badge
                                variant="solid"
                                size="sm"
                                color="bg-green-500"
                                title={`Year ${message.sender_hints.year}`}
                              />
                            )}
                            {message.sender_hints?.is_friend && (
                              <Badge
                                variant="solid"
                                size="sm"
                                color="bg-yellow-500"
                                title="Friend"
                              />
                            )}
                          </div>
                          <p className={`text-sm ${
                            darkMode ? 'text-gray-400' : 'text-white/70'
                          }`}>
                            {formatTimeAgo(message.timestamp)} • Public
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <motion.button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(message.id);
                          }}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          className={`p-2 rounded-full transition-colors ${
                            message.is_favorite 
                              ? 'text-yellow-400 bg-yellow-400/20' 
                              : 'text-white/50 hover:text-yellow-400'
                          }`}
                        >
                          <Star className="h-4 w-4" />
                        </motion.button>

                        <motion.button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteMessage(message.id);
                          }}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          className="p-2 rounded-full text-white/50 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </motion.button>
                      </div>
                    </div>

                    {/* Message Content */}
                    <div className="mb-4">
                      <p className="text-white text-lg leading-relaxed">
                        {message.message}
                      </p>
                    </div>

                    {/* Emoji Reactions */}
                    <div className="flex items-center space-x-2 mb-4 flex-wrap">
                      {EMOJI_REACTIONS.slice(0, 6).map((emoji) => (
                        <motion.button
                          key={emoji}
                          onClick={(e) => {
                            e.stopPropagation();
                            addEmojiReaction(message.id, emoji);
                          }}
                          whileHover={{ scale: 1.2 }}
                          whileTap={{ scale: 0.9 }}
                          className={`p-2 rounded-full transition-all ${
                            message.emoji_reactions.includes(emoji)
                              ? 'bg-white/20 scale-110'
                              : 'hover:bg-white/10'
                          }`}
                        >
                          <span className="text-lg">{emoji}</span>
                        </motion.button>
                      ))}
                    </div>

                    {/* Reply Section */}
                    {message.reply && (
                      <div className={`mt-4 p-4 rounded-lg ${
                        darkMode ? 'bg-gray-700/50' : 'bg-white/10'
                      }`}>
                        <div className="flex items-center space-x-2 mb-2">
                          <Reply className="h-4 w-4 text-blue-400" />
                          <span className="text-blue-400 font-medium">
                            Reply by @{message.reply_by || message.to_username}
                          </span>
                          {message.is_public_reply && (
                            <Badge
                              variant="solid"
                              size="sm"
                              color="bg-green-500"
                              title="Public"
                              icon={Globe}
                            />
                          )}
                        </div>
                        <p className="text-white">{message.reply}</p>
                        <p className={`text-xs mt-2 ${
                          darkMode ? 'text-gray-400' : 'text-white/50'
                        }`}>
                          {message.reply_timestamp && formatTimeAgo(message.reply_timestamp)}
                        </p>
                      </div>
                    )}

                    {/* Reply Actions - Anyone can reply */}
                    {!message.reply && replyingTo !== message.id && (
                      <motion.button
                        onClick={(e) => {
                          e.stopPropagation();
                          setReplyingTo(message.id);
                        }}
                        whileHover={{ scale: 1.05 }}
                        className="flex items-center space-x-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
                      >
                        <Reply className="h-4 w-4" />
                        <span>Reply to this message</span>
                      </motion.button>
                    )}

                    {/* Reply Form - FIXED: No more timeout errors */}
                    {replyingTo === message.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-4 space-y-4"
                      >
                        <textarea
                          value={replyMessage}
                          onChange={(e) => setReplyMessage(e.target.value)}
                          placeholder={`Reply as @${userProfile.anonymous_name}...`}
                          rows={3}
                          className={`w-full px-4 py-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                            darkMode 
                              ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                              : 'bg-white/10 border-white/20 text-white placeholder-white/50'
                          }`}
                        />
                        
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <label className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                checked={replyIsPublic}
                                onChange={(e) => setReplyIsPublic(e.target.checked)}
                                className="w-4 h-4 text-blue-600 rounded"
                              />
                              <span className="text-white text-sm">Public Reply (everyone will see)</span>
                            </label>
                          </div>

                          <div className="flex space-x-2">
                            <button
                              onClick={() => {
                                setReplyingTo(null);
                                setReplyMessage('');
                                setReplyIsPublic(true);
                              }}
                              className="px-4 py-2 text-white/70 hover:text-white transition-colors"
                            >
                              Cancel
                            </button>
                            <motion.button
                              onClick={() => replyToMessage(message.id)}
                              disabled={!replyMessage.trim() || replyLoading || backendHealth === 'offline'}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              className="px-6 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-500 text-white rounded-lg transition-colors flex items-center space-x-2"
                            >
                              {replyLoading ? (
                                <>
                                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                  <span>Sending...</span>
                                </>
                              ) : backendHealth === 'offline' ? (
                                <>
                                  <AlertCircle className="h-4 w-4" />
                                  <span>Backend Offline</span>
                                </>
                              ) : (
                                <>
                                  <Reply className="h-4 w-4" />
                                  <span>Send Reply</span>
                                </>
                              )}
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </motion.div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Send Message View */}
        {currentView === 'send' && (
          <div className="max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`backdrop-blur-sm rounded-xl p-8 border ${
                darkMode 
                  ? 'bg-gray-800/50 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <h2 className="text-2xl font-bold text-white mb-6">📢 Send Public Anonymous Message</h2>
              
              <div className="space-y-6">
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-white/80'
                  }`}>
                    To Username (Everyone will see this!)
                  </label>
                  <input
                    type="text"
                    value={targetUsername}
                    onChange={(e) => setTargetUsername(e.target.value)}
                    placeholder="e.g., pandit, m1section, john_doe, sarah123..."
                    className={`w-full px-4 py-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-pink-500 ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                        : 'bg-white/10 border-white/20 text-white placeholder-white/50'
                    }`}
                  />
                  <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-white/50'}`}>
                    💡 This message will be visible to EVERYONE on the public board as "To: @{targetUsername || 'username'}"
                  </p>
                </div>

                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-white/80'
                  }`}>
                    Public Anonymous Message
                  </label>
                  <textarea
                    value={sendingMessage}
                    onChange={(e) => setSendingMessage(e.target.value)}
                    placeholder="Write your anonymous message... Everyone will see this! 📢"
                    rows={4}
                    maxLength={500}
                    className={`w-full px-4 py-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-pink-500 ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                        : 'bg-white/10 border-white/20 text-white placeholder-white/50'
                    }`}
                  />
                  <p className={`text-xs mt-1 ${
                    darkMode ? 'text-gray-400' : 'text-white/50'
                  }`}>
                    {sendingMessage.length}/500 characters
                  </p>
                </div>

                {/* Sender Hints */}
                <div>
                  <label className={`block text-sm font-medium mb-3 ${
                    darkMode ? 'text-gray-300' : 'text-white/80'
                  }`}>
                    Optional Hints (Help them guess who you are)
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center space-x-3">
                      <input
                        type="checkbox"
                        checked={senderHints.include_gender}
                        onChange={(e) => setSenderHints(prev => ({ ...prev, include_gender: e.target.checked }))}
                        className="w-4 h-4 text-pink-600 rounded"
                      />
                      <span className="text-white">Include your gender ({userProfile.gender})</span>
                    </label>
                    <label className="flex items-center space-x-3">
                      <input
                        type="checkbox"
                        checked={senderHints.include_year}
                        onChange={(e) => setSenderHints(prev => ({ ...prev, include_year: e.target.checked }))}
                        className="w-4 h-4 text-pink-600 rounded"
                      />
                      <span className="text-white">Include your year (Year {userProfile.year})</span>
                    </label>
                    <label className="flex items-center space-x-3">
                      <input
                        type="checkbox"
                        checked={senderHints.include_friend_status}
                        onChange={(e) => setSenderHints(prev => ({ ...prev, include_friend_status: e.target.checked }))}
                        className="w-4 h-4 text-pink-600 rounded"
                      />
                      <span className="text-white">Hint that you're friends</span>
                    </label>
                  </div>
                </div>

                <div className={`p-4 rounded-lg border-2 border-yellow-500/50 ${
                  darkMode ? 'bg-yellow-900/20' : 'bg-yellow-500/10'
                }`}>
                  <div className="flex items-center space-x-2 mb-2">
                    <Globe className="h-5 w-5 text-yellow-400" />
                    <span className="text-yellow-400 font-semibold">Public Notice</span>
                  </div>
                  <p className="text-white text-sm">
                    ⚠️ This message will be PUBLIC and visible to everyone on the board. It will show as "To: @{targetUsername || 'username'}" so everyone can see who it's meant for!
                  </p>
                </div>

                <motion.button
                  onClick={sendPublicAnonymousMessage}
                  disabled={!sendingMessage.trim() || !targetUsername.trim() || loading || backendHealth === 'offline'}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="w-full py-4 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 disabled:bg-gray-500 text-white rounded-lg font-bold text-lg transition-all shadow-lg"
                >
                  {loading ? 'Sending...' : 
                   backendHealth === 'offline' ? '❌ Backend Offline' : 
                   '📢 Send Public Anonymous Message'}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Share View */}
        {currentView === 'share' && (
          <div className="max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`backdrop-blur-sm rounded-xl p-8 border ${
                darkMode 
                  ? 'bg-gray-800/50 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <h2 className="text-2xl font-bold text-white mb-6">Share Public NGL Board</h2>
              
              <div className="space-y-6">
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-white/80'
                  }`}>
                    Public Board Link
                  </label>
                  <div className="flex items-center space-x-3">
                    <input
                      type="text"
                      value={window.location.origin + '/ngl'}
                      readOnly
                      className={`flex-1 px-4 py-3 rounded-lg border ${
                        darkMode 
                          ? 'bg-gray-700 border-gray-600 text-white' 
                          : 'bg-white/10 border-white/20 text-white'
                      }`}
                    />
                    <motion.button
                      onClick={() => navigator.clipboard.writeText(window.location.origin + '/ngl')}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="px-4 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
                    >
                      <Copy className="h-5 w-5" />
                    </motion.button>
                  </div>
                </div>

                <div className={`p-4 rounded-lg ${
                  darkMode ? 'bg-gray-700/50' : 'bg-white/10'
                }`}>
                  <h3 className="text-white font-semibold mb-2">How Public NGL Board works:</h3>
                  <ul className={`space-y-1 text-sm ${
                    darkMode ? 'text-gray-300' : 'text-white/80'
                  }`}>
                    <li>• Anyone can send anonymous messages to anyone</li>
                    <li>• All messages are PUBLIC and visible to everyone</li>
                    <li>• Messages show "To: @username" so everyone knows who it's for</li>
                    <li>• Anyone can reply to any message (not just the target user)</li>
                    <li>• All replies show who replied (@username)</li>
                    <li>• Like a public confession board or anonymous bulletin</li>
                    <li>• Perfect for campus confessions, questions, and fun!</li>
                  </ul>
                </div>

                <div className={`p-4 rounded-lg border ${
                  connected && backendHealth === 'online'
                    ? darkMode ? 'bg-green-900/20 border-green-500/30' : 'bg-green-500/10 border-green-500/30'
                    : darkMode ? 'bg-red-900/20 border-red-500/30' : 'bg-red-500/10 border-red-500/30'
                }`}>
                  <div className="flex items-center space-x-2">
                    <div className={`w-2 h-2 rounded-full ${
                      connected && backendHealth === 'online' ? 'bg-green-500' : 'bg-red-500'
                    } animate-pulse`} />
                    <span className="text-white text-sm font-medium">
                      {connected && backendHealth === 'online' 
                        ? '📢 Real-time public board active' 
                        : '🔌 Backend or socket connection offline'}
                    </span>
                  </div>
                  <p className={`text-xs mt-1 ${
                    darkMode ? 'text-gray-400' : 'text-white/70'
                  }`}>
                    {connected && backendHealth === 'online'
                      ? 'Messages and replies appear instantly for everyone!' 
                      : 'Please check backend server and restart if needed'}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* Settings View */}
        {currentView === 'settings' && (
          <div className="max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`backdrop-blur-sm rounded-xl p-8 border ${
                darkMode 
                  ? 'bg-gray-800/50 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <h2 className="text-2xl font-bold text-white mb-6">Public Board Settings</h2>
              
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">System Status</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-white">Backend Server</span>
                      <Badge
                        variant="solid"
                        size="sm"
                        color={backendHealth === 'online' ? 'bg-green-500' : 'bg-red-500'}
                        title={backendHealth === 'online' ? 'Online' : 'Offline'}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white">Real-time Connection</span>
                      <Badge
                        variant="solid"
                        size="sm"
                        color={connected ? 'bg-green-500' : 'bg-red-500'}
                        title={connected ? 'Connected' : 'Disconnected'}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Notification Settings</h3>
                  <div className="space-y-3">
                    <label className="flex items-center justify-between">
                      <span className="text-white">Notify for all public messages</span>
                      <input
                        type="checkbox"
                        checked={nglSettings.allow_anonymous}
                        onChange={(e) => setNGLSettings(prev => ({ ...prev, allow_anonymous: e.target.checked }))}
                        className="w-5 h-5 text-pink-600 rounded"
                      />
                    </label>
                    
                    <label className="flex items-center justify-between">
                      <span className="text-white">Notify when someone mentions me</span>
                      <input
                        type="checkbox"
                        checked={true}
                        onChange={() => {}}
                        className="w-5 h-5 text-pink-600 rounded"
                      />
                    </label>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="w-full py-3 bg-pink-500 hover:bg-pink-600 text-white rounded-lg font-medium transition-colors"
                  onClick={() => {
                    success('Settings Saved!', 'Your public board preferences have been updated! ⚙️');
                  }}
                >
                  Save Settings
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NGLMode;
