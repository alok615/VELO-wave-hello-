import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3005;

// Middleware
app.use(cors({
  origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
  credentials: true
}));
app.use(express.json());

// Database setup
const dbPath = path.join(__dirname, 'wave_coins.db');
console.log(`💾 Database path: ${dbPath}`);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Error opening database:', err);
  } else {
    console.log('✅ Connected to Wave Coins SQLite database');
    initializeTables();
  }
});

// Initialize database tables
function initializeTables() {
  // User balances table
  db.run(`
    CREATE TABLE IF NOT EXISTS user_balances (
      user_id TEXT PRIMARY KEY,
      anonymous_name TEXT NOT NULL,
      balance INTEGER DEFAULT 100,
      total_earned INTEGER DEFAULT 100,
      total_spent INTEGER DEFAULT 0,
      daily_streak INTEGER DEFAULT 0,
      last_daily_claim DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('❌ Error creating user_balances table:', err);
    else console.log('✅ User balances table ready');
  });

  // Transactions table
  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL, -- 'earn' or 'spend'
      amount INTEGER NOT NULL,
      source TEXT NOT NULL, -- 'daily_reward', 'group_room_create', 'ngl_message', 'premium_theme', etc.
      description TEXT NOT NULL,
      metadata TEXT, -- JSON string for additional data
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES user_balances (user_id)
    )
  `, (err) => {
    if (err) console.error('❌ Error creating transactions table:', err);
    else console.log('✅ Transactions table ready');
  });

  // Premium purchases table
  db.run(`
    CREATE TABLE IF NOT EXISTS premium_purchases (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      item_type TEXT NOT NULL, -- 'theme', 'room_boost', 'ngl_highlight', etc.
      item_id TEXT NOT NULL,
      cost INTEGER NOT NULL,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES user_balances (user_id)
    )
  `, (err) => {
    if (err) console.error('❌ Error creating premium_purchases table:', err);
    else console.log('✅ Premium purchases table ready');
  });
}

// Helper function to get or create user balance
async function getOrCreateUserBalance(userId, anonymousName) {
  return new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM user_balances WHERE user_id = ?',
      [userId],
      (err, row) => {
        if (err) {
          reject(err);
          return;
        }

        if (row) {
          resolve(row);
        } else {
          // Create new user with starting balance
          const startingBalance = 100;
          db.run(
            `INSERT INTO user_balances (user_id, anonymous_name, balance, total_earned) 
             VALUES (?, ?, ?, ?)`,
            [userId, anonymousName, startingBalance, startingBalance],
            function(err) {
              if (err) {
                reject(err);
                return;
              }

              // Add welcome transaction
              const transactionId = uuidv4();
              db.run(
                `INSERT INTO transactions (id, user_id, type, amount, source, description) 
                 VALUES (?, ?, 'earn', ?, 'welcome_bonus', 'Welcome to VELO! Starting coins')`,
                [transactionId, userId, startingBalance],
                (err) => {
                  if (err) console.error('❌ Error creating welcome transaction:', err);
                }
              );

              resolve({
                user_id: userId,
                anonymous_name: anonymousName,
                balance: startingBalance,
                total_earned: startingBalance,
                total_spent: 0,
                daily_streak: 0,
                last_daily_claim: null
              });
            }
          );
        }
      }
    );
  });
}

// API Routes

// Get user balance and stats
app.get('/api/balance/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { anonymousName } = req.query;

    const userBalance = await getOrCreateUserBalance(userId, anonymousName);
    
    res.json({
      success: true,
      balance: userBalance.balance,
      totalEarned: userBalance.total_earned,
      totalSpent: userBalance.total_spent,
      dailyStreak: userBalance.daily_streak,
      lastDailyClaim: userBalance.last_daily_claim
    });
  } catch (error) {
    console.error('❌ Error getting balance:', error);
    res.status(500).json({ success: false, error: 'Failed to get balance' });
  }
});

