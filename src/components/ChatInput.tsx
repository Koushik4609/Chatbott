import { useState, useRef, useEffect } from 'react';
import { ArrowUp, Plus, Mic, X, FileIcon, Square } from 'lucide-react';
import { extractTextFromPdf } from '../lib/pdf-utils';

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

interface SpeechRecognitionConstructor {
    new (): SpeechRecognition;
}

interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    onresult: (event: SpeechRecognitionEvent) => void;
    onerror: (event: { error: string }) => void;
    onend: () => void;
    start: () => void;
    stop: () => void;
}

// Minimal types for SpeechRecognition
interface SpeechRecognitionResult {
    isFinal: boolean;
    [index: number]: { transcript: string };
}

interface SpeechRecognitionResultList {
    length: number;
    [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent {
    resultIndex: number;
    results: SpeechRecognitionResultList;
}

export function ChatInput({ onSendMessage, disabled, suggestions = [] }: ChatInputProps) {
    const [input, setInput] = useState('');
    const [files, setFiles] = useState<FileAttachment[]>([]);
    const [isRecording, setIsRecording] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const recognitionRef = useRef<SpeechRecognition | null>(null);

    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
        }
    }, [input]);

    // Feature: Stop recording if user manually clears the text
    useEffect(() => {
        if (isRecording && input === '') {
            recognitionRef.current?.stop();
            // isRecording will be set to false by recognition.onend
        }
    }, [input, isRecording]);

    // Initialize Speech Recognition
    useEffect(() => {
        const globalRef = window as unknown as { SpeechRecognition: SpeechRecognitionConstructor; webkitSpeechRecognition: SpeechRecognitionConstructor };
        const SpeechRecognition = globalRef.SpeechRecognition || globalRef.webkitSpeechRecognition;
        if (SpeechRecognition) {
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = true;
            recognitionRef.current.interimResults = false;

            recognitionRef.current.onresult = (event: SpeechRecognitionEvent) => {
                let finalTranscript = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript;
                    }
                }
                if (finalTranscript) {
                    setInput(prev => prev + (prev && !prev.endsWith(' ') ? ' ' : '') + finalTranscript);
                }
            };

            recognitionRef.current.onerror = (event: { error: string }) => {
                console.error('Speech Recognition Error:', event.error);
                setIsRecording(false);
            };

            recognitionRef.current.onend = () => {
                setIsRecording(false);
            };
        }
    }, []);

    const toggleRecording = () => {
        if (isRecording) {
            recognitionRef.current?.stop();
            setIsRecording(false);
        } else {
            try {
                recognitionRef.current?.start();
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

    const isProcessing = files.some(f => !f.processed);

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
                recognitionRef.current?.stop();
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
        <div className="input-area-wrapper">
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
                ) : (
                    <button 
                        type="button" 
                        className={`input-icon-btn crystal-shimmer ${isRecording ? 'recording' : ''}`}
                        onClick={toggleRecording}
                        title={isRecording ? "Stop Recording" : "Voice input"}
                        disabled={isProcessing}
                    >
                        {isRecording ? <Square size={16} fill="var(--brand-primary)" stroke="none" className="stroke-animate" /> : <Mic size={18} className="stroke-animate" />}
                    </button>
                )}
            </form>
        </div>
    );
}
