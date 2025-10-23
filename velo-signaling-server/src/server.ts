import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const app = express();
const httpServer = createServer(app);

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// ENHANCED: Socket.IO configuration with strict session management
const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:3000", "https://velo-signaling-server.onrender.com"],
    methods: ["GET", "POST"],
    credentials: true
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  upgradeTimeout: 30000,
  maxHttpBufferSize: 1e6,
  transports: ['websocket', 'polling'],
  allowEIO3: true,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  }
});

app.use(cors());
app.use(express.json());

// Performance and connection tracking
let activeConnections = 0;
let activeVideoCalls = 0;
let totalMatches = 0;
const MAX_CONNECTIONS = 200;
const MAX_VIDEO_CALLS = 100;

// CRITICAL: User session tracking to prevent duplicates
const userSessions = new Map<string, {
  profileId: string;
  socketId: string;
  email: string;
  lastActive: Date;
}>();

// ENHANCED: User interface with strict validation
interface User {
  profileId: string;        // PRIMARY: Always use profile ID as main identifier
  socketId: string;         // SECONDARY: Socket connection ID
  profile: {
    id: string;
    anonymous_name: string;
    year: number;
    gender: string;
    email: string;
  };
  isInCall: boolean;
  joinedAt: Date;
  preferences?: UserPreferences;
}

interface UserPreferences {
  user_id: string;
  gender_preference: string;
  year_preference: number | null;
  audio_only_preference: boolean;
}

interface Room {
  id: string;
  participants: User[];
  createdAt: Date;
  audioOnly?: boolean;
}

interface VideoCallSession {
  roomId: string;
  user1: User;
  user2: User;
  startTime: Date;
  isActive: boolean;
}

// COMPLETELY REWRITTEN: Anti-Self-Connection Matching System
class VELOMatchingEngine {
  private waitingQueue: Map<string, User> = new Map();
  private activeRooms: Map<string, Room> = new Map();
  private videoSessions: Map<string, VideoCallSession> = new Map();
  private connectedUsers: Map<string, User> = new Map();

  // CRITICAL: Get user preferences from database
  async getUserPreferences(profileId: string): Promise<UserPreferences | null> {
    try {
      const { data, error } = await supabase
        .from('user_preferences')
        .select('*')
        .eq('user_id', profileId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('❌ Error fetching user preferences:', error);
        return null;
      }

      if (!data) {
        // Create default preferences
        const defaultPrefs = {
          user_id: profileId,
          gender_preference: 'any',
          year_preference: null,
          audio_only_preference: false
        };

        const { error: insertError } = await supabase
          .from('user_preferences')
          .insert(defaultPrefs);

        if (insertError) {
          console.error('❌ Error creating default preferences:', insertError);
          return null;
        }

        console.log(`✅ Created default preferences for user ${profileId}`);
        return defaultPrefs;
      }

      return data;
    } catch (error) {
      console.error('❌ Database error fetching preferences:', error);
      return null;
    }
  }

  // CRITICAL: Comprehensive user validation and cleanup
  async addUserToQueue(user: User): Promise<boolean> {
    const { profileId, socketId, profile } = user;

    console.log(`🎯 QUEUE REQUEST: ${profile.anonymous_name} (Profile: ${profileId}, Socket: ${socketId})`);

    // STEP 1: Remove ANY existing instances of this user from ALL systems
    await this.removeUserFromAllSystems(profileId, profile.email);

    // STEP 2: Validate this is not a duplicate session
    if (this.isUserAlreadyActive(profileId, profile.email)) {
      console.log(`❌ REJECTED: User ${profile.anonymous_name} already has active session`);
      return false;
    }

    // STEP 3: Load user preferences
    const preferences = await this.getUserPreferences(profileId);
    if (preferences) {
      user.preferences = preferences;
    }

    // STEP 4: Add to systems
    this.connectedUsers.set(profileId, user);
    this.waitingQueue.set(profileId, user);

    // STEP 5: Update session tracking
    userSessions.set(socketId, {
      profileId,
      socketId,
      email: profile.email,
      lastActive: new Date()
    });

    console.log(`✅ QUEUED: ${profile.anonymous_name} (Queue size: ${this.waitingQueue.size})`);
    
    // STEP 6: Try to find matches
    await this.findCompatibleMatch();
    
    return true;
  }

