'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useAnimation, useMotionValue, useTransform, useSpring } from 'framer-motion';
import { Loader2, Sparkles, Heart, Star, Zap, Trophy, Crown, CheckCircle } from 'lucide-react';

// Advanced Loading Animation Component
interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  color?: string;
  type?: 'spinner' | 'dots' | 'pulse' | 'wave' | 'gradient' | 'particles';
  text?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  color = 'text-blue-500',
  type = 'spinner',
  text
}) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16'
  };

  const textSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
    xl: 'text-xl'
  };

  if (type === 'spinner') {
    return (
      <div className="flex flex-col items-center space-y-2">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className={`${sizeClasses[size]} ${color}`}
        >
          <Loader2 className="w-full h-full" />
        </motion.div>
        {text && <p className={`${textSizes[size]} ${color}`}>{text}</p>}
      </div>
    );
  }

  if (type === 'dots') {
    return (
      <div className="flex flex-col items-center space-y-4">
        <div className="flex space-x-2">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              animate={{
                scale: [1, 1.5, 1],
                opacity: [0.7, 1, 0.7]
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                delay: i * 0.2
              }}
              className={`w-3 h-3 bg-current rounded-full ${color}`}
            />
          ))}
        </div>
        {text && <p className={`${textSizes[size]} ${color}`}>{text}</p>}
      </div>
    );
  }

  if (type === 'wave') {
    return (
      <div className="flex flex-col items-center space-y-4">
        <div className="flex space-x-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div
              key={i}
              animate={{
                scaleY: [1, 2, 1]
              }}
              transition={{
                duration: 1,
                repeat: Infinity,
                delay: i * 0.1
              }}
              className={`w-1 h-8 bg-current ${color} rounded-full`}
            />
          ))}
        </div>
        {text && <p className={`${textSizes[size]} ${color}`}>{text}</p>}
      </div>
    );
  }

  if (type === 'gradient') {
    return (
      <div className="flex flex-col items-center space-y-4">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className={`${sizeClasses[size]} rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 p-1`}
        >
          <div className="w-full h-full bg-white rounded-full flex items-center justify-center">
            <motion.div
              animate={{ scale: [0.8, 1.2, 0.8] }}
              transition={{ duration: 1, repeat: Infinity }}
              className="w-2 h-2 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"
            />
          </div>
        </motion.div>
        {text && <p className={`${textSizes[size]} text-gray-600`}>{text}</p>}
      </div>
    );
  }

  if (type === 'particles') {
    return (
      <div className="flex flex-col items-center space-y-4">
        <div className="relative w-16 h-16">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <motion.div
              key={i}
              animate={{
                scale: [0, 1, 0],
                opacity: [0, 1, 0],
                rotate: [0, 180, 360]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.3
              }}
              className={`absolute w-3 h-3 bg-current rounded-full ${color}`}
              style={{
                top: `${Math.sin(i * 60 * Math.PI / 180) * 20 + 50}%`,
                left: `${Math.cos(i * 60 * Math.PI / 180) * 20 + 50}%`,
                transform: 'translate(-50%, -50%)'
              }}
            />
          ))}
        </div>
        {text && <p className={`${textSizes[size]} ${color}`}>{text}</p>}
      </div>
    );
  }

  return null;
};

// Floating Action Button with Animations
interface FloatingActionButtonProps {
  onClick: () => void;
  icon: React.ComponentType<any>;
  label?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  notifications?: number;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  onClick,
  icon: Icon,
  label,
  color = 'bg-blue-500',
  size = 'md',
  position = 'bottom-right',
  notifications = 0
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const sizeClasses = {
    sm: 'w-12 h-12',
    md: 'w-16 h-16',
    lg: 'w-20 h-20'
  };

  const iconSizes = {
    sm: 'h-5 w-5',
    md: 'h-6 w-6',
    lg: 'h-8 w-8'
  };

  const positionClasses = {
    'bottom-right': 'bottom-6 right-6',
    'bottom-left': 'bottom-6 left-6',
    'top-right': 'top-6 right-6',
    'top-left': 'top-6 left-6'
  };

