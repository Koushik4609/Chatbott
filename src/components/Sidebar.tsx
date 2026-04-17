import { Plus, Search, BookOpen, FileText, Library, PenSquare, Sidebar as SidebarIcon, MessageSquare, MoreVertical, Settings, LogOut, User, X, UserCheck, Calendar, LayoutDashboard } from 'lucide-react';
import { useState } from 'react';
import { stripMarkdown } from '../lib/utils';

interface SidebarProps {
    onNewChat: () => void;
    isOpen: boolean;
    activeItem: string;
    onSelectItem: (item: string) => void;
    sessions: {
        id: string;
        title: string;
        lastUpdated: number;
        messages?: {
            parts: {
                text?: string;
            }[];
        }[];
    }[];
    onSelectSession: (id: string) => void;
    onDeleteSession: (id: string) => void;
    currentSessionId: string | null;
    userName: string;
    onLogout: () => void;
    onOpenSettings: () => void;
    currentView: string;
    onToggleSidebar: () => void;
}

export function Sidebar({ 
    onNewChat, 
    isOpen, 
    activeItem, 
    onSelectItem, 
    sessions, 
    onSelectSession, 
    onDeleteSession,
    currentSessionId,
    userName,
    onLogout,
    onOpenSettings,
    currentView,
    onToggleSidebar
}: SidebarProps) {
    const [showProfileMenu, setShowProfileMenu] = useState(false);

    const groupSessions = () => {
        const groups: { [key: string]: SidebarProps['sessions'] } = {};
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const yesterday = today - 86400000;
        const last7Days = today - 86400000 * 7;

        sessions.forEach(session => {
            const date = session.lastUpdated;
            let label = "Older";
            if (date >= today) label = "Today";
            else if (date >= yesterday) label = "Yesterday";
            else if (date >= last7Days) label = "Previous 7 Days";

            if (!groups[label]) groups[label] = [];
            groups[label].push(session);
        });

        return groups;
    };

    const groupedSessions = groupSessions();
    const groupOrder = ["Today", "Yesterday", "Previous 7 Days", "Older"];
    return (
        <div className={`sidebar ${isOpen ? 'open' : ''}`}>
            {/* macOS window controls removed as requested */}
            <div style={{ padding: '0.5rem 1rem' }}></div>

            <div className="sidebar-top-actions">
                <button 
                    onClick={onToggleSidebar}
                    className="sidebar-icon-btn" 
                    style={{ marginLeft: '4px' }}
                >
                    <SidebarIcon size={18} strokeWidth={1.5} />
                </button>
                <button onClick={onNewChat} className="sidebar-icon-btn" style={{ marginRight: '4px' }}><PenSquare size={18} strokeWidth={1.5} /></button>
            </div>

            <div className="sidebar-menu-list">
                <button onClick={onNewChat} className={`menu-item ${activeItem === 'New Session' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><Plus size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>New Session</span>
                </button>
                <button onClick={() => onSelectItem('Search Notes')} className={`menu-item ${currentView === 'search' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><Search size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Search Notes</span>
                </button>
                <button onClick={() => onSelectItem('Study Materials')} className={`menu-item ${currentView === 'materials' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><BookOpen size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Study Materials</span>
                </button>
                <button onClick={() => onSelectItem('Flashcards')} className={`menu-item ${currentView === 'flashcards' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><FileText size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Flashcards</span>
                </button>
                <button onClick={() => onSelectItem('Resources')} className={`menu-item ${currentView === 'resources' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><Library size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Resources</span>
                </button>
                <button onClick={() => onSelectItem('Viva Mode')} className={`menu-item ${currentView === 'viva' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><UserCheck size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Viva Mode</span>
                </button>
                <button onClick={() => onSelectItem('Study Planner')} className={`menu-item ${currentView === 'planner' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><Calendar size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Study Planner</span>
                </button>
                <button onClick={() => onSelectItem('Dashboard')} className={`menu-item ${currentView === 'dashboard' ? 'active' : ''} crystal-shimmer`}>
                    <div className="icon"><LayoutDashboard size={16} strokeWidth={2} className="stroke-animate" /></div>
                    <span>Dashboard</span>
                </button>
            </div>

            <div className="history-list">
                {groupOrder.map(label => {
                    const group = groupedSessions[label];
                    if (!group || group.length === 0) return null;

                    return (
                        <div key={label} className="history-group">
                            <div className="history-label">{label}</div>
                            {group.map((session) => (
                                <div 
                                    key={session.id} 
                                    className={`history-item-container ${currentSessionId === session.id ? 'active' : ''}`}
                                >
                                    <button 
                                        onClick={() => onSelectSession(session.id)}
                                        className="history-item-btn"
                                    >
                                        <MessageSquare size={14} strokeWidth={1.5} />
                                        <div className="history-text-wrapper">
                                            <span className="history-title">{session.title}</span>
                                            {session.messages && session.messages.length > 0 && (
                                                <span className="history-preview">
                                                    {stripMarkdown(session.messages[session.messages.length - 1].parts[0]?.text || "").slice(0, 40) || "No message preview"}
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                    <button 
                                        className="delete-session-btn"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDeleteSession(session.id);
                                        }}
                                    >
                                        <X size={12} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    );
                })}
            </div>

            <div className="sidebar-footer">
                <div className="profile-trigger" onClick={() => setShowProfileMenu(!showProfileMenu)}>
                    <div className="user-avatar">{userName.slice(0, 2).toUpperCase()}</div>
                    <div className="user-info">
                        <span className="user-name">{userName}</span>
                    </div>
                    <MoreVertical size={14} className="profile-more" />
                </div>
                
                {showProfileMenu && (
                    <div className="profile-dropdown">
                        <button className="dropdown-item" onClick={onOpenSettings}>
                            <User size={14} />
                            <span>View Profile</span>
                        </button>
                        <button className="dropdown-item" onClick={onOpenSettings}>
                            <Settings size={14} />
                            <span>Settings</span>
                        </button>
                        <div className="dropdown-divider"></div>
                        <button className="dropdown-item logout" onClick={onLogout}>
                            <LogOut size={14} />
                            <span>Log out</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
