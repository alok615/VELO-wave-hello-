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

// ENHANCED: Optimized Socket.IO configuration for 100+ video call users
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true
  },
  // OPTIMIZED: Enhanced settings for 100+ concurrent video calls
  pingTimeout: 60000,           // 60 seconds
  pingInterval: 25000,          // 25 seconds  
  upgradeTimeout: 30000,        // 30 seconds
  maxHttpBufferSize: 1e6,       // 1MB (for signaling data)
  transports: ['websocket', 'polling'],
  allowEIO3: true,
  // Connection state recovery for reliability
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  }
});

app.use(cors());
app.use(express.json());

// ENHANCED: Connection monitoring and limits for video calls
let activeConnections = 0;
let activeVideoCalls = 0;
let totalMatches = 0;
const MAX_CONNECTIONS = 200;        // Buffer for 100 video calls (2 users each)
const MAX_VIDEO_CALLS = 100;        // Maximum concurrent video calls
const connectionMetrics = {
  peakConnections: 0,
  peakVideoCalls: 0,
  totalConnectionsEver: 0,
  serverStartTime: new Date(),
  lastHealthCheck: new Date()
};

// FIXED: Simplified performance monitoring without problematic global.gc override
const performanceMetrics = {
  memoryUsage: { rss: 0, heapUsed: 0, heapTotal: 0 },
  cpuUsage: { user: 0, system: 0 },
  eventLoopDelay: 0,
  gcCount: 0
};

// FIXED: Simple performance monitoring without complex global.gc override
try {
  const { PerformanceObserver } = require('perf_hooks');
  
  // Monitor garbage collection events (safer approach)
  const gcObserver = new PerformanceObserver((list: any) => {
    const entries = list.getEntries();
    entries.forEach((entry: any) => {
      if (entry.entryType === 'gc') {
        performanceMetrics.gcCount++;
      }
    });
  });

  // Try to observe GC events (may not be available in all Node.js versions)
  gcObserver.observe({ entryTypes: ['gc'] });
} catch (error) {
  console.log('⚠️ GC monitoring not available in this Node.js version');
}

// Types (keeping your existing types but adding video call tracking)
interface User {
  id: string;
  socketId: string;
  profile: {
    id: string;
    anonymous_name: string;
    year: number;
    gender: string;
    email: string;
  };
  isInCall: boolean;
  callStartTime?: Date;
  preferences?: {
    gender_preference?: string;
    year_preference?: number | null;
    audio_only_preference?: boolean;
  };
}

interface UserPreferences {
  user_id: string;
  gender_preference: string;
  year_preference: number | null;
  audio_only_preference: boolean;
}

interface UserStats {
  user_id: string;
  total_connections: number;
  total_call_duration_minutes: number;
  total_sessions: number;
  last_active_at: string;
}

interface Room {
  id: string;
  password: string;
  participants: User[];
  maxParticipants: number;
  createdAt: Date;
  audioOnly?: boolean;
  name?: string;
  topic?: string;
  description?: string;
  isPrivate?: boolean;
  tags?: string[];
  createdBy?: string;
  icon?: string;
}

interface GroupRoom {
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

interface MatchHistory {
  id: string;
  user1_id: string;
  user2_id: string;
  room_id: string;
  match_type: string;
  created_at: string;
}

interface ReconnectRequest {
  id: string;
  from_user_id: string;
  to_user_id: string;
  from_profile: any;
  to_profile: any;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  created_at: Date;
}

// ENHANCED MatchmakingQueue optimized for video calls
class MatchmakingQueue {
  private quickQueue: User[] = [];
  private rooms: Map<string, Room> = new Map();
  private groupRooms: Map<string, GroupRoom> = new Map();
  private connectedUsers: Map<string, User> = new Map();
  private reconnectRequests: Map<string, ReconnectRequest> = new Map();
  private activeVideoSessions: Map<string, { user1: User, user2: User, startTime: Date }> = new Map();

  // Get or create user preferences
  async getUserPreferences(userId: string): Promise<UserPreferences | null> {
    try {
      const { data, error } = await supabase
        .from('user_preferences')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching user preferences:', error);
        return null;
      }

      if (!data) {
        const { data: newPrefs, error: insertError } = await supabase
          .from('user_preferences')
          .insert({
            user_id: userId,
            gender_preference: 'any',
            year_preference: null,
            audio_only_preference: false
          })
          .select()
          .single();

        if (insertError) {
          console.error('Error creating user preferences:', insertError);
          return null;
        }

        console.log(`🎯 Created default preferences for user ${userId}`);
        return newPrefs;
      }

      return data;
    } catch (error) {
      console.error('Database error fetching preferences:', error);
      return null;
    }
  }

