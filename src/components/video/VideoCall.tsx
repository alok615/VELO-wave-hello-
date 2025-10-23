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
  const currentPeerIdRef = useRef<string | null>(null);

  // Effects
  useEffect(() => {
    initializeCall();
    return cleanup;
  }, []);

  // Functions
  const initializeCall = async () => {
    try {
      setConnectionStatus('Getting camera and microphone...');
      console.log('ðŸŽ¥ Requesting media permissions...');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { min: 640, ideal: 1280, max: 1920 },
          height: { min: 480, ideal: 720, max: 1080 },
          facingMode: 'user'
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      
      localStreamRef.current = stream;
      console.log('âœ… Local stream obtained:', stream.getTracks().map(t => `${t.kind}: ${t.label}`));
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(e => console.log('Local video play error:', e));
        console.log('âœ… Local video element set');
      }
      
      setConnectionStatus('Connecting to VELO network...');
      connectToSignalingServer();
    } catch (error) {
      console.error('âŒ Media access error:', error);
      setConnectionStatus('Camera/Microphone access denied');
    }
  };

  const connectToSignalingServer = () => {
    console.log('ðŸ”Œ Connecting to signaling server...');
    const socket = io('http://localhost:3001', {
      transports: ['websocket'],
      timeout: 10000
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('âœ… Connected to signaling server');
      setConnectionStatus('Connected to VELO network');
      socket.emit('join-velo', { profile: userProfile });
      loadUserPreferences();
      if (isQuickCall) {
        setConnectionStatus('Looking for compatible VELO match...');
        socket.emit('join-quick-queue');
      }
    });

    socket.on('match-found', (data) => {
      console.log('ðŸŽ¯ Match found:', data);
      setConnectionStatus('Compatible match found! Establishing connection...');
      setPeerProfile(data.peer.profile);
      currentRoomRef.current = data.roomId;
      currentPeerIdRef.current = data.peer.id;
      
      // Clean up any existing peer connection
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      
      // Create new peer connection as initiator with a delay to ensure both peers are ready
      setTimeout(() => {
        createPeerConnection(true, data.peer.id);
      }, 1000);
      
      // Add system message when matched
      addSystemMessage(`Connected with ${data.peer.profile.anonymous_name}! ðŸŽ‰`);
    });

    socket.on('user-joined', (data) => {
      console.log('ðŸ‘¤ User joined room:', data);
      if (data.userId !== userProfile.id && !peerRef.current) {
        currentPeerIdRef.current = data.userId;
        // Small delay for non-initiator
        setTimeout(() => {
          createPeerConnection(false, data.userId);
        }, 500);
      }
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
      currentPeerIdRef.current = data.peer.id;
      
      // Clean up existing connection
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      
      createPeerConnection(true, data.peer.id);
      setShowPreviousUsers(false);
      
      // Add system message for reconnection
      addSystemMessage(`Reconnected with ${data.peer.anonymous_name}! ðŸ”„`);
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

    // WebRTC Signaling Events
    socket.on('offer', async (data) => {
      console.log('ðŸ“¨ Received offer from:', data.from);
      try {
        if (!peerRef.current) {
          console.log('ðŸ”„ Creating peer connection to handle offer');
          createPeerConnection(false, data.from);
          // Wait a bit for peer to be created
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        if (peerRef.current && !peerRef.current.destroyed) {
          console.log('ðŸ“¨ Signaling offer to peer');
          peerRef.current.signal(data.offer);
        }
      } catch (error) {
        console.error('âŒ Error handling offer:', error);
      }
    });

    socket.on('answer', async (data) => {
      console.log('ðŸ“¨ Received answer from:', data.from);
      try {
        if (peerRef.current && !peerRef.current.destroyed) {
          console.log('ðŸ“¨ Signaling answer to peer');
          peerRef.current.signal(data.answer);
        }
      } catch (error) {
        console.error('âŒ Error handling answer:', error);
      }
    });

    socket.on('ice-candidate', async (data) => {
      console.log('ðŸ“¨ Received ICE candidate from:', data.from);
      try {
        if (peerRef.current && !peerRef.current.destroyed) {
          peerRef.current.signal(data.candidate);
        }
      } catch (error) {
        console.error('âŒ Error handling ICE candidate:', error);
      }
    });

    socket.on('user-disconnected', (data) => {
      console.log('ðŸ‘‹ User disconnected:', data);
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      setIsConnected(false);
      setIsConnecting(false);
      setConnectionStatus('Peer disconnected. Finding new match...');
      setPeerProfile(null);
      
      // Clear remote video
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
      
      // Auto-find new match if in quick call mode
      if (isQuickCall) {
        setTimeout(() => {
          if (socketRef.current) {
            socketRef.current.emit('join-quick-queue');
          }
        }, 2000);
      }
    });

    socket.on('disconnect', () => {
      console.log('âŒ Disconnected from signaling server');
      setConnectionStatus('Disconnected from VELO network');
      setIsConnected(false);
      setIsConnecting(false);
    });

    socket.on('connect_error', (error) => {
      console.error('âŒ Connection error:', error);
      setConnectionStatus('Connection failed. Retrying...');
    });
  };

  const createPeerConnection = (initiator: boolean, peerId: string) => {
    console.log(`ðŸ”— Creating peer connection (initiator: ${initiator}, peer: ${peerId})`);
    
    if (!localStreamRef.current) {
      console.error('âŒ No local stream available for peer connection');
      return;
    }

    const peer = new SimplePeer({
      initiator,
      stream: localStreamRef.current,
      trickle: true,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' }
        ]
      }
    });

    peerRef.current = peer;
    currentPeerIdRef.current = peerId;

    peer.on('signal', (data) => {
      console.log('ðŸ“¡ Peer signaling:', data.type || 'candidate');
      if (socketRef.current && currentRoomRef.current) {
        if (data.type === 'offer') {
          console.log('ðŸ“¤ Sending offer to peer');
          socketRef.current.emit('offer', { 
            offer: data, 
            to: peerId, 
            from: userProfile.id,
            roomId: currentRoomRef.current 
          });
        } else if (data.type === 'answer') {
          console.log('ðŸ“¤ Sending answer to peer');
          socketRef.current.emit('answer', { 
            answer: data, 
            to: peerId, 
            from: userProfile.id,
            roomId: currentRoomRef.current 
          });
        } else {
          console.log('ðŸ“¤ Sending ICE candidate to peer');
          socketRef.current.emit('ice-candidate', { 
            candidate: data, 
            to: peerId, 
            from: userProfile.id,
            roomId: currentRoomRef.current 
          });
        }
      }
    });

    peer.on('connect', () => {
      console.log('âœ… Peer connection established');
      setIsConnecting(false);
      setIsConnected(true);
      setConnectionStatus('Video call connected - You can now see each other!');
    });

    peer.on('stream', (remoteStream) => {
      console.log('ðŸ“º Received remote stream:', remoteStream);
      console.log('ðŸ“º Remote stream tracks:', remoteStream.getTracks().map(t => `${t.kind}: ${t.enabled} (${t.readyState})`));
      
      if (remoteVideoRef.current) {
        console.log('ðŸ“º Setting remote video srcObject');
        remoteVideoRef.current.srcObject = remoteStream;
        
        // Force play the video
        remoteVideoRef.current.play().then(() => {
          console.log('âœ… Remote video playing successfully');
          setConnectionStatus('Video call active - Enjoy your conversation!');
        }).catch(e => {
          console.error('âŒ Error playing remote video:', e);
          // Try alternative approach
          setTimeout(() => {
            if (remoteVideoRef.current) {
              remoteVideoRef.current.load();
              remoteVideoRef.current.play();
            }
          }, 100);
        });
      } else {
        console.error('âŒ Remote video ref not available');
      }
    });

    peer.on('close', () => {
      console.log('ðŸ‘‹ Peer connection closed');
      setIsConnected(false);
      setIsConnecting(false);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    });

    peer.on('error', (error) => {
      console.error('âŒ Peer connection error:', error);
      setConnectionStatus('Connection error. Retrying...');
      
      // Cleanup and retry
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      
      // Attempt to reconnect after a short delay
      setTimeout(() => {
        if (socketRef.current && isQuickCall) {
          console.log('ðŸ”„ Retrying connection...');
          socketRef.current.emit('join-quick-queue');
        }
      }, 3000);
    });

    // Enhanced connection monitoring
    const monitorConnection = () => {
      if (peer.destroyed) return;
      
      if (peer._pc) {
        const connectionState = peer._pc.connectionState;
        const iceState = peer._pc.iceConnectionState;
        
        console.log(`ðŸ” Connection State: ${connectionState}, ICE State: ${iceState}`);
        
        if (connectionState === 'connected' && iceState === 'connected') {
          console.log('ðŸŽ‰ Peer connection fully established!');
          setIsConnected(true);
          setIsConnecting(false);
        } else if (connectionState === 'failed' || iceState === 'failed') {
          console.log('âŒ Connection failed, attempting restart...');
          peer.destroy();
          setTimeout(() => createPeerConnection(initiator, peerId), 1000);
        }
      }
    };

    // Monitor connection every 2 seconds
    const monitorInterval = setInterval(monitorConnection, 2000);
    
    // Clear interval when peer is destroyed
    peer.on('close', () => clearInterval(monitorInterval));
    peer.on('error', () => clearInterval(monitorInterval));
  };

  const cleanup = () => {
    console.log('ðŸ§¹ Cleaning up video call...');
    
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        track.stop();
        console.log('ðŸ›‘ Stopped track:', track.kind);
      });
      localStreamRef.current = null;
    }
    
    if (peerRef.current && !peerRef.current.destroyed) {
      peerRef.current.destroy();
      peerRef.current = null;
    }
    
    if (socketRef.current) {
      socketRef.current.emit('call-ended', { roomId: currentRoomRef.current });
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    
    // Clear video elements
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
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
        console.log('ðŸŽ¤ Audio track enabled:', audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
        console.log('ðŸ“¹ Video track enabled:', videoTrack.enabled);
      }
    }
  };

  const endCall = () => {
    cleanup();
    onEndCall();
  };

  const handleNext = () => {
    if (onNextUser && isQuickCall) {
      console.log('â­ï¸ Switching to next user...');
      
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      
      setIsConnected(false);
      setIsConnecting(true);
      setConnectionStatus('Finding next match...');
      setPeerProfile(null);
      setChatMessages([]);
      
      // Clear remote video
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
      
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

      {/* All modals remain the same */}
      {/* Video Container */}
      <div className="absolute inset-0 pt-20" style={{ paddingBottom: '120px' }}>
        <div className="relative w-full h-full">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted={false}
            className="w-full h-full object-cover bg-gray-900"
            style={{ backgroundColor: '#1f2937' }}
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

        {/* Local Video (Picture-in-Picture) */}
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