  // CRITICAL: Remove user from ALL systems to prevent duplicates
  private async removeUserFromAllSystems(profileId: string, email: string): Promise<void> {
    // Remove from waiting queue
    this.waitingQueue.delete(profileId);
    
    // Remove from connected users
    this.connectedUsers.delete(profileId);
    
    // Clean up session tracking by profile ID and email
    for (const [socketId, session] of userSessions.entries()) {
      if (session.profileId === profileId || session.email === email) {
        userSessions.delete(socketId);
        console.log(`🧹 Cleaned up session: ${socketId} for user ${profileId}`);
      }
    }

    // Remove from waiting queue by checking profile and email
    for (const [queueId, queuedUser] of this.waitingQueue.entries()) {
      if (queuedUser.profileId === profileId || queuedUser.profile.email === email) {
        this.waitingQueue.delete(queueId);
        console.log(`🧹 Removed from queue: ${queuedUser.profile.anonymous_name}`);
      }
    }

    // End any active video calls
    for (const [roomId, session] of this.videoSessions.entries()) {
      if (session.user1.profileId === profileId || session.user2.profileId === profileId ||
          session.user1.profile.email === email || session.user2.profile.email === email) {
        await this.endVideoCall(roomId);
        console.log(`🧹 Ended active call for user ${profileId}`);
      }
    }
  }

  // CRITICAL: Check if user already has active session
  private isUserAlreadyActive(profileId: string, email: string): boolean {
    // Check in connected users
    if (this.connectedUsers.has(profileId)) {
      return true;
    }

    // Check in waiting queue
    if (this.waitingQueue.has(profileId)) {
      return true;
    }

    // Check by email in all systems
    for (const user of this.connectedUsers.values()) {
      if (user.profile.email === email) {
        return true;
      }
    }

    for (const user of this.waitingQueue.values()) {
      if (user.profile.email === email) {
        return true;
      }
    }

    return false;
  }

  // CRITICAL: Enhanced compatibility checking with ZERO self-match possibility
  private isCompatibleMatch(user1: User, user2: User): boolean {
    // ABSOLUTE PREVENTION: Multiple identity checks
    if (user1.profileId === user2.profileId) {
      console.log(`🚫 BLOCKED: Same profile ID (${user1.profileId})`);
      return false;
    }

    if (user1.profile.id === user2.profile.id) {
      console.log(`🚫 BLOCKED: Same profile.id (${user1.profile.id})`);
      return false;
    }

    if (user1.profile.email === user2.profile.email) {
      console.log(`🚫 BLOCKED: Same email (${user1.profile.email})`);
      return false;
    }

    if (user1.socketId === user2.socketId) {
      console.log(`🚫 BLOCKED: Same socket (${user1.socketId})`);
      return false;
    }

    // Additional safety: Check profile data
    if (user1.profile.anonymous_name === user2.profile.anonymous_name &&
        user1.profile.year === user2.profile.year &&
        user1.profile.gender === user2.profile.gender) {
      console.log(`🚫 BLOCKED: Identical profile data for ${user1.profile.anonymous_name}`);
      return false;
    }

    console.log(`✅ COMPATIBLE: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name}`);
    return true;
  }

