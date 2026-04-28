import { ExternalLink, Bookmark, Globe, FileText, Video, Save, Search } from 'lucide-react';
import { useState, useEffect } from 'react';

interface Resource {
    id: string;
    title: string;
    type: 'article' | 'video' | 'website' | 'doc';
    url: string;
    description: string;
    category: string;
    savedDate: number;
    isFavorite?: boolean;
}

export function ResourcesView() {
    const [resources, setResources] = useState<Resource[]>(() => {
        const saved = localStorage.getItem('study-resources');
        return saved ? JSON.parse(saved) : [
            {
                id: '1',
                title: 'Data Structures & Algorithms',
                type: 'website',
                url: 'https://www.geeksforgeeks.org/data-structures/',
                description: 'Comprehensive tutorials and practice problems for DSA.',
                category: 'Algorithms',
                savedDate: Date.now()
            },
            {
                id: '2',
                title: 'Learn C++',
                type: 'website',
                url: 'https://www.learncpp.com/',
                description: 'The best free website to learn C++ programming from scratch.',
                category: 'C++',
                savedDate: Date.now()
            },
            {
                id: '3',
                title: 'Java Guide (Baeldung)',
                type: 'website',
                url: 'https://www.baeldung.com/get-started-with-java',
                description: 'In-depth Java tutorials covering core concepts and frameworks.',
                category: 'Java',
                savedDate: Date.now()
            },
            {
                id: '4',
                title: 'Real Python',
                type: 'website',
                url: 'https://realpython.com/',
                description: 'High-quality Python tutorials for every skill level.',
                category: 'Python',
                savedDate: Date.now()
            },
            {
                id: '5',
                title: 'PostgreSQL Tutorial',
                type: 'doc',
                url: 'https://www.postgresql.org/docs/',
                description: 'The official documentation for one of the most advanced open-source databases.',
                category: 'DBMS',
                savedDate: Date.now()
            },
            {
                id: '6',
                title: 'VisuAlgo',
                type: 'video',
                url: 'https://visualgo.net/en',
                description: 'Visualizing data structures and algorithms through animation.',
                category: 'Visualization',
                savedDate: Date.now()
            }
        ];
    });

    const [newUrl, setNewUrl] = useState('');
    const [newTitle, setNewTitle] = useState('');
    const [newCategory, setNewCategory] = useState('General');
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('All');

    const CATEGORIES = ['All', 'General', 'Algorithms', 'C++', 'Java', 'Python', 'DBMS', 'Visualization', 'Pinned'];

    useEffect(() => {
        localStorage.setItem('study-resources', JSON.stringify(resources));
    }, [resources]);

    const addResource = () => {
        if (!newUrl || !newTitle) return;
        const newResource: Resource = {
            id: Math.random().toString(36).substr(2, 9),
            title: newTitle,
            type: 'website',
            url: newUrl.startsWith('http') ? newUrl : `https://${newUrl}`,
            description: 'Study resource',
            category: newCategory,
            savedDate: Date.now(),
            isFavorite: false
        };
        setResources([newResource, ...resources]);
        setNewUrl('');
        setNewTitle('');
    };

    const deleteResource = (id: string) => {
        setResources(resources.filter(r => r.id !== id));
    };

    const toggleFavorite = (id: string) => {
        setResources(prev => prev.map(r => 
            r.id === id ? { ...r, isFavorite: !r.isFavorite } : r
        ));
    };

    const filteredResources = resources.filter(r => {
        const matchesSearch = (r.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                              (r.category || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = activeFilter === 'All' || 
                              (activeFilter === 'Pinned' ? r.isFavorite : r.category === activeFilter);
        return matchesSearch && matchesFilter;
    });

    const getIcon = (type: string) => {
        switch (type) {
            case 'article': return <FileText size={18} />;
            case 'video': return <Video size={18} />;
            case 'website': return <Globe size={18} />;
            case 'doc': return <Bookmark size={18} />;
            default: return <ExternalLink size={18} />;
        }
    };

    return (
        <div className="view-container">
            <div className="view-header">
                <h1>Study Resources</h1>
                <p>Curated links and academic resources to help you master your subjects.</p>
            </div>

            <div className="resource-add-bar crystal-shimmer" style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '2rem' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <input
                        type="text"
                        placeholder="Resource Title"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        style={{ flex: 1, minWidth: '150px' }}
                    />
                    <select 
                        value={newCategory} 
                        onChange={(e) => setNewCategory(e.target.value)}
                        style={{ padding: '0.6rem', borderRadius: '8px', background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', minWidth: '120px' }}
                    >
                        {CATEGORIES.filter(c => c !== 'All' && c !== 'Pinned').map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input
                        type="text"
                        placeholder="https://example.com"
                        value={newUrl}
                        onChange={(e) => setNewUrl(e.target.value)}
                        style={{ flex: 1.5, minWidth: '200px' }}
                    />
                    <button onClick={addResource} className="primary-btn" style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.2rem', borderRadius: '8px' }}>
                        <Save size={16} />
                        <span>Save Resource</span>
                    </button>
                </div>
            </div>

            <div className="resource-filters" style={{ display: 'flex', gap: '1.5rem', marginBottom: '2rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
                <div className="search-bar" style={{ position: 'relative', width: '300px', display: 'flex', alignItems: 'center' }}>
                    <input 
                        type="text" 
                        placeholder="Search resources..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        style={{ 
                            width: '100%', 
                            padding: '0.6rem 1rem 0.6rem 2.5rem',
                            borderRadius: '8px',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-color)',
                            outline: 'none'
                        }}
                    />
                    <Search size={16} style={{ position: 'absolute', left: '0.75rem', opacity: 0.5 }} />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {CATEGORIES.map(cat => (
                        <button 
                            key={cat} 
                            className={`chip ${activeFilter === cat ? 'active' : ''}`}
                            onClick={() => setActiveFilter(cat)}
                            style={{ 
                                padding: '0.5rem 1rem', 
                                borderRadius: '20px', 
                                border: '1px solid var(--border-color)',
                                background: activeFilter === cat ? 'var(--brand-primary)' : 'var(--bg-secondary)',
                                color: activeFilter === cat ? 'white' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                fontSize: '0.85rem'
                            }}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            <div className="resources-grid">
                {filteredResources.map(resource => (
                    <div key={resource.id} className="resource-card" style={{ position: 'relative' }}>
                        <button 
                            onClick={() => toggleFavorite(resource.id)}
                            style={{ 
                                position: 'absolute', 
                                top: '1rem', 
                                right: '1rem', 
                                background: 'none', 
                                border: 'none', 
                                cursor: 'pointer',
                                color: resource.isFavorite ? '#ff9500' : 'var(--text-muted)'
                            }}
                        >
                            <Bookmark size={20} fill={resource.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        <div className="resource-icon-badge">
                            {getIcon(resource.type)}
                        </div>
                        <div className="resource-content">
                            <div className="resource-meta">
                                <span className="category-tag">{resource.category}</span>
                                <span className="date-tag">{new Date(resource.savedDate).toLocaleDateString()}</span>
                            </div>
                            <h3>{resource.title}</h3>
                            <p>{resource.description}</p>
                            <div className="resource-footer">
                                <a
                                    href={resource.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="visit-link"
                                >
                                    <span>Visit Resource</span>
                                    <ExternalLink size={14} />
                                </a>
                                <button
                                    className="delete-link"
                                    onClick={() => deleteResource(resource.id)}
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

