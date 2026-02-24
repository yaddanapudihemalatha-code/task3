import React, { useState, useEffect, useRef } from "react";
import { Send, Plus, MessageSquare, Clock, User, Bot, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";
import { v4 as uuidv4 } from "uuid";

interface Message {
  id?: number;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
}

interface Session {
  id: string;
  created_at: string;
  updated_at: string;
}

export default function App() {
  const [sessionId, setSessionId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initialize Session
  useEffect(() => {
    const storedSessionId = localStorage.getItem("support_session_id");
    if (storedSessionId) {
      setSessionId(storedSessionId);
      fetchMessages(storedSessionId);
    } else {
      createNewSession();
    }
    fetchSessions();
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const createNewSession = () => {
    const newId = uuidv4();
    localStorage.setItem("support_session_id", newId);
    setSessionId(newId);
    setMessages([]);
    fetchSessions();
  };

  const fetchMessages = async (sid: string) => {
    try {
      const res = await fetch(`/api/conversations/${sid}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setMessages(data);
      }
    } catch (error) {
      console.error("Failed to fetch messages", error);
    }
  };

  const fetchSessions = async () => {
    try {
      const res = await fetch("/api/sessions");
      const data = await res.json();
      if (Array.isArray(data)) {
        setSessions(data);
      }
    } catch (error) {
      console.error("Failed to fetch sessions", error);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: userMessage }),
      });
      const data = await res.json();

      if (data.reply) {
        setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
      } else if (data.error) {
        setMessages((prev) => [...prev, { role: "assistant", content: `Error: ${data.error}` }]);
      }
      fetchSessions();
    } catch (error) {
      setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I'm having trouble connecting to the server." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const switchSession = (sid: string) => {
    setSessionId(sid);
    localStorage.setItem("support_session_id", sid);
    fetchMessages(sid);
  };

  return (
    <div className="flex h-screen bg-[#F5F5F0] text-[#141414] font-sans overflow-hidden">
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: isSidebarOpen ? 300 : 0 }}
        className="bg-white border-r border-[#141414]/10 flex flex-col overflow-hidden relative"
      >
        <div className="p-6 flex flex-col h-full min-w-[300px]">
          <div className="flex items-center justify-between mb-8">
            <h1 className="font-serif italic text-xl font-bold">Support AI</h1>
            <button 
              onClick={createNewSession}
              className="p-2 hover:bg-[#141414] hover:text-white rounded-full transition-colors"
              title="New Chat"
            >
              <Plus size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2">
            <p className="text-[11px] uppercase tracking-widest opacity-50 mb-4">Recent Sessions</p>
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => switchSession(s.id)}
                className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${
                  sessionId === s.id ? "bg-[#141414] text-white" : "hover:bg-[#141414]/5"
                }`}
              >
                <MessageSquare size={16} className="shrink-0" />
                <div className="truncate flex-1">
                  <p className="text-sm font-medium truncate">{s.id.split('-')[0]}</p>
                  <p className="text-[10px] opacity-50">
                    {new Date(s.updated_at).toLocaleTimeString()}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </motion.aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative">
        {/* Header */}
        <header className="h-16 border-b border-[#141414]/10 bg-white/80 backdrop-blur-md flex items-center px-6 justify-between sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-[#141414]/5 rounded-lg transition-colors"
            >
              <MessageSquare size={20} />
            </button>
            <div>
              <p className="text-xs font-serif italic opacity-50">Session ID</p>
              <p className="text-sm font-mono font-medium">{sessionId}</p>
            </div>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          <div className="max-w-3xl mx-auto space-y-8">
            {messages.length === 0 && (
              <div className="text-center py-20 space-y-4">
                <div className="w-16 h-16 bg-[#141414] text-white rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl">
                  <Bot size={32} />
                </div>
                <h2 className="text-3xl font-serif italic font-bold">How can I help you today?</h2>
                <p className="text-[#141414]/60 max-w-md mx-auto">
                  I'm your AI Support Assistant. Ask me anything about our product documentation, 
                  refund policies, or account settings.
                </p>
              </div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((msg, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-4 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                    msg.role === "user" ? "bg-[#141414] text-white" : "bg-white border border-[#141414]/10"
                  }`}>
                    {msg.role === "user" ? <User size={20} /> : <Bot size={20} />}
                  </div>
                  <div className={`max-w-[80%] p-5 rounded-2xl shadow-sm ${
                    msg.role === "user" 
                      ? "bg-[#141414] text-white rounded-tr-none" 
                      : "bg-white border border-[#141414]/10 rounded-tl-none"
                  }`}>
                    <div className="prose prose-sm max-w-none prose-p:leading-relaxed">
                      <Markdown>{msg.content}</Markdown>
                    </div>
                    {msg.created_at && (
                      <p className={`text-[10px] mt-3 opacity-40 flex items-center gap-1 ${msg.role === "user" ? "justify-end" : ""}`}>
                        <Clock size={10} />
                        {new Date(msg.created_at).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-4"
              >
                <div className="w-10 h-10 rounded-xl bg-white border border-[#141414]/10 flex items-center justify-center shrink-0">
                  <Bot size={20} />
                </div>
                <div className="bg-white border border-[#141414]/10 p-5 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-3">
                  <Loader2 size={16} className="animate-spin opacity-50" />
                  <span className="text-sm italic opacity-50">Thinking...</span>
                </div>
              </motion.div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="p-6 bg-gradient-to-t from-[#F5F5F0] via-[#F5F5F0] to-transparent">
          <form 
            onSubmit={handleSend}
            className="max-w-3xl mx-auto relative group"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              className="w-full bg-white border border-[#141414]/10 rounded-2xl py-4 pl-6 pr-16 shadow-lg focus:outline-none focus:ring-2 focus:ring-[#141414]/5 transition-all text-sm"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-[#141414] text-white rounded-xl hover:scale-105 active:scale-95 disabled:opacity-20 disabled:scale-100 transition-all shadow-md"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="text-center text-[10px] opacity-30 mt-4 uppercase tracking-widest">
            AI Support Assistant • Powered by Gemini
          </p>
        </div>
      </main>
    </div>
  );
}
