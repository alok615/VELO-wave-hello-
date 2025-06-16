import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);

// FIXED: Improved CORS configuration
const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"]
  },
  pingTimeout: 60000,
  pingInterval: 25000
});

// FIXED: Enhanced middleware with better CORS
app.use(cors({
  origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// FIXED: Add request logging
app.use((req, res, next) => {
  console.log(`📡 ${req.method} ${req.path} - ${new Date().toISOString()}`);
  next();
});

// Initialize SQLite Database
const dbPath = path.join(__dirname, 'ngl_messages.db');
console.log(`💾 Database path: ${dbPath}`);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Error opening database:', err);
  } else {
    console.log('✅ Connected to SQLite database');
  }
});

// Create tables with better schema
db.serialize(() => {
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      anonymous_name TEXT,
      year INTEGER,
      gender TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('❌ Error creating users table:', err);
    else console.log('✅ Users table ready');
  });

  // PUBLIC MESSAGES table - FIXED: Better schema
  db.run(`
    CREATE TABLE IF NOT EXISTS public_messages (
      id TEXT PRIMARY KEY,
      to_username TEXT NOT NULL,
      message TEXT NOT NULL,
      sender_hints TEXT DEFAULT '{}',
      timestamp TEXT NOT NULL,
      reply TEXT,
      reply_timestamp TEXT,
      reply_by TEXT,
      is_public_reply BOOLEAN DEFAULT 0,
      emoji_reactions TEXT DEFAULT '[]',
      is_favorite BOOLEAN DEFAULT 0,
      favorited_by TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('❌ Error creating public_messages table:', err);
    else console.log('✅ Public messages table ready');
  });

  // User settings table
  db.run(`
    CREATE TABLE IF NOT EXISTS user_settings (
      username TEXT PRIMARY KEY,
      allow_anonymous BOOLEAN DEFAULT 1,
      require_gender_hint BOOLEAN DEFAULT 0,
      require_year_hint BOOLEAN DEFAULT 0,
      gender_filter TEXT DEFAULT 'any',
      year_filter INTEGER,
      friends_only BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('❌ Error creating user_settings table:', err);
    else console.log('✅ User settings table ready');
  });
});

// Connected users (for real-time messaging)
const connectedUsers = new Map();

// FIXED: Enhanced error handling middleware
app.use((err, req, res, next) => {
  console.error('❌ Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    timestamp: new Date().toISOString()
  });
});

// API Routes

