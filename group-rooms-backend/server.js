import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);

// Configure CORS for Socket.IO
const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
    methods: ["GET", "POST"],
    credentials: true
  },
  pingTimeout: 60000,
  pingInterval: 25000
});

// Middleware
app.use(cors({
  origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
  credentials: true
}));
app.use(express.json());

// FIXED: Persistent storage using JSON file
const ROOMS_FILE = path.join(__dirname, 'rooms-data.json');
const rooms = new Map();
const participants = new Map(); // socketId -> participant info

// Load rooms from file on startup
const loadRoomsFromFile = () => {
  try {
    if (fs.existsSync(ROOMS_FILE)) {
      const data = fs.readFileSync(ROOMS_FILE, 'utf8');
      const roomsData = JSON.parse(data);
      
      // Convert back to Map and reset participants (they're not persistent)
      Object.entries(roomsData).forEach(([id, room]) => {
        rooms.set(id, {
          ...room,
          participants: [], // Reset participants on server restart
          createdAt: new Date(room.createdAt)
        });
      });
      
      console.log(`✅ Loaded ${rooms.size} persistent rooms from storage`);
    } else {
      console.log('📝 No existing rooms file, starting fresh');
    }
  } catch (error) {
    console.error('❌ Error loading rooms:', error);
  }
};

// Save rooms to file
const saveRoomsToFile = () => {
  try {
    const roomsData = {};
    rooms.forEach((room, id) => {
      roomsData[id] = {
        ...room,
        participants: [] // Don't persist participants
      };
    });
    
    fs.writeFileSync(ROOMS_FILE, JSON.stringify(roomsData, null, 2));
    console.log(`💾 Saved ${rooms.size} rooms to persistent storage`);
  } catch (error) {
    console.error('❌ Error saving rooms:', error);
  }
};

// Room topics (matching your frontend)
const ROOM_TOPICS = [
  { id: 'study', name: 'Study Groups', icon: 'Book', color: 'bg-blue-500' },
  { id: 'clubs', name: 'Clubs & Societies', icon: 'Users', color: 'bg-green-500' },
  { id: 'events', name: 'Campus Events', icon: 'Calendar', color: 'bg-purple-500' },
  { id: 'gaming', name: 'Gaming', icon: 'Gamepad2', color: 'bg-red-500' },
  { id: 'music', name: 'Music & Arts', icon: 'Music', color: 'bg-yellow-500' },
  { id: 'sports', name: 'Sports', icon: 'Trophy', color: 'bg-orange-500' },
  { id: 'cafe', name: 'Virtual Café', icon: 'Coffee', color: 'bg-brown-500' },
  { id: 'support', name: 'Support & Wellness', icon: 'Heart', color: 'bg-pink-500' }
];

// Helper functions
const getRoomsList = () => {
  return Array.from(rooms.values()).map(room => ({
    ...room,
    currentParticipants: room.participants.length
  }));
};

const cleanupParticipant = (socketId) => {
  const participant = participants.get(socketId);
  if (participant) {
    const room = rooms.get(participant.roomId);
    if (room) {
      // Remove participant from room
      room.participants = room.participants.filter(p => p.id !== socketId);
      
      // Update room in memory
      rooms.set(participant.roomId, room);
      
      // Notify others in room
      io.to(participant.roomId).emit('participant-left', socketId);
      
      // DON'T delete empty rooms - keep them persistent
      console.log(`👤 Participant left room ${room.name} (${room.participants.length} remaining)`);
      
      // Broadcast updated room list
      io.emit('rooms-list', getRoomsList());
      
      // Save to persistence
      saveRoomsToFile();
    }
    participants.delete(socketId);
  }
};

// Load existing rooms on startup
loadRoomsFromFile();

// API Routes
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK',
    service: 'VELO Group Rooms Backend',
    rooms: rooms.size,
    participants: participants.size,
    persistent_rooms: Array.from(rooms.values()).length,
    timestamp: new Date().toISOString()
  });
});

