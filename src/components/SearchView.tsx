import { Search, MessageSquare, X, BookmarkPlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Session, Note, Message } from '../App';
import type { ChatPart } from '../lib/groq';

interface SearchViewProps {
    sessions: Session[];
    notes: Note[];
    onSelectSession: (sessionId: string) => void;
    onDeleteNote: (noteId: string) => void;
    onDeleteSession: (sessionId: string) => void;
}

export function SearchView({ sessions, notes, onSelectSession, onDeleteNote, onDeleteSession }: SearchViewProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedNote, setSelectedNote] = useState<Note | null>(null);

    const filteredSessions = sessions.filter(session => 
        (session.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        session.messages?.some((msg: Message) => 
            msg.parts?.some((part: ChatPart) => 
                part.text && part.text.toLowerCase().includes(searchTerm.toLowerCase())
            )
        )
    ).sort((a, b) => b.lastUpdated - a.lastUpdated);

    const filteredNotes = notes.filter(note => 
        (note.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (note.content || '').toLowerCase().includes(searchTerm.toLowerCase())
    ).sort((a, b) => b.timestamp - a.timestamp);

    const hasResults = filteredSessions.length > 0 || filteredNotes.length > 0;

    return (
        <div className="view-container">
            <div className="view-header">
                <h1>Search Notes</h1>
                <p>Search through your past conversations and study notes.</p>
            </div>
            
            <div className="search-bar-container">
                <div className="search-input-wrapper">
                    <Search size={20} className="search-icon" />
                    <input 
                        type="text" 
                        placeholder="Search for keywords, topics, or sessions..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        autoFocus
                    />
                </div>
            </div>

            <div className="search-results">
                {hasResults ? (
                    <div className="results-grid">
                        {/* Notes Section first because user specifically asked for them */}
                        {filteredNotes.length > 0 && (
                            <>
                                {filteredNotes.map(note => (
                                    <div 
                                        key={note.id} 
                                        className="result-card note"
                                        onClick={() => setSelectedNote(note)}
                                    >
                                        <div className="result-card-header">
                                            <BookmarkPlus size={16} color="var(--brand-primary)" />
                                            <span className="result-tag note">Saved Note</span>
                                            <button 
                                                className="delete-note-btn"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDeleteNote(note.id);
                                                }}
                                                title="Delete Note"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                            <span className="result-date">
                                                {new Date(note.timestamp).toLocaleDateString()}
                                            </span>
                                        </div>
                                        <h3>{note.title}</h3>
                                        <p className="result-context note-content">{note.content.substring(0, 100)}...</p>
                                    </div>
                                ))}
                            </>
                        )}

                        {/* Conversations Section */}
                        {filteredSessions.map(session => (
                            <div 
                                key={session.id} 
                                className="result-card"
                                onClick={() => onSelectSession(session.id)}
                            >
                                <div className="result-card-header">
                                    <MessageSquare size={16} />
                                    <span className="result-tag">Conversation</span>
                                    <button 
                                        className="delete-note-btn"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDeleteSession(session.id);
                                        }}
                                        title="Delete Conversation"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                    <span className="result-date">
                                        {new Date(session.lastUpdated).toLocaleDateString()}
                                    </span>
                                </div>
                                <h3>{session.title}</h3>
                                <p className="result-context">{session.activeContext}</p>
                            </div>
                        ))}
                    </div>
                ) : (
                    searchTerm.length > 0 ? (
                        <div className="no-results">
                            <p>No results found for "{searchTerm}"</p>
                        </div>
                    ) : (
                        <div className="search-prompt">
                            <Search size={48} strokeWidth={1} />
                            <p>Type above to start searching your study history.</p>
                        </div>
                    )
                )}
            </div>

            {selectedNote && (
                <div className="modal-overlay" onClick={() => setSelectedNote(null)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '800px', width: '90%', maxHeight: '80vh' }}>
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <BookmarkPlus size={20} color="var(--brand-primary)" />
                                <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>{selectedNote.title}</h2>
                            </div>
                            <button className="close-btn" onClick={() => setSelectedNote(null)}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="modal-body" style={{ overflowY: 'auto', padding: '1.5rem', lineHeight: '1.6' }}>
                            <div className="markdown-content">
                                <ReactMarkdown components={{ a: ({ href, children, ...props }) => <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a> }}>{selectedNote.content}</ReactMarkdown>
                            </div>
                        </div>
                        <div className="modal-footer" style={{ justifyContent: 'space-between', padding: '1rem 1.5rem' }}>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                Saved on {new Date(selectedNote.timestamp).toLocaleString()}
                            </span>
                            <button className="primary-btn" onClick={() => setSelectedNote(null)}>Done</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
