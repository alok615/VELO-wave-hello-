'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Plus, Lock, Globe, Search, Hash, Calendar, Trophy, Coffee, Book, Music,
  Gamepad2, Heart, Camera, Mic, MicOff, Video, VideoOff, PhoneOff, MessageCircle,
  Settings, Crown, X, ArrowLeft, Send, Smile, AlertCircle, Wifi, WifiOff, RefreshCw
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { useToast } from '@/components/ui/Toast';
import Badge from '@/components/ui/Badge';

interface GroupRoomProps {
  userProfile: {
    id: string;
    anonymous_name: string;
    year: number;
    gender: string;
    email: string;
  };
  onLeaveRoom: () => void;
  darkMode?: boolean;
}

interface Room {
  id: string;
  name: string;
  topic: string;
  description: string;
  isPrivate: boolean;
  password?: string;
  maxParticipants: number;
  currentParticipants: number;
  participants: Participant[];
  createdBy: string;
  createdAt: Date;
  tags: string[];
  icon: string;
}

interface Participant {
  id: string;
  anonymous_name: string;
  year: number;
  isHost: boolean;
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt: Date;
  socketId: string;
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
}

const ROOM_TOPICS = [
  { id: 'study', name: 'Study Groups', icon: Book, color: 'bg-blue-500' },
  { id: 'clubs', name: 'Clubs & Societies', icon: Users, color: 'bg-green-500' },
  { id: 'events', name: 'Campus Events', icon: Calendar, color: 'bg-purple-500' },
  { id: 'gaming', name: 'Gaming', icon: Gamepad2, color: 'bg-red-500' },
  { id: 'music', name: 'Music & Arts', icon: Music, color: 'bg-yellow-500' },
  { id: 'sports', name: 'Sports', icon: Trophy, color: 'bg-orange-500' },
  { id: 'cafe', name: 'Virtual Café', icon: Coffee, color: 'bg-brown-500' },
  { id: 'support', name: 'Support & Wellness', icon: Heart, color: 'bg-pink-500' }
];

