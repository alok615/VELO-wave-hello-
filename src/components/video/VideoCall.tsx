'use client';

import React from 'react';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PhoneOff, Mic, MicOff, Video, VideoOff, Users, ArrowLeft, SkipForward, UserPlus, X, Check, Clock, Settings, Trophy, Volume2 } from 'lucide-react';
import SimplePeer from 'simple-peer';
import { io, Socket } from 'socket.io-client';
import ChatBox from '../chat/ChatBox';

interface VideoCallProps {
  onEndCall: () => void;
  onNextUser?: () => void;
  onRequestPrevious?: () => void;
  roomId?: string;
  isQuickCall?: boolean;
  userProfile: {
    id: string;
    anonymous_name: string;
    year: number;
    gender: string;
    email: string;
  };
}

interface ChatMessage {
  id: string;
  message: string;
  sender: {
    id: string;
    anonymous_name: string;
    isMe: boolean;
  };
  timestamp: Date;
  type: 'message' | 'system';
}

const VideoCall: React.FC<VideoCallProps> = ({ onEndCall, onNextUser, onRequestPrevious, roomId, isQuickCall = false, userProfile }) => {
  // States
  const [isConnecting, setIsConnecting] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [peerProfile, setPeerProfile] = useState<any>(null);
  const [isAudioOnlyMode, setIsAudioOnlyMode] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [userPreferences, setUserPreferences] = useState({
    gender_preference: 'any',
    year_preference: null as number | null,
    audio_only_preference: false
  });
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [showPreviousUsers, setShowPreviousUsers] = useState(false);
  const [previousUsers, setPreviousUsers] = useState<any[]>([]);
  const [loadingPrevious, setLoadingPrevious] = useState(false);
  const [reconnectRequests, setReconnectRequests] = useState<any[]>([]);
  const [sendingRequest, setSendingRequest] = useState<string | null>(null);

  // Chat States
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [peerIsTyping, setPeerIsTyping] = useState(false);

  // Refs
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<SimplePeer.Instance | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const currentRoomRef = useRef<string | null>(null);

  // Effects
  useEffect(() => {
    initializeCall();
    return cleanup;
  }, []);

  // Functions
  const initializeCall = async () => {
    try {
      setConnectionStatus('Getting camera and microphone...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 },
        audio: true
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setConnectionStatus('Connecting to VELO network...');
      connectToSignalingServer();
    } catch (error) {
      setConnectionStatus('Camera/Microphone access denied');
    }
  };

  const connectToSignalingServer = () => {
    const socket = io('https://velo-signaling-server.onrender.com');
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus('Connected to VELO network');
      socket.emit('join-velo', { profile: userProfile });
      loadUserPreferences();
      if (isQuickCall) {
        setConnectionStatus('Looking for compatible VELO match...');
        socket.emit('join-quick-queue');
      }
    });

    socket.on('match-found', (data) => {
      setConnectionStatus('Compatible match found! Connecting...');
      setPeerProfile(data.peer.profile);
      currentRoomRef.current = data.roomId;
      createPeerConnection(true, data.peer.id);
      
      // Add system message when matched
      addSystemMessage(`Connected with ${data.peer.profile.anonymous_name}! 🎉`);
    });

    socket.on('user-preferences', (preferences) => {
      if (preferences) {
        setUserPreferences(preferences);
      }
    });

    socket.on('preferences-updated', (result) => {
      setSavingPreferences(false);
      alert('Preferences saved successfully!');
    });

    socket.on('leaderboard', (data) => {
      console.log('Received leaderboard data:', data);
      setLeaderboard(data || []);
      setLoadingLeaderboard(false);
    });

    socket.on('previous-users', (users) => {
      setPreviousUsers(users || []);
      setLoadingPrevious(false);
      if (users && users.length > 0) {
        setShowPreviousUsers(true);
      }
    });

    socket.on('reconnect-request', (request) => {
      setReconnectRequests(prev => [...prev, request]);
      setTimeout(() => {
        setReconnectRequests(prev => prev.filter(r => r.requestId !== request.requestId));
      }, 30000);
    });

    socket.on('reconnect-accepted', (data) => {
      setConnectionStatus('Reconnecting...');
      setPeerProfile(data.peer);
      currentRoomRef.current = data.roomId;
      createPeerConnection(true, data.peer.id);
      setShowPreviousUsers(false);
      
      // Add system message for reconnection
      addSystemMessage(`Reconnected with ${data.peer.anonymous_name}! 🔄`);
    });

    socket.on('reconnect-declined', (data) => {
      alert(`${data.user} declined your reconnect request.`);
      setSendingRequest(null);
    });

    socket.on('reconnect-request-result', (result) => {
      setSendingRequest(null);
      if (result.success) {
        alert('Reconnect request sent successfully!');
      } else {
        alert(`Failed to send reconnect request: ${result.error}`);
      }
    });

    // Chat Events
    socket.on('chat-message', (data) => {
      const newMessage: ChatMessage = {
        id: data.id,
        message: data.message,
        sender: {
          id: data.sender.id,
          anonymous_name: data.sender.anonymous_name,
          isMe: false
        },
        timestamp: new Date(data.timestamp),
        type: 'message'
      };
      setChatMessages(prev => [...prev, newMessage]);
    });

    socket.on('peer-typing', (data) => {
      setPeerIsTyping(data.isTyping);
    });

    socket.on('offer', async (data) => {
      if (peerRef.current) {
        await peerRef.current.signal(data.offer);
      }
    });

    socket.on('answer', async (data) => {
      if (peerRef.current) {
        await peerRef.current.signal(data.answer);
      }
    });

    socket.on('ice-candidate', async (data) => {
      if (peerRef.current) {
        await peerRef.current.signal(data.candidate);
      }
    });
  };

  const createPeerConnection = (initiator: boolean, peerId: string) => {
    const peer = new SimplePeer({
      initiator,
      stream: localStreamRef.current || undefined,
      trickle: true
    });

    peerRef.current = peer;

    peer.on('signal', (data) => {
      if (socketRef.current && currentRoomRef.current) {
        if (data.type === 'offer') {
          socketRef.current.emit('offer', { offer: data, to: peerId, roomId: currentRoomRef.current });
        } else if (data.type === 'answer') {
          socketRef.current.emit('answer', { answer: data, to: peerId, roomId: currentRoomRef.current });
        } else {
          socketRef.current.emit('ice-candidate', { candidate: data, to: peerId, roomId: currentRoomRef.current });
        }
      }
    });

    peer.on('connect', () => {
      setIsConnecting(false);
      setIsConnected(true);
      setConnectionStatus('Video call connected');
    });

    peer.on('stream', (stream) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = stream;
      }
    });
  };

  const cleanup = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (peerRef.current) {
      peerRef.current.destroy();
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
  };

  // Chat Functions
  const handleSendMessage = (message: string) => {
    if (socketRef.current && currentRoomRef.current && peerProfile) {
      const messageData = {
        id: Date.now().toString(),
        message,
        sender: {
          id: userProfile.id,
          anonymous_name: userProfile.anonymous_name,
          isMe: true
        },
        timestamp: new Date(),
        type: 'message' as const
      };

      // Add to local messages
      setChatMessages(prev => [...prev, messageData]);

      // Send to peer
      socketRef.current.emit('chat-message', {
        roomId: currentRoomRef.current,
        message: messageData
      });
    }
  };

  const handleToggleChat = () => {
    setIsChatOpen(!isChatOpen);
  };

  const handleTyping = (typing: boolean) => {
    setIsTyping(typing);
    if (socketRef.current && currentRoomRef.current) {
      socketRef.current.emit('typing', {
        roomId: currentRoomRef.current,
        isTyping: typing
      });
    }
  };

  const addSystemMessage = (message: string) => {
    const systemMessage: ChatMessage = {
      id: Date.now().toString(),
      message,
      sender: {
        id: 'system',
        anonymous_name: 'System',
        isMe: false
      },
      timestamp: new Date(),
      type: 'system'
    };
    setChatMessages(prev => [...prev, systemMessage]);
  };

  const loadUserPreferences = () => {
    if (socketRef.current) {
      console.log('Loading user preferences...');
      socketRef.current.emit('get-preferences');
    }
  };

  const saveUserPreferences = () => {
    if (socketRef.current) {
      setSavingPreferences(true);
      console.log('Saving user preferences:', userPreferences);
      socketRef.current.emit('update-preferences', { preferences: userPreferences });
    }
  };

  const loadLeaderboard = () => {
    if (socketRef.current) {
      console.log('Loading leaderboard...');
      setLoadingLeaderboard(true);
      socketRef.current.emit('get-leaderboard', { limit: 10 });
    }
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
      }
    }
  };

  const endCall = () => {
    cleanup();
    onEndCall();
  };

  const handleNext = () => {
    if (onNextUser && isQuickCall) {
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      setIsConnected(false);
      setIsConnecting(true);
      setConnectionStatus('Finding next match...');
      setPeerProfile(null);
      setChatMessages([]); // Clear chat when switching users
      if (socketRef.current) {
        socketRef.current.emit('join-quick-queue');
      }
      onNextUser();
    }
  };

  const handleRequestPrevious = () => {
    if (socketRef.current) {
      setLoadingPrevious(true);
      console.log('Fetching previous users...');
      socketRef.current.emit('get-previous-users');
      
      setTimeout(() => {
        if (loadingPrevious) {
          setLoadingPrevious(false);
          alert('Failed to load previous users. Please try again.');
        }
      }, 10000);
    } else {
      alert('Not connected to server. Please refresh and try again.');
    }
  };

  const sendReconnectRequest = (userId: string) => {
    if (socketRef.current) {
      setSendingRequest(userId);
      console.log('Sending reconnect request to:', userId);
      socketRef.current.emit('send-reconnect-request', { toUserId: userId });
    }
  };

  const respondToReconnectRequest = (requestId: string, accepted: boolean) => {
    if (socketRef.current) {
      console.log('Responding to reconnect request:', requestId, 'accepted:', accepted);
      socketRef.current.emit('respond-reconnect-request', { requestId, accepted });
      setReconnectRequests(prev => prev.filter(r => r.requestId !== requestId));
    }
  };

  return (
    <div className="fixed inset-0 bg-black z-50 overflow-hidden">
      {/* Header */}
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4 bg-gradient-to-r from-emerald-900/80 to-blue-900/80"
      >
        <div className="flex items-center space-x-3">
          <button
            onClick={endCall}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-white" />
          </button>
          <div>
            <h1 className="text-white font-bold text-lg">
              {isQuickCall ? 'Smart VELO' : `VELO Room ${roomId}`}
            </h1>
            <p className="text-emerald-400 text-sm">{connectionStatus}</p>
            {peerProfile && (
              <p className="text-blue-300 text-xs">
                Connected to: {peerProfile.anonymous_name} (Year {peerProfile.year})
              </p>
            )}
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          {isQuickCall && (
            <>
              <button
                onClick={() => {
                  setShowPreferences(true);
                  loadUserPreferences();
                }}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                title="Preferences"
              >
                <Settings className="h-4 w-4 text-white" />
              </button>
              
              <button
                onClick={() => {
                  setShowLeaderboard(true);
                  loadLeaderboard();
                }}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                title="Leaderboard"
              >
                <Trophy className="h-4 w-4 text-yellow-400" />
              </button>
            </>
          )}
          
          <div className="flex items-center space-x-2">
            <Users className="h-5 w-5 text-white" />
            <span className="text-white text-sm">{isConnected ? '2' : '1'}</span>
          </div>
        </div>
      </motion.div>

      {/* Chat Component */}
      <ChatBox
        isOpen={isChatOpen}
        onToggle={handleToggleChat}
        userProfile={{
          id: userProfile.id,
          anonymous_name: userProfile.anonymous_name
        }}
        peerProfile={peerProfile ? {
          id: peerProfile.id,
          anonymous_name: peerProfile.anonymous_name
        } : null}
        onSendMessage={handleSendMessage}
        messages={chatMessages}
        isTyping={peerIsTyping}
        onTyping={handleTyping}
      />

      {/* Preferences Modal */}
      <AnimatePresence>
        {showPreferences && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 z-40 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-gradient-to-br from-emerald-900 to-blue-900 rounded-2xl p-6 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-white font-bold text-lg">Smart Matching Preferences</h3>
                <button
                  onClick={() => setShowPreferences(false)}
                  className="p-2 bg-white/10 rounded-full hover:bg-white/20"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-white text-sm font-medium mb-2">Gender Preference</label>
                  <select
                    value={userPreferences.gender_preference}
                    onChange={(e) => setUserPreferences(prev => ({ ...prev, gender_preference: e.target.value }))}
                    className="w-full px-3 py-2 bg-white rounded-lg text-black focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="any">🌟 Any Gender</option>
                    <option value="male">♂️ Male</option>
                    <option value="female">♀️ Female</option>
                  </select>
                </div>

                <div>
                  <label className="block text-white text-sm font-medium mb-2">Year Preference</label>
                  <select
                    value={userPreferences.year_preference || ''}
                    onChange={(e) => setUserPreferences(prev => ({ 
                      ...prev, 
                      year_preference: e.target.value ? parseInt(e.target.value) : null 
                    }))}
                    className="w-full px-3 py-2 bg-white rounded-lg text-black focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">🌟 Any Year</option>
                    <option value="1">1️⃣ 1st Year</option>
                    <option value="2">2️⃣ 2nd Year</option>
                    <option value="3">3️⃣ 3rd Year</option>
                    <option value="4">4️⃣ 4th Year</option>
                  </select>
                </div>

                <div>
                  <label className="flex items-center space-x-3">
                    <input
                      type="checkbox"
                      checked={userPreferences.audio_only_preference}
                      onChange={(e) => setUserPreferences(prev => ({ ...prev, audio_only_preference: e.target.checked }))}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-white text-sm">Prefer Audio-Only Calls</span>
                  </label>
                </div>
              </div>

              <div className="flex space-x-3 mt-6">
                <button
                  onClick={() => setShowPreferences(false)}
                  className="flex-1 px-4 py-2 bg-white/10 text-white rounded-lg hover:bg-white/20"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    saveUserPreferences();
                    setShowPreferences(false);
                  }}
                  disabled={savingPreferences}
                  className="flex-1 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50"
                >
                  {savingPreferences ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Leaderboard Modal */}
      <AnimatePresence>
        {showLeaderboard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 z-40 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-gradient-to-br from-emerald-900 to-blue-900 rounded-2xl p-6 max-w-md w-full max-h-96 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-bold text-lg flex items-center space-x-2">
                  <Trophy className="h-5 w-5 text-yellow-400" />
                  <span>VELO Leaderboard</span>
                </h3>
                <button
                  onClick={() => setShowLeaderboard(false)}
                  className="p-2 bg-white/10 rounded-full hover:bg-white/20"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>

              {loadingLeaderboard ? (
                <div className="text-center py-8">
                  <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto mb-3 animate-spin" />
                  <p className="text-white/70 text-sm">Loading leaderboard...</p>
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="text-center py-8">
                  <Trophy className="h-12 w-12 text-white/50 mx-auto mb-3" />
                  <p className="text-white/70 text-sm">No leaderboard data yet.</p>
                  <p className="text-white/50 text-xs">Be the first to start VELOing!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {leaderboard.map((entry, index) => (
                    <div
                      key={entry.user_id}
                      className={`rounded-xl p-3 flex items-center justify-between ${
                        index === 0 ? 'bg-yellow-500/20 border border-yellow-500/40' :
                        index === 1 ? 'bg-gray-400/20 border border-gray-400/40' :
                        index === 2 ? 'bg-orange-500/20 border border-orange-500/40' :
                        'bg-white/10'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                          index === 0 ? 'bg-yellow-500 text-black' :
                          index === 1 ? 'bg-gray-400 text-black' :
                          index === 2 ? 'bg-orange-500 text-black' :
                          'bg-white/20 text-white'
                        }`}>
                          {index + 1}
                        </div>
                        <div>
                          <h4 className="text-white font-medium">{entry.profile?.anonymous_name || 'Unknown'}</h4>
                          <p className="text-white/70 text-xs">Year {entry.profile?.year || 'N/A'} • {entry.profile?.gender || 'N/A'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-white font-bold">{entry.total_connections || 0}</p>
                        <p className="text-white/60 text-xs">connections</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Previous Users Modal */}
      <AnimatePresence>
        {showPreviousUsers && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 z-40 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-gradient-to-br from-emerald-900 to-blue-900 rounded-2xl p-6 max-w-md w-full max-h-96 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-bold text-lg">Previous VELOs</h3>
                <button
                  onClick={() => setShowPreviousUsers(false)}
                  className="p-2 bg-white/10 rounded-full hover:bg-white/20"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>

              {previousUsers.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="h-12 w-12 text-white/50 mx-auto mb-3" />
                  <p className="text-white/70 text-sm">No previous connections yet.</p>
                  <p className="text-white/50 text-xs">Start more VELOs to see your history!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {previousUsers.map((user) => (
                    <div
                      key={user.user_id}
                      className="bg-white/10 rounded-xl p-3 flex items-center justify-between"
                    >
                      <div>
                        <h4 className="text-white font-medium">{user.anonymous_name}</h4>
                        <p className="text-white/70 text-xs">Year {user.year} • {user.gender}</p>
                        <p className="text-white/50 text-xs">
                          {new Date(user.last_matched).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        onClick={() => sendReconnectRequest(user.user_id)}
                        disabled={sendingRequest === user.user_id}
                        className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center space-x-1 ${
                          sendingRequest === user.user_id
                            ? 'bg-gray-500 cursor-not-allowed'
                            : 'bg-emerald-500 hover:bg-emerald-600'
                        } text-white transition-colors`}
                      >
                        {sendingRequest === user.user_id ? (
                          <>
                            <Clock className="h-3 w-3 animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" />
                            <span>Reconnect</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reconnect Request Notifications */}
      <AnimatePresence>
        {reconnectRequests.map((request) => (
          <motion.div
            key={request.requestId}
            initial={{ x: 300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 300, opacity: 0 }}
            className="absolute top-20 right-4 z-50 bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl p-4 shadow-2xl max-w-sm"
          >
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                <UserPlus className="h-5 w-5 text-white" />
              </div>
              <div className="flex-1">
                <h4 className="text-white font-bold text-sm">Reconnect Request</h4>
                <p className="text-white/80 text-xs">{request.message}</p>
                <div className="flex space-x-2 mt-3">
                  <button
                    onClick={() => respondToReconnectRequest(request.requestId, true)}
                    className="px-3 py-1 bg-green-500 text-white text-xs rounded-lg flex items-center space-x-1"
                  >
                    <Check className="h-3 w-3" />
                    <span>Accept</span>
                  </button>
                  <button
                    onClick={() => respondToReconnectRequest(request.requestId, false)}
                    className="px-3 py-1 bg-red-500 text-white text-xs rounded-lg flex items-center space-x-1"
                  >
                    <X className="h-3 w-3" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Video Container */}
      <div className="absolute inset-0 pt-20" style={{ paddingBottom: '120px' }}>
        <div className="relative w-full h-full">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover bg-gray-900"
          />
          
          {!isConnected && (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-emerald-900 to-blue-900">
              <div className="text-center">
                <div className="w-32 h-32 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Users className="h-16 w-16 text-white/50" />
                </div>
                <p className="text-white text-xl font-medium">{connectionStatus}</p>
                {isConnecting && (
                  <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto mt-4 animate-spin" />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="absolute top-20 right-4 w-64 h-48 bg-black rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{ transform: 'scaleX(-1)' }}
            className="w-full h-full object-cover"
          />
          {isVideoOff && (
            <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
              <VideoOff className="h-12 w-12 text-white/50" />
            </div>
          )}
          <div className="absolute bottom-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
            You ({userProfile.anonymous_name})
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-900 via-emerald-900/95 to-blue-900/95 pt-8 pb-0">
        <div className="flex items-center justify-center space-x-6 px-6 pb-6">
          {isQuickCall && (
            <div className="flex flex-col items-center">
              <button
                onClick={handleRequestPrevious}
                disabled={loadingPrevious}
                className={`p-3 rounded-full shadow-lg transition-colors ${
                  loadingPrevious ? 'bg-gray-500' : 'bg-blue-500 hover:bg-blue-600'
                }`}
              >
                {loadingPrevious ? (
                  <Clock className="h-5 w-5 text-white animate-spin" />
                ) : (
                  <UserPlus className="h-5 w-5 text-white" />
                )}
              </button>
              <span className="text-xs text-blue-300 mt-2">
                {loadingPrevious ? 'Loading...' : 'Reconnect'}
              </span>
            </div>
          )}

          <div className="flex flex-col items-center">
            <button
              onClick={toggleMute}
              className={`p-4 rounded-full shadow-lg transition-colors ${
                isMuted ? 'bg-red-500 hover:bg-red-600' : 'bg-white/20 hover:bg-white/30'
              }`}
            >
              {isMuted ? <MicOff className="h-6 w-6 text-white" /> : <Mic className="h-6 w-6 text-white" />}
            </button>
            <span className="text-xs text-gray-300 mt-2">
              {isMuted ? 'Unmute' : 'Mute'}
            </span>
          </div>

          <div className="flex flex-col items-center">
            <button
              onClick={endCall}
              className="p-4 rounded-full bg-red-500 hover:bg-red-600 shadow-lg transition-colors"
            >
              <PhoneOff className="h-6 w-6 text-white" />
            </button>
            <span className="text-xs text-red-300 mt-2">End Call</span>
          </div>

          <div className="flex flex-col items-center">
            <button
              onClick={toggleVideo}
              className={`p-4 rounded-full shadow-lg transition-colors ${
                isVideoOff ? 'bg-red-500 hover:bg-red-600' : 'bg-white/20 hover:bg-white/30'
              }`}
            >
              {isVideoOff ? <VideoOff className="h-6 w-6 text-white" /> : <Video className="h-6 w-6 text-white" />}
            </button>
            <span className="text-xs text-gray-300 mt-2">
              {isVideoOff ? 'Video On' : 'Video Off'}
            </span>
          </div>

          {isQuickCall && (
            <div className="flex flex-col items-center">
              <button
                onClick={handleNext}
                className="p-3 rounded-full bg-emerald-500 hover:bg-emerald-600 shadow-lg transition-colors"
              >
                <SkipForward className="h-5 w-5 text-white" />
              </button>
              <span className="text-xs text-emerald-300 mt-2">Next</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VideoCall;
