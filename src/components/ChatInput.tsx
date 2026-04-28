import { useState, useRef, useEffect } from 'react';
import { ArrowUp, Plus, Mic, X, FileIcon, Square, Loader2 } from 'lucide-react';
import { extractTextFromPdf } from '../lib/pdf-utils';
import { transcribeAudio } from '../lib/groq';

export interface FileAttachment {
    name: string;
    type: string;
    base64: string;
    extractedText?: string;
    processed: boolean; // New: Indicates if extraction is complete
}

interface ChatInputProps {
    onSendMessage: (message: string, files: FileAttachment[]) => void;
    disabled?: boolean;
    suggestions?: string[];
}

export function ChatInput({ onSendMessage, disabled, suggestions = [] }: ChatInputProps) {
    const [input, setInput] = useState('');
    const [files, setFiles] = useState<FileAttachment[]>([]);
    const [isRecording, setIsRecording] = useState(false);
    const [isProcessingAudio, setIsProcessingAudio] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);

    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
        }
    }, [input]);

    // Feature: Stop recording if user manually clears the text
    useEffect(() => {
        if (isRecording && input === '') {
            mediaRecorderRef.current?.stop();
        }
    }, [input, isRecording]);

    const toggleRecording = async () => {
        if (isRecording) {
            mediaRecorderRef.current?.stop();
            setIsRecording(false);
        } else {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                streamRef.current = stream;
                const mediaRecorder = new MediaRecorder(stream);
                mediaRecorderRef.current = mediaRecorder;
                audioChunksRef.current = [];

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        audioChunksRef.current.push(event.data);
                    }
                };

                mediaRecorder.onstop = async () => {
                    if (streamRef.current) {
                        streamRef.current.getTracks().forEach(track => track.stop());
                        streamRef.current = null;
                    }
                    
                    let mimeType = mediaRecorderRef.current?.mimeType;
                    if (!mimeType) {
                        mimeType = navigator.userAgent.includes('Safari') && !navigator.userAgent.includes('Chrome') ? 'audio/mp4' : 'audio/webm';
                    }
                    const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
                    audioChunksRef.current = [];
                    
                    if (audioBlob.size > 0) {
                        setIsProcessingAudio(true);
                        try {
                            const params = { audioBlob };
                            const text = await transcribeAudio(params.audioBlob);
                            if (text) {
                                setInput(prev => prev + (prev && !prev.endsWith(' ') ? ' ' : '') + text.trim());
                            }
                        } catch (err) {
                            console.error("Transcription failed:", err);
                        } finally {
                            setIsProcessingAudio(false);
                        }
                    }
                };

                mediaRecorder.start(); // Start without timeslice for better cross-browser compatibility
                setIsRecording(true);
            } catch (err) {
                console.error("Failed to start recording:", err);
            }
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFiles = e.target.files;
        if (!selectedFiles) return;

        const currentFilesCount = files.length;
        const selectedFilesArray = Array.from(selectedFiles);

        // Add files to state with processed: false
        const initialFiles = selectedFilesArray.map(file => ({
            name: file.name,
            type: file.type,
            base64: '',
            processed: false
        }));
        setFiles(prev => [...prev, ...initialFiles]);

        // Process each file
        selectedFilesArray.forEach(async (file, i) => {
            const index = currentFilesCount + i;
            
            try {
                // Get base64 for visualization/vision
                const base64Promise = new Promise<string>((resolve) => {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        const b64 = (event.target?.result as string).split(',')[1];
                        resolve(b64);
                    };
                    reader.readAsDataURL(file);
                });

                const base64 = await base64Promise;
                let extractedText = undefined;

                if (file.type === 'application/pdf') {
                    try {
                        const arrayBuffer = await file.arrayBuffer();
                        extractedText = await extractTextFromPdf(new Uint8Array(arrayBuffer));
                    } catch (err) {
                        console.error("PDF Extraction Error:", err);
                        // Still mark as processed so it doesn't hang
                    }
                } else if (file.type.startsWith('image/')) {
                    try {
                        // Optimisation: Skip tesseract extraction for images unless purely text-based
                        // Just use the image base64, Groq/Gemini handles Vision perfectly via base64 later natively!
                        // Removed Tesseract entirely to prevent extreme lag issues, since Groq Vision or multi-modal models parse images natively!
                        extractedText = "Image attached. Refer to vision model."; 
                    } catch (err) {
                        console.error("Image OCR Error:", err);
                    }
                } else if (file.type.startsWith('text/')) {
                    try {
                        extractedText = await file.text();
                    } catch (err) {
                        console.error("Text Extraction Error:", err);
                    }
                }

                setFiles(prev => prev.map((f, idx) => 
                    idx === index ? { ...f, base64, extractedText, processed: true } : f
                ));
            } catch (err) {
                console.error("File processing error:", err);
                setFiles(prev => prev.map((f, idx) => 
                    idx === index ? { ...f, processed: true } : f
                ));
            }
        });

        if (fileInputRef.current) fileInputRef.current.value = ''; // Reset input
    };

    const removeFile = (index: number) => {
        setFiles(files.filter((_, i) => i !== index));
    };

    const isProcessing = files.some(f => !f.processed) || isProcessingAudio;

    const handleSubmit = (e?: React.FormEvent) => {
        e?.preventDefault();
        if ((input.trim() || files.length > 0) && !disabled && !isProcessing) {
            onSendMessage(input.trim(), files);
            setInput('');
            setFiles([]);
            if (textareaRef.current) {
                textareaRef.current.style.height = 'auto'; // Reset height
            }
            if (isRecording) {
                mediaRecorderRef.current?.stop();
            }
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
        }
    };

    const handleSuggestionClick = (suggestion: string) => {
        if (!disabled && !isProcessing) {
            onSendMessage(suggestion, []);
        }
    };

    return (
        <div className="chat-input-wrapper">
            {suggestions.length > 0 && !disabled && (
                <div className="suggestions-bar" style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', overflowX: 'auto', paddingTop: '0.75rem', paddingBottom: '0.75rem', scrollbarWidth: 'none' }}>
                    {suggestions.map((suggestion, i) => (
                        <button
                            key={i}
                            className="suggestion-chip crystal-shimmer"
                            onClick={() => handleSuggestionClick(suggestion)}
                            style={{ 
                                padding: '0.5rem 1rem', 
                                background: 'rgba(255,255,255,0.03)', 
                                border: '1px solid var(--border-color)', 
                                borderRadius: '20px', 
                                whiteSpace: 'nowrap',
                                fontSize: '0.8rem',
                                color: 'var(--text-secondary)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                fontWeight: 500,
                                outline: 'none',
                                WebkitTapHighlightColor: 'transparent'
                            }}
                        >
                            {suggestion}
                        </button>
                    ))}
                </div>
            )}
            {files.length > 0 && (
                <div className="file-previews">
                    {files.map((file, index) => (
                        <div key={index} className={`file-preview-chip ${!file.processed ? 'processing' : ''}`}>
                            {file.type.startsWith('image/') ? (
                                <div className="preview-image-container">
                                    {file.processed ? (
                                        <img src={`data:${file.type};base64,${file.base64}`} alt={file.name} />
                                    ) : (
                                        <div className="preview-loader" />
                                    )}
                                </div>
                            ) : (
                                <div className="preview-file-icon">
                                    <FileIcon size={16} className={!file.processed ? 'animate-pulse' : ''} />
                                    <span>{file.name.length > 15 ? file.name.slice(0, 12) + '...' : file.name}</span>
                                    {!file.processed && <span className="processing-text">Analyzing...</span>}
                                </div>
                            )}
                            <button type="button" className="remove-file-btn" onClick={() => removeFile(index)}>
                                <X size={12} />
                            </button>
                        </div>
                    ))}
                    {files.some(f => f.type === 'application/pdf' && f.processed) && (
                        <div style={{ display: 'flex', gap: '0.5rem', width: '100%', marginTop: '0.25rem' }}>
                            <button 
                                type="button"
                                style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem', borderRadius: '15px', background: 'var(--brand-primary)', color: 'white', border: 'none', cursor: 'pointer' }}
                                onClick={(e) => { setInput("Provide a detailed summary of this document."); handleSubmit(e); }}
                            >
                                Summarize PDF
                            </button>
                            <button 
                                type="button"
                                style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem', borderRadius: '15px', background: 'rgba(255,255,255,0.1)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', cursor: 'pointer' }}
                                onClick={(e) => { setInput("Extract the key concepts from this document and create 5 flashcards."); handleSubmit(e); }}
                            >
                                Make Flashcards
                            </button>
                        </div>
                    )}
                    {files.some(f => f.type.startsWith('image/') && f.processed && f.extractedText?.trim()) && (
                        <div style={{ display: 'flex', gap: '0.5rem', width: '100%', marginTop: '0.25rem' }}>
                            <button 
                                type="button"
                                style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem', borderRadius: '15px', background: 'var(--brand-primary)', color: 'white', border: 'none', cursor: 'pointer' }}
                                onClick={(e) => { setInput("Explain the text found in this image."); handleSubmit(e); }}
                            >
                                Explain Image Text
                            </button>
                        </div>
                    )}
                </div>
            )}
            <form className="input-box" onSubmit={handleSubmit}>
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    multiple
                    accept="image/*,application/pdf,text/*"
                />
                <button type="button" className="input-icon-btn crystal-shimmer" onClick={() => fileInputRef.current?.click()} disabled={isProcessing}>
                    <Plus size={20} className="stroke-animate" />
                </button>
                <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={isProcessing ? "Analyzing documents..." : (isRecording ? "Listening..." : "Ask anything")}
                    rows={1}
                    disabled={disabled || isProcessing}
                />
                {(input.trim().length > 0 || files.length > 0) ? (
                    <button
                        type="submit"
                        className="send-btn"
                        disabled={disabled || isProcessing}
                    >
                        <ArrowUp size={20} strokeWidth={3} className={isProcessing ? 'opacity-50' : ''} />
                    </button>
                ) : isProcessingAudio ? (
                    <button 
                        type="button" 
                        className="input-icon-btn crystal-shimmer"
                        disabled
                        title="Transcribing..."
                    >
                        <Loader2 size={18} className="animate-spin" style={{ color: 'var(--brand-primary)' }} />
                    </button>
                ) : (
                    <button 
                        type="button" 
                        className={`input-icon-btn crystal-shimmer ${isRecording ? 'recording' : ''}`}
                        onClick={toggleRecording}
                        title={isRecording ? "Stop Recording" : "Voice input"}                        disabled={isProcessing}                    >                        {isRecording ? <Square size={16} fill="var(--brand-primary)" stroke="none" className="stroke-animate" /> : <Mic size={18} className="stroke-animate" />}                    </button>                )}            </form>        </div>    );}