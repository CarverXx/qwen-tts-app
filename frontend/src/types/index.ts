export interface TTSConfig {
  speaker: string;
  language: string;
  instruct?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  audioUrl?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;   // timestamp ms
  updatedAt: number;   // timestamp ms
}
