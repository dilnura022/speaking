export type Lang = 'uz' | 'ru';
export type Plan = 'month' | 'year';

export interface Me {
  email: string;
  premium: boolean;
  plan: string | null;
  until: number | null;
  today: number;
  limit: number;
  ai: number;
  aiLimit: number;
  aiOpen?: boolean;
  admin?: boolean;
}

export interface Session {
  d: number;
  s: number;
  w: number | null;
  f: number;
  p: number | null;
  topic?: string;
  words?: number;
  dur?: number;
  clarity?: number;
  structure?: number;
  vocabulary?: number;
  completeness?: number;
  grammar?: number;
  argumentation?: number;
}

export interface AudienceMember {
  name: string;
  role: string;
  reaction: string;
  mood: 'engaged' | 'thinking' | 'distracted';
}

export interface AdvancedFeedback {
  clarity: number;
  structure: number;
  vocabulary: number;
  completeness: number;
  grammar?: number;
  argumentation?: number;
  strengths: string[];
  improvements: string[];
  summary: string;
  source: 'ai' | 'local';
}

export interface Part {
  text: string;
  mark: boolean;
}

export interface Report {
  words: number;
  fill: number;
  parts: Part[];
  wpm: number | null;
  lp: number | null;
  vol: number | null;
  tips: string[];
  tgt: number;
  dur?: number;
  score: number | null;
  prev: number | null;
  clarity?: number;
  structure?: number;
  vocabulary?: number;
  completeness?: number;
  grammar?: number;
  argumentation?: number;
  intonation?: number;
  voiceDelivery?: number;
  strengths?: string[];
  improvements?: string[];
  summary?: string;
  analysisSource?: 'ai' | 'local';
}

export interface ApiError {
  error?: string;
  status?: number;
  wait?: number;
}
