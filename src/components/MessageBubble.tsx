import { Bot, FileText, Copy, Check, BookmarkPlus } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import mermaid from 'mermaid';

import type { ChatPart } from '../lib/groq';

// Initialize Mermaid outside the component to avoid weird resets
mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    securityLevel: 'loose',
});

function MermaidChart({ chart }: { chart: string }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (ref.current && chart) {
            mermaid.render(`mermaid-${Math.random().toString(36).substr(2, 9)}`, chart)
                .then(result => {
                    if (ref.current) ref.current.innerHTML = result.svg;
                })
                .catch(err => {
                    console.error("Mermaid parsing error", err);
                    if (ref.current) ref.current.innerHTML = `<p style="color:var(--brand-primary)">Failed to render mind map</p><pre style="font-size:0.75rem">${chart}</pre>`;
                });
        }
    }, [chart]);

    return <div ref={ref} className="mermaid-container" style={{overflowX: 'auto', background: 'var(--bg-primary)', padding: '1rem', borderRadius: '12px'}} />;
}

export type MessageProps = {
    key?: string;
    role: 'user' | 'assistant';
    parts: ChatPart[];
    isStreaming?: boolean;
    onSaveAsNote?: (content: string) => void;
    userName?: string; // ✅ ADD THIS
}

export function MessageBubble({ role, parts, isStreaming, onSaveAsNote, userName = "User" }: MessageProps) {
    const isUser = role === 'user';
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [hasSaved, setHasSaved] = useState(false);
    
    const hasContextParts = parts.some(p => p.isContext);
    const visibleParts = parts.filter(p => !p.isContext);

    const handleCopy = (text: string, id: string) => {
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    return (
        <div className={`message-wrapper ${isUser ? 'user' : 'bot'}`}>
            {!isUser && (
                <div className="avatar-container bot">
                    <Bot size={20} strokeWidth={1.5} />
                </div>
            )}

            <div className="message-bubble">
                {hasContextParts && (
                    <div className="context-indicator">
                        <FileText size={14} />
                        <span>Document analyzed</span>
                    </div>
                )}
                {visibleParts.map((part, index) => (
                    <div key={index} className="message-part">
                        {part.text && (
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                    a({ href, children, ...props }) {
                                        return (
                                            <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
                                                {children}
                                            </a>
                                        );
                                    },
                                    code({ className, children, ...props }: React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>) {
                                        const match = /language-(\w+)/.exec(className || '');
                                        const { ref: _ref, ...rest } = props;
                                        const codeString = String(children).replace(/\n$/, '');
                                        const codeId = codeString.substring(0, 50); // Stable ID based on content

                                        if (match && match[1] === 'mermaid') {
                                            return <MermaidChart chart={codeString} />;
                                        }

                                        return match ? (
                                            <div className="code-block-container" style={{ position: 'relative' }}>
                                                <div className="code-block-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#1e1e1e', padding: '0.4rem 1rem', borderRadius: '8px 8px 0 0', border: '1px solid var(--border-color)', borderBottom: 'none', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    <span>{match[1]}</span>
                                                    <button 
                                                        onClick={() => handleCopy(codeString, codeId)}
                                                        style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                                                    >
                                                        {copiedId === codeId ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                                                        {copiedId === codeId ? 'Copied' : 'Copy'}
                                                    </button>
                                                </div>
                                                <SyntaxHighlighter
                                                    {...rest}
                                                    children={codeString}
                                                    style={vscDarkPlus}
                                                    language={match[1]}
                                                    PreTag="div"
                                                    className="code-block"
                                                    customStyle={{ margin: 0, borderRadius: '0 0 8px 8px' }}
                                                />
                                            </div>
                                        ) : (
                                            <code {...props} className={className || "inline-code"}>
                                                {children}
                                            </code>
                                        );
                                    }
                                }}
                            >
                                {part.text}
                            </ReactMarkdown>
                        )}
                        {part.inline_data && (
                            <div className="message-image">
                                <img
                                    src={`data:${part.inline_data.mime_type};base64,${part.inline_data.data}`}
                                    alt="attachment"
                                />
                            </div>
                        )}
                    </div>
                ))}
                {isStreaming && (
                    <div className="typing-dots">
                        <div className="typing-dot"></div>
                        <div className="typing-dot"></div>
                        <div className="typing-dot"></div>
                    </div>
                )}
                {!isUser && !isStreaming && onSaveAsNote && (
                    <div className="message-actions" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem', opacity: 0, transition: 'opacity 0.2s' }}>
                        <button 
                            className={`action-btn ghost ${hasSaved ? 'success' : ''}`}
                            onClick={() => {
                                const fullText = parts.map(p => p.text || '').join('\n');
                                onSaveAsNote(fullText);
                                setHasSaved(true);
                            }}
                            disabled={hasSaved}
                            style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem', gap: '0.4rem' }}
                        >
                            {hasSaved ? <Check size={14} /> : <BookmarkPlus size={14} />}
                            <span>{hasSaved ? 'Saved to Notes' : 'Save as Note'}</span>
                        </button>
                    </div>
                )}
            </div>

            {isUser && (
                <div className="avatar-container user" title={userName}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'white' }}>
                        {userName.charAt(0).toUpperCase()}
                    </span>
                </div>
            )}
        </div>
    );
}