  return (
    <motion.div
      className={`fixed ${positionClasses[position]} z-50`}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.9 }}
    >
      <motion.button
        onClick={onClick}
        onHoverStart={() => setIsHovered(true)}
        onHoverEnd={() => setIsHovered(false)}
        className={`${sizeClasses[size]} ${color} rounded-full shadow-lg flex items-center justify-center text-white relative overflow-hidden`}
        animate={{
          boxShadow: isHovered 
            ? '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
            : '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)'
        }}
      >
        <motion.div
          animate={{ rotate: isHovered ? 15 : 0 }}
          transition={{ type: "spring", stiffness: 300 }}
        >
          <Icon className={iconSizes[size]} />
        </motion.div>
        
        {notifications > 0 && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center"
          >
            <span className="text-white text-xs font-bold">
              {notifications > 99 ? '99+' : notifications}
            </span>
          </motion.div>
        )}

        {/* Ripple Effect */}
        <motion.div
          initial={{ scale: 0, opacity: 0.5 }}
          animate={{ scale: isHovered ? 4 : 0, opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="absolute inset-0 bg-white rounded-full"
        />
      </motion.button>

      {/* Label */}
      <AnimatePresence>
        {isHovered && label && (
          <motion.div
            initial={{ opacity: 0, x: position.includes('right') ? 20 : -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: position.includes('right') ? 20 : -20 }}
            className={`absolute top-1/2 transform -translate-y-1/2 ${
              position.includes('right') ? 'right-full mr-4' : 'left-full ml-4'
            } bg-gray-800 text-white px-3 py-2 rounded-lg text-sm whitespace-nowrap`}
          >
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// Particle System Component
interface ParticleSystemProps {
  count?: number;
  colors?: string[];
  size?: { min: number; max: number };
  speed?: { min: number; max: number };
  lifetime?: number;
  className?: string;
}

export const ParticleSystem: React.FC<ParticleSystemProps> = ({
  count = 50,
  colors = ['#3B82F6', '#8B5CF6', '#EF4444', '#10B981', '#F59E0B'],
  size = { min: 2, max: 6 },
  speed = { min: 1, max: 3 },
  lifetime = 3000,
  className = ''
}) => {
  const [particles, setParticles] = useState<Array<{
    id: number;
    x: number;
    y: number;
    size: number;
    color: string;
    speedX: number;
    speedY: number;
    lifetime: number;
  }>>([]);

  useEffect(() => {
    const createParticle = (id: number) => ({
      id,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * (size.max - size.min) + size.min,
      color: colors[Math.floor(Math.random() * colors.length)],
      speedX: (Math.random() - 0.5) * speed.max,
      speedY: (Math.random() - 0.5) * speed.max,
      lifetime: Date.now() + lifetime
    });

    const initialParticles = Array.from({ length: count }, (_, i) => createParticle(i));
    setParticles(initialParticles);

    const interval = setInterval(() => {
      setParticles(prev => {
        const now = Date.now();
        const updated = prev
          .filter(p => p.lifetime > now)
          .map(p => ({
            ...p,
            x: (p.x + p.speedX + 100) % 100,
            y: (p.y + p.speedY + 100) % 100
          }));

        // Add new particles to replace expired ones
        const needed = count - updated.length;
        for (let i = 0; i < needed; i++) {
          updated.push(createParticle(Date.now() + i));
        }

        return updated;
      });
    }, 50);

    return () => clearInterval(interval);
  }, [count, colors, size, speed, lifetime]);

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}>
      {particles.map(particle => (
        <motion.div
          key={particle.id}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0 }}
          style={{
            position: 'absolute',
            left: `${particle.x}%`,
            top: `${particle.y}%`,
            width: particle.size,
            height: particle.size,
            backgroundColor: particle.color,
            borderRadius: '50%'
          }}
        />
      ))}
    </div>
  );
};

