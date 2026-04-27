import { useState, useRef, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatInput } from './components/ChatInput';
import { MessageBubble } from './components/MessageBubble';
import type { MessageProps } from './components/MessageBubble';
import { streamChatResponse } from './lib/groq';
import type { ChatPart } from './lib/groq';
import { stripMarkdown } from './lib/utils';

interface Content {
  role: string;
  parts: ChatPart[];
}
import { Bot, X, LogOut, Calendar } from 'lucide-react';
import type { FileAttachment } from './components/ChatInput';
import { SearchView } from './components/SearchView';
import { MaterialsView } from './components/MaterialsView';
import { VivaView } from './components/VivaView';
import { DashboardView } from './components/DashboardView';
import { PlannerView } from './components/PlannerView';
import { ResourcesView } from './components/ResourcesView';
import { FlashcardsView } from './components/FlashcardsView';
import { AuthView } from './components/AuthView';
import { auth, onAuthStateChanged, signOut } from './lib/firebase';
import type { DashboardStats } from './components/DashboardView';
import { saveChat } from './utils/chat';
import './index.css';

export interface Session {
  id: string;
  title: string;
  messages: Message[];
  activeContext: string;
  lastUpdated: number;
}

export interface Message extends Omit<MessageProps, 'userName'> {
  id: string;
  userName?: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  timestamp: number;
}

