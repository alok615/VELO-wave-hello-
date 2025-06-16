// Type definitions for ConnectWave app

export interface User {
  id: string;
  email: string;
  year: number;
  gender: 'male' | 'female' | 'other';
  anonymousName: string;
}

export interface Message {
  id: string;
  senderId: string;
  content: string;
  timestamp: string;
}

export interface Room {
  id: string;
  name: string;
  members: User[];
}

export interface ChatState {
  isConnected: boolean;
  currentRoom: Room | null;
  messages: Message[];
  currentUser: User | null;
}
// Video Chat Types
export interface VideoCallState {
  isInCall: boolean;
  isConnecting: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isVideoOff: boolean;
}

export interface SignalData {
  type: string;
  signal: any;
  from: string;
  to: string;
}

export interface Room {
  id: string;
  name: string;
  participants: string[];
  maxParticipants: number;
  isPrivate: boolean;
}
// Video Chat Types
export interface VideoCallState {
  isInCall: boolean;
  isConnecting: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isVideoOff: boolean;
}

export interface SignalData {
  type: string;
  signal: any;
  from: string;
  to: string;
}

export interface Room {
  id: string;
  name: string;
  participants: string[];
  maxParticipants: number;
  isPrivate: boolean;
}
// Video Chat Types
export interface VideoCallState {
  isInCall: boolean;
  isConnecting: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isVideoOff: boolean;
}

export interface SignalData {
  type: string;
  signal: any;
  from: string;
  to: string;
}

export interface Room {
  id: string;
  name: string;
  participants: string[];
  maxParticipants: number;
  isPrivate: boolean;
}
