import { Plus, X } from 'lucide-react';
import type { ChatSession } from '../types';

interface SessionListProps {
  sessions: ChatSession[];
  activeSessionId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export default function SessionList({
  sessions,
  activeSessionId,
  onSelect,
  onNew,
  onDelete,
}: SessionListProps) {
  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-2 scrollbar-thin">
      <button
        onClick={onNew}
        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm bg-blue-600 hover:bg-blue-700 text-white shrink-0 transition-colors"
        title="新对话 / New Chat"
      >
        <Plus className="w-4 h-4" />
        <span className="hidden sm:inline">新对话</span>
      </button>

      {sorted.map((session) => (
        <button
          key={session.id}
          onClick={() => onSelect(session.id)}
          className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm shrink-0 transition-colors max-w-[200px] ${
            session.id === activeSessionId
              ? 'bg-green-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          <span className="truncate">{session.title}</span>
          {sessions.length > 1 && (
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(session.id);
              }}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:bg-white/20 rounded shrink-0"
              title="删除 / Delete"
            >
              <X className="w-3 h-3" />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
