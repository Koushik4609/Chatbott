import { FileIcon, Download, Eye, Brain, Sparkles, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { streamChatResponse } from '../lib/groq';
import ReactMarkdown from 'react-markdown';

interface Material {
    id: string;
    name: string;
    type: string;
    data: string;
    sessionTitle: string;
    timestamp: number;
}

interface MaterialsViewProps {
    sessions: {
        title: string;
        lastUpdated: number;
        messages: {
            parts: {
                inline_data?: {
                    mime_type: string;
                    data: string;
                };
            }[];
        }[];
    }[];
}

export function MaterialsView({ sessions }: MaterialsViewProps) {
    const [activeTab, setActiveTab] = useState<'materials' | 'learning'>('materials');
    
    // Active Learning State
    const [topic, setTopic] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [learningContent, setLearningContent] = useState<string | null>(null);

    // Extract all materials from sessions
    const materials: Material[] = [];
    
    sessions.forEach(session => {
        session.messages?.forEach((msg) => {
            msg.parts?.forEach((part) => {
                if (part.inline_data) {
                    materials.push({
                        id: Math.random().toString(36).substr(2, 9),
                        name: `Upload-${new Date(session.lastUpdated).toLocaleDateString()}`,
                        type: part.inline_data.mime_type,
                        data: part.inline_data.data,
                        sessionTitle: session.title,
                        timestamp: session.lastUpdated
                    });
                }
            });
        });
    });

    const handleDownload = (material: Material) => {
        const link = document.createElement('a');
        link.href = `data:${material.type};base64,${material.data}`;
        link.download = material.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const generateLearningContent = async () => {
        if (!topic.trim()) return;
        
        setIsGenerating(true);
        setLearningContent(null);

        const prompt = `Topic: ${topic}
        Generate an Active Learning Mode response strictly in this exact Markdown format:
        
        ### Short Explanation
        [Provide exactly a 3-line explanation of the topic]
        
        ### Key Points
        [Provide exactly 5 bullet points with the most important information]
        
        ### Practice Questions
        [Provide exactly 2 Multiple Choice Questions (MCQs) with 4 options each. Format the correct answer below each question in bold.]
        `;

        try {
            const responseStream = await streamChatResponse([], [{ text: prompt }], 'Active Learning', 'normal');
            
            let fullContent = "";
            for await (const chunk of responseStream) {
                fullContent += chunk;
                setLearningContent(fullContent);
            }
        } catch (err) {
            console.error(err);
            setLearningContent("Failed to generate content. Please try again.");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="view-container">
            <div className="view-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h1>Study Materials</h1>
                    <p>Access your files and engage in active learning.</p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', background: 'var(--bg-secondary)', padding: '0.25rem', borderRadius: '12px' }}>
                    <button 
                        className={`tab-btn ${activeTab === 'materials' ? 'active' : ''}`}
                        onClick={() => setActiveTab('materials')}
                        style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: activeTab === 'materials' ? 'var(--brand-primary)' : 'transparent', color: activeTab === 'materials' ? 'white' : 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', transition: 'all 0.2s' }}
                    >
                        <FileIcon size={16} /> Files
                    </button>
                    <button 
                        className={`tab-btn ${activeTab === 'learning' ? 'active' : ''}`}
                        onClick={() => setActiveTab('learning')}
                        style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: activeTab === 'learning' ? 'var(--brand-primary)' : 'transparent', color: activeTab === 'learning' ? 'white' : 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', transition: 'all 0.2s' }}
                    >
                        <Brain size={16} /> Active Learning
                    </button>
                </div>
            </div>

            {activeTab === 'materials' ? (
                <div className="materials-grid">
                    {materials.length > 0 ? (
                        materials.map((material) => (
                            <div key={material.id} className="material-card">
                                <div className="material-preview">
                                    {material.type.startsWith('image/') ? (
                                        <img src={`data:${material.type};base64,${material.data}`} alt={material.name} />
                                    ) : (
                                        <div className="file-icon-placeholder">
                                            <FileIcon size={40} strokeWidth={1} />
                                        </div>
                                    )}
                                </div>
                                <div className="material-info">
                                    <h3>{material.name}</h3>
                                    <p className="session-ref">From: {material.sessionTitle}</p>
                                    <div className="material-actions">
                                        <button onClick={() => handleDownload(material)} className="action-btn">
                                            <Download size={14} />
                                            <span>Download</span>
                                        </button>
                                        <button className="action-btn ghost">
                                            <Eye size={14} />
                                            <span>Preview</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="empty-state">
                            <FileIcon size={48} strokeWidth={1} />
                            <h3>No materials yet</h3>
                            <p>Upload files in a chat session to see them here.</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="active-learning-section" style={{ maxWidth: '800px', margin: '0 auto', width: '100%', paddingBottom: '2rem' }}>
                    <div className="learning-input-card crystal-shimmer" style={{ background: 'var(--bg-secondary)', padding: '2rem', borderRadius: '24px', border: '1px solid var(--border-color)', marginBottom: '2rem', boxShadow: '0 8px 32px rgba(0,0,0,0.1)' }}>
                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', color: 'var(--brand-primary)', fontSize: '1.5rem' }}>
                            <Brain size={28} /> Active Learning Mode
                        </h2>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                            Enter any topic to instantly generate a short explanation, key points, and practice MCQs.
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <input 
                                    type="text"
                                    value={topic}
                                    onChange={(e) => setTopic(e.target.value)}
                                    placeholder="e.g., DBMS -> Normalization"
                                    style={{ flex: 1, padding: '1.2rem', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '1.05rem', outline: 'none' }}
                                    onKeyDown={(e) => e.key === 'Enter' && !isGenerating && generateLearningContent()}
                                />
                                <button 
                                    className={`primary-btn ${isGenerating ? 'loading' : ''}`}
                                    onClick={generateLearningContent}
                                    disabled={isGenerating || !topic.trim()}
                                    style={{ padding: '0 2rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap', fontSize: '1.05rem' }}
                                >
                                    {isGenerating ? <RefreshCw size={20} className="animate-spin" /> : <Sparkles size={20} />}
                                    Learn Now
                                </button>
                            </div>
                        </div>
                    </div>

                    {learningContent && (
                        <div className="markdown-content learning-result" style={{ background: 'var(--bg-secondary)', padding: '2.5rem', borderRadius: '24px', border: '1px solid var(--border-color)', boxShadow: '0 8px 32px rgba(0,0,0,0.1)' }}>
                            <ReactMarkdown>{learningContent}</ReactMarkdown>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