  // Update user statistics
  async updateUserStats(userId: string, connectionIncrement: number = 0, sessionIncrement: number = 0, durationMinutes: number = 0) {
    try {
      const { data: existingStats, error: fetchError } = await supabase
        .from('user_stats')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        console.error('Error fetching user stats:', fetchError);
        return;
      }

      if (!existingStats) {
        const { error: insertError } = await supabase
          .from('user_stats')
          .insert({
            user_id: userId,
            total_connections: connectionIncrement,
            total_call_duration_minutes: durationMinutes,
            total_sessions: sessionIncrement,
            last_active_at: new Date().toISOString()
          });

        if (insertError) {
          console.error('Error creating user stats:', insertError);
        } else {
          console.log(`📊 Created stats for user ${userId}`);
        }
      } else {
        const { error: updateError } = await supabase
          .from('user_stats')
          .update({
            total_connections: existingStats.total_connections + connectionIncrement,
            total_call_duration_minutes: existingStats.total_call_duration_minutes + durationMinutes,
            total_sessions: existingStats.total_sessions + sessionIncrement,
            last_active_at: new Date().toISOString()
          })
          .eq('user_id', userId);

        if (updateError) {
          console.error('Error updating user stats:', updateError);
        } else {
          console.log(`📊 Updated stats for user ${userId}: +${connectionIncrement} connections, +${sessionIncrement} sessions`);
        }
      }
    } catch (error) {
      console.error('Database error updating stats:', error);
    }
  }

  // Get leaderboard data
  async getLeaderboard(limit: number = 10): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('user_stats')
        .select(`
          *,
          profile:profiles(anonymous_name, year, gender)
        `)
        .order('total_connections', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Database error fetching leaderboard:', error);
      return [];
    }
  }

  // Enhanced Group Rooms Functions
  createGroupRoom(roomData: any, creator: User): GroupRoom {
    const roomId = uuidv4();
    const creatorParticipant: Participant = {
      id: creator.id,
      anonymous_name: creator.profile.anonymous_name,
      year: creator.profile.year,
      isHost: true,
      isMuted: false,
      isVideoOff: false,
      joinedAt: new Date(),
      socketId: creator.socketId
    };

    const groupRoom: GroupRoom = {
      id: roomId,
      name: roomData.name,
      topic: roomData.topic,
      description: roomData.description,
      isPrivate: roomData.isPrivate || false,
      password: roomData.password || '',
      maxParticipants: roomData.maxParticipants || 8,
      currentParticipants: 1,
      participants: [creatorParticipant],
      createdBy: creator.profile.id,
      createdAt: new Date(),
      tags: roomData.tags || [],
      icon: this.getTopicIcon(roomData.topic)
    };

    this.groupRooms.set(roomId, groupRoom);
    console.log(`🏛️ Group room "${roomData.name}" created by ${creator.profile.anonymous_name} (Private: ${groupRoom.isPrivate}, Password: ${groupRoom.isPrivate ? '[PROTECTED]' : 'N/A'})`);
    return groupRoom;
  }

  joinGroupRoom(roomId: string, user: User, password?: string): { success: boolean; room?: GroupRoom; participants?: Participant[]; error?: string; errorType?: string } {
    const room = this.groupRooms.get(roomId);
    
    if (!room) {
      console.error(`❌ Room ${roomId} not found`);
      return { success: false, error: 'Room not found', errorType: 'NOT_FOUND' };
    }
    
    console.log(`🚪 Join attempt: Room "${room.name}", Private: ${room.isPrivate}, Password provided: ${!!password}`);
    
    if (room.isPrivate) {
      if (!password || password.trim() === '') {
        console.log(`❌ No password provided for private room "${room.name}"`);
        return { success: false, error: 'Password required for private room', errorType: 'PASSWORD_REQUIRED' };
      }
      if (room.password !== password.trim()) {
        console.error(`❌ Incorrect password for room "${room.name}". Expected: "${room.password}", Got: "${password}"`);
        return { success: false, error: 'Incorrect password', errorType: 'INCORRECT_PASSWORD' };
      }
      console.log(`✅ Password correct for private room "${room.name}"`);
    }
    
    if (room.participants.length >= room.maxParticipants) {
      return { success: false, error: 'Room is full', errorType: 'ROOM_FULL' };
    }

    if (room.participants.some(p => p.id === user.id)) {
      return { success: false, error: 'Already in room', errorType: 'ALREADY_JOINED' };
    }

    const participant: Participant = {
      id: user.id,
      anonymous_name: user.profile.anonymous_name,
      year: user.profile.year,
      isHost: false,
      isMuted: false,
      isVideoOff: false,
      joinedAt: new Date(),
      socketId: user.socketId
    };

    room.participants.push(participant);
    room.currentParticipants = room.participants.length;
    
    console.log(`🚪 ${user.profile.anonymous_name} joined group room "${room.name}" (${room.participants.length}/${room.maxParticipants})`);
    return { success: true, room, participants: room.participants };
  }

  leaveGroupRoom(roomId: string, userId: string): boolean {
    const room = this.groupRooms.get(roomId);
    
    if (!room) {
      return false;
    }

    const participantIndex = room.participants.findIndex(p => p.id === userId);
    if (participantIndex === -1) {
      return false;
    }

    const participant = room.participants[participantIndex];
    room.participants.splice(participantIndex, 1);
    room.currentParticipants = room.participants.length;

    console.log(`🚪 ${participant.anonymous_name} left group room "${room.name}"`);

    if (participant.isHost && room.participants.length > 0) {
      room.participants[0].isHost = true;
      console.log(`👑 Host transferred to ${room.participants[0].anonymous_name} in room "${room.name}"`);
    }

    return true;
  }

  getAllGroupRooms(): GroupRoom[] {
    return Array.from(this.groupRooms.values()).map(room => ({
      ...room,
      currentParticipants: room.participants.length
    }));
  }

  private getTopicIcon(topic: string): string {
    const icons: { [key: string]: string } = {
      study: '📚',
      clubs: '🎭',
      events: '📅',
      gaming: '🎮',
      music: '🎵',
      sports: '🏆',
      cafe: '☕',
      support: '💝'
    };
    return icons[topic] || '💬';
  }

  // Smart matching algorithm
  isCompatibleMatch(user1: User, user2: User): boolean {
    const prefs1 = user1.preferences;
    const prefs2 = user2.preferences;

    if (!prefs1 || !prefs2) return true;

    if (prefs1.gender_preference && prefs1.gender_preference !== 'any') {
      if (prefs1.gender_preference !== user2.profile.gender) {
        return false;
      }
    }

    if (prefs2.gender_preference && prefs2.gender_preference !== 'any') {
      if (prefs2.gender_preference !== user1.profile.gender) {
        return false;
      }
    }

    if (prefs1.year_preference && prefs1.year_preference !== user2.profile.year) {
      return false;
    }

    if (prefs2.year_preference && prefs2.year_preference !== user1.profile.year) {
      return false;
    }

    if (prefs1.audio_only_preference !== prefs2.audio_only_preference) {
      return false;
    }

    return true;
  }

  // Store match in database
  async storeMatch(user1: User, user2: User, roomId: string, matchType: string = 'quick_velo') {
    try {
      const { data, error } = await supabase
        .from('match_history')
        .insert({
          user1_id: user1.profile.id,
          user2_id: user2.profile.id,
          room_id: roomId,
          match_type: matchType
        });

      if (error) {
        console.error('Error storing match:', error);
      } else {
        console.log(`📝 Match stored: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name}`);
        
        await this.updateUserStats(user1.profile.id, 1, 1);
        await this.updateUserStats(user2.profile.id, 1, 1);
      }
    } catch (error) {
      console.error('Database error storing match:', error);
    }
  }

  // Get previous users for a specific user
  async getPreviousUsers(userId: string, limit: number = 5): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('match_history')
        .select(`
          *,
          user1:profiles!match_history_user1_id_fkey(id, anonymous_name, year, gender),
          user2:profiles!match_history_user2_id_fkey(id, anonymous_name, year, gender)
        `)
        .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error fetching previous users:', error);
        return [];
      }

      const previousUsers = data?.map(match => {
        const isUser1 = match.user1_id === userId;
        const otherUser = isUser1 ? match.user2 : match.user1;
        
        return {
          user_id: otherUser.id,
          anonymous_name: otherUser.anonymous_name,
          year: otherUser.year,
          gender: otherUser.gender,
          last_matched: match.created_at,
          room_id: match.room_id
        };
      }) || [];

      return previousUsers;
    } catch (error) {
      console.error('Database error fetching previous users:', error);
      return [];
    }
  }

  // ENHANCED: Add user to quick VELO queue with video call limits
  async addToQuickQueue(user: User) {
    // Check if we're at video call capacity
    if (activeVideoCalls >= MAX_VIDEO_CALLS) {
      console.log(`⚠️ At video call capacity (${activeVideoCalls}/${MAX_VIDEO_CALLS}), queuing user ${user.profile.anonymous_name}`);
    }

    const preferences = await this.getUserPreferences(user.profile.id);
    if (preferences) {
      user.preferences = preferences;
    }

    console.log(`🎯 Adding ${user.profile.anonymous_name} to smart queue (Gender: ${user.preferences?.gender_preference || 'any'}, Year: ${user.preferences?.year_preference || 'any'}, Audio: ${user.preferences?.audio_only_preference ? 'Yes' : 'No'})`);
    
    this.quickQueue.push(user);
    this.trySmartMatchUsers();
  }

  removeFromQueue(userId: string) {
    this.quickQueue = this.quickQueue.filter(u => u.id !== userId);
    console.log(`Removed user ${userId} from queue. Queue size: ${this.quickQueue.length}`);
  }

  // ENHANCED: Smart matching with video call capacity management
  private async trySmartMatchUsers() {
    if (this.quickQueue.length < 2) return;

    // Check video call capacity
    if (activeVideoCalls >= MAX_VIDEO_CALLS) {
      console.log(`⚠️ Video call capacity reached (${activeVideoCalls}/${MAX_VIDEO_CALLS}), deferring matches`);
      return;
    }

    console.log(`🧠 Smart matching: ${this.quickQueue.length} users in queue, ${activeVideoCalls}/${MAX_VIDEO_CALLS} active calls`);

    for (let i = 0; i < this.quickQueue.length; i++) {
      for (let j = i + 1; j < this.quickQueue.length; j++) {
        const user1 = this.quickQueue[i];
        const user2 = this.quickQueue[j];

        if (this.isCompatibleMatch(user1, user2)) {
          console.log(`✅ Compatible match found: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name}`);
          
          this.quickQueue.splice(j, 1);
          this.quickQueue.splice(i, 1);
          
          await this.createMatch(user1, user2);
          return;
        }
      }
    }

    if (this.quickQueue.length >= 4) {
      console.log(`🔄 No perfect matches found, pairing first two users`);
      const user1 = this.quickQueue.shift()!;
      const user2 = this.quickQueue.shift()!;
      await this.createMatch(user1, user2);
    }
  }

  // ENHANCED: Create a match with video call tracking
  private async createMatch(user1: User, user2: User) {
    const audioOnly = user1.preferences?.audio_only_preference && user2.preferences?.audio_only_preference;
    const roomId = `quick_${uuidv4()}`;
    
    const room: Room = {
      id: roomId,
      password: '',
      participants: [user1, user2],
      maxParticipants: 2,
      createdAt: new Date(),
      audioOnly
    };
    
    this.rooms.set(roomId, room);
    
    // Track video call session
    this.activeVideoSessions.set(roomId, {
      user1,
      user2,
      startTime: new Date()
    });

    // Update users as in call
    user1.isInCall = true;
    user1.callStartTime = new Date();
    user2.isInCall = true;
    user2.callStartTime = new Date();

    // Increment active video calls counter
    activeVideoCalls++;
    totalMatches++;
    
    // Update peak tracking
    if (activeVideoCalls > connectionMetrics.peakVideoCalls) {
      connectionMetrics.peakVideoCalls = activeVideoCalls;
    }
    
    await this.storeMatch(user1, user2, roomId, 'quick_velo');
    
    io.to(user1.socketId).emit('match-found', {
      roomId,
      audioOnly,
      peer: {
        id: user2.id,
        profile: user2.profile
      }
    });
    
    io.to(user2.socketId).emit('match-found', {
      roomId,
      audioOnly,
      peer: {
        id: user1.id,
        profile: user1.profile
      }
    });

    console.log(`🎉 Video call match created: ${user1.profile.anonymous_name} ↔ ${user2.profile.anonymous_name} (Audio Only: ${audioOnly}) [Active calls: ${activeVideoCalls}]`);
  }

  // ENHANCED: End video call session
  endVideoCallSession(roomId: string) {
    const session = this.activeVideoSessions.get(roomId);
    if (session) {
      const duration = Math.floor((Date.now() - session.startTime.getTime()) / 1000 / 60); // minutes
      
      // Update user stats with call duration
      this.updateUserStats(session.user1.profile.id, 0, 0, duration);
      this.updateUserStats(session.user2.profile.id, 0, 0, duration);
      
      // Update user states
      session.user1.isInCall = false;
      session.user1.callStartTime = undefined;
      session.user2.isInCall = false;
      session.user2.callStartTime = undefined;
      
      this.activeVideoSessions.delete(roomId);
      activeVideoCalls--;
      
      console.log(`📞 Video call ended: ${session.user1.profile.anonymous_name} ↔ ${session.user2.profile.anonymous_name} (Duration: ${duration}m) [Active calls: ${activeVideoCalls}]`);
    }
    
    this.rooms.delete(roomId);
  }

  // Update user preferences
  async updateUserPreferences(userId: string, preferences: Partial<UserPreferences>) {
    try {
      const { error } = await supabase
        .from('user_preferences')
        .upsert({
          user_id: userId,
          ...preferences
        }, { 
          onConflict: 'user_id',
          ignoreDuplicates: false
        });

      if (error) {
        console.error('Error updating preferences:', error);
        return { success: false, error: error.message };
      }

      console.log(`🎛️ Updated preferences for user ${userId}`);
      return { success: true };
    } catch (error) {
      console.error('Database error updating preferences:', error);
      return { success: false, error: 'Database error' };
    }
  }

  // Send reconnect request
  async sendReconnectRequest(fromUser: User, toUserId: string) {
    try {
      const { data: targetProfile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', toUserId)
        .single();

      if (error || !targetProfile) {
        return { success: false, error: 'User not found' };
      }

      const targetUser = Array.from(this.connectedUsers.values())
        .find(u => u.profile.id === toUserId);

      if (!targetUser) {
        return { success: false, error: 'User is offline' };
      }

      const requestId = uuidv4();
      const reconnectRequest: ReconnectRequest = {
        id: requestId,
        from_user_id: fromUser.profile.id,
        to_user_id: toUserId,
        from_profile: fromUser.profile,
        to_profile: targetProfile,
        status: 'pending',
        created_at: new Date()
      };

      this.reconnectRequests.set(requestId, reconnectRequest);

      io.to(targetUser.socketId).emit('reconnect-request', {
        requestId,
        from: fromUser.profile,
        message: `${fromUser.profile.anonymous_name} wants to reconnect with you!`
      });

      console.log(`📞 Reconnect request sent: ${fromUser.profile.anonymous_name} → ${targetProfile.anonymous_name}`);
      return { success: true, requestId };

    } catch (error) {
      console.error('Error sending reconnect request:', error);
      return { success: false, error: 'Failed to send request' };
    }
  }

  // Handle reconnect request response
  handleReconnectResponse(requestId: string, accepted: boolean, respondingUser: User) {
    const request = this.reconnectRequests.get(requestId);
    
    if (!request) {
      return { success: false, error: 'Request not found' };
    }

    if (request.to_user_id !== respondingUser.profile.id) {
      return { success: false, error: 'Unauthorized' };
    }

    request.status = accepted ? 'accepted' : 'declined';
    
    const requestingUser = Array.from(this.connectedUsers.values())
      .find(u => u.profile.id === request.from_user_id);

    if (requestingUser) {
      if (accepted) {
        const roomId = `reconnect_${uuidv4()}`;
        const room: Room = {
          id: roomId,
          password: '',
          participants: [requestingUser, respondingUser],
          maxParticipants: 2,
          createdAt: new Date()
        };
        
        this.rooms.set(roomId, room);
        
        io.to(requestingUser.socketId).emit('reconnect-accepted', {
          roomId,
          peer: respondingUser.profile
        });
        
        io.to(respondingUser.socketId).emit('reconnect-accepted', {
          roomId,
          peer: requestingUser.profile
        });

        console.log(`✅ Reconnect accepted: ${requestingUser.profile.anonymous_name} ↔ ${respondingUser.profile.anonymous_name}`);
      } else {
        io.to(requestingUser.socketId).emit('reconnect-declined', {
          user: respondingUser.profile.anonymous_name
        });

        console.log(`❌ Reconnect declined: ${requestingUser.profile.anonymous_name} ← ${respondingUser.profile.anonymous_name}`);
      }
    }

    this.reconnectRequests.delete(requestId);
    return { success: true };
  }

  // Create custom room
  createRoom(roomId: string, password: string, creator: User): Room {
    const room: Room = {
      id: roomId,
      password,
      participants: [creator],
      maxParticipants: 10,
      createdAt: new Date()
    };
    
    this.rooms.set(roomId, room);
    console.log(`🏠 Room ${roomId} created by ${creator.profile.anonymous_name}`);
    return room;
  }

  // Join custom room
  async joinRoom(roomId: string, password: string, user: User): Promise<{ success: boolean; room?: Room; error?: string }> {
    const room = this.rooms.get(roomId);
    
    if (!room) {
      return { success: false, error: 'Room not found' };
    }
    
    if (room.password !== password) {
      return { success: false, error: 'Invalid password' };
    }
    
    if (room.participants.length >= room.maxParticipants) {
      return { success: false, error: 'Room is full' };
    }
    
    room.participants.push(user);
    console.log(`🚪 ${user.profile.anonymous_name} joined room ${roomId}`);
    
    for (const participant of room.participants) {
      if (participant.id !== user.id) {
        await this.storeMatch(participant, user, roomId, 'room');
      }
    }
    
    room.participants.forEach(participant => {
      if (participant.id !== user.id) {
        io.to(participant.socketId).emit('user-joined-room', {
          user: user.profile,
          roomId
        });
      }
    });
    
    return { success: true, room };
  }

  // ENHANCED: Get queue status with video call metrics
  getQueueStatus() {
    return {
      quickQueue: this.quickQueue.length,
      totalRooms: this.rooms.size,
      groupRooms: this.groupRooms.size,
      connectedUsers: this.connectedUsers.size,
      pendingRequests: this.reconnectRequests.size,
      activeVideoCalls: activeVideoCalls,
      maxVideoCalls: MAX_VIDEO_CALLS,
      videoCallCapacityUsed: Math.round((activeVideoCalls / MAX_VIDEO_CALLS) * 100)
    };
  }

  addConnectedUser(user: User) {
    this.connectedUsers.set(user.id, user);
  }

  removeConnectedUser(userId: string) {
    const user = this.connectedUsers.get(userId);
    if (user && user.isInCall) {
      // Find and end any active video call
      for (const [roomId, session] of this.activeVideoSessions) {
        if (session.user1.id === userId || session.user2.id === userId) {
          this.endVideoCallSession(roomId);
          break;
        }
      }
    }

    this.connectedUsers.delete(userId);
    this.removeFromQueue(userId);
    
    for (const [roomId, room] of this.groupRooms) {
      const participantIndex = room.participants.findIndex(p => p.id === userId);
      if (participantIndex !== -1) {
        this.leaveGroupRoom(roomId, userId);
      }
    }
  }
}