// Get all rooms API endpoint
app.get('/api/rooms', (req, res) => {
  res.json({
    success: true,
    rooms: getRoomsList(),
    count: rooms.size
  });
});

// Socket.IO handling
io.on('connection', (socket) => {
  console.log(`🔌 New connection: ${socket.id}`);

  // User joins the group system
  socket.on('join-group-system', (data) => {
    try {
      const { profile } = data;
      console.log(`👤 User ${profile.anonymous_name} joined group system`);
      
      // Send current rooms list
      socket.emit('rooms-list', getRoomsList());
      
    } catch (error) {
      console.error('❌ Error in join-group-system:', error);
      socket.emit('room-error', 'Failed to join group system');
    }
  });

  // Get rooms list
  socket.on('get-rooms', () => {
    console.log(`📋 Sending ${rooms.size} rooms to client`);
    socket.emit('rooms-list', getRoomsList());
  });

  // FIXED: Enhanced room creation with persistence
  socket.on('create-room', (roomData) => {
    try {
      const roomId = uuidv4();
      const room = {
        id: roomId,
        name: roomData.name,
        topic: roomData.topic,
        description: roomData.description,
        isPrivate: roomData.isPrivate || false,
        password: roomData.password || '',
        maxParticipants: roomData.maxParticipants || 8,
        participants: [],
        createdBy: roomData.createdBy,
        createdAt: new Date(),
        tags: roomData.tags || []
      };

      // Add room to memory
      rooms.set(roomId, room);
      
      // Save to persistent storage
      saveRoomsToFile();
      
      console.log(`✅ Room created: ${room.name} (${roomId}) - Private: ${room.isPrivate}`);
      
      // Notify room creator
      socket.emit('room-created', room);
      
      // Broadcast updated room list to all clients
      io.emit('rooms-list', getRoomsList());
      
    } catch (error) {
      console.error('❌ Error creating room:', error);
      socket.emit('room-error', 'Failed to create room');
    }
  });

  // FIXED: Enhanced room joining with better password validation
  socket.on('join-room', (data) => {
    try {
      const { roomId, password, profile } = data;
      const room = rooms.get(roomId);

      console.log(`🚪 Join attempt: Room ${roomId}, Private: ${room?.isPrivate}, Password provided: ${!!password}`);

      if (!room) {
        console.error(`❌ Room ${roomId} not found`);
        socket.emit('room-error', 'Room not found');
        return;
      }

      // Check room capacity
      if (room.participants.length >= room.maxParticipants) {
        console.error(`❌ Room ${room.name} is full (${room.participants.length}/${room.maxParticipants})`);
        socket.emit('room-error', 'Room is full');
        return;
      }

      // FIXED: Better password validation for private rooms
      if (room.isPrivate) {
        if (!password) {
          console.error(`❌ No password provided for private room ${room.name}`);
          socket.emit('room-error', 'Password required for private room');
          return;
        }
        
        if (room.password !== password.trim()) {
          console.error(`❌ Incorrect password for room ${room.name}. Expected: "${room.password}", Got: "${password}"`);
          socket.emit('room-error', 'Incorrect password');
          return;
        }
        
        console.log(`✅ Password correct for private room ${room.name}`);
      }

      // Create participant
      const participant = {
        id: socket.id,
        anonymous_name: profile.anonymous_name,
        year: profile.year,
        isHost: room.participants.length === 0, // First person is host
        isMuted: false,
        isVideoOff: false,
        joinedAt: new Date()
      };

      // Add participant to room
      room.participants.push(participant);
      rooms.set(roomId, room);

      // Store participant info
      participants.set(socket.id, { ...participant, roomId });

      // Join socket room
      socket.join(roomId);

      console.log(`👤 ${profile.anonymous_name} joined room ${room.name} (${room.participants.length}/${room.maxParticipants})`);

      // Notify user they joined successfully
      socket.emit('joined-room', {
        room: {
          ...room,
          currentParticipants: room.participants.length
        },
        participants: room.participants
      });

      // Notify others in room
      socket.to(roomId).emit('participant-joined', participant);

      // Broadcast updated room list
      io.emit('rooms-list', getRoomsList());

      // Save to persistence
      saveRoomsToFile();

    } catch (error) {
      console.error('❌ Error joining room:', error);
      socket.emit('room-error', 'Failed to join room');
    }
  });

  // Leave room
  socket.on('leave-room', (data) => {
    try {
      const { roomId } = data;
      cleanupParticipant(socket.id);
      socket.leave(roomId);
      
      console.log(`👤 User left room ${roomId}`);
      
    } catch (error) {
      console.error('❌ Error leaving room:', error);
    }
  });

  // WebRTC signaling
  socket.on('offer', (data) => {
    socket.to(data.target).emit('offer', {
      offer: data.offer,
      sender: socket.id
    });
  });

  socket.on('answer', (data) => {
    socket.to(data.target).emit('answer', {
      answer: data.answer,
      sender: socket.id
    });
  });

  socket.on('ice-candidate', (data) => {
    socket.to(data.target).emit('ice-candidate', {
      candidate: data.candidate,
      sender: socket.id
    });
  });

  // Group chat message
  socket.on('group-chat-message', (data) => {
    try {
      const { roomId, message } = data;
      
      // Broadcast message to all participants in the room
      socket.to(roomId).emit('group-chat-message', message);
      
      console.log(`💬 Group chat message in room ${roomId}: ${message.message.substring(0, 50)}...`);
    } catch (error) {
      console.error('❌ Error handling group chat message:', error);
    }
  });

  // Participant state updates
  socket.on('toggle-mute', (data) => {
    const participant = participants.get(socket.id);
    if (participant) {
      const room = rooms.get(participant.roomId);
      if (room) {
        // Update participant in room
        const participantIndex = room.participants.findIndex(p => p.id === socket.id);
        if (participantIndex !== -1) {
          room.participants[participantIndex].isMuted = data.isMuted;
          rooms.set(participant.roomId, room);
          
          // Notify others
          socket.to(participant.roomId).emit('participant-updated', {
            participantId: socket.id,
            isMuted: data.isMuted
          });
          
          console.log(`🎤 ${participant.anonymous_name} ${data.isMuted ? 'muted' : 'unmuted'}`);
        }
      }
    }
  });

  socket.on('toggle-video', (data) => {
    const participant = participants.get(socket.id);
    if (participant) {
      const room = rooms.get(participant.roomId);
      if (room) {
        // Update participant in room
        const participantIndex = room.participants.findIndex(p => p.id === socket.id);
        if (participantIndex !== -1) {
          room.participants[participantIndex].isVideoOff = data.isVideoOff;
          rooms.set(participant.roomId, room);
          
          // Notify others
          socket.to(participant.roomId).emit('participant-updated', {
            participantId: socket.id,
            isVideoOff: data.isVideoOff
          });
          
          console.log(`📹 ${participant.anonymous_name} ${data.isVideoOff ? 'turned off' : 'turned on'} video`);
        }
      }
    }
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log(`🔌 Connection closed: ${socket.id}`);
    cleanupParticipant(socket.id);
  });
});

// Error handling
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Rejection:', err);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('📡 SIGTERM received, saving rooms and shutting down gracefully');
  saveRoomsToFile();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('📡 SIGINT received, saving rooms and shutting down gracefully');
  saveRoomsToFile();
  process.exit(0);
});

// Start server
const PORT = process.env.PORT || 3004;
httpServer.listen(PORT, () => {
  console.log('🚀='.repeat(50));
  console.log(`🚀 VELO Group Rooms Backend Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔌 Socket.io: Enabled for group video chat`);
  console.log(`📹 WebRTC: Signaling server active`);
  console.log(`🏠 Rooms: Persistent storage enabled`);
  console.log(`💾 Data file: ${ROOMS_FILE}`);
  console.log(`📋 Loaded rooms: ${rooms.size}`);
  console.log('🚀='.repeat(50));
});

export default app;