// Magnetic Button Effect
interface MagneticButtonProps {
  children: React.ReactNode;
  strength?: number;
  className?: string;
  onClick?: () => void;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  strength = 0.3,
  className = '',
  onClick
}) => {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!ref.current) return;
    
    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const deltaX = (e.clientX - centerX) * strength;
    const deltaY = (e.clientY - centerY) * strength;
    
    x.set(deltaX);
    y.set(deltaY);
    scale.set(1.05);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
    scale.set(1);
  };

  return (
    <motion.button
      ref={ref}
      style={{ x, y, scale }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`transition-all duration-200 ${className}`}
      whileTap={{ scale: 0.95 }}
    >
      {children}
    </motion.button>
  );
};

// Success Animation Component
interface SuccessAnimationProps {
  isVisible: boolean;
  onComplete?: () => void;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

export const SuccessAnimation: React.FC<SuccessAnimationProps> = ({
  isVisible,
  onComplete,
  size = 'md',
  color = 'text-green-500'
}) => {
  const sizeClasses = {
    sm: 'w-12 h-12',
    md: 'w-16 h-16',
    lg: 'w-24 h-24'
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          onAnimationComplete={onComplete}
          className="flex items-center justify-center"
        >
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className={`${sizeClasses[size]} ${color} relative`}
          >
            <CheckCircle className="w-full h-full" />
            
            {/* Confetti Effect */}
            {[...Array(8)].map((_, i) => (
              <motion.div
                key={i}
                initial={{ scale: 0, x: 0, y: 0 }}
                animate={{
                  scale: [0, 1, 0],
                  x: Math.cos(i * 45 * Math.PI / 180) * 50,
                  y: Math.sin(i * 45 * Math.PI / 180) * 50
                }}
                transition={{ delay: 0.5, duration: 0.8 }}
                className="absolute top-1/2 left-1/2 w-2 h-2 bg-yellow-400 rounded-full"
              />
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Typing Indicator Component
interface TypingIndicatorProps {
  isTyping: boolean;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

export const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  isTyping,
  size = 'md',
  color = 'bg-gray-500'
}) => {
  const sizeClasses = {
    sm: 'w-1 h-1',
    md: 'w-2 h-2',
    lg: 'w-3 h-3'
  };

  return (
    <AnimatePresence>
      {isTyping && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          className="flex space-x-1 items-center"
        >
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              animate={{
                y: [-2, 2, -2],
                opacity: [0.5, 1, 0.5]
              }}
              transition={{
                duration: 0.6,
                repeat: Infinity,
                delay: i * 0.1
              }}
              className={`${sizeClasses[size]} ${color} rounded-full`}
            />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Morphing Shape Component
interface MorphingShapeProps {
  shapes: string[];
  duration?: number;
  size?: number;
  color?: string;
  className?: string;
}

export const MorphingShape: React.FC<MorphingShapeProps> = ({
  shapes,
  duration = 2,
  size = 100,
  color = '#3B82F6',
  className = ''
}) => {
  const [currentShape, setCurrentShape] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentShape(prev => (prev + 1) % shapes.length);
    }, duration * 1000);

    return () => clearInterval(interval);
  }, [shapes.length, duration]);

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
    >
      <motion.path
        d={shapes[currentShape]}
        fill={color}
        animate={{ d: shapes[currentShape] }}
        transition={{ duration: duration * 0.8, ease: "easeInOut" }}
      />
    </motion.svg>
  );
};

// Stagger Animation Container
interface StaggerContainerProps {
  children: React.ReactNode;
  staggerDelay?: number;
  className?: string;
}

export const StaggerContainer: React.FC<StaggerContainerProps> = ({
  children,
  staggerDelay = 0.1,
  className = ''
}) => {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 0 },
        visible: {
          opacity: 1,
          transition: {
            staggerChildren: staggerDelay
          }
        }
      }}
      className={className}
    >
      {React.Children.map(children, (child, index) => (
        <motion.div
          key={index}
          variants={{
            hidden: { opacity: 0, y: 20 },
            visible: { opacity: 1, y: 0 }
          }}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
};

export default {
  LoadingSpinner,
  FloatingActionButton,
  ParticleSystem,
  MagneticButton,
  SuccessAnimation,
  TypingIndicator,
  MorphingShape,
  StaggerContainer
};