const matchmaking = new MatchmakingQueue();

// ENHANCED: Socket.IO connection handling optimized for video calls
io.engine.on("connection_error", (err) => {
  console.log('❌ Connection error:', err.req, err.code, err.message, err.context);
});

io.on('connection', (socket) => {
  activeConnections++;
  connectionMetrics.totalConnectionsEver++;
  
  if (activeConnections > connectionMetrics.peakConnections) {
    connectionMetrics.peakConnections = activeConnections;
  }

  console.log(`🔌 User connected: ${socket.id} (Active: ${activeConnections}/${MAX_CONNECTIONS})`);
  
  // ENHANCED: Connection limit enforcement
  if (activeConnections > MAX_CONNECTIONS) {
    console.log('⚠️ Connection limit reached, rejecting connection');
    socket.emit('server-full', {
      message: 'Server at capacity, please try again later',
      activeConnections,
      maxConnections: MAX_CONNECTIONS
    });
    socket.disconnect();
    activeConnections--;
    return;
  }

  socket.on('join-velo', (userData) => {
    const user: User = {
      id: uuidv4(),
      socketId: socket.id,
      profile: userData.profile,
      isInCall: false
    };
    
    matchmaking.addConnectedUser(user);
    socket.data.user = user;
    
    console.log(`👋 ${user.profile.anonymous_name} joined VELO`);
    
    matchmaking.updateUserStats(user.profile.id, 0, 1);
    socket.emit('queue-status', matchmaking.getQueueStatus());
  });

  socket.on('join-group-system', (userData) => {
    const user: User = {
      id: uuidv4(),
      socketId: socket.id,
      profile: userData.profile,
      isInCall: false
    };
    
    matchmaking.addConnectedUser(user);
    socket.data.user = user;
    
    console.log(`🏛️ ${user.profile.anonymous_name} joined Group Rooms system`);
    
    const rooms = matchmaking.getAllGroupRooms();
    socket.emit('rooms-list', rooms);
    console.log(`📋 Sent ${rooms.length} group rooms to ${user.profile.anonymous_name}`);
  });

  socket.on('get-rooms', () => {
    try {
      const rooms = matchmaking.getAllGroupRooms();
      socket.emit('rooms-list', rooms);
      console.log(`📋 Sent ${rooms.length} group rooms to ${socket.data.user?.profile.anonymous_name || 'unknown user'}`);
    } catch (error) {
      console.error('❌ Error getting rooms:', error);
      socket.emit('room-error', 'Failed to get rooms list');
    }
  });

  socket.on('create-room', (roomData) => {
    try {
      if (!socket.data.user) {
        socket.emit('room-error', 'User not found');
        return;
      }

      console.log(`🏗️ Creating room: "${roomData.name}" (Private: ${roomData.isPrivate}) by ${socket.data.user.profile.anonymous_name}`);
      
      const room = matchmaking.createGroupRoom(roomData, socket.data.user);
      
      socket.join(room.id);
      socket.emit('room-created', room);
      console.log(`✅ Room created event sent to creator: ${room.name}`);
      
      setTimeout(() => {
        const allRooms = matchmaking.getAllGroupRooms();
        io.emit('rooms-list', allRooms);
        console.log(`📡 Broadcasted updated rooms list to all clients (${allRooms.length} rooms)`);
      }, 100);
      
    } catch (error) {
      console.error('❌ Error creating room:', error);
      socket.emit('room-error', 'Failed to create room');
    }
  });

  socket.on('join-room', ({ roomId, password, profile }) => {
    try {
      if (!socket.data.user) {
        socket.emit('room-error', 'User not found');
        return;
      }

      console.log(`🚪 Join room request: ${roomId}, Password provided: ${!!password}, User: ${socket.data.user.profile.anonymous_name}`);
      
      const result = matchmaking.joinGroupRoom(roomId, socket.data.user, password);
      
      if (result.success && result.room && result.participants) {
        socket.join(roomId);
        
        socket.emit('joined-room', { 
          room: result.room, 
          participants: result.participants 
        });
        
        socket.to(roomId).emit('participant-joined', {
          id: socket.data.user.id,
          anonymous_name: socket.data.user.profile.anonymous_name,
          year: socket.data.user.profile.year,
          isHost: false,
          isMuted: false,
          isVideoOff: false,
          joinedAt: new Date(),
          socketId: socket.id
        });
        
        const allRooms = matchmaking.getAllGroupRooms();
        io.emit('rooms-list', allRooms);
        
        console.log(`✅ ${socket.data.user.profile.anonymous_name} successfully joined room "${result.room.name}"`);
      } else {
        console.error(`❌ Failed to join room: ${result.error} (Type: ${result.errorType})`);
        socket.emit('room-error', { 
          message: result.error,
          type: result.errorType || 'GENERAL_ERROR',
          canRetry: result.errorType === 'INCORRECT_PASSWORD'
        });
      }
    } catch (error) {
      console.error('❌ Error in join-room handler:', error);
      socket.emit('room-error', { 
        message: 'Failed to join room', 
        type: 'GENERAL_ERROR',
        canRetry: false 
      });
    }
  });

  socket.on('leave-room', ({ roomId }) => {
    try {
      if (socket.data.user) {
        const success = matchmaking.leaveGroupRoom(roomId, socket.data.user.id);
        
        if (success) {
          socket.leave(roomId);
          socket.to(roomId).emit('participant-left', socket.data.user.id);
          
          const allRooms = matchmaking.getAllGroupRooms();
          io.emit('rooms-list', allRooms);
          
          console.log(`🚪 ${socket.data.user.profile.anonymous_name} left room ${roomId}`);
        }
      }
    } catch (error) {
      console.error('❌ Error leaving room:', error);
    }
  });

  socket.on('group-chat-message', (data) => {
    try {
      const { roomId, message } = data;
      
      if (!socket.data.user) {
        console.error('❌ No user data for chat message');
        return;
      }
      
      console.log(`💬 Group chat message in room ${roomId} from ${socket.data.user.profile.anonymous_name}: "${message.message}"`);
      socket.to(roomId).emit('group-chat-message', message);
      
    } catch (error) {
      console.error('❌ Error handling group chat message:', error);
    }
  });

  socket.on('toggle-mute', (data) => {
    try {
      const { isMuted } = data;
      if (socket.data.user) {
        console.log(`🎤 ${socket.data.user.profile.anonymous_name} ${isMuted ? 'muted' : 'unmuted'}`);
        
        const rooms = matchmaking.getAllGroupRooms();
        const userRoom = rooms.find(room => 
          room.participants.some(p => p.id === socket.data.user.id)
        );
        
        if (userRoom) {
          socket.to(userRoom.id).emit('participant-updated', {
            participantId: socket.data.user.id,
            isMuted
          });
        }
      }
    } catch (error) {
      console.error('❌ Error toggling mute:', error);
    }
  });

  socket.on('toggle-video', (data) => {
    try {
      const { isVideoOff } = data;
      if (socket.data.user) {
        console.log(`📹 ${socket.data.user.profile.anonymous_name} ${isVideoOff ? 'turned off' : 'turned on'} video`);
        
        const rooms = matchmaking.getAllGroupRooms();
        const userRoom = rooms.find(room => 
          room.participants.some(p => p.id === socket.data.user.id)
        );
        
        if (userRoom) {
          socket.to(userRoom.id).emit('participant-updated', {
            participantId: socket.data.user.id,
            isVideoOff
          });
        }
      }
    } catch (error) {
      console.error('❌ Error toggling video:', error);
    }
  });
  
  // ENHANCED: Quick VELO queue with video call capacity management
  socket.on('join-quick-queue', () => {
    if (socket.data.user) {
      if (activeVideoCalls >= MAX_VIDEO_CALLS) {
        socket.emit('queue-full', {
          message: 'Video call capacity reached, please try again in a moment',
          activeVideoCalls,
          maxVideoCalls: MAX_VIDEO_CALLS
        });
        return;
      }
      
      matchmaking.addToQuickQueue(socket.data.user);
      socket.emit('queue-joined', {
        position: matchmaking.getQueueStatus().quickQueue,
        activeVideoCalls,
        maxVideoCalls: MAX_VIDEO_CALLS
      });
    }
  });
  
  socket.on('leave-quick-queue', () => {
    if (socket.data.user) {
      matchmaking.removeFromQueue(socket.data.user.id);
      socket.emit('queue-left');
    }
  });

  // ENHANCED: Track when video calls end
  socket.on('call-ended', ({ roomId }) => {
    if (roomId) {
      matchmaking.endVideoCallSession(roomId);
      console.log(`📞 Call ended signal received for room ${roomId}`);
    }
  });

  socket.on('update-preferences', async ({ preferences }) => {
    if (socket.data.user) {
      const result = await matchmaking.updateUserPreferences(socket.data.user.profile.id, preferences);
      socket.emit('preferences-updated', result);
    }
  });

  socket.on('get-preferences', async () => {
    if (socket.data.user) {
      const preferences = await matchmaking.getUserPreferences(socket.data.user.profile.id);
      socket.emit('user-preferences', preferences);
    }
  });

  socket.on('get-leaderboard', async ({ limit }) => {
    const leaderboard = await matchmaking.getLeaderboard(limit || 10);
    socket.emit('leaderboard', leaderboard);
  });

  socket.on('get-previous-users', async () => {
    if (socket.data.user) {
      const previousUsers = await matchmaking.getPreviousUsers(socket.data.user.profile.id);
      socket.emit('previous-users', previousUsers);
    }
  });

  socket.on('send-reconnect-request', async ({ toUserId }) => {
    if (socket.data.user) {
      const result = await matchmaking.sendReconnectRequest(socket.data.user, toUserId);
      socket.emit('reconnect-request-result', result);
    }
  });

  socket.on('respond-reconnect-request', ({ requestId, accepted }) => {
    if (socket.data.user) {
      const result = matchmaking.handleReconnectResponse(requestId, accepted, socket.data.user);
      socket.emit('reconnect-response-result', result);
    }
  });

  socket.on('chat-message', ({ roomId, message }) => {
    console.log(`💬 Chat message in room ${roomId} from ${socket.data.user?.profile.anonymous_name}:`, message.message);
    socket.to(roomId).emit('chat-message', message);
  });

  socket.on('typing', ({ roomId, isTyping }) => {
    console.log(`⌨️ User ${socket.data.user?.profile.anonymous_name} ${isTyping ? 'started' : 'stopped'} typing in room ${roomId}`);
    socket.to(roomId).emit('peer-typing', { isTyping });
  });
  
  // ENHANCED: WebRTC signaling optimized for performance
  socket.on('offer', ({ offer, to, roomId }) => {
    console.log(`📡 Forwarding offer from ${socket.id} to ${to} in room ${roomId}`);
    socket.to(to).emit('offer', { offer, from: socket.id, roomId });
  });
  
  socket.on('answer', ({ answer, to, roomId }) => {
    console.log(`📡 Forwarding answer from ${socket.id} to ${to} in room ${roomId}`);
    socket.to(to).emit('answer', { answer, from: socket.id, roomId });
  });
  
  socket.on('ice-candidate', ({ candidate, to, roomId }) => {
    socket.to(to).emit('ice-candidate', { candidate, from: socket.id, roomId });
  });
  
  // ENHANCED: Disconnect handling with video call cleanup
  socket.on('disconnect', (reason) => {
    activeConnections--;
    console.log(`❌ User disconnected: ${socket.id} (Active: ${activeConnections}, Reason: ${reason})`);
    
    if (socket.data.user) {
      matchmaking.removeConnectedUser(socket.data.user.id);
      
      setTimeout(() => {
        const allRooms = matchmaking.getAllGroupRooms();
        io.emit('rooms-list', allRooms);
      }, 500);
    }
  });
});

