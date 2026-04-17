import { useState, useEffect } from 'react';
import { Sparkles, ArrowLeft, ArrowRight, RotateCw, Trash2, Library, GraduationCap } from 'lucide-react';
import { ExamQuiz } from './ExamQuiz';

interface Flashcard {
    id: string;
    front: string;
    back: string;
    sessionTitle?: string;
    timestamp: number;
    mastery?: 'known' | 'unknown';
}

const DEFAULT_FLASHCARDS: Flashcard[] = [
    // C Language
    { id: 'c1', front: "What is a NULL pointer in C?", back: "A pointer that does not point to any valid memory location, usually assigned a value of 0. It's used to indicate that the pointer is 'empty' or doesn't have a target yet.", sessionTitle: "C Fundamentals", timestamp: Date.now() },
    { id: 'c2', front: "Explain 'static' keyword in C.", back: "When used with a variable inside a function, it preserves the variable's value between function calls. When used with a global variable/function, it limits its scope to the file in which it is defined.", sessionTitle: "C Fundamentals", timestamp: Date.now() },
    
    // C++
    { id: 'cpp1', front: "What is a Virtual Function in C++?", back: "A member function in a base class that you expect to redefine in derived classes. It ensures that the correct function is called for an object, regardless of the type of reference/pointer used.", sessionTitle: "C++ OOP", timestamp: Date.now() },
    { id: 'cpp2', front: "Difference between struct and class in C++?", back: "Members of a struct are public by default; members of a class are private by default. In modern C++, they are otherwise identical.", sessionTitle: "C++ OOP", timestamp: Date.now() },
    
    // DSA
    { id: 'dsa1', front: "Time Complexity of Binary Search?", back: "O(log n). Since the algorithm halves the searchable area at each step, it grows logarithmically with the number of elements.", sessionTitle: "DSA Mastery", timestamp: Date.now() },
    { id: 'dsa2', front: "What is a Linked List?", back: "A linear data structure where each element (node) is a separate object containing data and a reference (link) to the next node in the sequence.", sessionTitle: "DSA Mastery", timestamp: Date.now() },
    
    // Python
    { id: 'py1', front: "What are Python Decorators?", back: "Functions that modify the behavior of another function or class without permanently modifying its source code.", sessionTitle: "Python Advanced", timestamp: Date.now() },
    { id: 'py2', front: "Explain list comprehension.", back: "A concise way to create lists using a single line of code: [expression for item in iterable if condition].", sessionTitle: "Python Advanced", timestamp: Date.now() },
    
    // Java
    { id: 'jv1', front: "What is JVM (Java Virtual Machine)?", back: "An abstract machine that provides a runtime environment in which Java bytecode can be executed. It's the core of Java's 'Write Once, Run Anywhere' capability.", sessionTitle: "Java Core", timestamp: Date.now() },
    { id: 'jv2', front: "What is 'final' keyword in Java?", back: "Used to restrict the user: final variable (cannot change), final method (cannot override), final class (cannot inherit).", sessionTitle: "Java Core", timestamp: Date.now() },
    
    // DBMS
    { id: 'db1', front: "What is a Primary Key?", back: "A unique identifier for each record in a database table. It cannot contain NULL values and must be unique across the entire table.", sessionTitle: "DBMS Basics", timestamp: Date.now() },
    { id: 'db2', front: "What are ACID properties?", back: "Atomicity (all or nothing), Consistency (preserves data rules), Isolation (independent transactions), Durability (permanent changes).", sessionTitle: "DBMS Basics", timestamp: Date.now() }
];

interface FlashcardsViewProps {
    currentSessionId: string | null;
    currentSessionTitle: string;
    messages: { id: string; role: string; parts: { text?: string }[] }[];
    notes?: { id: string; title: string; content: string }[];
    onGenerateFlashcards: (prompt: string, contextNote?: string) => Promise<string>;
    addXP: (amount: number) => void;
    onFlashcardMastered: () => void;
    onExamCompleted: () => void;
}

