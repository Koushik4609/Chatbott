import { FileIcon, Download, Eye } from 'lucide-react';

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

    return (
        <div className="view-container">
            <div className="view-header">
                <h1>Study Materials</h1>
                <p>Access all the images, documents, and diagrams you've uploaded.</p>
            </div>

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
        </div>
    );
}