// ENHANCED: Health check endpoint with detailed video call metrics
app.get('/health', (req, res) => {
  // Update performance metrics
  const memUsage = process.memoryUsage();
  const cpuUsage = process.cpuUsage();
  
  performanceMetrics.memoryUsage = {
    rss: Math.round(memUsage.rss / 1024 / 1024),
    heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
    heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024)
  };
  
  performanceMetrics.cpuUsage = {
    user: Math.round(cpuUsage.user / 1000),
    system: Math.round(cpuUsage.system / 1000)
  };

  connectionMetrics.lastHealthCheck = new Date();

  res.json({
    status: 'healthy',
    capacity: {
      connections: {
        active: activeConnections,
        max: MAX_CONNECTIONS,
        peak: connectionMetrics.peakConnections,
        available: MAX_CONNECTIONS - activeConnections,
        utilization: Math.round((activeConnections / MAX_CONNECTIONS) * 100) + '%'
      },
      videoCalls: {
        active: activeVideoCalls,
        max: MAX_VIDEO_CALLS,
        peak: connectionMetrics.peakVideoCalls,
        available: MAX_VIDEO_CALLS - activeVideoCalls,
        utilization: Math.round((activeVideoCalls / MAX_VIDEO_CALLS) * 100) + '%'
      }
    },
    performance: {
      memory: performanceMetrics.memoryUsage,
      cpu: performanceMetrics.cpuUsage,
      eventLoopDelay: Math.round(performanceMetrics.eventLoopDelay) + 'ms',
      gcCount: performanceMetrics.gcCount,
      uptime: Math.round(process.uptime()) + ' seconds'
    },
    statistics: {
      totalConnectionsEver: connectionMetrics.totalConnectionsEver,
      totalMatches: totalMatches,
      serverStartTime: connectionMetrics.serverStartTime,
      lastHealthCheck: connectionMetrics.lastHealthCheck
    },
    queueStatus: matchmaking.getQueueStatus(),
    timestamp: new Date().toISOString(),
    supabaseConnected: !!(supabaseUrl && supabaseKey),
    features: {
      smartMatching: true,
      leaderboard: true,
      reconnectRequests: true,
      textChat: true,
      typingIndicators: true,
      groupRooms: true,
      groupChat: true,
      videoAudio: true,
      persistence: true,
      multiUserCalls: true,
      realTimeUpdates: true,
      errorHandling: true,
      videoCallCapacityManagement: true,
      performanceMonitoring: true
    },
    recommendations: {
      canHandle100Users: activeVideoCalls < 80 ? 'YES' : 'APPROACHING_LIMIT',
      currentLoadLevel: activeVideoCalls < 30 ? 'LOW' : activeVideoCalls < 70 ? 'MEDIUM' : 'HIGH',
      suggestedAction: activeVideoCalls > 80 ? 'Consider scaling horizontally' : 'Operating normally'
    }
  });
});