// FIXED: Enhanced health check
app.get('/health', (req, res) => {
  try {
    res.status(200).json({ 
      status: 'OK', 
      service: 'VELO Public NGL Backend',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      connected_users: connectedUsers.size,
      database: 'SQLite',
      version: '1.0.0'
    });
  } catch (error) {
    console.error('❌ Health check error:', error);
    res.status(500).json({
      status: 'ERROR',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced user registration
app.post('/api/auth/register', (req, res) => {
  try {
    const { id, username, email, anonymous_name, year, gender } = req.body;
    
    console.log('👤 Registration request:', { id, username, anonymous_name, year, gender });
    
    if (!username || !anonymous_name) {
      return res.status(400).json({ 
        error: 'Username and anonymous name are required',
        timestamp: new Date().toISOString()
      });
    }

    const stmt = db.prepare(`
      INSERT OR REPLACE INTO users (id, username, email, anonymous_name, year, gender)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run([id, username.toLowerCase(), email, anonymous_name, year, gender], function(err) {
      if (err) {
        console.error('❌ Database error during registration:', err);
        return res.status(500).json({ 
          error: 'Failed to register user',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      // Create default settings
      const settingsStmt = db.prepare(`
        INSERT OR IGNORE INTO user_settings (username) VALUES (?)
      `);
      settingsStmt.run([username.toLowerCase()], (settingsErr) => {
        if (settingsErr) {
          console.error('❌ Error creating user settings:', settingsErr);
        }
      });
      settingsStmt.finalize();

      console.log('✅ User registered successfully:', username.toLowerCase());
      res.status(200).json({ 
        success: true, 
        message: 'User registered successfully',
        username: username.toLowerCase(),
        timestamp: new Date().toISOString()
      });
    });

    stmt.finalize();
  } catch (error) {
    console.error('❌ Registration error:', error);
    res.status(500).json({
      error: 'Registration failed',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced message sending
app.post('/api/messages/send', (req, res) => {
  try {
    const { to_username, message, sender_hints } = req.body;
    
    console.log('📤 Message send request:', { to_username, message_length: message?.length });
    
    if (!to_username || !message) {
      return res.status(400).json({ 
        error: 'Username and message are required',
        timestamp: new Date().toISOString()
      });
    }

    if (message.length > 500) {
      return res.status(400).json({
        error: 'Message too long (max 500 characters)',
        timestamp: new Date().toISOString()
      });
    }

    const messageId = uuidv4();
    const cleanUsername = to_username.toLowerCase().trim();
    const currentTimestamp = new Date().toISOString();
    
    const stmt = db.prepare(`
      INSERT INTO public_messages (id, to_username, message, sender_hints, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run([messageId, cleanUsername, message, JSON.stringify(sender_hints || {}), currentTimestamp], function(err) {
      if (err) {
        console.error('❌ Database error during message send:', err);
        return res.status(500).json({ 
          error: 'Failed to send message',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      console.log('✅ Message saved to database:', messageId);

      // Get the full message to broadcast
      db.get(`
        SELECT * FROM public_messages WHERE id = ?
      `, [messageId], (err, row) => {
        if (!err && row) {
          const newMessage = {
            id: row.id,
            to_username: row.to_username,
            message: row.message,
            sender_hints: JSON.parse(row.sender_hints || '{}'),
            timestamp: row.timestamp,
            emoji_reactions: JSON.parse(row.emoji_reactions || '[]'),
            is_favorite: Boolean(row.is_favorite),
            reply: row.reply,
            reply_timestamp: row.reply_timestamp,
            reply_by: row.reply_by,
            is_public_reply: Boolean(row.is_public_reply)
          };

          // Broadcast to ALL connected users
          io.emit('new-public-message', newMessage);
          console.log(`📢 Broadcasting message ${messageId} to ${connectedUsers.size} connected users`);
        }
      });

      res.status(200).json({ 
        success: true, 
        message: 'Public message sent successfully',
        messageId,
        timestamp: new Date().toISOString()
      });
    });

    stmt.finalize();
  } catch (error) {
    console.error('❌ Message send error:', error);
    res.status(500).json({
      error: 'Failed to send message',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced message loading
app.get('/api/messages/public', (req, res) => {
  try {
    console.log('📥 Loading public messages...');
    
    db.all(`
      SELECT * FROM public_messages 
      ORDER BY datetime(timestamp) DESC
      LIMIT 100
    `, [], (err, rows) => {
      if (err) {
        console.error('❌ Database error during message fetch:', err);
        return res.status(500).json({ 
          error: 'Failed to fetch messages',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      const messages = rows.map(row => ({
        id: row.id,
        to_username: row.to_username,
        message: row.message,
        timestamp: row.timestamp,
        reply: row.reply,
        reply_timestamp: row.reply_timestamp,
        reply_by: row.reply_by,
        is_public_reply: Boolean(row.is_public_reply),
        emoji_reactions: JSON.parse(row.emoji_reactions || '[]'),
        sender_hints: JSON.parse(row.sender_hints || '{}'),
        is_favorite: Boolean(row.is_favorite)
      }));

      console.log(`✅ Loaded ${messages.length} public messages`);
      res.status(200).json({ 
        messages,
        count: messages.length,
        timestamp: new Date().toISOString()
      });
    });
  } catch (error) {
    console.error('❌ Message fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch messages',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced reply system - This is the main fix
app.post('/api/messages/:messageId/reply', (req, res) => {
  try {
    const { messageId } = req.params;
    const { reply, is_public_reply, reply_by } = req.body;
    
    console.log('💬 Reply request:', { messageId, reply_length: reply?.length, is_public_reply, reply_by });
    
    // Enhanced validation
    if (!reply || typeof reply !== 'string' || !reply.trim()) {
      return res.status(400).json({ 
        error: 'Reply text is required and must be a non-empty string',
        timestamp: new Date().toISOString()
      });
    }

    if (!reply_by || typeof reply_by !== 'string') {
      return res.status(400).json({ 
        error: 'Reply author (reply_by) is required',
        timestamp: new Date().toISOString()
      });
    }

    if (!messageId) {
      return res.status(400).json({
        error: 'Message ID is required',
        timestamp: new Date().toISOString()
      });
    }

    if (reply.length > 500) {
      return res.status(400).json({
        error: 'Reply too long (max 500 characters)',
        timestamp: new Date().toISOString()
      });
    }

    // Check if message exists first
    db.get(`SELECT id FROM public_messages WHERE id = ?`, [messageId], (err, row) => {
      if (err) {
        console.error('❌ Database error checking message existence:', err);
        return res.status(500).json({ 
          error: 'Database error',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      if (!row) {
        console.error('❌ Message not found:', messageId);
        return res.status(404).json({
          error: 'Message not found',
          messageId,
          timestamp: new Date().toISOString()
        });
      }

      const replyTimestamp = new Date().toISOString();

      // Update the message with reply
      const stmt = db.prepare(`
        UPDATE public_messages 
        SET reply = ?, reply_timestamp = ?, reply_by = ?, is_public_reply = ?
        WHERE id = ?
      `);

      stmt.run([reply.trim(), replyTimestamp, reply_by.trim(), is_public_reply ? 1 : 0, messageId], function(updateErr) {
        if (updateErr) {
          console.error('❌ Database error during reply update:', updateErr);
          return res.status(500).json({ 
            error: 'Failed to save reply',
            details: updateErr.message,
            timestamp: new Date().toISOString()
          });
        }

        if (this.changes === 0) {
          console.error('❌ No rows updated for reply:', messageId);
          return res.status(404).json({
            error: 'Message not found or could not be updated',
            messageId,
            timestamp: new Date().toISOString()
          });
        }

        console.log(`✅ Reply saved successfully for message ${messageId} by ${reply_by}`);

        // Broadcast reply to all users
        const replyData = {
          messageId,
          reply: reply.trim(),
          reply_timestamp: replyTimestamp,
          reply_by: reply_by.trim(),
          is_public_reply: Boolean(is_public_reply)
        };

        io.emit('message-reply-updated', replyData);
        console.log(`📢 Broadcasting reply update to ${connectedUsers.size} connected users`);

        res.status(200).json({ 
          success: true, 
          message: 'Reply sent successfully',
          reply_data: replyData,
          timestamp: new Date().toISOString()
        });
      });

      stmt.finalize();
    });
  } catch (error) {
    console.error('❌ Reply error:', error);
    res.status(500).json({
      error: 'Failed to send reply',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced emoji reactions
app.post('/api/messages/:messageId/react', (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;
    
    console.log('😍 Reaction request:', { messageId, emoji });
    
    if (!emoji || typeof emoji !== 'string') {
      return res.status(400).json({ 
        error: 'Emoji is required and must be a string',
        timestamp: new Date().toISOString()
      });
    }

    db.get(`SELECT emoji_reactions FROM public_messages WHERE id = ?`, [messageId], (err, row) => {
      if (err) {
        console.error('❌ Database error getting reactions:', err);
        return res.status(500).json({ 
          error: 'Failed to get message',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      if (!row) {
        return res.status(404).json({ 
          error: 'Message not found',
          messageId,
          timestamp: new Date().toISOString()
        });
      }

      let reactions = JSON.parse(row.emoji_reactions || '[]');
      
      // Toggle emoji
      if (reactions.includes(emoji)) {
        reactions = reactions.filter(r => r !== emoji);
      } else {
        reactions.push(emoji);
      }

      const stmt = db.prepare(`UPDATE public_messages SET emoji_reactions = ? WHERE id = ?`);
      stmt.run([JSON.stringify(reactions)], function(updateErr) {
        if (updateErr) {
          console.error('❌ Database error updating reactions:', updateErr);
          return res.status(500).json({ 
            error: 'Failed to update reaction',
            details: updateErr.message,
            timestamp: new Date().toISOString()
          });
        }

        // Broadcast reaction update
        io.emit('reaction-updated', {
          messageId,
          reactions
        });

        console.log(`✅ Reaction updated for message ${messageId}`);
        res.status(200).json({ 
          success: true, 
          reactions,
          timestamp: new Date().toISOString()
        });
      });
      stmt.finalize();
    });
  } catch (error) {
    console.error('❌ Reaction error:', error);
    res.status(500).json({
      error: 'Failed to update reaction',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced favorite toggle
app.patch('/api/messages/:messageId/favorite', (req, res) => {
  try {
    const { messageId } = req.params;
    const { is_favorite, username } = req.body;
    
    console.log('⭐ Favorite request:', { messageId, is_favorite, username });
    
    const stmt = db.prepare(`UPDATE public_messages SET is_favorite = ? WHERE id = ?`);
    stmt.run([is_favorite ? 1 : 0, messageId], function(err) {
      if (err) {
        console.error('❌ Database error updating favorite:', err);
        return res.status(500).json({ 
          error: 'Failed to update favorite',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({
          error: 'Message not found',
          messageId,
          timestamp: new Date().toISOString()
        });
      }

      console.log(`✅ Favorite updated for message ${messageId}`);
      res.status(200).json({ 
        success: true,
        timestamp: new Date().toISOString()
      });
    });
    stmt.finalize();
  } catch (error) {
    console.error('❌ Favorite error:', error);
    res.status(500).json({
      error: 'Failed to update favorite',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced message deletion
app.delete('/api/messages/:messageId', (req, res) => {
  try {
    const { messageId } = req.params;
    
    console.log('🗑️ Delete request:', { messageId });
    
    const stmt = db.prepare(`DELETE FROM public_messages WHERE id = ?`);
    stmt.run([messageId], function(err) {
      if (err) {
        console.error('❌ Database error deleting message:', err);
        return res.status(500).json({ 
          error: 'Failed to delete message',
          details: err.message,
          timestamp: new Date().toISOString()
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({
          error: 'Message not found',
          messageId,
          timestamp: new Date().toISOString()
        });
      }

      // Broadcast deletion
      io.emit('message-deleted', { messageId });
      
      console.log(`✅ Message deleted: ${messageId}`);
      res.status(200).json({ 
        success: true,
        timestamp: new Date().toISOString()
      });
    });
    stmt.finalize();
  } catch (error) {
    console.error('❌ Delete error:', error);
    res.status(500).json({
      error: 'Failed to delete message',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// FIXED: Enhanced Socket.IO handling
io.on('connection', (socket) => {
  console.log(`🔌 New connection: ${socket.id}`);

  // Enhanced connection handling
  socket.on('join-ngl', (data) => {
    try {
      const { username } = data;
      if (username && typeof username === 'string') {
        const cleanUsername = username.toLowerCase().trim();
        
        // Remove old connection if exists
        for (const [user, socketId] of connectedUsers.entries()) {
          if (socketId === socket.id) {
            connectedUsers.delete(user);
          }
        }
        
        connectedUsers.set(cleanUsername, socket.id);
        socket.username = cleanUsername;
        console.log(`👤 User ${cleanUsername} joined Public NGL Board (${connectedUsers.size} total users)`);
        
        socket.emit('ngl-connected', { 
          message: 'Connected to Public NGL Board',
          username: cleanUsername,
          connected_users: connectedUsers.size,
          timestamp: new Date().toISOString()
        });
      } else {
        console.error('❌ Invalid username in join-ngl:', data);
        socket.emit('error', { message: 'Invalid username provided' });
      }
    } catch (error) {
      console.error('❌ Error in join-ngl:', error);
      socket.emit('error', { message: 'Failed to join NGL board' });
    }
  });

  // Enhanced message sending via socket
  socket.on('send-public-ngl-message', (data) => {
    try {
      const { to_username, message, sender_hints } = data;
      
      console.log('📤 Socket message send:', { to_username, message_length: message?.length });
      
      if (!to_username || !message) {
        socket.emit('error', { message: 'Username and message are required' });
        return;
      }

      if (message.length > 500) {
        socket.emit('error', { message: 'Message too long (max 500 characters)' });
        return;
      }

      const messageId = uuidv4();
      const cleanUsername = to_username.toLowerCase().trim();
      const currentTimestamp = new Date().toISOString();
      
      const stmt = db.prepare(`
        INSERT INTO public_messages (id, to_username, message, sender_hints, timestamp)
        VALUES (?, ?, ?, ?, ?)
      `);

      stmt.run([messageId, cleanUsername, message, JSON.stringify(sender_hints || {}), currentTimestamp], function(err) {
        if (err) {
          console.error('❌ Database error in socket send:', err);
          socket.emit('error', { message: 'Failed to send message' });
          return;
        }

        // Send confirmation to sender
        socket.emit('message-sent', { 
          success: true, 
          messageId,
          to_username: cleanUsername,
          timestamp: currentTimestamp
        });

        const newMessage = {
          id: messageId,
          to_username: cleanUsername,
          message,
          sender_hints: sender_hints || {},
          timestamp: currentTimestamp,
          emoji_reactions: [],
          is_favorite: false,
          reply: null,
          reply_timestamp: null,
          reply_by: null,
          is_public_reply: false
        };

        // Broadcast to ALL connected users
        io.emit('new-public-message', newMessage);
        console.log(`📢 Socket message broadcast to ${connectedUsers.size} users`);
      });

      stmt.finalize();
    } catch (error) {
      console.error('❌ Error in send-public-ngl-message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Enhanced disconnect handling
  socket.on('disconnect', (reason) => {
    try {
      if (socket.username) {
        connectedUsers.delete(socket.username);
        console.log(`👤 User ${socket.username} disconnected from Public NGL Board (${reason}) - ${connectedUsers.size} users remaining`);
      }
      console.log(`🔌 Connection closed: ${socket.id} (${reason})`);
    } catch (error) {
      console.error('❌ Error in disconnect handler:', error);
    }
  });

  // Enhanced error handling
  socket.on('error', (error) => {
    console.error('❌ Socket error:', error);
  });
});

// FIXED: Enhanced error handling
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Rejection:', err);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('📡 SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    console.log('🔌 HTTP server closed');
    db.close((err) => {
      if (err) {
        console.error('❌ Error closing database:', err);
      } else {
        console.log('💾 Database connection closed');
      }
      process.exit(0);
    });
  });
});

// Start server
const PORT = process.env.PORT || 3002;
httpServer.listen(PORT, () => {
  console.log('🚀='.repeat(50));
  console.log(`🚀 VELO Public NGL Backend Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`💾 Database: SQLite (${dbPath})`);
  console.log(`🔌 Socket.io: Enabled for PUBLIC real-time messaging`);
  console.log(`📝 API Base: http://localhost:${PORT}/api`);
  console.log(`📢 Mode: PUBLIC ANONYMOUS MESSAGE BOARD`);
  console.log(`🕒 Timestamp: Using ISO strings`);
  console.log(`✅ Enhanced error handling enabled`);
  console.log(`🛡️ CORS configured for localhost:3000`);
  console.log('🚀='.repeat(50));
});

export default app;