export function FlashcardsView({ 
    currentSessionTitle, 
    messages, 
    notes = [],
    onGenerateFlashcards,
    addXP,
    onFlashcardMastered,
    onExamCompleted
}: FlashcardsViewProps) {
    const [flashcards, setFlashcards] = useState<Flashcard[]>(() => {
        const saved = localStorage.getItem('study-flashcards');
        return saved ? JSON.parse(saved) : DEFAULT_FLASHCARDS;
    });
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isFlipped, setIsFlipped] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    
    // Exam mode state
    const [activeTab, setActiveTab] = useState<'flashcards' | 'exams'>('flashcards');
    const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
    const [stats, setStats] = useState({ known: 0, unknown: 0 });
    const EXAM_SUBJECTS = ['C', 'C++', 'Java', 'Python', 'DSA'];

    useEffect(() => {
        const k = flashcards.filter(c => c.mastery === 'known').length;
        const u = flashcards.filter(c => c.mastery === 'unknown').length;
        setStats({ known: k, unknown: u });
    }, [flashcards]);

    useEffect(() => {
        localStorage.setItem('study-flashcards', JSON.stringify(flashcards));
    }, [flashcards]);

    const [selectedNote, setSelectedNote] = useState<string | null>(null);

    const handleGenerate = async () => {
        if (messages.length === 0 && !selectedNote) return;
        
        setIsGenerating(true);
        try {
            const prompt = "Generate exactly 5 flashcards based on the preceding chat conversation or the provided note. Output the result ONLY as a JSON array of objects, each with 'front' and 'back' properties. Do not include any other text or markdown tags. Example: [{\"front\": \"Q1\", \"back\": \"A1\"}]";
            const responseText = await onGenerateFlashcards(prompt, selectedNote || undefined);
            
            const jsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
            const newCardsData = JSON.parse(jsonStr);
            
            const newCards: Flashcard[] = newCardsData.map((card: { front: string; back: string }) => ({
                id: Math.random().toString(36).substr(2, 9),
                front: card.front,
                back: card.back,
                sessionTitle: selectedNote ? 'From Note' : currentSessionTitle,
                timestamp: Date.now()
            }));

            setFlashcards(prev => [...newCards, ...prev]);
            setCurrentIndex(0);
            setIsFlipped(false);
            setSelectedNote(null);
        } catch (err) {
            console.error("Failed to generate flashcards:", err);
            alert("Could not generate cards. Ensure the current chat or note has enough content. The AI must return valid JSON.");
        } finally {
            setIsGenerating(false);
        }
    };

    const nextCard = () => {
        setIsFlipped(false);
        setCurrentIndex((prev) => (prev + 1) % flashcards.length);
    };

    const prevCard = () => {
        setIsFlipped(false);
        setCurrentIndex((prev) => (prev - 1 + flashcards.length) % flashcards.length);
    };

    const deleteCard = (id: string) => {
        setFlashcards(prev => prev.filter(c => c.id !== id));
        if (currentIndex >= flashcards.length - 1) {
            setCurrentIndex(Math.max(0, flashcards.length - 2));
        }
    };

    const markMastery = (mastery: 'known' | 'unknown') => {
        const updatedCards = [...flashcards];
        updatedCards[currentIndex] = { ...updatedCards[currentIndex], mastery };
        setFlashcards(updatedCards);
        
        if (mastery === 'known') {
            addXP(10); // Reward for mastering a card
            onFlashcardMastered();
        }

        // Auto-advance after small delay
        setTimeout(() => {
            nextCard();
        }, 400);
    };

    return (
        <div className="view-container">
            <div className="view-header">
                <div className="header-flex" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                        <h1>Study Center</h1>
                        <p>Generate study cards or test your knowledge with mock exams.</p>
                    </div>
                    
                    <div className="view-tabs" style={{ display: 'flex', gap: '0.5rem', background: 'var(--bg-secondary)', padding: '0.25rem', borderRadius: '8px' }}>
                        <button 
                            className={`tab-btn ${activeTab === 'flashcards' ? 'active' : ''}`}
                            onClick={() => { setActiveTab('flashcards'); setSelectedSubject(null); }}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: '6px', border: 'none', cursor: 'pointer', background: activeTab === 'flashcards' ? 'var(--bg-primary)' : 'transparent', color: activeTab === 'flashcards' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: activeTab === 'flashcards' ? 600 : 400, boxShadow: activeTab === 'flashcards' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                        >
                            <Library size={16} /> Flashcards
                        </button>
                        <button 
                            className={`tab-btn ${activeTab === 'exams' ? 'active' : ''}`}
                            onClick={() => { setActiveTab('exams'); }}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: '6px', border: 'none', cursor: 'pointer', background: activeTab === 'exams' ? 'var(--bg-primary)' : 'transparent', color: activeTab === 'exams' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: activeTab === 'exams' ? 600 : 400, boxShadow: activeTab === 'exams' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                        >
                            <GraduationCap size={16} /> Mock Exams
                        </button>
                    </div>

                    {activeTab === 'flashcards' && (
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            {notes.length > 0 && (
                                <select 
                                    style={{ padding: '0.6rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', outline: 'none' }}
                                    onChange={(e) => {
                                        const note = notes.find(n => n.id === e.target.value);
                                        setSelectedNote(note ? note.content : null);
                                    }}
                                >
                                    <option value="">Select Note to Convert</option>
                                    {notes.map(n => <option key={n.id} value={n.id}>{n.title}</option>)}
                                </select>
                            )}
                            <button 
                                className={`action-btn primary ${isGenerating ? 'loading' : ''}`}
                                onClick={handleGenerate}
                                disabled={isGenerating || (messages.length === 0 && !selectedNote)}
                            >
                                <Sparkles size={16} />
                                <span>{isGenerating ? 'Generating...' : selectedNote ? 'Generate from Note' : 'Generate from Chat'}</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="tab-content" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {activeTab === 'flashcards' ? (
                    <div className="flashcards-content">
                        {flashcards.length > 0 ? (
                            <div className="study-area">
                                <div className={`flashcard ${isFlipped ? 'flipped' : ''}`} onClick={() => setIsFlipped(!isFlipped)}>
                                    <div className="card-face card-front">
                                        <div className="card-label">FRONT</div>
                                        <div className="card-text">{flashcards[currentIndex].front}</div>
                                        <div className="card-hint">
                                            <RotateCw size={14} /> Click to flip
                                        </div>
                                    </div>
                                    <div className="card-face card-back">
                                        <div className="card-label">BACK</div>
                                        <div className="card-text">{flashcards[currentIndex].back}</div>
                                        <div className="card-hint">
                                            <RotateCw size={14} /> Click to flip back
                                        </div>
                                    </div>
                                </div>

                                <div className="study-controls">
                                    <button className="control-btn" onClick={prevCard}>
                                        <ArrowLeft size={20} />
                                    </button>
                                    
                                    <div className="mastery-btns" style={{ display: 'flex', gap: '1rem' }}>
                                        <button 
                                            className={`mastery-btn unknown ${flashcards[currentIndex].mastery === 'unknown' ? 'active' : ''}`}
                                            onClick={(e) => { e.stopPropagation(); markMastery('unknown'); }}
                                            style={{ padding: '0.75rem 1.5rem', borderRadius: '30px', border: '1px solid #ef4444', background: flashcards[currentIndex].mastery === 'unknown' ? '#ef4444' : 'transparent', color: flashcards[currentIndex].mastery === 'unknown' ? 'white' : '#ef4444', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                                        >
                                            Don't Know
                                        </button>
                                        <button 
                                            className={`mastery-btn known ${flashcards[currentIndex].mastery === 'known' ? 'active' : ''}`}
                                            onClick={(e) => { e.stopPropagation(); markMastery('known'); }}
                                            style={{ padding: '0.75rem 1.5rem', borderRadius: '30px', border: '1px solid #10b981', background: flashcards[currentIndex].mastery === 'known' ? '#10b981' : 'transparent', color: flashcards[currentIndex].mastery === 'known' ? 'white' : '#10b981', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                                        >
                                            I Know
                                        </button>
                                    </div>

                                    <button className="control-btn" onClick={nextCard}>
                                        <ArrowRight size={20} />
                                    </button>
                                </div>
                                
                                <div style={{ textAlign: 'center', marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                                    Progress: {currentIndex + 1} / {flashcards.length} | 
                                    <span style={{ color: '#10b981', marginLeft: '0.5rem' }}>Mastered: {stats.known}</span> | 
                                    <span style={{ color: '#ef4444', marginLeft: '0.5rem' }}>To Review: {stats.unknown}</span>
                                </div>
                                
                                <div className="card-meta">
                                    <p>Created from: {flashcards[currentIndex].sessionTitle || 'New Session'}</p>
                                    <button className="delete-btn" onClick={() => deleteCard(flashcards[currentIndex].id)}>
                                        <Trash2 size={14} />
                                        <span>Delete Card</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="empty-state">
                                <Sparkles size={48} strokeWidth={1} />
                                <h3>Create your first cards</h3>
                                <p>Use the "Generate from Chat" button or restore our curated study notes.</p>
                                <button 
                                    className="action-btn outline" 
                                    style={{ marginTop: '1rem' }}
                                    onClick={() => setFlashcards(DEFAULT_FLASHCARDS)}
                                >
                                    Load Curated Notes
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    // EXAMS TAB CONTENT
                    <div className="exams-content">
                        {selectedSubject ? (
                            <ExamQuiz key={selectedSubject} subject={selectedSubject} onClose={() => setSelectedSubject(null)} onComplete={onExamCompleted} />
                        ) : (
                            <div className="subject-selector">
                                <h2 style={{ marginBottom: '1.5rem', fontWeight: 600 }}>Select a subject to start the mock exam</h2>
                                <div className="grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                                    {EXAM_SUBJECTS.map((sub) => (
                                        <button 
                                            key={sub}
                                            onClick={() => setSelectedSubject(sub)}
                                            style={{
                                                padding: '2rem',
                                                borderRadius: '12px',
                                                border: '1px solid var(--border-color)',
                                                background: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '1.25rem',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                gap: '1rem'
                                            }}
                                            onMouseOver={(e) => {
                                                e.currentTarget.style.borderColor = 'var(--brand-primary)';
                                                e.currentTarget.style.transform = 'translateY(-2px)';
                                            }}
                                            onMouseOut={(e) => {
                                                e.currentTarget.style.borderColor = 'var(--border-color)';
                                                e.currentTarget.style.transform = 'translateY(0)';
                                            }}
                                        >
                                            <GraduationCap size={32} style={{ color: 'var(--brand-primary)' }} />
                                            {sub} Exam
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