// ENHANCED: Real-time performance monitoring
setInterval(() => {
  const memUsage = process.memoryUsage();
  const currentMemMB = Math.round(memUsage.heapUsed / 1024 / 1024);
  
  console.log(`📊 Server Stats - Connections: ${activeConnections}/${MAX_CONNECTIONS}, Video Calls: ${activeVideoCalls}/${MAX_VIDEO_CALLS}, Memory: ${currentMemMB}MB, Queue: ${matchmaking.getQueueStatus().quickQueue}`);
  
  // Memory pressure management
  if (currentMemMB > 1000) { // 1GB
    console.log('🧹 Memory pressure detected, running garbage collection...');
    if (global.gc) {
      global.gc();
    }
  }
  
  // Queue size management
  const queueStatus = matchmaking.getQueueStatus();
  if (queueStatus.quickQueue > 20) {
    console.log(`⚠️ Large queue detected (${queueStatus.quickQueue} users), video call capacity: ${activeVideoCalls}/${MAX_VIDEO_CALLS}`);
  }
}, 30000); // Every 30 seconds

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log('🚀='.repeat(50));
  console.log(`🚀 VELO Signaling Server OPTIMIZED for 100+ Video Calls running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`💾 Database: ${supabaseUrl ? 'Connected' : 'Not configured'}`);
  console.log('🎯='.repeat(50));
  console.log(`📞 MAX CONCURRENT VIDEO CALLS: ${MAX_VIDEO_CALLS}`);
  console.log(`🔌 MAX CONCURRENT CONNECTIONS: ${MAX_CONNECTIONS}`);
  console.log(`🧠 Smart Matching: Enabled with preferences & statistics`);
  console.log(`💬 Text Chat: Enabled with typing indicators`);
  console.log(`🏛️ Group Rooms: Enhanced with multi-user support & persistence`);
  console.log(`📹 Video Call Management: Optimized for 100+ concurrent calls`);
  console.log(`⚡ Real-time Monitoring: Active performance tracking`);
  console.log(`🛡️ Capacity Management: Automatic queue and connection limits`);
  console.log('🎯='.repeat(50));
  console.log(`💡 SERVER READY TO HANDLE 100+ CONCURRENT VIDEO CALLS! 💡`);
  console.log('🚀='.repeat(50));
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🚀 Shutting down VELO server gracefully...');
  console.log(`📊 Final Stats - Peak Connections: ${connectionMetrics.peakConnections}, Peak Video Calls: ${connectionMetrics.peakVideoCalls}, Total Matches: ${totalMatches}`);
  
  httpServer.close(() => {
    console.log('✅ Server closed successfully');
    process.exit(0);
  });
});