function App() {
  const [sessions, setSessions] = useState<Session[]>(() => {
    try {
      const saved = localStorage.getItem('chat-sessions');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse sessions from localStorage", e);
      return [];
    }
  });
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeContext, setActiveContext] = useState('New Session');
  const [userName, setUserName] = useState(() => localStorage.getItem('user-name') || 'Koushik raj Majji');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [currentView, setCurrentView] = useState<'chat' | 'search' | 'materials' | 'flashcards' | 'resources' | 'viva' | 'planner' | 'dashboard'>('chat');
  const [mode, setMode] = useState(() => localStorage.getItem('chat-mode') || 'normal');
  const [compactMode, setCompactMode] = useState(() => localStorage.getItem('chat-compact') === 'true');
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('chat-fontsize') || 'medium');
  const [xp, setXp] = useState(() => Number(localStorage.getItem('study-xp')) || 0);
  const [level, setLevel] = useState(() => Number(localStorage.getItem('study-level')) || 1);
  const [studyNotes, setStudyNotes] = useState<Note[]>(() => {
    try {
      const saved = localStorage.getItem('study-notes');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse study notes from localStorage", e);
      return [];
    }
  });
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>(() => {
    const defaultStats = {
      streak: 1,
      timeSpent: 0,
      topicsMastered: 0,
      flashcardsDone: 0,
      vivaSessions: 0,
      weeklyActivity: [
        { day: 'Mon', hours: 0 },
        { day: 'Tue', hours: 0 },
        { day: 'Wed', hours: 0 },
        { day: 'Thu', hours: 0 },
        { day: 'Fri', hours: 0 },
        { day: 'Sat', hours: 0 },
        { day: 'Sun', hours: 0 }
      ],
      lastActiveDate: new Date().toISOString().split('T')[0]
    };
    const saved = localStorage.getItem('study-dashboard');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const todayStr = new Date().toISOString().split('T')[0];
        if (parsed.lastActiveDate) {
          const lastActive = new Date(parsed.lastActiveDate);
          const todayDate = new Date(todayStr);
          const diffTime = todayDate.getTime() - lastActive.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 3600 * 24));

          if (diffDays === 1) {
            parsed.streak += 1;
          } else if (diffDays > 1) {
            parsed.streak = 1;
          }
        }
        parsed.lastActiveDate = todayStr;
        return parsed;
      } catch {
        return defaultStats;
      }
    }
    return defaultStats;
  });
  const [targetExam, setTargetExam] = useState<{ date: string, title: string } | null>(() => {
    try {
      const saved = localStorage.getItem('study-target-exam');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      console.error("Failed to parse target exam from localStorage", e);
      return null;
    }
  });
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Authentication Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log("Auth State Changed - User:", user);
      if (user) {
        setIsAuthenticated(true);
        // Fallback sequence: try displayName first, then try the name from localStorage if it exists, otherwise extract from email
        const storedName = localStorage.getItem('user-name');
        let finalName = 'Student';
        
        if (user.displayName) {
           finalName = user.displayName;
        } else if (storedName && storedName !== 'Student' && storedName !== 'Koushik raj Majji') {
           finalName = storedName;
        } else if (user.email) {
           finalName = user.email.split('@')[0];
           // Capitalize first letter
           finalName = finalName.charAt(0).toUpperCase() + finalName.slice(1);
        }
        
        setUserName(finalName);
        localStorage.setItem('user-name', finalName);

        // By default, just initialize an empty chat or let it be 'New Session'
        // Avoid pre-loading the entire history immediately into the "New Session"
        // Users expect a clean slate when they open the app.
        
        /* 
        // We disable this auto-load feature to prevent old chats blocking the new chat UI
        loadChats().then((chats: any[]) => {
          if (chats.length > 0) {
            const historyMessages: Message[] = chats.flatMap(chat => [
              {
                id: `${chat.id}-user`,
                role: 'user',
                parts: [{ text: chat.message }],
                isStreaming: false
              },
              {
                id: `${chat.id}-assistant`,
                role: 'assistant',
                parts: [{ text: chat.reply }],
                isStreaming: false
              }
            ]);
            // Do not override user's active context here directly
            // setMessages(historyMessages);
          }
        }).catch(err => console.error("Error loading history: ", err));
        */

      } else {
        setIsAuthenticated(false);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Persistence effect
  useEffect(() => {
    localStorage.setItem('chat-sessions', JSON.stringify(sessions));
    localStorage.setItem('study-xp', xp.toString());
    localStorage.setItem('study-level', level.toString());
    localStorage.setItem('study-notes', JSON.stringify(studyNotes));
    localStorage.setItem('study-dashboard', JSON.stringify(dashboardStats));
    localStorage.setItem('study-target-exam', JSON.stringify(targetExam));
  }, [sessions, xp, level, studyNotes, dashboardStats, targetExam]);

  // Periodic timer tracker for timeSpent & weeklyActivity
  useEffect(() => {
    const timer = setInterval(() => {
      setDashboardStats(prev => {
        const hIncrement = 1 / 60; // 1 minute in hours
        const todayIndex = (new Date().getDay() + 6) % 7; // Map 0 (Sun) to 6, 1 (Mon) to 0, etc.
        const newWeekly = [...prev.weeklyActivity];
        if (newWeekly[todayIndex]) {
          newWeekly[todayIndex] = { ...newWeekly[todayIndex], hours: newWeekly[todayIndex].hours + hIncrement };
        }

        return {
          ...prev,
          timeSpent: prev.timeSpent + hIncrement,
          weeklyActivity: newWeekly
        };
      });
    }, 60000); // Check every minute
    return () => clearInterval(timer);
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleNewChat = () => {
    setMessages([]);
    setCurrentSessionId(null);
    setActiveContext('New Session');
    setCurrentView('chat');
    setSuggestions([]);
  };

  const handleSelectItem = (item: string) => {
    setActiveContext(item);
    if (item === 'New Session') {
      handleNewChat();
    } else if (item === 'Search Notes') {
      setCurrentView('search');
    } else if (item === 'Study Materials') {
      setCurrentView('materials');
    } else if (item === 'Flashcards') {
      setCurrentView('flashcards');
    } else if (item === 'Resources') {
      setCurrentView('resources');
    } else if (item === 'Viva Mode') {
      setCurrentView('viva');
    } else if (item === 'Study Planner') {
      setCurrentView('planner');
    } else if (item === 'Dashboard') {
      setCurrentView('dashboard');
    }
  };

  const handleSelectSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setActiveContext(session.activeContext);
      setCurrentView('chat');
      setSuggestions([]);
    }
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (currentSessionId === sessionId) {
      handleNewChat();
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      localStorage.clear();
      setIsAuthenticated(false);
      setIsSettingsOpen(false);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const addXP = (amount: number) => {
    setXp(prev => {
      const newXp = prev + amount;
      const required = level * 500;
      if (newXp >= required) {
        setLevel(l => l + 1);
        return newXp - required;
      }
      return newXp;
    });
  };

  const saveToNotes = (title: string, content: string) => {
    const newNote = {
      id: Date.now().toString(),
      title,
      content,
      timestamp: Date.now()
    };
    setStudyNotes(prev => [newNote, ...prev]);
  };

  const deleteNote = (noteId: string) => {
    if (window.confirm("Are you sure you want to delete this note?")) {
      setStudyNotes(prev => prev.filter(n => n.id !== noteId));
    }
  };

  const generateSuggestions = async (lastResponse: string) => {
    try {
      const prompt = `Based on your previous explanation: "${lastResponse.slice(0, 300)}...", generate 3 short (max 6 words each), relevant study follow-up questions for the student. Output ONLY a JSON array of strings. No keys, no markdown.`;
      const systemPrompt = "You are a helpful study coach providing quick follow-up suggestions. Output ONLY JSON.";

      const responseStream = await streamChatResponse([], [{ text: prompt }], activeContext, mode, systemPrompt);
      let fullResponse = "";
      for await (const chunk of responseStream) {
        fullResponse += chunk;
      }

      const cleaned = fullResponse.replace(/```json/g, '').replace(/```/g, '').trim();
      const newSuggestions = JSON.parse(cleaned);
      if (Array.isArray(newSuggestions)) {
        setSuggestions(newSuggestions.slice(0, 3));
      }
    } catch (err) {
      console.error("Failed to generate suggestions:", err);
      // Fallback suggestions
      setSuggestions(["Explain more", "Give an example", "Test my knowledge"]);
    }
  };

  const handleUpdateSettings = (newName: string, newMode: string) => {
    setUserName(newName);
    setMode(newMode);
    localStorage.setItem('user-name', newName);
    localStorage.setItem('chat-mode', newMode);
    localStorage.setItem('chat-compact', String(compactMode));
    localStorage.setItem('chat-fontsize', fontSize);
    setIsSettingsOpen(false);
  };

  const handleClearAllSessions = () => {
    if (window.confirm("Are you sure you want to delete ALL chat history? This cannot be undone.")) {
      setSessions([]);
      handleNewChat();
      localStorage.removeItem('chat-sessions');
      setIsSettingsOpen(false);
    }
  };

  const handleSendMessage = async (text: string, files: FileAttachment[]) => {
    const userParts: ChatPart[] = [];
    if (text.trim()) userParts.push({ text: text.trim() });

    // Handle files: text content goes to text parts as hidden context, images also go to inline_data
    files.forEach(file => {
      if (file.extractedText) {
        userParts.push({
          text: `[DOCUMENT/IMAGE CONTENT: ${file.name}]\n${file.extractedText}`,
          isContext: true // Mark as hidden context
        });
      } else if (file.type === 'application/pdf') {
        // If extraction failed for PDF
        userParts.push({
          text: `[System: Attempted to process ${file.name} but extraction failed. Only the filename was provided.]`,
          isContext: true
        });
      }

      if (file.type.startsWith('image/')) {
        userParts.push({
          inline_data: {
            mime_type: file.type,
            data: file.base64
          }
        });
      }
    });

    // Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      parts: userParts
    };

    // Store reference to the first user text for title generation
    const firstUserText = text.trim();

    // Map existing history to Gemini Content Format
    const history: Content[] = messages.filter(m => !m.isStreaming).map(m => ({
      role: m.role,
      parts: m.parts.map(p => {
        if (p.text) return { text: p.text };
        if (p.inline_data) return { inline_data: p.inline_data };
        return { text: '' };
      })
    }));

    setMessages((prev) => [...prev, userMessage]);
    setIsTyping(true);
    setSuggestions([]); // Clear old suggestions

    try {
      const responseStream = await streamChatResponse(history, userParts, activeContext, mode);

      setIsTyping(false);
      const botMessageId = (Date.now() + 1).toString();
      let streamedResponse = "";

      // Add empty message to start streaming into
      setMessages((prev) => [...prev, {
        id: botMessageId,
        role: 'assistant',
        parts: [{ text: '' }],
        isStreaming: true
      }]);

      for await (const chunk of responseStream) {
        // Introduced an artificial delay to make the reading experience feel more natural
        // since the API returns chunks extremely fast.
        await new Promise(r => setTimeout(r, 20)); 
        streamedResponse += chunk;
        setMessages((prev) =>
          prev.map(msg =>
            msg.id === botMessageId
              ? { ...msg, parts: [{ text: streamedResponse }] }
              : msg
          )
        );
      }

      // Mark as done streaming
      const finalBotMessage: Message = {
        id: botMessageId,
        role: 'assistant',
        parts: [{ text: streamedResponse }],
        isStreaming: false
      };

      setMessages((prev) =>
        prev.map(msg =>
          msg.id === botMessageId
            ? finalBotMessage
            : msg
        )
      );

      // SAVE CHAT 🔥 (as requested by user)
      if (firstUserText) {
        saveChat(firstUserText, streamedResponse).catch(err => 
          console.error("Failed to save chat to firestore", err)
        );
      }

      // Update or create session
      setSessions(prev => {
        const updatedMessages = [...messages, userMessage, finalBotMessage];

        if (currentSessionId) {
          return prev.map(s =>
            s.id === currentSessionId
              ? { ...s, messages: updatedMessages, lastUpdated: Date.now() }
              : s
          ).sort((a, b) => b.lastUpdated - a.lastUpdated);
        } else {
          // Generate a smart title for the new session
          // We'll use a high-quality slice for immediate feedback, 
          // and the AI-style title will happen in a future turn if expanded.
          const cleanTitle = stripMarkdown(firstUserText);
          const smartTitle = cleanTitle.length > 30 ? cleanTitle.slice(0, 30) + '...' : (cleanTitle || 'New Session');

          const newSessionId = Date.now().toString();
          setCurrentSessionId(newSessionId);
          return [{
            id: newSessionId,
            title: smartTitle,
            messages: updatedMessages,
            activeContext,
            lastUpdated: Date.now()
          }, ...prev];
        }
      });

      // Generate suggestions in background
      generateSuggestions(streamedResponse);

    } catch (err) {
      const error = err as Error & { status?: number };

      console.error(err);
      setIsTyping(false);

      let errorMessage = "I'm having trouble connecting to Groq right now.";
      if (error.message?.includes("VITE_GROQ_API_KEY")) {
        errorMessage = "Missing `VITE_GROQ_API_KEY` in `.env`. Please add it and restart the server.";
      } else if (error.message?.includes("invalid_api_key") || error.status === 401) {
        errorMessage = "Your Groq API key is invalid or has expired. Please get a new key from https://console.groq.com/keys, update your `.env` file with the new `VITE_GROQ_API_KEY`, and restart your server.";
      } else if (error.status === 429 || error.message?.includes("429") || error.message?.includes("rate_limit")) {
        errorMessage = "The Groq API rate limit has been exceeded. Please wait a moment or check your account.";
      } else if (error.message) {
        errorMessage = `Groq Error: ${error.message}`;
      }

      setMessages((prev) => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        parts: [{ text: errorMessage }],
        isStreaming: false
      }]);
    }
  };

  const handleGenerateFlashcards = async (prompt: string, contextNote?: string) => {
    const history: Content[] = messages.filter(m => !m.isStreaming).map(m => ({
      role: m.role,
      parts: m.parts.map(p => {
        if (p.text) return { text: p.text };
        if (p.inline_data) return { inline_data: p.inline_data };
        return { text: '' };
      })
    }));

    let requestText = prompt;
    if (contextNote) {
      requestText = `Here is a study note:\n\`\`\`\n${contextNote}\n\`\`\`\n${prompt}`;
    }

    const responseStream = await streamChatResponse(history, [{ text: requestText }], activeContext, mode);
    let fullResponse = "";
    for await (const chunk of responseStream) {
      fullResponse += chunk;
    }
    return fullResponse;
  };


  const incrementFlashcardsDone = () => setDashboardStats((p: DashboardStats) => ({ ...p, flashcardsDone: p.flashcardsDone + 1 }));
  const incrementTopicsMastered = () => setDashboardStats((p: DashboardStats) => ({ ...p, topicsMastered: p.topicsMastered + 1 }));
  const incrementVivaSessions = () => setDashboardStats((p: DashboardStats) => ({ ...p, vivaSessions: p.vivaSessions + 1 }));

  const renderContent = () => {
    switch (currentView) {
      case 'search':
        return <SearchView sessions={sessions} notes={studyNotes} onSelectSession={handleSelectSession} onDeleteNote={deleteNote} onDeleteSession={handleDeleteSession} />;
      case 'materials':
        return <MaterialsView sessions={sessions} />;
      case 'flashcards':
        return (
          <FlashcardsView
            currentSessionId={currentSessionId}
            currentSessionTitle={sessions.find(s => s.id === currentSessionId)?.title || "New Session"}
            messages={messages}
            notes={studyNotes}
            onGenerateFlashcards={handleGenerateFlashcards}
            addXP={addXP}
            onFlashcardMastered={incrementFlashcardsDone}
            onExamCompleted={incrementTopicsMastered}
          />
        );
      case 'resources':
        return <ResourcesView />;
      case 'viva':
        return <VivaView mode={mode} addXP={addXP} onVivaCompleted={incrementVivaSessions} />;
      case 'planner':
        return <PlannerView mode={mode} setTargetExam={setTargetExam} />;
      case 'dashboard':
        return <DashboardView xp={xp} level={level} stats={dashboardStats} />;
      case 'chat':
      default:
        return (
          <>
            <div className={`chat-messages ${compactMode ? 'compact' : ''} font-${fontSize}`}>
              {messages.length === 0 ? (
                <div className="empty-state">
                  <h1>
                    {activeContext === 'New Session'
                      ? 'How can I help you study today?'
                      : `Let's focus on ${activeContext}`}
                  </h1>
                  <p>Ask a question, brainstorm an idea, or summarize a topic.</p>
                </div>
              ) : (
                messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    role={msg.role}
                    parts={msg.parts}
                    isStreaming={msg.isStreaming}
                    userName={userName}
                    onSaveAsNote={(content) => saveToNotes(sessions.find(s => s.id === currentSessionId)?.title || 'Study Note', content)}
                  />
                ))
              )}
              {isTyping && (
                <div className="message-wrapper bot">
                  <div style={{ marginRight: '12px', marginTop: '12px', color: 'var(--text-secondary)' }}>
                    {/* Bot Icon */}
                    <Bot size={24} />
                  </div>
                  <div className="message-bubble">
                    <div className="typing-dots">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="input-area-container">
              <ChatInput
                onSendMessage={handleSendMessage}
                disabled={isTyping}
                suggestions={suggestions}
              />
            </div>
          </>
        );
    }
  };

  if (authLoading) {
    return <div className="auth-container"><span className="auth-loader"></span></div>;
  }

  if (!isAuthenticated) {
    return <AuthView onLoginSuccess={(name) => { setUserName(name); setIsAuthenticated(true); }} />;
  }

  return (
    <div className={`app-container ${!sidebarOpen ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        onNewChat={handleNewChat}
        isOpen={sidebarOpen}
        activeItem={activeContext}
        onSelectItem={handleSelectItem}
        sessions={sessions}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        currentSessionId={currentSessionId}
        userName={userName}
        onLogout={handleLogout}
        onOpenSettings={() => setIsSettingsOpen(true)}
        currentView={currentView}
        onToggleSidebar={toggleSidebar}
      />

      <div className="main-view">
        <div className="app-header">
          <div className="header-left">
            {!sidebarOpen && (
              <button className="sidebar-icon-btn reveal-btn" onClick={toggleSidebar}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><line x1="9" x2="9" y1="3" y2="21" /></svg>
              </button>
            )}
            <div className="model-selector">
            </div>
          </div>
          <div className="app-header-actions">
          </div>
        </div>

        {renderContent()}
      </div>

      {isSettingsOpen && (
        <div className="modal-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Profile Settings</h2>
              <button className="close-btn" onClick={() => setIsSettingsOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="setting-item">
                <label>Display Name</label>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>
              <div className="setting-item">
                <label>Study Mode</label>
                <div className="persona-selector">
                  <button
                    className={`persona-btn ${mode === 'normal' ? 'active' : ''}`}
                    onClick={() => setMode('normal')}
                  >
                    Normal
                  </button>
                  <button
                    className={`persona-btn ${mode === 'beginner' ? 'active' : ''}`}
                    onClick={() => setMode('beginner')}
                  >
                    Beginner
                  </button>
                  <button
                    className={`persona-btn ${mode === 'exam' ? 'active' : ''}`}
                    onClick={() => setMode('exam')}
                  >
                    Exam Prep
                  </button>
                  <button
                    className={`persona-btn ${mode === 'coding' ? 'active' : ''}`}
                    onClick={() => setMode('coding')}
                  >
                    Coding
                  </button>
                </div>
              </div>

              <div className="setting-item">
                <label>Appearance</label>
                <div className="options-grid">
                  <button
                    className={`option-btn ${compactMode ? 'active' : ''}`}
                    onClick={() => setCompactMode(!compactMode)}
                  >
                    Compact Mode
                  </button>
                </div>
              </div>

              <div className="setting-item">
                <label>Font Size</label>
                <div className="persona-selector">
                  <button
                    className={`persona-btn ${fontSize === 'small' ? 'active' : ''}`}
                    onClick={() => setFontSize('small')}
                  >
                    Small
                  </button>
                  <button
                    className={`persona-btn ${fontSize === 'medium' ? 'active' : ''}`}
                    onClick={() => setFontSize('medium')}
                  >
                    Medium
                  </button>
                  <button
                    className={`persona-btn ${fontSize === 'large' ? 'active' : ''}`}
                    onClick={() => setFontSize('large')}
                  >
                    Large
                  </button>
                </div>
              </div>

              <div className="setting-item">
                <label>Data Management</label>
                <button className="danger-ghost-btn" onClick={handleClearAllSessions}>
                  Clear All Chat Sessions
                </button>
              </div>

              <div className="setting-item">
                <label>Model Configuration</label>
                <div className="account-info">
                  <Bot size={20} className="profile-icon" />
                  <div className="user-details">
                    <span className="user-name">Groq Llama 3.3</span>
                    <span className="user-email">Active Inference Engine</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="primary-btn" onClick={() => handleUpdateSettings(userName, mode)}>
                Save Changes
              </button>
              <button className="ghost-btn logout-btn" onClick={handleLogout}>
                <LogOut size={16} />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {targetExam && (
        <div className="target-exam-widget" title="Your Target Exam">
          <div className="icon-container">
            <Calendar size={20} />
          </div>
          <div className="target-details">
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Target Exam</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{targetExam.date} • {targetExam.title.length > 20 ? targetExam.title.substring(0, 20) + '...' : targetExam.title}</div>
          </div>
          <button 
            onClick={() => setTargetExam(null)} 
            style={{ 
              background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer',
              marginLeft: '8px', padding: '4px', display: 'flex', alignItems: 'center'
            }}
            title="Clear Exam"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