const GroupRoom: React.FC<GroupRoomProps> = ({ userProfile, onLeaveRoom, darkMode = false }) => {
  const [currentView, setCurrentView] = useState<'discover' | 'create' | 'room'>('discover');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');

  // Room creation form
  const [newRoom, setNewRoom] = useState({
    name: '',
    topic: 'study',
    description: '',
    isPrivate: false,
    password: '',
    maxParticipants: 8,
    tags: [] as string[]
  });

  // Video/Audio states
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);

  // Chat states
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');

  // Password retry modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordModalRoom, setPasswordModalRoom] = useState<Room | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Refs
  const socketRef = useRef<Socket | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  const { success, error: showError, info } = useToast();

  useEffect(() => {
    mountedRef.current = true;
    connectToServer();
    return cleanup;
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const connectToServer = () => {
    try {
      console.log('🔌 Connecting to VELO signaling server (port 3001)...');
      setConnectionStatus('connecting');
      
      const socket = io('https://velo-signaling-server.onrender.com', {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('✅ Connected to VELO signaling server (port 3001)');
        setConnected(true);
        setConnectionStatus('connected');
        
        socket.emit('join-group-system', { profile: userProfile });
        info('Connected', 'Connected to VELO Group Rooms! 📹');
      });

      socket.on('rooms-list', (roomsList: Room[]) => {
        console.log('📋 Received rooms from port 3001:', roomsList.length, 'rooms');
        if (mountedRef.current) {
          setRooms(roomsList);
          setLoading(false);
          setRefreshLoading(false);
        }
      });

      socket.on('room-created', (room: Room) => {
        console.log('✅ Room created successfully on port 3001:', room.name);
        if (mountedRef.current) {
          setRooms(prev => {
            const exists = prev.some(r => r.id === room.id);
            if (exists) return prev;
            return [room, ...prev];
          });
          
          setCurrentRoom(room);
          setCurrentView('room');
          setShowCreateForm(false);
          setLoading(false);
          
          setNewRoom({
            name: '',
            topic: 'study',
            description: '',
            isPrivate: false,
            password: '',
            maxParticipants: 8,
            tags: []
          });
          
          initializeMedia();
          success('Room Created!', `${room.name} is ready for participants! 🎉`);
        }
      });

      socket.on('joined-room', (data: { room: Room; participants: Participant[] }) => {
        console.log('✅ Joined room successfully on port 3001:', data.room.name);
        if (mountedRef.current) {
          setCurrentRoom(data.room);
          setParticipants(data.participants);
          setCurrentView('room');
          setLoading(false);
          
          setShowPasswordModal(false);
          setPasswordModalRoom(null);
          setPasswordInput('');
          setPasswordError('');
          
          initializeMedia();
          
          setChatMessages([{
            id: Date.now().toString(),
            message: `Welcome to ${data.room.name}! 🎉`,
            sender: {
              id: 'system',
              anonymous_name: 'System',
              isMe: false
            },
            timestamp: new Date()
          }]);
          
          success('Joined Room!', `Welcome to ${data.room.name}! 🎊`);
        }
      });

      socket.on('participant-joined', (participant: Participant) => {
        console.log('👤 Participant joined:', participant.anonymous_name);
        if (mountedRef.current) {
          setParticipants(prev => [...prev, participant]);
          
          setChatMessages(prev => [...prev, {
            id: Date.now().toString(),
            message: `${participant.anonymous_name} joined the room`,
            sender: {
              id: 'system',
              anonymous_name: 'System',
              isMe: false
            },
            timestamp: new Date()
          }]);
          
          info('New Participant', `${participant.anonymous_name} joined the room! 👋`);
        }
      });

      socket.on('participant-left', (participantId: string) => {
        console.log('👤 Participant left:', participantId);
        if (mountedRef.current) {
          const participant = participants.find(p => p.id === participantId);
          
          setParticipants(prev => prev.filter(p => p.id !== participantId));
          
          if (participant) {
            setChatMessages(prev => [...prev, {
              id: Date.now().toString(),
              message: `${participant.anonymous_name} left the room`,
              sender: {
                id: 'system',
                anonymous_name: 'System',
                isMe: false
              },
              timestamp: new Date()
            }]);
          }
        }
      });

      socket.on('participant-updated', (data: { participantId: string; isMuted?: boolean; isVideoOff?: boolean }) => {
        console.log('👤 Participant updated:', data);
        if (mountedRef.current) {
          setParticipants(prev => prev.map(p => 
            p.id === data.participantId 
              ? { 
                  ...p, 
                  isMuted: data.isMuted !== undefined ? data.isMuted : p.isMuted,
                  isVideoOff: data.isVideoOff !== undefined ? data.isVideoOff : p.isVideoOff
                }
              : p
          ));
        }
      });

      socket.on('room-error', (error: any) => {
        console.error('❌ Room error:', error);
        if (mountedRef.current) {
          setLoading(false);
          
          if (typeof error === 'object' && error.type) {
            switch (error.type) {
              case 'INCORRECT_PASSWORD':
                console.log('🔐 Incorrect password, showing retry modal');
                setPasswordError('Incorrect password. Please try again.');
                break;
                
              case 'PASSWORD_REQUIRED':
                console.log('🔐 Password required, showing password modal');
                setPasswordError('Please enter the room password.');
                break;
                
              case 'ROOM_FULL':
                showError('Room Full', 'This room has reached its maximum capacity.');
                break;
                
              case 'ALREADY_JOINED':
                showError('Already Joined', 'You are already in this room.');
                break;
                
              default:
                showError('Room Error', error.message || 'An error occurred');
            }
          } else {
            showError('Room Error', typeof error === 'string' ? error : 'An error occurred');
          }
        }
      });

      socket.on('group-chat-message', (message: ChatMessage) => {
        console.log('💬 Received group chat message:', message);
        if (mountedRef.current) {
          setChatMessages(prev => [...prev, message]);
        }
      });

      socket.on('connect_error', (error) => {
        console.error('❌ Connection error:', error);
        if (mountedRef.current) {
          setConnected(false);
          setConnectionStatus('disconnected');
          showError('Connection Failed', 'Could not connect to VELO server on port 3001. Make sure the backend is running.');
        }
      });

      socket.on('disconnect', (reason) => {
        console.log('🔌 Disconnected from VELO server:', reason);
        if (mountedRef.current) {
          setConnected(false);
          setConnectionStatus('disconnected');
        }
      });

    } catch (error) {
      console.error('❌ Error connecting to server:', error);
      setConnectionStatus('disconnected');
      showError('Connection Error', 'Failed to connect to VELO server on port 3001');
    }
  };

  const loadRooms = () => {
    console.log('📋 Requesting rooms list from port 3001...');
    setRefreshLoading(true);
    if (socketRef.current && connected) {
      socketRef.current.emit('get-rooms');
    } else {
      setTimeout(() => {
        if (socketRef.current && connected) {
          socketRef.current.emit('get-rooms');
        } else {
          setRefreshLoading(false);
        }
      }, 2000);
    }
  };

  const initializeMedia = async () => {
    try {
      console.log('🎥 Initializing media...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      
      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      
      console.log('✅ Media initialized successfully');
    } catch (error) {
      console.error('❌ Error accessing media:', error);
      showError('Media Error', 'Could not access camera/microphone. Please check permissions.');
    }
  };

  const cleanup = () => {
    console.log('🧹 Cleaning up...');
    mountedRef.current = false;
    
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
  };

  const createRoom = () => {
    if (!newRoom.name.trim()) {
      showError('Room Name Required', 'Please enter a room name');
      return;
    }

    if (newRoom.isPrivate && !newRoom.password.trim()) {
      showError('Password Required', 'Please enter a password for private room');
      return;
    }

    if (!connected) {
      showError('Not Connected', 'Please wait for connection to establish');
      return;
    }

    if (socketRef.current) {
      setLoading(true);
      console.log('🏗️ Creating room on port 3001:', {
        ...newRoom,
        password: newRoom.isPrivate ? '[HIDDEN]' : 'N/A'
      });
      
      socketRef.current.emit('create-room', {
        ...newRoom,
        createdBy: userProfile.id,
        tags: newRoom.tags.filter(tag => tag.trim().length > 0)
      });
    }
  };

  const joinRoom = (roomId: string, password?: string) => {
    console.log('🚪 Attempting to join room on port 3001:', roomId);
    
    const room = rooms.find(r => r.id === roomId);
    
    if (!room) {
      showError('Room Not Found', 'The selected room could not be found.');
      return;
    }

    if (room.isPrivate && !password) {
      setPasswordModalRoom(room);
      setShowPasswordModal(true);
      setPasswordInput('');
      setPasswordError('');
      return;
    }

    if (!connected) {
      showError('Not Connected', 'Please wait for connection to establish');
      return;
    }
    
    if (socketRef.current) {
      setLoading(true);
      console.log('🚪 Joining room with password:', !!password);
      
      socketRef.current.emit('join-room', { 
        roomId, 
        password,
        profile: userProfile 
      });
    }
  };

  const handlePasswordSubmit = () => {
    if (!passwordInput.trim()) {
      setPasswordError('Please enter a password');
      return;
    }
    
    if (!passwordModalRoom) {
      setPasswordError('Room information not found');
      return;
    }
    
    setPasswordError('');
    setLoading(true);
    
    if (socketRef.current) {
      socketRef.current.emit('join-room', {
        roomId: passwordModalRoom.id,
        password: passwordInput.trim(),
        profile: userProfile
      });
    }
  };

  const leaveRoom = () => {
    console.log('🚪 Leaving room...');
    
    if (socketRef.current && currentRoom) {
      socketRef.current.emit('leave-room', { roomId: currentRoom.id });
    }
    
    cleanup();
    setCurrentRoom(null);
    setParticipants([]);
    setChatMessages([]);
    setCurrentView('discover');
    
    setTimeout(() => {
      connectToServer();
    }, 500);
  };

  const toggleMute = () => {
    console.log('🎤 Toggling mute, current state:', isMuted);
    
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
        
        if (socketRef.current) {
          socketRef.current.emit('toggle-mute', { isMuted: !audioTrack.enabled });
        }
        
        console.log('🎤 Mute toggled to:', !audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    console.log('📹 Toggling video, current state:', isVideoOff);
    
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
        
        if (socketRef.current) {
          socketRef.current.emit('toggle-video', { isVideoOff: !videoTrack.enabled });
        }
        
        console.log('📹 Video toggled to:', !videoTrack.enabled);
      }
    }
  };

  const sendMessage = () => {
    if (!newMessage.trim() || !currentRoom || !socketRef.current) return;

    const messageData: ChatMessage = {
      id: Date.now().toString(),
      message: newMessage.trim(),
      sender: {
        id: userProfile.id,
        anonymous_name: userProfile.anonymous_name,
        isMe: true
      },
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, messageData]);

    socketRef.current.emit('group-chat-message', {
      roomId: currentRoom.id,
      message: messageData
    });

    setNewMessage('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handlePasswordKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handlePasswordSubmit();
    }
  };

  const filteredRooms = rooms.filter(room => {
    const matchesTopic = selectedTopic === 'all' || room.topic === selectedTopic;
    const matchesSearch = 
      room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
    
    return matchesTopic && matchesSearch;
  });

  // Room video call interface
  if (currentView === 'room' && currentRoom) {
    return (
      <div className="fixed inset-0 bg-black z-50">
        {/* Room Header */}
        <div className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-r from-purple-900/90 to-blue-900/90 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <button
                onClick={leaveRoom}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <X className="h-5 w-5 text-white" />
              </button>
              
              <div>
                <h1 className="text-white font-bold text-lg flex items-center space-x-2">
                  {React.createElement(
                    ROOM_TOPICS.find(t => t.id === currentRoom.topic)?.icon || Hash,
                    { className: "h-5 w-5" }
                  )}
                  <span>{currentRoom.name}</span>
                  {currentRoom.isPrivate && <Lock className="h-4 w-4" />}
                </h1>
                <p className="text-purple-200 text-sm">{currentRoom.description}</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-white" />
                <span className="text-white text-sm">
                  {participants.length + 1}/{currentRoom.maxParticipants}
                </span>
              </div>
              
              <Badge
                variant="solid"
                size="sm"
                color="bg-green-500"
                title="🔌 Connected to Port 3001"
                icon={Wifi}
              />
            </div>
          </div>
        </div>

        {/* Enhanced Chat Panel */}
        <AnimatePresence>
          {showChat && (
            <motion.div
              initial={{ x: 400, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 400, opacity: 0 }}
              className="absolute right-4 top-20 bottom-32 z-20 w-80 bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-4 flex items-center justify-between">
                <h3 className="text-white font-bold text-sm">Group Chat</h3>
                <button
                  onClick={() => setShowChat(false)}
                  className="p-1 hover:bg-white/20 rounded-full transition-colors"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender.isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-xs px-3 py-2 rounded-lg ${
                        msg.sender.id === 'system'
                          ? 'bg-yellow-100 text-yellow-800 text-center text-xs mx-auto'
                          : msg.sender.isMe
                          ? 'bg-blue-500 text-white'
                          : 'bg-white border border-gray-200 text-gray-800'
                      }`}
                    >
                      {!msg.sender.isMe && msg.sender.id !== 'system' && (
                        <p className="text-xs font-medium mb-1 text-gray-600">
                          {msg.sender.anonymous_name}
                        </p>
                      )}
                      <p className="text-sm">{msg.message}</p>
                      {msg.sender.id !== 'system' && (
                        <p className={`text-xs mt-1 ${msg.sender.isMe ? 'text-blue-100' : 'text-gray-500'}`}>
                          {msg.timestamp.toLocaleTimeString('en-US', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-3 bg-white border-t border-gray-200">
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Type a message..."
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!newMessage.trim()}
                    className="p-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 rounded-full transition-colors"
                  >
                    <Send className="h-4 w-4 text-white" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Video Grid */}
        <div className="absolute inset-0 pt-20 pb-32 p-4">
          <div className={`grid gap-4 h-full ${
            participants.length === 0 ? 'grid-cols-1' :
            participants.length <= 1 ? 'grid-cols-1 md:grid-cols-2' :
            participants.length <= 3 ? 'grid-cols-2' :
            participants.length <= 5 ? 'grid-cols-2 md:grid-cols-3' :
            'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
          }`}>
            {/* Local Video */}
            <div className="relative bg-gray-800 rounded-lg overflow-hidden border-2 border-emerald-500/50">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                style={{ transform: 'scaleX(-1)' }}
                className="w-full h-full object-cover"
              />
              
              {isVideoOff && (
                <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
                  <Camera className="h-12 w-12 text-white/50" />
                </div>
              )}
              
              <div className="absolute bottom-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded flex items-center space-x-1">
                <Crown className="h-3 w-3 text-yellow-400" />
                <span>You ({userProfile.anonymous_name})</span>
                {isMuted && <MicOff className="h-3 w-3 text-red-400" />}
              </div>
            </div>

            {/* Remote Videos */}
            {participants.map(participant => (
              <div key={participant.id} className="relative bg-gray-800 rounded-lg overflow-hidden border-2 border-blue-500/30">
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-center">
                    <Users className="h-16 w-16 text-white/30 mx-auto mb-2" />
                    <p className="text-white/50 text-sm">Camera Loading...</p>
                  </div>
                </div>
                
                <div className="absolute bottom-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded flex items-center space-x-1">
                  {participant.isHost && <Crown className="h-3 w-3 text-yellow-400" />}
                  <span>{participant.anonymous_name}</span>
                  {participant.isMuted && <MicOff className="h-3 w-3 text-red-400" />}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Controls */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-purple-900/95 to-blue-900/95 pt-8 pb-0">
          <div className="flex items-center justify-center space-x-6 px-6 pb-6">
            {/* Mute */}
            <div className="flex flex-col items-center">
              <button
                onClick={toggleMute}
                className={`p-4 rounded-full shadow-lg transition-colors ${
                  isMuted 
                    ? 'bg-red-500 hover:bg-red-600' 
                    : 'bg-white/20 hover:bg-white/30'
                }`}
              >
                {isMuted ? (
                  <MicOff className="h-6 w-6 text-white" />
                ) : (
                  <Mic className="h-6 w-6 text-white" />
                )}
              </button>
              <span className="text-xs text-gray-300 mt-2">
                {isMuted ? 'Unmute' : 'Mute'}
              </span>
            </div>

            {/* Leave */}
            <div className="flex flex-col items-center">
              <button
                onClick={leaveRoom}
                className="p-4 rounded-full bg-red-500 hover:bg-red-600 shadow-lg transition-colors"
              >
                <PhoneOff className="h-6 w-6 text-white" />
              </button>
              <span className="text-xs text-red-300 mt-2">Leave Room</span>
            </div>

            {/* Video */}
            <div className="flex flex-col items-center">
              <button
                onClick={toggleVideo}
                className={`p-4 rounded-full shadow-lg transition-colors ${
                  isVideoOff 
                    ? 'bg-red-500 hover:bg-red-600' 
                    : 'bg-white/20 hover:bg-white/30'
                }`}
              >
                {isVideoOff ? (
                  <VideoOff className="h-6 w-6 text-white" />
                ) : (
                  <Video className="h-6 w-6 text-white" />
                )}
              </button>
              <span className="text-xs text-gray-300 mt-2">
                {isVideoOff ? 'Camera Off' : 'Camera On'}
              </span>
            </div>

            {/* Chat */}
            <div className="flex flex-col items-center relative">
              <button 
                onClick={() => setShowChat(!showChat)}
                className={`p-4 rounded-full shadow-lg transition-colors relative ${
                  showChat ? 'bg-blue-500 hover:bg-blue-600' : 'bg-white/20 hover:bg-white/30'
                }`}
              >
                <MessageCircle className="h-6 w-6 text-white" />
                {chatMessages.length > 0 && !showChat && (
                  <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
                    <span className="text-white text-xs font-bold">
                      {chatMessages.length > 9 ? '9+' : chatMessages.length}
                    </span>
                  </div>
                )}
              </button>
              <span className="text-xs text-gray-300 mt-2">Chat</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-300 p-6 ${
      darkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
        : 'bg-gradient-to-br from-purple-900 via-blue-900 to-emerald-900'
    }`}>
      {/* Header with Back Button */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <motion.button
              onClick={onLeaveRoom}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className={`p-3 rounded-lg transition-colors ${
                darkMode 
                  ? 'bg-white/10 hover:bg-white/20 text-white' 
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title="Back to Dashboard"
            >
              <ArrowLeft className="h-6 w-6" />
            </motion.button>
            
            <div>
              <h1 className="text-4xl font-bold text-white mb-2">VELO Group Rooms</h1>
              <p className={`${
                darkMode ? 'text-gray-300' : 'text-purple-200'
              }`}>
                Join topic-based rooms or create your own space
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              {connected ? (
                <Badge
                  variant="solid"
                  size="sm"
                  color="bg-green-500"
                  title="🔌 Connected to VELO (Port 3001)"
                  icon={Wifi}
                />
              ) : (
                <Badge
                  variant="solid"
                  size="sm"
                  color="bg-red-500"
                  title="🔌 Disconnected from VELO (Port 3001)"
                  icon={WifiOff}
                />
              )}
            </div>
            
            <motion.button
              onClick={loadRooms}
              disabled={!connected || refreshLoading}
              whileHover={{ scale: 1.05 }}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-500 text-white rounded-lg text-sm transition-colors flex items-center space-x-2"
            >
              <RefreshCw className={`h-4 w-4 ${refreshLoading ? 'animate-spin' : ''}`} />
              <span>{refreshLoading ? 'Refreshing...' : 'Refresh Rooms'}</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex space-x-4">
          <button
            onClick={() => setCurrentView('discover')}
            className={`px-6 py-3 rounded-lg font-medium transition-colors ${
              currentView === 'discover'
                ? 'bg-white text-purple-900'
                : darkMode
                  ? 'bg-white/10 text-white hover:bg-white/20'
                  : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Discover Rooms ({rooms.length})
          </button>
          <button
            onClick={() => setShowCreateForm(true)}
            disabled={!connected}
            className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-500 text-white rounded-lg font-medium transition-colors flex items-center space-x-2"
          >
            <Plus className="h-5 w-5" />
            <span>Create Room</span>
          </button>
        </div>
      </div>

      {/* Topic Filter */}
      <div className="max-w-7xl mx-auto mb-6">
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setSelectedTopic('all')}
            className={`px-4 py-2 rounded-full transition-colors ${
              selectedTopic === 'all'
                ? 'bg-white text-purple-900'
                : darkMode
                  ? 'bg-white/10 text-white hover:bg-white/20'
                  : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            All Topics
          </button>
          {ROOM_TOPICS.map(topic => {
            const IconComponent = topic.icon;
            return (
              <button
                key={topic.id}
                onClick={() => setSelectedTopic(topic.id)}
                className={`px-4 py-2 rounded-full transition-colors flex items-center space-x-2 ${
                  selectedTopic === topic.id
                    ? 'bg-white text-purple-900'
                    : darkMode
                      ? 'bg-white/10 text-white hover:bg-white/20'
                      : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <IconComponent className="h-4 w-4" />
                <span>{topic.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-white/50" />
          <input
            type="text"
            placeholder="Search rooms by name, description, or tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full pl-12 pr-4 py-3 border rounded-lg text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
              darkMode 
                ? 'bg-gray-800/50 border-gray-600/30' 
                : 'bg-white/10 border-white/20'
            }`}
          />
        </div>
      </div>

      {/* Rooms Grid */}
      <div className="max-w-7xl mx-auto">
        {loading && !refreshLoading ? (
          <div className="text-center py-12">
            <div className="w-12 h-12 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-white">Loading rooms from VELO server...</p>
          </div>
        ) : !connected ? (
          <div className="text-center py-12">
            <AlertCircle className="h-16 w-16 text-red-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">Not Connected</h3>
            <p className="mb-6 text-gray-400">
              Unable to connect to VELO server on port 3001. Please check if the backend is running.
            </p>
            <div className="text-sm text-gray-400 mb-4">
              <p>Make sure VELO signaling server is running:</p>
              <code className="bg-gray-800 px-2 py-1 rounded">cd velo-signaling-server && npm run dev</code>
            </div>
            <button
              onClick={connectToServer}
              className="px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors"
            >
              Retry Connection
            </button>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="text-center py-12">
            <Users className="h-16 w-16 text-white/50 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">No rooms found</h3>
            <p className="mb-6 text-gray-400">
              Be the first to create a room in this topic!
            </p>
            <button
              onClick={() => setShowCreateForm(true)}
              disabled={!connected}
              className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-500 text-white rounded-lg font-medium transition-colors"
            >
              Create New Room
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRooms.map(room => {
              const topicInfo = ROOM_TOPICS.find(t => t.id === room.topic);
              const IconComponent = topicInfo?.icon || Hash;
              
              return (
                <motion.div
                  key={room.id}
                  whileHover={{ scale: 1.02 }}
                  className={`backdrop-blur-sm rounded-xl p-6 border transition-all ${
                    darkMode 
                      ? 'bg-gray-800/30 border-gray-600/30 hover:border-gray-500/40' 
                      : 'bg-white/10 border-white/20 hover:border-white/40'
                  }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`p-3 rounded-lg ${topicInfo?.color || 'bg-gray-500'}`}>
                      <IconComponent className="h-6 w-6 text-white" />
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      {room.isPrivate && <Lock className="h-4 w-4 text-white/70" />}
                      <span className="text-sm text-white/70">
                        {room.currentParticipants}/{room.maxParticipants}
                      </span>
                    </div>
                  </div>
                  
                  <h3 className="text-xl font-semibold text-white mb-2">{room.name}</h3>
                  <p className={`text-sm mb-4 line-clamp-2 ${
                    darkMode ? 'text-gray-400' : 'text-white/70'
                  }`}>
                    {room.description}
                  </p>
                  
                  {room.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-4">
                      {room.tags.slice(0, 3).map((tag, index) => (
                        <span
                          key={index}
                          className={`px-2 py-1 text-white text-xs rounded-full ${
                            darkMode ? 'bg-gray-700/50' : 'bg-white/20'
                          }`}
                        >
                          #{tag}
                        </span>
                      ))}
                      {room.tags.length > 3 && (
                        <span className="text-white/50 text-xs">+{room.tags.length - 3} more</span>
                      )}
                    </div>
                  )}
                  
                  <button
                    onClick={() => joinRoom(room.id)}
                    disabled={room.currentParticipants >= room.maxParticipants || loading || !connected}
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-500 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center justify-center space-x-2"
                  >
                    {loading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Joining...</span>
                      </>
                    ) : room.currentParticipants >= room.maxParticipants ? (
                      <>
                        <Lock className="h-4 w-4" />
                        <span>Room Full</span>
                      </>
                    ) : (
                      <>
                        {room.isPrivate && <Lock className="h-4 w-4" />}
                        <span>Join Room</span>
                      </>
                    )}
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Password Modal */}
      <AnimatePresence>
        {showPasswordModal && passwordModalRoom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className={`rounded-2xl p-6 max-w-md w-full ${
                darkMode ? 'bg-gray-800' : 'bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className={`text-xl font-bold ${
                  darkMode ? 'text-white' : 'text-gray-900'
                }`}>
                  🔒 Private Room
                </h2>
                <button
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordModalRoom(null);
                    setPasswordInput('');
                    setPasswordError('');
                  }}
                  className={`p-2 rounded-full transition-colors ${
                    darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'
                  }`}
                >
                  <X className={`h-5 w-5 ${
                    darkMode ? 'text-white' : 'text-gray-600'
                  }`} />
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <p className={`text-sm mb-4 ${
                    darkMode ? 'text-gray-300' : 'text-gray-600'
                  }`}>
                    "{passwordModalRoom.name}" is a private room. Please enter the password to join.
                  </p>
                  
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setPasswordError('');
                    }}
                    onKeyPress={handlePasswordKeyPress}
                    placeholder="Enter room password..."
                    className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                        : 'bg-white border-gray-300 text-gray-900'
                    } ${passwordError ? 'border-red-500' : ''}`}
                    autoFocus
                  />
                  
                  {passwordError && (
                    <p className="text-red-500 text-sm mt-2">{passwordError}</p>
                  )}
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => {
                      setShowPasswordModal(false);
                      setPasswordModalRoom(null);
                      setPasswordInput('');
                      setPasswordError('');
                    }}
                    className={`flex-1 py-3 border rounded-lg transition-colors ${
                      darkMode 
                        ? 'border-gray-600 text-gray-300 hover:bg-gray-700' 
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handlePasswordSubmit}
                    disabled={!passwordInput.trim() || loading}
                    className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-300 text-white rounded-lg transition-colors flex items-center justify-center space-x-2"
                  >
                    {loading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Joining...</span>
                      </>
                    ) : (
                      <span>Join Room</span>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create Room Modal */}
      <AnimatePresence>
        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className={`rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto ${
                darkMode ? 'bg-gray-800' : 'bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className={`text-2xl font-bold ${
                  darkMode ? 'text-white' : 'text-gray-900'
                }`}>
                  Create New Room
                </h2>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className={`p-2 rounded-full transition-colors ${
                    darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'
                  }`}
                >
                  <X className={`h-5 w-5 ${
                    darkMode ? 'text-white' : 'text-gray-600'
                  }`} />
                </button>
              </div>
              
              <div className="space-y-6">
                {/* Room Name */}
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-gray-700'
                  }`}>
                    Room Name
                  </label>
                  <input
                    type="text"
                    value={newRoom.name}
                    onChange={(e) => setNewRoom(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter room name..."
                    className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                        : 'bg-white border-gray-300 text-gray-900'
                    }`}
                  />
                </div>

                {/* Topic */}
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-gray-700'
                  }`}>
                    Topic
                  </label>
                  <select
                    value={newRoom.topic}
                    onChange={(e) => setNewRoom(prev => ({ ...prev, topic: e.target.value }))}
                    className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white' 
                        : 'bg-white border-gray-300 text-gray-900'
                    }`}
                  >
                    {ROOM_TOPICS.map(topic => (
                      <option key={topic.id} value={topic.id}>{topic.name}</option>
                    ))}
                  </select>
                </div>

                {/* Description */}
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-gray-700'
                  }`}>
                    Description
                  </label>
                  <textarea
                    value={newRoom.description}
                    onChange={(e) => setNewRoom(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Describe your room..."
                    rows={3}
                    className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                        : 'bg-white border-gray-300 text-gray-900'
                    }`}
                  />
                </div>

                {/* Max Participants */}
                <div>
                  <label className={`block text-sm font-medium mb-2 ${
                    darkMode ? 'text-gray-300' : 'text-gray-700'
                  }`}>
                    Max Participants
                  </label>
                  <select
                    value={newRoom.maxParticipants}
                    onChange={(e) => setNewRoom(prev => ({ ...prev, maxParticipants: parseInt(e.target.value) }))}
                    className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                      darkMode 
                        ? 'bg-gray-700 border-gray-600 text-white' 
                        : 'bg-white border-gray-300 text-gray-900'
                    }`}
                  >
                    <option value={2}>2 people</option>
                    <option value={4}>4 people</option>
                    <option value={6}>6 people</option>
                    <option value={8}>8 people</option>
                    <option value={12}>12 people</option>
                  </select>
                </div>

                {/* Private Room */}
                <div>
                  <label className="flex items-center space-x-3">
                    <input
                      type="checkbox"
                      checked={newRoom.isPrivate}
                      onChange={(e) => setNewRoom(prev => ({ ...prev, isPrivate: e.target.checked }))}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                    />
                    <span className={`text-sm font-medium ${
                      darkMode ? 'text-gray-300' : 'text-gray-700'
                    }`}>
                      Private Room (requires password)
                    </span>
                  </label>
                </div>

                {/* Password */}
                {newRoom.isPrivate && (
                  <div>
                    <label className={`block text-sm font-medium mb-2 ${
                      darkMode ? 'text-gray-300' : 'text-gray-700'
                    }`}>
                      Password
                    </label>
                    <input
                      type="password"
                      value={newRoom.password}
                      onChange={(e) => setNewRoom(prev => ({ ...prev, password: e.target.value }))}
                      placeholder="Enter room password..."
                      className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                        darkMode 
                          ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' 
                          : 'bg-white border-gray-300 text-gray-900'
                      }`}
                    />
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex space-x-4">
                  <button
                    onClick={() => setShowCreateForm(false)}
                    className={`flex-1 py-3 border rounded-lg transition-colors ${
                      darkMode 
                        ? 'border-gray-600 text-gray-300 hover:bg-gray-700' 
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={createRoom}
                    disabled={!newRoom.name.trim() || loading || !connected || (newRoom.isPrivate && !newRoom.password.trim())}
                    className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-300 text-white rounded-lg transition-colors"
                  >
                    {loading ? 'Creating...' : 'Create Room'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default GroupRoom;
