import React, { useState, useEffect, useRef } from 'react';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { collection, addDoc, query, where, orderBy, onSnapshot, serverTimestamp, setDoc, doc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Terminal, 
  Cpu, 
  BookOpen, 
  MessageSquare, 
  LogOut, 
  User as UserIcon, 
  Send, 
  Code2, 
  BrainCircuit, 
  ChevronRight,
  Menu,
  X,
  Sparkles,
  Globe
} from 'lucide-react';
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: any;
  category: string;
}

// --- Components ---

const ErrorBoundary = ({ children }: { children: React.ReactNode }) => {
  const [hasError, setHasError] = useState(false);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      setHasError(true);
      setErrorInfo(event.message);
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  if (hasError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-6 text-center">
        <div className="max-w-md space-y-4">
          <Terminal className="w-12 h-12 mx-auto text-emerald-500" />
          <h1 className="text-2xl font-bold">System Error Detected</h1>
          <p className="text-zinc-400 font-mono text-sm">{errorInfo}</p>
          <button 
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
          >
            Restart System
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

const LoadingScreen = () => (
  <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-950 text-zinc-100">
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
    >
      <Cpu className="w-12 h-12 text-emerald-500" />
    </motion.div>
    <motion.p 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mt-4 font-mono text-emerald-500/80 tracking-widest uppercase text-xs"
    >
      Initializing def2ult...
    </motion.p>
  </div>
);

const LoginScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-zinc-950 p-6">
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-500/10 blur-[120px] rounded-full" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full" />
    </div>

    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative z-10 w-full max-w-md bg-zinc-900/50 backdrop-blur-xl border border-zinc-800 rounded-3xl p-8 shadow-2xl"
    >
      <div className="flex justify-center mb-8">
        <div className="w-16 h-16 bg-emerald-500/20 rounded-2xl flex items-center justify-center border border-emerald-500/30">
          <Terminal className="w-8 h-8 text-emerald-500" />
        </div>
      </div>
      
      <h1 className="text-3xl font-bold text-center text-white mb-2 tracking-tight">def2ult</h1>
      <p className="text-zinc-400 text-center mb-8 text-sm">
        مرحباً بك في مستقبل البرمجة. سجل دخولك للبدء في رحلتك التعليمية.
      </p>

      <button
        onClick={signInWithGoogle}
        className="w-full flex items-center justify-center gap-3 bg-white text-zinc-950 font-semibold py-3.5 px-6 rounded-xl hover:bg-zinc-100 transition-all active:scale-[0.98]"
      >
        <Globe className="w-5 h-5" />
        تسجيل الدخول عبر جوجل
      </button>

      <div className="mt-8 pt-8 border-t border-zinc-800 flex justify-center gap-6">
        <div className="flex flex-col items-center gap-1">
          <Code2 className="w-5 h-5 text-zinc-500" />
          <span className="text-[10px] text-zinc-500 uppercase font-bold">Code</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <BrainCircuit className="w-5 h-5 text-zinc-500" />
          <span className="text-[10px] text-zinc-500 uppercase font-bold">AI</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Globe className="w-5 h-5 text-zinc-500" />
          <span className="text-[10px] text-zinc-500 uppercase font-bold">Global</span>
        </div>
      </div>
    </motion.div>
  </div>
);

// --- Main App Component ---

import { getGeminiResponse } from './services/gemini';

export default function App() {
  const [user, loading] = useAuthState(auth);
  const [activeTab, setActiveTab] = useState<'chat' | 'learn_code' | 'learn_ai'>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      // Sync user to firestore
      const userDoc = doc(db, 'users', user.uid);
      setDoc(userDoc, {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        createdAt: serverTimestamp(),
      }, { merge: true });

      // Listen for chat messages
      const q = query(
        collection(db, 'chats'),
        where('userId', '==', user.uid),
        orderBy('timestamp', 'asc')
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Message[];
        setMessages(msgs);
      });

      return () => unsubscribe();
    }
  }, [user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || !user || isTyping) return;

    const userMessage = input;
    setInput('');
    setIsTyping(true);

    try {
      // 1. Save user message to Firestore
      await addDoc(collection(db, 'chats'), {
        userId: user.uid,
        role: 'user',
        content: userMessage,
        timestamp: serverTimestamp(),
        category: activeTab
      });

      // 2. Get AI Response
      const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.content }]
      }));
      
      const aiResponse = await getGeminiResponse(userMessage, history);

      // 3. Save AI message to Firestore
      await addDoc(collection(db, 'chats'), {
        userId: user.uid,
        role: 'model',
        content: aiResponse,
        timestamp: serverTimestamp(),
        category: activeTab
      });
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsTyping(false);
    }
  };

  if (loading) return <LoadingScreen />;
  if (!user) return <LoginScreen />;

  return (
    <ErrorBoundary>
      <div className="flex h-screen bg-zinc-950 text-zinc-100 overflow-hidden" dir="rtl">
        {/* Sidebar */}
        <AnimatePresence mode="wait">
          {(isSidebarOpen || window.innerWidth >= 1024) && (
            <motion.aside
              initial={{ x: 300 }}
              animate={{ x: 0 }}
              exit={{ x: 300 }}
              className={cn(
                "fixed lg:relative z-40 w-72 h-full bg-zinc-900 border-l border-zinc-800 flex flex-col transition-all",
                !isSidebarOpen && "hidden lg:flex"
              )}
            >
              <div className="p-6 flex items-center gap-3 border-b border-zinc-800">
                <div className="w-10 h-10 bg-emerald-500/20 rounded-xl flex items-center justify-center border border-emerald-500/30">
                  <Terminal className="w-5 h-5 text-emerald-500" />
                </div>
                <span className="text-xl font-bold tracking-tight">def2ult</span>
              </div>

              <nav className="flex-1 p-4 space-y-2">
                <SidebarItem 
                  icon={<MessageSquare className="w-5 h-5" />} 
                  label="مساعد الذكاء الاصطناعي" 
                  active={activeTab === 'chat'} 
                  onClick={() => { setActiveTab('chat'); setIsSidebarOpen(false); }}
                />
                <SidebarItem 
                  icon={<Code2 className="w-5 h-5" />} 
                  label="تعلم البرمجة" 
                  active={activeTab === 'learn_code'} 
                  onClick={() => { setActiveTab('learn_code'); setIsSidebarOpen(false); }}
                />
                <SidebarItem 
                  icon={<BrainCircuit className="w-5 h-5" />} 
                  label="تعلم الذكاء الاصطناعي" 
                  active={activeTab === 'learn_ai'} 
                  onClick={() => { setActiveTab('learn_ai'); setIsSidebarOpen(false); }}
                />
              </nav>

              <div className="p-4 border-t border-zinc-800 space-y-4">
                <div className="flex items-center gap-3 px-3 py-2">
                  <img src={user.photoURL || ''} alt="" className="w-8 h-8 rounded-full border border-zinc-700" referrerPolicy="no-referrer" />
                  <div className="flex-1 overflow-hidden">
                    <p className="text-sm font-medium truncate">{user.displayName}</p>
                    <p className="text-[10px] text-zinc-500 truncate">{user.email}</p>
                  </div>
                </div>
                <button 
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-3 py-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="text-sm">تسجيل الخروج</span>
                </button>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Backdrop for mobile sidebar */}
        {isSidebarOpen && (
          <div 
            className="fixed inset-0 bg-black/50 z-30 lg:hidden" 
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* Main Content */}
        <main className="flex-1 flex flex-col relative min-w-0">
          {/* Header */}
          <header className="h-16 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-950/50 backdrop-blur-md sticky top-0 z-20">
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="lg:hidden p-2 hover:bg-zinc-800 rounded-lg transition-colors"
              >
                <Menu className="w-6 h-6" />
              </button>
              <h2 className="font-semibold text-lg flex items-center gap-2">
                {activeTab === 'chat' && <><MessageSquare className="w-5 h-5 text-emerald-500" /> مساعد الذكاء الاصطناعي</>}
                {activeTab === 'learn_code' && <><Code2 className="w-5 h-5 text-blue-500" /> تعلم البرمجة</>}
                {activeTab === 'learn_ai' && <><BrainCircuit className="w-5 h-5 text-purple-500" /> تعلم الذكاء الاصطناعي</>}
              </h2>
            </div>
            <div className="flex items-center gap-2 text-zinc-500 text-xs font-mono">
              <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
              SYSTEM ONLINE
            </div>
          </header>

          {/* Messages Area */}
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-6 space-y-8 scroll-smooth"
          >
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-6">
                <div className="w-20 h-20 bg-emerald-500/10 rounded-3xl flex items-center justify-center border border-emerald-500/20">
                  <Sparkles className="w-10 h-10 text-emerald-500" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold">مرحباً بك في def2ult</h3>
                  <p className="text-zinc-400">
                    أنا مساعدك الذكي المتخصص في البرمجة والذكاء الاصطناعي. كيف يمكنني مساعدتك اليوم؟
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  <SuggestionCard 
                    title="علمني بايثون" 
                    desc="ابدأ رحلتك في تعلم لغة بايثون من الصفر."
                    onClick={() => setInput("أريد تعلم لغة بايثون، من أين أبدأ؟")}
                  />
                  <SuggestionCard 
                    title="ما هو الذكاء الاصطناعي؟" 
                    desc="شرح مبسط لمفاهيم الذكاء الاصطناعي."
                    onClick={() => setInput("اشرح لي مفهوم الذكاء الاصطناعي ببساطة.")}
                  />
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex gap-4 max-w-4xl mx-auto",
                  msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                  msg.role === 'user' ? "bg-zinc-800" : "bg-emerald-500/20 border border-emerald-500/30"
                )}>
                  {msg.role === 'user' ? <UserIcon className="w-4 h-4" /> : <Terminal className="w-4 h-4 text-emerald-500" />}
                </div>
                <div className={cn(
                  "flex-1 space-y-2 overflow-hidden",
                  msg.role === 'user' ? "text-left" : "text-right"
                )}>
                  <div className={cn(
                    "inline-block px-4 py-3 rounded-2xl text-sm leading-relaxed",
                    msg.role === 'user' 
                      ? "bg-emerald-600 text-white rounded-tl-none ml-auto" 
                      : "bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-tr-none"
                  )}>
                    <div className="markdown-body prose prose-invert prose-sm max-w-none">
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </div>
                  <p className="text-[10px] text-zinc-600 font-mono">
                    {msg.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </motion.div>
            ))}
            
            {isTyping && (
              <div className="flex gap-4 max-w-4xl mx-auto">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Terminal className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="flex gap-1 items-center bg-zinc-900 border border-zinc-800 px-4 py-3 rounded-2xl rounded-tr-none">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" />
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="p-6 border-t border-zinc-800 bg-zinc-950/80 backdrop-blur-xl">
            <form 
              onSubmit={handleSendMessage}
              className="max-w-4xl mx-auto relative"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="اسأل def2ult عن أي شيء في البرمجة..."
                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl py-4 pr-14 pl-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition-all text-sm"
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:hover:bg-emerald-600 text-white rounded-xl transition-all active:scale-95"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
            <p className="text-center text-[10px] text-zinc-600 mt-4 uppercase tracking-widest font-mono">
              Powered by Gemini AI • def2ult v1.0.0
            </p>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}

const SidebarItem = ({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active?: boolean, onClick: () => void }) => (
  <button
    onClick={onClick}
    className={cn(
      "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all group",
      active 
        ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" 
        : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
    )}
  >
    <span className={cn("transition-transform group-hover:scale-110", active && "scale-110")}>
      {icon}
    </span>
    <span className="text-sm font-medium">{label}</span>
    {active && <ChevronRight className="w-4 h-4 mr-auto" />}
  </button>
);

const SuggestionCard = ({ title, desc, onClick }: { title: string, desc: string, onClick: () => void }) => (
  <button
    onClick={onClick}
    className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl text-right hover:border-emerald-500/50 hover:bg-zinc-800/50 transition-all group"
  >
    <h4 className="font-bold text-sm mb-1 group-hover:text-emerald-500 transition-colors">{title}</h4>
    <p className="text-xs text-zinc-500">{desc}</p>
  </button>
);
