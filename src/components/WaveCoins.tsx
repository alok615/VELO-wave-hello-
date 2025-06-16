'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Coins, TrendingUp, TrendingDown, Gift, ShoppingBag, History, Star,
  ArrowLeft, Calendar, Trophy, Zap, Moon, Pin, Sparkles, Heart,
  Crown, Clock, Check, X, RefreshCw, AlertCircle
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import Badge from '@/components/ui/Badge';

interface WaveCoinsProps {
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

interface Transaction {
  id: string;
  type: 'earn' | 'spend';
  amount: number;
  source: string;
  description: string;
  metadata?: any;
  createdAt: string;
}

interface StoreItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  type: string;
  duration: string;
  icon: string;
}

const API_BASE = 'https://velo-signaling-server.onrender.com/api';

const EARNING_ACTIVITIES = [
  { id: 'create_room', name: 'Create Group Room', reward: 25, icon: '🏠' },
  { id: 'join_room', name: 'Join Group Room', reward: 10, icon: '🚪' },
  { id: 'send_ngl', name: 'Send NGL Message', reward: 15, icon: '💬' },
  { id: 'receive_ngl', name: 'Receive NGL Message', reward: 5, icon: '📨' },
  { id: 'complete_profile', name: 'Complete Profile', reward: 50, icon: '👤' },
  { id: 'first_match', name: 'First VELO Match', reward: 100, icon: '💫' }
];