  // CRITICAL: Smart matching algorithm with absolute self-prevention
  private async findCompatibleMatch(): Promise<void> {
    if (this.waitingQueue.size < 2) {
      console.log(`⏳ Queue too small: ${this.waitingQueue.size}/2 users`);
      return;
    }

    if (activeVideoCalls >= MAX_VIDEO_CALLS) {
      console.log(`⚠️ Video call capacity reached: ${activeVideoCalls}/${MAX_VIDEO_CALLS}`);
      return;
    }

    const waitingUsers = Array.from(this.waitingQueue.values());
    
    console.log(`🔍 MATCHING: ${waitingUsers.length} users in queue`);
    waitingUsers.forEach((user, index) => {
      console.log(`   ${index + 1}. ${user.profile.anonymous_name} (${user.profileId})`);
    });

    // Try to find compatible pairs
    for (let i = 0; i < waitingUsers.length; i++) {
      for (let j = i + 1; j < waitingUsers.length; j++) {
        const user1 = waitingUsers[i];
        const user2 = waitingUsers[j];

        console.log(`🔬 Testing: ${user1.profile.anonymous_name} vs ${user2.profile.anonymous_name}`);

        if (this.isCompatibleMatch(user1, user2)) {
          // Remove both users from queue
          this.waitingQueue.delete(user1.profileId);
          this.waitingQueue.delete(user2.profileId);
          
          // Create match
          await this.createVideoCallMatch(user1, user2);
          return;
        }
      }
    }

    console.log(`❌ No compatible matches found in current queue`);
  }

  // CRITICAL: Create video call match with proper peer assignment
  private async createVideoCallMatch(user1: User, user2: User): Promise<void> {
    const roomId = `velo_${uuidv4()}`;
    const audioOnly = user1.preferences?.audio_only_preference && user2.preferences?.audio_only_preference;

    console.log(`🎉 CREATING MATCH: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name}`);
    console.log(`   Room: ${roomId}`);
    console.log(`   Audio Only: ${audioOnly}`);

    // Create room
    const room: Room = {
      id: roomId,
      participants: [user1, user2],
      createdAt: new Date(),
      audioOnly
    };

    // Create video session
    const session: VideoCallSession = {
      roomId,
      user1,
      user2,
      startTime: new Date(),
      isActive: true
    };

    // Store in maps
    this.activeRooms.set(roomId, room);
    this.videoSessions.set(roomId, session);

    // Update user states
    user1.isInCall = true;
    user2.isInCall = true;

    // Update counters
    activeVideoCalls++;
    totalMatches++;

    // CRITICAL: Send match notifications with proper peer information
    io.to(user1.socketId).emit('match-found', {
      roomId,
      audioOnly,
      peer: {
        id: user2.profileId,           // Send peer's profile ID
        profile: user2.profile         // Send complete peer profile
      },
      isInitiator: true
    });

    io.to(user2.socketId).emit('match-found', {
      roomId,
      audioOnly,
      peer: {
        id: user1.profileId,           // Send peer's profile ID
        profile: user1.profile         // Send complete peer profile
      },
      isInitiator: false
    });

    // Store match in database
    await this.storeMatchInDatabase(user1, user2, roomId);

    console.log(`✅ MATCH CREATED: Room ${roomId} | Active calls: ${activeVideoCalls}`);
  }

  // Store match in database
  private async storeMatchInDatabase(user1: User, user2: User, roomId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('match_history')
        .insert({
          user1_id: user1.profileId,
          user2_id: user2.profileId,
          room_id: roomId,
          match_type: 'quick_velo'
        });

      if (error) {
        console.error('❌ Error storing match in database:', error);
      } else {
        console.log(`📝 Match stored in database: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name}`);
      }
    } catch (error) {
      console.error('❌ Database error storing match:', error);
    }
  }

  // End video call
  async endVideoCall(roomId: string): Promise<void> {
    const session = this.videoSessions.get(roomId);
    
    if (session && session.isActive) {
      const duration = Math.floor((Date.now() - session.startTime.getTime()) / 1000 / 60);
      
      // Update user states
      session.user1.isInCall = false;
      session.user2.isInCall = false;
      session.isActive = false;
      
      // Update counters
      activeVideoCalls--;
      
      // Clean up
      this.activeRooms.delete(roomId);
      this.videoSessions.delete(roomId);
      
      console.log(`📞 Call ended: ${session.user1.profile.anonymous_name} ↔ ${session.user2.profile.anonymous_name} (${duration}m)`);
      console.log(`📊 Active calls remaining: ${activeVideoCalls}`);
    }
  }

  // Remove user from queue
  async removeUserFromQueue(profileId: string): Promise<void> {
    const user = this.waitingQueue.get(profileId);
    if (user) {
      this.waitingQueue.delete(profileId);
      console.log(`🚪 Removed from queue: ${user.profile.anonymous_name} (Queue: ${this.waitingQueue.size})`);
    }
  }

  // Remove user completely
  async removeUser(profileId: string, socketId: string): Promise<void> {
    await this.removeUserFromAllSystems(profileId, '');
    userSessions.delete(socketId);
    console.log(`👋 User completely removed: ${profileId}`);
  }

  // Get queue status
  getQueueStatus() {
    return {
      waitingUsers: this.waitingQueue.size,
      activeVideoCalls,
      maxVideoCalls: MAX_VIDEO_CALLS,
      connectedUsers: this.connectedUsers.size,
      totalMatches
    };
  }
}

