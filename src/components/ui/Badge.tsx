'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { 
  Trophy, 
  Star, 
  Zap, 
  Heart, 
  Crown, 
  Shield, 
  Target, 
  Flame, 
  Award,
  Users,
  MessageCircle,
  Video,
  Clock,
  CheckCircle,
  Circle
} from 'lucide-react';

type BadgeType = 'achievement' | 'status' | 'rank' | 'special';
type BadgeSize = 'sm' | 'md' | 'lg' | 'xl';
type BadgeVariant = 'solid' | 'outline' | 'dot' | 'notification';

interface BadgeProps {
  type?: BadgeType;
  variant?: BadgeVariant;
  size?: BadgeSize;
  color?: string;
  count?: number;
  icon?: React.ComponentType<any>;
  title?: string;
  description?: string;
  animated?: boolean;
  pulse?: boolean;
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

// Achievement definitions
export const ACHIEVEMENTS = {
  FIRST_CALL: {
    id: 'first_call',
    title: 'First Connection',
    description: 'Made your first VELO call',
    icon: Video,
    color: 'bg-green-500',
    requirement: 1
  },
  SOCIAL_BUTTERFLY: {
    id: 'social_butterfly',
    title: 'Social Butterfly',
    description: 'Connected with 10 different people',
    icon: Users,
    color: 'bg-blue-500',
    requirement: 10
  },
  CHAT_MASTER: {
    id: 'chat_master',
    title: 'Chat Master',
    description: 'Sent 100 messages',
    icon: MessageCircle,
    color: 'bg-purple-500',
    requirement: 100
  },
  NIGHT_OWL: {
    id: 'night_owl',
    title: 'Night Owl',
    description: 'Active after midnight',
    icon: Clock,
    color: 'bg-indigo-500',
    requirement: 1
  },
  POPULAR: {
    id: 'popular',
    title: 'Popular',
    description: 'Received 50 reconnect requests',
    icon: Heart,
    color: 'bg-pink-500',
    requirement: 50
  },
  VETERAN: {
    id: 'veteran',
    title: 'VELO Veteran',
    description: 'Using VELO for 30 days',
    icon: Shield,
    color: 'bg-orange-500',
    requirement: 30
  }
};

// Rank definitions
export const RANKS = {
  ROOKIE: {
    id: 'rookie',
    title: 'Rookie',
    description: '0-9 connections',
    icon: Target,
    color: 'bg-gray-500',
    minConnections: 0
  },
  EXPLORER: {
    id: 'explorer',
    title: 'Explorer',
    description: '10-24 connections',
    icon: Zap,
    color: 'bg-blue-500',
    minConnections: 10
  },
  CONNECTOR: {
    id: 'connector',
    title: 'Connector',
    description: '25-49 connections',
    icon: Users,
    color: 'bg-green-500',
    minConnections: 25
  },
  EXPERT: {
    id: 'expert',
    title: 'Expert',
    description: '50-99 connections',
    icon: Star,
    color: 'bg-yellow-500',
    minConnections: 50
  },
  MASTER: {
    id: 'master',
    title: 'Master',
    description: '100-199 connections',
    icon: Award,
    color: 'bg-purple-500',
    minConnections: 100
  },
  LEGEND: {
    id: 'legend',
    title: 'Legend',
    description: '200+ connections',
    icon: Crown,
    color: 'bg-gradient-to-r from-yellow-400 to-orange-500',
    minConnections: 200
  }
};

const Badge: React.FC<BadgeProps> = ({
  type = 'status',
  variant = 'solid',
  size = 'md',
  color = 'bg-blue-500',
  count,
  icon: Icon,
  title,
  description,
  animated = true,
  pulse = false,
  children,
  className = '',
  onClick
}) => {
  const getSizeClasses = () => {
    switch (size) {
      case 'sm':
        return 'text-xs px-2 py-1';
      case 'md':
        return 'text-sm px-3 py-1.5';
      case 'lg':
        return 'text-base px-4 py-2';
      case 'xl':
        return 'text-lg px-6 py-3';
      default:
        return 'text-sm px-3 py-1.5';
    }
  };

  const getIconSize = () => {
    switch (size) {
      case 'sm':
        return 'h-3 w-3';
      case 'md':
        return 'h-4 w-4';
      case 'lg':
        return 'h-5 w-5';
      case 'xl':
        return 'h-6 w-6';
      default:
        return 'h-4 w-4';
    }
  };

  const getVariantClasses = () => {
    switch (variant) {
      case 'solid':
        return `${color} text-white`;
      case 'outline':
        return `border-2 border-current text-current bg-transparent`;
      case 'dot':
        return 'w-3 h-3 rounded-full';
      case 'notification':
        return `${color} text-white rounded-full min-w-5 h-5 flex items-center justify-center`;
      default:
        return `${color} text-white`;
    }
  };

  const baseClasses = `
    inline-flex items-center justify-center
    rounded-full font-medium
    transition-all duration-200
    ${getSizeClasses()}
    ${getVariantClasses()}
    ${onClick ? 'cursor-pointer hover:scale-105' : ''}
    ${pulse ? 'animate-pulse' : ''}
    ${className}
  `;

  const motionProps = animated ? {
    initial: { scale: 0, opacity: 0 },
    animate: { scale: 1, opacity: 1 },
    whileHover: onClick ? { scale: 1.05 } : {},
    whileTap: onClick ? { scale: 0.95 } : {}
  } : {};

  if (variant === 'dot') {
    return (
      <motion.div
        className={`${color} w-3 h-3 rounded-full ${pulse ? 'animate-pulse' : ''} ${className}`}
        {...motionProps}
        onClick={onClick}
      />
    );
  }

  if (variant === 'notification' && count !== undefined) {
    return (
      <motion.div
        className={baseClasses}
        {...motionProps}
        onClick={onClick}
      >
        {count > 99 ? '99+' : count}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={baseClasses}
      {...motionProps}
      onClick={onClick}
      title={description}
    >
      {Icon && <Icon className={`${getIconSize()} ${title ? 'mr-1.5' : ''}`} />}
      {title && <span>{title}</span>}
      {count !== undefined && !title && <span>{count}</span>}
      {children}
    </motion.div>
  );
};

// Specialized Badge Components
export const AchievementBadge: React.FC<{ 
  achievement: keyof typeof ACHIEVEMENTS; 
  unlocked?: boolean;
  onClick?: () => void;
}> = ({ achievement, unlocked = false, onClick }) => {
  const data = ACHIEVEMENTS[achievement];
  
  return (
    <Badge
      type="achievement"
      icon={data.icon}
      title={data.title}
      description={data.description}
      color={unlocked ? data.color : 'bg-gray-400'}
      size="md"
      animated={unlocked}
      pulse={unlocked}
      onClick={onClick}
      className={unlocked ? '' : 'opacity-50 grayscale'}
    />
  );
};

export const RankBadge: React.FC<{ 
  connections: number; 
  showTitle?: boolean;
  onClick?: () => void;
}> = ({ connections, showTitle = true, onClick }) => {
  const rank = Object.values(RANKS)
    .reverse()
    .find(r => connections >= r.minConnections) || RANKS.ROOKIE;
  
  return (
    <Badge
      type="rank"
      icon={rank.icon}
      title={showTitle ? rank.title : undefined}
      description={rank.description}
      color={rank.color}
      size="md"
      animated
      onClick={onClick}
    />
  );
};

export const StatusBadge: React.FC<{ 
  status: 'online' | 'in-call' | 'away' | 'offline';
  showLabel?: boolean;
}> = ({ status, showLabel = false }) => {
  const statusConfig = {
    online: { color: 'bg-green-500', label: 'Online' },
    'in-call': { color: 'bg-blue-500', label: 'In Call' },
    away: { color: 'bg-yellow-500', label: 'Away' },
    offline: { color: 'bg-gray-500', label: 'Offline' }
  };

  const config = statusConfig[status];

  return (
    <Badge
      type="status"
      variant={showLabel ? 'solid' : 'dot'}
      color={config.color}
      title={showLabel ? config.label : undefined}
      size="sm"
      pulse={status === 'online'}
    />
  );
};

export const NotificationBadge: React.FC<{ 
  count: number;
  max?: number;
  children: React.ReactNode;
}> = ({ count, max = 99, children }) => {
  if (count === 0) return <>{children}</>;

  return (
    <div className="relative inline-block">
      {children}
      <Badge
        variant="notification"
        count={count > max ? max : count}
        color="bg-red-500"
        size="sm"
        className="absolute -top-1 -right-1"
        animated
      />
    </div>
  );
};

// Helper function to get user's achievements
export const getUserAchievements = (userStats: {
  totalConnections: number;
  totalMessages: number;
  joinDate: Date;
  reconnectRequests: number;
}): (keyof typeof ACHIEVEMENTS)[] => {
  const achievements: (keyof typeof ACHIEVEMENTS)[] = [];
  
  if (userStats.totalConnections >= 1) achievements.push('FIRST_CALL');
  if (userStats.totalConnections >= 10) achievements.push('SOCIAL_BUTTERFLY');
  if (userStats.totalMessages >= 100) achievements.push('CHAT_MASTER');
  if (userStats.reconnectRequests >= 50) achievements.push('POPULAR');
  
  const daysSinceJoin = Math.floor((Date.now() - userStats.joinDate.getTime()) / (1000 * 60 * 60 * 24));
  if (daysSinceJoin >= 30) achievements.push('VETERAN');
  
  return achievements;
};

// Helper function to get user's rank
export const getUserRank = (connections: number): keyof typeof RANKS => {
  return Object.entries(RANKS)
    .reverse()
    .find(([, rank]) => connections >= rank.minConnections)?.[0] as keyof typeof RANKS || 'ROOKIE';
};

export default Badge;