const WaveCoins: React.FC<WaveCoinsProps> = ({ userProfile, onBack, darkMode = false }) => {
  const [currentView, setCurrentView] = useState<'dashboard' | 'earn' | 'store' | 'history'>('dashboard');
  const [balance, setBalance] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [dailyStreak, setDailyStreak] = useState(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [purchasing, setPurchasing] = useState<string | null>(null);

  const { success, error: showError, info } = useToast();

  useEffect(() => {
    loadUserData();
    loadStoreItems();
  }, []);

  const loadUserData = async () => {
    try {
      setLoading(true);
      
      const balanceResponse = await fetch(
        `${API_BASE}/balance/${userProfile.id}?anonymousName=${encodeURIComponent(userProfile.anonymous_name)}`
      );
      const balanceData = await balanceResponse.json();
      
      if (balanceData.success) {
        setBalance(balanceData.balance);
        setTotalEarned(balanceData.totalEarned);
        setTotalSpent(balanceData.totalSpent);
        setDailyStreak(balanceData.dailyStreak);
      }

      const transactionsResponse = await fetch(`${API_BASE}/transactions/${userProfile.id}?limit=20`);
      const transactionsData = await transactionsResponse.json();
      
      if (transactionsData.success) {
        setTransactions(transactionsData.transactions);
      }

    } catch (error) {
      console.error('❌ Error loading user data:', error);
      showError('Load Error', 'Failed to load coin data');
    } finally {
      setLoading(false);
    }
  };

  const loadStoreItems = async () => {
    try {
      const response = await fetch(`${API_BASE}/store`);
      const data = await response.json();
      
      if (data.success) {
        setStoreItems(data.items);
      }
    } catch (error) {
      console.error('❌ Error loading store items:', error);
    }
  };

  const claimDailyReward = async () => {
    try {
      setClaimingDaily(true);
      
      const response = await fetch(`${API_BASE}/daily-reward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userProfile.id,
          anonymousName: userProfile.anonymous_name
        })
      });

      const data = await response.json();

      if (data.success) {
        setBalance(data.newBalance);
        setDailyStreak(data.streak);
        setTotalEarned(prev => prev + data.reward);
        
        success(
          'Daily Reward Claimed!', 
          `You earned ${data.reward} coins! (Day ${data.streak} streak) 🎁`
        );
        
        loadUserData();
      } else {
        showError('Claim Failed', data.error);
      }
    } catch (error) {
      console.error('❌ Error claiming daily reward:', error);
      showError('Claim Error', 'Failed to claim daily reward');
    } finally {
      setClaimingDaily(false);
    }
  };

  const earnCoins = async (activity: string, amount: number, description: string) => {
    try {
      const response = await fetch(`${API_BASE}/earn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userProfile.id,
          anonymousName: userProfile.anonymous_name,
          amount,
          source: activity,
          description
        })
      });

      const data = await response.json();

      if (data.success) {
        setBalance(data.newBalance);
        setTotalEarned(prev => prev + amount);
        success('Coins Earned!', `+${amount} Wave Coins: ${description} 💰`);
        loadUserData();
      } else {
        showError('Earn Failed', data.error);
      }
    } catch (error) {
      console.error('❌ Error earning coins:', error);
      showError('Earn Error', 'Failed to earn coins');
    }
  };

  const purchaseItem = async (item: StoreItem) => {
    try {
      setPurchasing(item.id);
      
      const response = await fetch(`${API_BASE}/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userProfile.id,
          anonymousName: userProfile.anonymous_name,
          itemId: item.id,
          cost: item.cost
        })
      });

      const data = await response.json();

      if (data.success) {
        setBalance(data.newBalance);
        setTotalSpent(prev => prev + item.cost);
        success(
          'Purchase Successful!', 
          `${item.name} purchased for ${item.cost} coins! 🛒`
        );
        loadUserData();
      } else {
        showError('Purchase Failed', data.error);
      }
    } catch (error) {
      console.error('❌ Error purchasing item:', error);
      showError('Purchase Error', 'Failed to purchase item');
    } finally {
      setPurchasing(null);
    }
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const canClaimDaily = () => {
    return true; // For demo purposes
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${
        darkMode 
          ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
          : 'bg-gradient-to-br from-amber-900 via-yellow-900 to-orange-900'
      }`}>
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-yellow-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-white">Loading Wave Coins...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-300 p-6 ${
      darkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-black' 
        : 'bg-gradient-to-br from-amber-900 via-yellow-900 to-orange-900'
    }`}>
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-center justify-between">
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
              title="Back to Dashboard"
            >
              <ArrowLeft className="h-6 w-6" />
            </motion.button>
            
            <div>
              <h1 className="text-4xl font-bold text-white mb-2 flex items-center space-x-3">
                <Coins className="h-10 w-10 text-yellow-400" />
                <span>Wave Coins</span>
              </h1>
              <p className={`${
                darkMode ? 'text-gray-300' : 'text-amber-200'
              }`}>
                Earn, spend, and manage your VELO currency
              </p>
            </div>
          </div>

          {/* Balance Display */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`backdrop-blur-sm rounded-xl p-6 border ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30' 
                : 'bg-white/10 border-white/20'
            }`}
          >
            <div className="text-center">
              <div className="flex items-center justify-center space-x-2 mb-2">
                <Coins className="h-8 w-8 text-yellow-400" />
                <span className="text-3xl font-bold text-white">{balance.toLocaleString()}</span>
              </div>
              <p className="text-sm text-yellow-300">Wave Coins</p>
              <div className="flex items-center justify-center space-x-4 mt-3 text-xs">
                <div className="flex items-center space-x-1">
                  <TrendingUp className="h-3 w-3 text-green-400" />
                  <span className="text-green-300">{totalEarned.toLocaleString()}</span>
                </div>
                <div className="flex items-center space-x-1">
                  <TrendingDown className="h-3 w-3 text-red-400" />
                  <span className="text-red-300">{totalSpent.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Navigation */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex space-x-4">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: Trophy },
            { id: 'earn', label: 'Earn Coins', icon: TrendingUp },
            { id: 'store', label: 'Premium Store', icon: ShoppingBag },
            { id: 'history', label: 'History', icon: History }
          ].map(tab => (
            <motion.button
              key={tab.id}
              onClick={() => setCurrentView(tab.id as any)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`px-6 py-3 rounded-lg font-medium transition-colors flex items-center space-x-2 ${
                currentView === tab.id
                  ? 'bg-white text-amber-900'
                  : darkMode
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <tab.icon className="h-5 w-5" />
              <span>{tab.label}</span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto">
        {currentView === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Reward */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`backdrop-blur-sm rounded-xl p-6 border ${
                darkMode 
                  ? 'bg-gray-800/30 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <div className="text-center">
                <Gift className="h-12 w-12 text-yellow-400 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-white mb-2">Daily Reward</h3>
                <p className="text-sm text-gray-300 mb-4">
                  Day {dailyStreak + 1} • Streak: {dailyStreak} days
                </p>
                
                <motion.button
                  onClick={claimDailyReward}
                  disabled={!canClaimDaily() || claimingDaily}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="w-full py-3 bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700 disabled:bg-gray-500 text-white rounded-lg font-medium transition-colors flex items-center justify-center space-x-2"
                >
                  {claimingDaily ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Claiming...</span>
                    </>
                  ) : canClaimDaily() ? (
                    <>
                      <Gift className="h-4 w-4" />
                      <span>Claim 50+ Coins</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4" />
                      <span>Come Back Tomorrow</span>
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>

            {/* Quick Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className={`backdrop-blur-sm rounded-xl p-6 border ${
                darkMode 
                  ? 'bg-gray-800/30 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <h3 className="text-xl font-bold text-white mb-4">Statistics</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-300">Total Earned</span>
                  <div className="flex items-center space-x-1">
                    <TrendingUp className="h-4 w-4 text-green-400" />
                    <span className="text-green-300 font-medium">{totalEarned.toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-300">Total Spent</span>
                  <div className="flex items-center space-x-1">
                    <TrendingDown className="h-4 w-4 text-red-400" />
                    <span className="text-red-300 font-medium">{totalSpent.toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-300">Daily Streak</span>
                  <div className="flex items-center space-x-1">
                    <Calendar className="h-4 w-4 text-orange-400" />
                    <span className="text-orange-300 font-medium">{dailyStreak} days</span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-600">
                  <span className="text-gray-300">Net Worth</span>
                  <div className="flex items-center space-x-1">
                    <Coins className="h-4 w-4 text-yellow-400" />
                    <span className="text-yellow-300 font-bold">{(totalEarned - totalSpent).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Recent Activity */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className={`backdrop-blur-sm rounded-xl p-6 border ${
                darkMode 
                  ? 'bg-gray-800/30 border-gray-600/30' 
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <h3 className="text-xl font-bold text-white mb-4">Recent Activity</h3>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {transactions.slice(0, 5).map(transaction => (
                  <div key={transaction.id} className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-full ${
                        transaction.type === 'earn' ? 'bg-green-500/20' : 'bg-red-500/20'
                      }`}>
                        {transaction.type === 'earn' ? (
                          <TrendingUp className="h-4 w-4 text-green-400" />
                        ) : (
                          <TrendingDown className="h-4 w-4 text-red-400" />
                        )}
                      </div>
                      <div>
                        <p className="text-white text-sm font-medium">
                          {transaction.description}
                        </p>
                        <p className="text-gray-400 text-xs">
                          {formatTimeAgo(transaction.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className={`font-bold ${
                      transaction.type === 'earn' ? 'text-green-400' : 'text-red-400'
                    }`}>
                      {transaction.type === 'earn' ? '+' : '-'}{transaction.amount}
                    </div>
                  </div>
                ))}
                
                {transactions.length === 0 && (
                  <div className="text-center py-4">
                    <AlertCircle className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-gray-400 text-sm">No transactions yet</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {currentView === 'earn' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {EARNING_ACTIVITIES.map((activity, index) => (
              <motion.div
                key={activity.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`backdrop-blur-sm rounded-xl p-6 border ${
                  darkMode 
                    ? 'bg-gray-800/30 border-gray-600/30' 
                    : 'bg-white/10 border-white/20'
                }`}
              >
                <div className="text-center">
                  <div className="text-4xl mb-4">{activity.icon}</div>
                  <h3 className="text-lg font-bold text-white mb-2">{activity.name}</h3>
                  <div className="flex items-center justify-center space-x-2 mb-4">
                    <Coins className="h-5 w-5 text-yellow-400" />
                    <span className="text-yellow-300 font-bold">+{activity.reward}</span>
                  </div>
                  
                  <motion.button
                    onClick={() => earnCoins(activity.id, activity.reward, activity.name)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-medium transition-colors"
                  >
                    Earn Coins
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {currentView === 'store' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {storeItems.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`backdrop-blur-sm rounded-xl p-6 border ${
                  darkMode 
                    ? 'bg-gray-800/30 border-gray-600/30' 
                    : 'bg-white/10 border-white/20'
                }`}
              >
                <div className="text-center">
                  <div className="text-4xl mb-4">{item.icon}</div>
                  <h3 className="text-lg font-bold text-white mb-2">{item.name}</h3>
                  <p className="text-sm text-gray-300 mb-4">{item.description}</p>
                  
                  <div className="flex items-center justify-center space-x-2 mb-4">
                    <Coins className="h-5 w-5 text-yellow-400" />
                    <span className="text-yellow-300 font-bold">{item.cost}</span>
                  </div>
                  
                  <Badge
                    variant="outline"
                    size="sm"
                    color="bg-blue-500"
                    title={item.duration}
                    className="mb-4"
                  />
                  
                  <motion.button
                    onClick={() => purchaseItem(item)}
                    disabled={balance < item.cost || purchasing === item.id}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="w-full py-2 bg-purple-500 hover:bg-purple-600 disabled:bg-gray-500 text-white rounded-lg font-medium transition-colors flex items-center justify-center space-x-2"
                  >
                    {purchasing === item.id ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Purchasing...</span>
                      </>
                    ) : balance < item.cost ? (
                      <>
                        <X className="h-4 w-4" />
                        <span>Insufficient Coins</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-4 w-4" />
                        <span>Purchase</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {currentView === 'history' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`backdrop-blur-sm rounded-xl p-6 border ${
              darkMode 
                ? 'bg-gray-800/30 border-gray-600/30' 
                : 'bg-white/10 border-white/20'
            }`}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-white">Transaction History</h2>
              <motion.button
                onClick={loadUserData}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="p-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
              </motion.button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {transactions.map(transaction => (
                <motion.div
                  key={transaction.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center justify-between p-4 rounded-lg bg-white/5"
                >
                  <div className="flex items-center space-x-4">
                    <div className={`p-3 rounded-full ${
                      transaction.type === 'earn' ? 'bg-green-500/20' : 'bg-red-500/20'
                    }`}>
                      {transaction.type === 'earn' ? (
                        <TrendingUp className="h-5 w-5 text-green-400" />
                      ) : (
                        <TrendingDown className="h-5 w-5 text-red-400" />
                      )}
                    </div>
                    <div>
                      <p className="text-white font-medium">{transaction.description}</p>
                      <p className="text-gray-400 text-sm">
                        {transaction.source} • {formatTimeAgo(transaction.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className={`text-lg font-bold ${
                    transaction.type === 'earn' ? 'text-green-400' : 'text-red-400'
                  }`}>
                    {transaction.type === 'earn' ? '+' : '-'}{transaction.amount}
                  </div>
                </motion.div>
              ))}

              {transactions.length === 0 && (
                <div className="text-center py-12">
                  <History className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-white mb-2">No Transactions Yet</h3>
                  <p className="text-gray-400">Start earning Wave Coins to see your transaction history!</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default WaveCoins;