// Initialize the matching engine
const matchingEngine = new VELOMatchingEngine();

// ENHANCED: Socket.IO connection handling with strict session management
io.on('connection', (socket) => {
  activeConnections++;
  console.log(`🔌 New connection: ${socket.id} (Total: ${activeConnections})`);

  // Connection limit check
  if (activeConnections > MAX_CONNECTIONS) {
    console.log('⚠️ Connection limit reached');
    socket.emit('server-full', {
      message: 'Server at capacity, please try again later'
    });
    socket.disconnect();
    activeConnections--;
    return;
  }

  // CRITICAL: Join VELO system with enhanced validation
  socket.on('join-velo', async (userData) => {
    try {
      if (!userData?.profile?.id) {
        console.error('❌ Invalid user data received');
        socket.emit('connection-error', { message: 'Invalid user data' });
        return;
      }

      const user: User = {
        profileId: userData.profile.id,
        socketId: socket.id,
        profile: userData.profile,
        isInCall: false,
        joinedAt: new Date()
      };

      // Store user in socket data
      socket.data.user = user;

      console.log(`👋 User joining VELO: ${user.profile.anonymous_name} (${user.profileId})`);

      // Send queue status
      socket.emit('queue-status', matchingEngine.getQueueStatus());
      socket.emit('connection-success', { 
        message: 'Connected to VELO successfully',
        user: user.profile
      });

    } catch (error) {
      console.error('❌ Error in join-velo:', error);
      socket.emit('connection-error', { message: 'Failed to join VELO' });
    }
  });

  // CRITICAL: Join queue with comprehensive validation
  socket.on('join-quick-queue', async () => {
    try {
      if (!socket.data.user) {
        console.error('❌ No user data for queue join');
        socket.emit('queue-error', { message: 'User not found' });
        return;
      }

      if (activeVideoCalls >= MAX_VIDEO_CALLS) {
        socket.emit('queue-full', {
          message: 'Video call capacity reached, please try again in a moment',
          activeVideoCalls,
          maxVideoCalls: MAX_VIDEO_CALLS
        });
        return;
      }

      const success = await matchingEngine.addUserToQueue(socket.data.user);
      
      if (success) {
        socket.emit('queue-joined', {
          message: 'Successfully joined queue',
          position: matchingEngine.getQueueStatus().waitingUsers,
          status: matchingEngine.getQueueStatus()
        });
        console.log(`✅ ${socket.data.user.profile.anonymous_name} joined queue`);
      } else {
        socket.emit('queue-error', { 
          message: 'Already in queue or active call' 
        });
      }

    } catch (error) {
      console.error('❌ Error joining queue:', error);
      socket.emit('queue-error', { message: 'Failed to join queue' });
    }
  });

  // Leave queue
  socket.on('leave-quick-queue', async () => {
    if (socket.data.user) {
      await matchingEngine.removeUserFromQueue(socket.data.user.profileId);
      socket.emit('queue-left', { message: 'Left queue successfully' });
    }
  });

  // End call
  socket.on('call-ended', async ({ roomId }) => {
    if (roomId) {
      await matchingEngine.endVideoCall(roomId);
      console.log(`📞 Call ended by user: ${socket.data.user?.profile.anonymous_name}`);
    }
  });

  // FIXED: Chat messages with proper sender identification
  socket.on('chat-message', ({ roomId, message }) => {
    try {
      if (!socket.data.user) {
        console.error('❌ No user data for chat message');
        return;
      }

      console.log(`💬 Chat from ${socket.data.user.profile.anonymous_name}: "${message.message}"`);
      
      // Send to OTHER participants only, with correct sender info
      const messageToSend = {
        ...message,
        sender: {
          id: socket.data.user.profileId,
          anonymous_name: socket.data.user.profile.anonymous_name,
          isMe: false  // CRITICAL: This is NOT from the receiver
        }
      };

      socket.to(roomId).emit('chat-message', messageToSend);
      
    } catch (error) {
      console.error('❌ Error handling chat message:', error);
    }
  });

  // Typing indicators
  socket.on('typing', ({ roomId, isTyping }) => {
    socket.to(roomId).emit('peer-typing', { isTyping });
  });

  // WebRTC signaling
  socket.on('offer', ({ offer, to, roomId }) => {
    console.log(`📡 Forwarding offer in room ${roomId}`);
    socket.to(to).emit('offer', { offer, from: socket.id, roomId });
  });

  socket.on('answer', ({ answer, to, roomId }) => {
    console.log(`📡 Forwarding answer in room ${roomId}`);
    socket.to(to).emit('answer', { answer, from: socket.id, roomId });
  });

  socket.on('ice-candidate', ({ candidate, to, roomId }) => {
    socket.to(to).emit('ice-candidate', { candidate, from: socket.id, roomId });
  });

  // ENHANCED: Disconnect handling with complete cleanup
  socket.on('disconnect', async (reason) => {
    activeConnections--;
    console.log(`❌ User disconnected: ${socket.id} (${reason}). Active: ${activeConnections}`);
    
    if (socket.data.user) {
      await matchingEngine.removeUser(socket.data.user.profileId, socket.id);
    }
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    capacity: {
      connections: {
        active: activeConnections,
        max: MAX_CONNECTIONS,
        utilization: Math.round((activeConnections / MAX_CONNECTIONS) * 100) + '%'
      },
      videoCalls: {
        active: activeVideoCalls,
        max: MAX_VIDEO_CALLS,
        utilization: Math.round((activeVideoCalls / MAX_VIDEO_CALLS) * 100) + '%'
      }
    },
    queueStatus: matchingEngine.getQueueStatus(),
    features: {
      antiSelfMatching: true,
      properChatHandling: true,
      sessionManagement: true,
      zeroSelfConnections: true
    }
  });
});