// Add coins (earn)
app.post('/api/earn', async (req, res) => {
  try {
    const { userId, anonymousName, amount, source, description, metadata } = req.body;

    if (!userId || !amount || !source || !description) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: userId, amount, source, description' 
      });
    }

    const userBalance = await getOrCreateUserBalance(userId, anonymousName);
    const newBalance = userBalance.balance + amount;

    // Update user balance
    db.run(
      `UPDATE user_balances 
       SET balance = ?, total_earned = total_earned + ?, updated_at = CURRENT_TIMESTAMP 
       WHERE user_id = ?`,
      [newBalance, amount, userId],
      function(err) {
        if (err) {
          console.error('❌ Error updating balance:', err);
          return res.status(500).json({ success: false, error: 'Failed to update balance' });
        }

        // Add transaction record
        const transactionId = uuidv4();
        db.run(
          `INSERT INTO transactions (id, user_id, type, amount, source, description, metadata) 
           VALUES (?, ?, 'earn', ?, ?, ?, ?)`,
          [transactionId, userId, amount, source, description, metadata ? JSON.stringify(metadata) : null],
          function(err) {
            if (err) {
              console.error('❌ Error creating transaction:', err);
              return res.status(500).json({ success: false, error: 'Failed to create transaction' });
            }

            console.log(`💰 ${anonymousName} earned ${amount} coins: ${description}`);
            res.json({
              success: true,
              newBalance: newBalance,
              amountEarned: amount,
              transactionId: transactionId
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('❌ Error earning coins:', error);
    res.status(500).json({ success: false, error: 'Failed to earn coins' });
  }
});

// Spend coins
app.post('/api/spend', async (req, res) => {
  try {
    const { userId, anonymousName, amount, source, description, metadata } = req.body;

    if (!userId || !amount || !source || !description) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: userId, amount, source, description' 
      });
    }

    const userBalance = await getOrCreateUserBalance(userId, anonymousName);

    if (userBalance.balance < amount) {
      return res.status(400).json({ 
        success: false, 
        error: 'Insufficient balance',
        currentBalance: userBalance.balance,
        required: amount
      });
    }

    const newBalance = userBalance.balance - amount;

    // Update user balance
    db.run(
      `UPDATE user_balances 
       SET balance = ?, total_spent = total_spent + ?, updated_at = CURRENT_TIMESTAMP 
       WHERE user_id = ?`,
      [newBalance, amount, userId],
      function(err) {
        if (err) {
          console.error('❌ Error updating balance:', err);
          return res.status(500).json({ success: false, error: 'Failed to update balance' });
        }

        // Add transaction record
        const transactionId = uuidv4();
        db.run(
          `INSERT INTO transactions (id, user_id, type, amount, source, description, metadata) 
           VALUES (?, ?, 'spend', ?, ?, ?, ?)`,
          [transactionId, userId, amount, source, description, metadata ? JSON.stringify(metadata) : null],
          function(err) {
            if (err) {
              console.error('❌ Error creating transaction:', err);
              return res.status(500).json({ success: false, error: 'Failed to create transaction' });
            }

            console.log(`💸 ${anonymousName} spent ${amount} coins: ${description}`);
            res.json({
              success: true,
              newBalance: newBalance,
              amountSpent: amount,
              transactionId: transactionId
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('❌ Error spending coins:', error);
    res.status(500).json({ success: false, error: 'Failed to spend coins' });
  }
});

// Get transaction history
app.get('/api/transactions/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    db.all(
      `SELECT * FROM transactions 
       WHERE user_id = ? 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), parseInt(offset)],
      (err, rows) => {
        if (err) {
          console.error('❌ Error getting transactions:', err);
          return res.status(500).json({ success: false, error: 'Failed to get transactions' });
        }

        const transactions = rows.map(row => ({
          id: row.id,
          type: row.type,
          amount: row.amount,
          source: row.source,
          description: row.description,
          metadata: row.metadata ? JSON.parse(row.metadata) : null,
          createdAt: row.created_at
        }));

        res.json({
          success: true,
          transactions: transactions,
          total: transactions.length
        });
      }
    );
  } catch (error) {
    console.error('❌ Error getting transactions:', error);
    res.status(500).json({ success: false, error: 'Failed to get transactions' });
  }
});

// Daily reward claim
app.post('/api/daily-reward', async (req, res) => {
  try {
    const { userId, anonymousName } = req.body;

    const userBalance = await getOrCreateUserBalance(userId, anonymousName);
    const today = new Date().toISOString().split('T')[0];
    const lastClaim = userBalance.last_daily_claim;

    if (lastClaim === today) {
      return res.status(400).json({ 
        success: false, 
        error: 'Daily reward already claimed today',
        nextClaimTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      });
    }

    // Calculate reward based on streak
    const isConsecutive = lastClaim === new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const newStreak = isConsecutive ? userBalance.daily_streak + 1 : 1;
    const baseReward = 50;
    const streakBonus = Math.min(newStreak * 5, 100); // Max 100 bonus
    const totalReward = baseReward + streakBonus;

    // Update user balance and streak
    db.run(
      `UPDATE user_balances 
       SET balance = balance + ?, total_earned = total_earned + ?, 
           daily_streak = ?, last_daily_claim = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE user_id = ?`,
      [totalReward, totalReward, newStreak, today, userId],
      function(err) {
        if (err) {
          console.error('❌ Error updating daily reward:', err);
          return res.status(500).json({ success: false, error: 'Failed to claim daily reward' });
        }

        // Add transaction record
        const transactionId = uuidv4();
        db.run(
          `INSERT INTO transactions (id, user_id, type, amount, source, description, metadata) 
           VALUES (?, ?, 'earn', ?, 'daily_reward', ?, ?)`,
          [
            transactionId, 
            userId, 
            totalReward, 
            `Daily reward (Day ${newStreak})`,
            JSON.stringify({ streak: newStreak, baseReward, streakBonus })
          ],
          function(err) {
            if (err) {
              console.error('❌ Error creating daily reward transaction:', err);
            }

            console.log(`🎁 ${anonymousName} claimed daily reward: ${totalReward} coins (Day ${newStreak})`);
            res.json({
              success: true,
              reward: totalReward,
              streak: newStreak,
              baseReward: baseReward,
              streakBonus: streakBonus,
              newBalance: userBalance.balance + totalReward
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('❌ Error claiming daily reward:', error);
    res.status(500).json({ success: false, error: 'Failed to claim daily reward' });
  }
});

// Premium store items
app.get('/api/store', (req, res) => {
  const storeItems = [
    {
      id: 'premium_theme_dark',
      name: 'Premium Dark Theme',
      description: 'Exclusive dark theme with gradients',
      cost: 200,
      type: 'theme',
      duration: '30 days',
      icon: '🌙'
    },
    {
      id: 'premium_theme_neon',
      name: 'Neon Theme',
      description: 'Vibrant neon colors theme',
      cost: 250,
      type: 'theme',
      duration: '30 days',
      icon: '⚡'
    },
    {
      id: 'room_boost',
      name: 'Room Visibility Boost',
      description: 'Pin your room to the top for 24 hours',
      cost: 100,
      type: 'room_boost',
      duration: '24 hours',
      icon: '📌'
    },
    {
      id: 'ngl_highlight',
      name: 'NGL Message Highlight',
      description: 'Highlight your anonymous messages',
      cost: 50,
      type: 'ngl_feature',
      duration: '7 days',
      icon: '✨'
    },
    {
      id: 'extra_reactions',
      name: 'Extra Emoji Reactions',
      description: 'Unlock premium emoji reactions',
      cost: 75,
      type: 'emoji_pack',
      duration: 'permanent',
      icon: '😎'
    }
  ];

  res.json({
    success: true,
    items: storeItems
  });
});

// Purchase premium item
app.post('/api/purchase', async (req, res) => {
  try {
    const { userId, anonymousName, itemId, cost } = req.body;

    const userBalance = await getOrCreateUserBalance(userId, anonymousName);

    if (userBalance.balance < cost) {
      return res.status(400).json({ 
        success: false, 
        error: 'Insufficient balance',
        currentBalance: userBalance.balance,
        required: cost
      });
    }

    // Process purchase (spend coins)
    const spendResult = await new Promise((resolve, reject) => {
      const newBalance = userBalance.balance - cost;
      
      db.run(
        `UPDATE user_balances 
         SET balance = ?, total_spent = total_spent + ?, updated_at = CURRENT_TIMESTAMP 
         WHERE user_id = ?`,
        [newBalance, cost, userId],
        function(err) {
          if (err) reject(err);
          else resolve(newBalance);
        }
      );
    });

    // Add purchase record
    const purchaseId = uuidv4();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now

    db.run(
      `INSERT INTO premium_purchases (id, user_id, item_type, item_id, cost, expires_at) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [purchaseId, userId, 'premium', itemId, cost, expiresAt.toISOString()],
      function(err) {
        if (err) {
          console.error('❌ Error creating purchase record:', err);
          return res.status(500).json({ success: false, error: 'Failed to create purchase record' });
        }

        // Add transaction record
        const transactionId = uuidv4();
        db.run(
          `INSERT INTO transactions (id, user_id, type, amount, source, description, metadata) 
           VALUES (?, ?, 'spend', ?, 'premium_purchase', ?, ?)`,
          [
            transactionId, 
            userId, 
            cost, 
            `Purchased premium item: ${itemId}`,
            JSON.stringify({ itemId, purchaseId, expiresAt })
          ],
          function(err) {
            if (err) {
              console.error('❌ Error creating purchase transaction:', err);
            }

            console.log(`🛒 ${anonymousName} purchased ${itemId} for ${cost} coins`);
            res.json({
              success: true,
              purchaseId: purchaseId,
              newBalance: spendResult,
              expiresAt: expiresAt.toISOString()
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('❌ Error processing purchase:', error);
    res.status(500).json({ success: false, error: 'Failed to process purchase' });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'VELO Wave Coins Backend',
    timestamp: new Date().toISOString(),
    features: {
      coinSystem: true,
      transactions: true,
      dailyRewards: true,
      premiumStore: true
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log('🪙='.repeat(50));
  console.log(`🪙 VELO Wave Coins Backend running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`💰 Coin System: Enabled with earning & spending`);
  console.log(`🎁 Daily Rewards: Enabled with streak bonuses`);
  console.log(`🛒 Premium Store: Enabled with 5 items`);
  console.log(`📝 Transactions: Full history tracking`);
  console.log('🪙='.repeat(50));
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🪙 Shutting down Wave Coins server...');
  db.close((err) => {
    if (err) {
      console.error('❌ Error closing database:', err);
    } else {
      console.log('✅ Database connection closed');
    }
    process.exit(0);
  });
});
