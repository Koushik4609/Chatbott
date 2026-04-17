import { useState } from 'react';
import { Calendar, Sparkles, ChevronRight, RefreshCw } from 'lucide-react';
import { streamChatResponse } from '../lib/groq';
import ReactMarkdown from 'react-markdown';
import { CustomCalendar } from './CustomCalendar';

interface PlannerViewProps {
    mode: string;
    setTargetExam: (exam: { date: string, title: string } | null) => void;
}

export function PlannerView({ mode, setTargetExam }: PlannerViewProps) {
    const [examDate, setExamDate] = useState('');
    const [subjects, setSubjects] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [plan, setPlan] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const generatePlan = async () => {
        if (!examDate || !subjects) return;

        // Save target exam to global state
        setTargetExam({ date: examDate, title: subjects });

        setIsGenerating(true);
        const prompt = `Generate a comprehensive day-wise study plan. 
        Exam Date: ${examDate}
        Subjects to cover: ${subjects}
        Mode: ${mode}
        Format the response in clear Markdown with daily goals, recommended time blocks, and break schedules. Include a 'Key Tips' section for the ${mode} mode personality.`;

        try {
            const responseStream = await streamChatResponse([], [{ text: prompt }], 'Study Planner', mode);
            
            let fullPlan = "";
            for await (const chunk of responseStream) {
                fullPlan += chunk;
                setPlan(fullPlan); // Update UI progressively
            }
        } catch (err) {
            console.error(err);
            setErrorMsg("Failed to generate plan. Please try again.");
            setPlan(null);
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="view-container" style={{ padding: '2rem', height: '100%', overflowY: 'auto' }}>
            <div className="planner-header" style={{ marginBottom: '2.5rem', textAlign: 'center', maxWidth: '800px', margin: '0 auto 3rem' }}>
                <div style={{ 
                    width: '60px', 
                    height: '60px', 
                    background: 'rgba(139, 92, 246, 0.1)', 
                    borderRadius: '16px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    color: '#8b5cf6',
                    margin: '0 auto 1.5rem'
                }}>
                    <Calendar size={32} />
                </div>
                <h1 style={{ fontSize: '2rem', marginBottom: '1rem' }}>AI Study Planner</h1>
                <p style={{ color: 'var(--text-secondary)' }}>
                    Tell us your exam date and what you need to study. We'll generate a personalized, high-intensity schedule tailored to your learning style.
                </p>
            </div>

            {!plan ? (
                <div className="planner-form" style={{ 
                    maxWidth: '600px', 
                    margin: '0 auto', 
                    background: 'var(--bg-secondary)', 
                    padding: '2.5rem', 
                    borderRadius: '24px', 
                    border: '1px solid var(--border-color)',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
                }}>
                    <div style={{ marginBottom: '2rem' }}>
                        <label style={{ display: 'block', marginBottom: '1rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Target Exam Date</label>
                        <div style={{ display: 'flex', width: '100%' }}>
                            <CustomCalendar 
                                selectedDate={examDate}
                                onSelectDate={(date) => setExamDate(date)}
                            />
                        </div>
                        {examDate && (
                            <div style={{ textAlign: 'center', marginTop: '1rem', color: 'var(--brand-primary)', fontSize: '0.9rem', fontWeight: 600 }}>
                                Selected: {new Date(examDate).toLocaleDateString(undefined, { dateStyle: 'long' })}
                            </div>
                        )}
                    </div>

                    <div style={{ marginBottom: '2.5rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Subjects & Key Topics</label>
                        <textarea 
                            value={subjects}
                            onChange={(e) => setSubjects(e.target.value)}
                            placeholder="e.g. Operating Systems (Scheduling, Memory), Data Structures (Trees, Graphs), DBMS (SQL, Normalization)..."
                            style={{
                                width: '100%',
                                padding: '1.25rem',
                                borderRadius: '12px',
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-primary)',
                                fontSize: '1rem',
                                minHeight: '150px',
                                resize: 'vertical'
                            }}
                        />
                    </div>

                    <button 
                        className={`primary-btn ${isGenerating ? 'loading' : ''}`} 
                        onClick={generatePlan}
                        disabled={isGenerating || !examDate || !subjects}
                        style={{ 
                            width: '100%', 
                            padding: '1.25rem', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            gap: '0.75rem',
                            fontSize: '1.1rem',
                            background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)'
                        }}
                    >
                        {isGenerating ? (
                            <RefreshCw size={20} className="animate-spin" />
                        ) : (
                            <Sparkles size={20} />
                        )}
                        <span>{isGenerating ? 'Generating Your Schedule...' : 'Generate Study Plan'}</span>
                    </button>
                    {errorMsg && (
                        <div style={{ color: '#ef4444', textAlign: 'center', marginTop: '1rem', fontSize: '0.9rem' }}>
                            {errorMsg}
                        </div>
                    )}
                </div>
            ) : (
                <div className="plan-display" style={{ maxWidth: '900px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <button className="ghost-btn" onClick={() => setPlan(null)}>
                                <ChevronRight size={18} style={{ transform: 'rotate(180deg)' }} />
                                Edit Details
                            </button>
                            <button className="danger-ghost-btn" onClick={() => {
                                setPlan(null);
                                setExamDate('');
                                setSubjects('');
                                setTargetExam(null);
                            }}>
                                Delete Plan
                            </button>
                        </div>
                        <button className="primary-btn outline" onClick={() => window.print()}>
                            Export PDF
                        </button>
                    </div>
                    
                    <div className="markdown-content plan-card" style={{ 
                        background: 'var(--bg-secondary)', 
                        padding: '3rem', 
                        borderRadius: '24px', 
                        border: '1px solid var(--border-color)',
                        lineHeight: '1.8'
                    }}>
                        <ReactMarkdown components={{ a: ({ href, children, ...props }) => <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a> }}>{plan}</ReactMarkdown>
                    </div>
                    
                    {isGenerating && (
                        <div style={{ textAlign: 'center', marginTop: '2rem', color: 'var(--brand-primary)' }}>
                            <RefreshCw size={24} className="animate-spin" />
                            <p style={{ marginTop: '0.5rem' }}>Streaming your personalized plan...</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