// Performance monitoring
setInterval(() => {
  const memUsage = process.memoryUsage();
  const currentMemMB = Math.round(memUsage.heapUsed / 1024 / 1024);
  const queueStatus = matchingEngine.getQueueStatus();
  
  console.log(`📊 VELO Stats - Queue: ${queueStatus.waitingUsers}, Active Calls: ${activeVideoCalls}/${MAX_VIDEO_CALLS}, Memory: ${currentMemMB}MB, Connected: ${activeConnections}`);
}, 30000);

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log('🚀='.repeat(60));
  console.log(`🚀 VELO Signaling Server ZERO-SELF-CONNECTION Edition`);
  console.log(`📊 Health: http://localhost:${PORT}/health`);
  console.log(`🔌 Max Connections: ${MAX_CONNECTIONS}`);
  console.log(`📞 Max Video Calls: ${MAX_VIDEO_CALLS}`);
  console.log(`🚫 Self-Connection Prevention: ABSOLUTE`);
  console.log(`💬 Chat System: Fixed Sender/Receiver Logic`);
  console.log(`🛡️ Session Management: Enhanced Deduplication`);
  console.log('🚀='.repeat(60));
  console.log(`💡 READY FOR CLEAN 1-ON-1 VIDEO CALLING! 💡`);
  console.log('🚀='.repeat(60));
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🚀 Shutting down VELO server gracefully...');
  console.log(`📊 Final Stats - Total Matches: ${totalMatches}, Peak Calls: ${activeVideoCalls}`);
  
  httpServer.close(() => {
    console.log('✅ Server closed successfully');
    process.exit(0);
  });
});
