import { useState, useRef, useEffect, useCallback } from 'react';
import { UserCheck, Play, Send, AlertCircle, Mic, MicOff, Timer, Loader2, Volume2, Type } from 'lucide-react';
import { streamChatResponse, transcribeAudio, groqTextToSpeech } from '../lib/groq';
import { VRMAvatar } from './VRMAvatar';

interface VivaViewProps {
    mode: string;
    addXP: (amount: number) => void;
    onVivaCompleted: () => void;
}

interface VivaMessage {
    role: 'examiner' | 'student';
    text: string;
    display_text?: string; // Text shown in UI without tags
    score?: number; // Score given by examiner (0-10)
}

interface VivaMemory {
    topicsStudied: string[];
    weakAreas: string[];
    correctCount: number;
    incorrectCount: number;
    totalScore: number;
    questionsAnswered: number;
    lastScores: number[];
}

export function VivaView({ mode, addXP, onVivaCompleted }: VivaViewProps) {
    const [topic, setTopic] = useState('');
    const [isSessionActive, setIsSessionActive] = useState(false);
    const [messages, setMessages] = useState<VivaMessage[]>([]);
    const [currentInput, setCurrentInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [questionCount, setQuestionCount] = useState(0);
    const [feedback, setFeedback] = useState<string | null>(null);
    const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isProcessingAudio, setIsProcessingAudio] = useState(false);

    // Memory system
    const [memory, setMemory] = useState<VivaMemory>({
        topicsStudied: [],
        weakAreas: [],
        correctCount: 0,
        incorrectCount: 0,
        totalScore: 0,
        questionsAnswered: 0,
        lastScores: []
    });

    // Timer states
    const [timeLeft, setTimeLeft] = useState(60);
    const [isTimerRunning, setIsTimerRunning] = useState(false);

    // Live transcript states
    const [liveTranscriptWords, setLiveTranscriptWords] = useState<string[]>([]);
    const [currentWordIndex, setCurrentWordIndex] = useState(-1);
    const [showLiveTranscript, setShowLiveTranscript] = useState(true);

    // Live recording transcript
    const [liveRecordingText, setLiveRecordingText] = useState('');

    // Audio visualizer
    const [audioLevels, setAudioLevels] = useState<number[]>(new Array(32).fill(0));
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animationFrameRef = useRef<number | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const liveTranscriptRef = useRef<HTMLDivElement>(null);

    // Audio Recording Ref for Groq Whisper
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const streamRef = useRef<MediaStream | null>(null);

    // Word timing for highlight sync
    const wordTimerRef = useRef<NodeJS.Timeout | null>(null);
    const currentAudioRef = useRef<HTMLAudioElement | null>(null);
    const speakIdRef = useRef<number>(0);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    const formatChatbarDisplay = useCallback((text: string) => {
        let cleanText = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
        const qMatch = cleanText.match(/<question>([\s\S]*?)<\/question>/i);
        if (qMatch) {
            cleanText = qMatch[1];
        }
        return cleanText
            .replace(/<\/?(review|question|score)>/gi, '')
            .replace(/<score>[\s\S]*?<\/score>/gi, '')
            .replace(/###/g, '')
            .trim();
    }, []);

    const formatDisplay = useCallback((text: string) => {
        let cleanText = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
        // To keep transcript in sync with audio, we just strip the tags.
        return cleanText
            .replace(/<\/?(review|question|score)>/gi, '')
            .replace(/###/g, '')
            .trim();
    }, []);

    const startWordHighlight = useCallback((text: string, durationMs: number, audioObj?: HTMLAudioElement) => {
        const words = text.split(/\s+/).filter(w => w.length > 0);
        setLiveTranscriptWords(words);
        setCurrentWordIndex(-1);
        (window as any)._lastSyncIdx = -1;

        if (words.length === 0) return;

        const wordWeights = words.map(w => {
            let weight = Math.max(w.length, 3);
            if (w.endsWith(',') || w.endsWith(';')) weight += 6;
            if (w.endsWith('.') || w.endsWith('!') || w.endsWith('?')) weight += 12;
            return weight;
        });

        const totalWeight = wordWeights.reduce((acc, val) => acc + val, 0);
        
        let accumulatedTimeMs = 0;
        const wordTimings = words.map((w, i) => {
            const wordDur = (wordWeights[i] / totalWeight) * durationMs;
            const segment = { start: accumulatedTimeMs, end: accumulatedTimeMs + wordDur };
            accumulatedTimeMs += wordDur;
            return segment;
        });

        if (wordTimerRef.current) clearTimeout(wordTimerRef.current as NodeJS.Timeout);
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);

        if (audioObj) {
            // Absolute hardware polling to lock text exactly to playhead (Perfect Sync)
            const syncTranscript = () => {
                if (!audioObj || audioObj.ended || audioObj.paused) {
                    if (audioObj && audioObj.paused && !audioObj.ended && audioObj.currentTime === 0) {
                        animationFrameRef.current = requestAnimationFrame(syncTranscript);
                        return;
                    }
                    if (!audioObj || audioObj.ended) return;
                }
                
                const timeMs = audioObj.currentTime * 1000;
                let activeIdx = wordTimings.findIndex(t => timeMs >= t.start && timeMs <= t.end);
                
                // Keep the last word active if we slightly overshot the duration
                if (activeIdx === -1 && timeMs >= durationMs) activeIdx = words.length - 1;
                
                if (activeIdx !== -1 && activeIdx !== (window as any)._lastSyncIdx) {
                    (window as any)._lastSyncIdx = activeIdx;
                    setCurrentWordIndex(activeIdx);
                    (window as any).currentActiveWordText = words[activeIdx];
                    (window as any).currentWordStartTime = Date.now();
                    (window as any).currentWordDuration = wordTimings[activeIdx].end - wordTimings[activeIdx].start;
                }
                
                animationFrameRef.current = requestAnimationFrame(syncTranscript);
            };
            audioObj.onplay = () => {
               setIsSpeaking(true);
               syncTranscript();
            };
        } else {
            // Fallback interval drift for generic Web Speech API
            let index = 0;
            const nextWord = () => {
                if (index >= words.length) return;
                setCurrentWordIndex(index);
                if (words[index]) {
                    const wordMs = (wordWeights[index] / totalWeight) * durationMs;
                    (window as any).currentActiveWordText = words[index];
                    (window as any).currentWordStartTime = Date.now();
                    (window as any).currentWordDuration = wordMs;

                    index++;
                    if (index < words.length) {
                        wordTimerRef.current = setTimeout(nextWord, wordMs);
                    }
                }
            };
            nextWord();
        }
    }, []);

    const estimateSpeechDuration = useCallback((text: string, rate: number = 0.85): number => {
        const words = text.split(/\s+/).length;
        const wordsPerMinute = 150 * rate;
        return (words / wordsPerMinute) * 60 * 1000;
    }, []);

    const setupVoiceSync = (audio: HTMLAudioElement) => {
        try {
            if (!(window as any).ttsAudioContext) {
                (window as any).ttsAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
            }
            const ctx = (window as any).ttsAudioContext;
            if (ctx.state === 'suspended') ctx.resume();
            (window as any).isUsingRealPCM = true;
            
            if (!(audio as any).__hasSourceNode) {
                const source = ctx.createMediaElementSource(audio);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 64;
                source.connect(analyser);
                analyser.connect(ctx.destination);
                (audio as any).__hasSourceNode = true;
                
                const dataArray = new Uint8Array(analyser.frequencyBinCount);
                const updateLevel = () => {
                    if (audio.paused || audio.ended) {
                        (window as any).currentTtsLevel = 0;
                        return;
                    }
                    analyser.getByteFrequencyData(dataArray);
                    let sum = 0;
                    for(let i=0; i<dataArray.length; i++) sum += dataArray[i];
                    (window as any).currentTtsLevel = sum / dataArray.length / 255.0; 
                    requestAnimationFrame(updateLevel);
                };
                audio.addEventListener('play', () => {
                    updateLevel();
                });
            }
        } catch(e) {
            console.warn('AudioContext not supported or failed to connect', e);
        }
    };

    const setEmotion = (text: string) => {
        const vrm = (window as any).vrmGlobal;
        if (!vrm || !vrm.expressionManager) return;
        
        const t = text.toLowerCase();
        
        // Reset all core expressions first to avoid mixing conflicting emotions
        const emotions = ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'neutral'];
        emotions.forEach(exp => {
            try { vrm.expressionManager.setValue(exp, 0); } catch (e) {}
        });

        if (t.includes("great") || t.includes("good") || t.includes("excellent") || t.includes("perfect") || t.includes("well done") || t.includes("wow") || t.includes("nice")) {
            vrm.expressionManager.setValue("happy", 1);
        } else if (t.includes("wrong") || t.includes("poor") || t.includes("incorrect") || t.includes("struggling") || t.includes("not quite")) {
            vrm.expressionManager.setValue("sad", 0.3);
            vrm.expressionManager.setValue("angry", 0.2); // Gives a slightly concerned teacher look
        } else if (t.includes("don't worry") || t.includes("relax") || t.includes("it's okay") || t.includes("fine")) {
            vrm.expressionManager.setValue("relaxed", 1);
        } else if (t.includes("really?") || t.includes("surprise") || t.includes("oh!")) {
            vrm.expressionManager.setValue("surprised", 1);
        } else {
            vrm.expressionManager.setValue("neutral", 1);
            // Keep a very slight, friendly smile by default
            vrm.expressionManager.setValue("happy", 0.2);
        }
    };

    const speakText = useCallback(async (fullText: string) => {
        window.speechSynthesis.cancel();
        if (currentAudioRef.current) {
            currentAudioRef.current.pause();
            currentAudioRef.current.src = "";
            currentAudioRef.current = null;
        }

        // 🔥 RESET EVERYTHING
        (window as any).ttsAudioContext = null;
        (window as any).isUsingRealPCM = false;

        const currentSpeakId = ++speakIdRef.current;
        if (wordTimerRef.current) clearInterval(wordTimerRef.current);

        setIsTimerRunning(false);
        setTimeLeft(60);

        let displayBase = fullText.replace(/<think>[\s\S]*?<\/think>/gi, '');

        const cleanText = displayBase
            .replace(/<score>[\s\S]*?<\/score>/gi, '')
            .replace(/<\/?(review|question)>/gi, ' ')
            .replace(/[*#_~]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
            
        const displayText = formatDisplay(displayBase);
        const words = displayText.split(/\s+/).filter(w => w.length > 0);
        setLiveTranscriptWords(words);
        setCurrentWordIndex(-1);

        // ========== PRIORITY 1: ElevenLabs TTS (Bella Voice) ==========
        const xiApiKey = import.meta.env.VITE_ELEVENLABS_API_KEY;
        const xiVoiceId = import.meta.env.VITE_ELEVENLABS_VOICE_ID;

        if (xiApiKey && xiVoiceId && xiApiKey.trim() !== "" && xiVoiceId.trim() !== "") {
            setIsSpeaking(true);
            try {
                console.log('🎤 Attempting ElevenLabs TTS (Bella)...');
                const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${xiVoiceId}?output_format=mp3_44100_128`, {
                    method: "POST",
                    headers: {
                        "xi-api-key": xiApiKey,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        text: cleanText,
                        model_id: "eleven_multilingual_v2",
                        voice_settings: {
                            stability: 0.40,
                            similarity_boost: 0.85,
                            style: 0.25,
                            use_speaker_boost: true
                        }
                    })
                });

                if (currentSpeakId !== speakIdRef.current) return;

                if (!response.ok) throw new Error("ElevenLabs API request failed");

                const audioBlob = await response.blob();
                const audioUrl = URL.createObjectURL(audioBlob);
                const audio = new Audio(audioUrl);
                currentAudioRef.current = audio;

                audio.onloadedmetadata = () => {
                    if (audio.duration === Infinity) {
                        audio.currentTime = 1e101;
                        audio.ontimeupdate = () => {
                            audio.ontimeupdate = null;
                            audio.currentTime = 0;
                            const durMs = audio.duration * 1000;
                            startWordHighlight(displayText, durMs, audio);
                            setupVoiceSync(audio);
                        };
                    } else {
                        let dur = audio.duration * 1000;
                        if (!dur || dur === Infinity || Number.isNaN(dur)) {
                            dur = estimateSpeechDuration(cleanText);
                        }
                        startWordHighlight(displayText, dur, audio);
                        setupVoiceSync(audio);
                    }
                };

                audio.onended = () => {
                    setIsSpeaking(false);
                    setIsTimerRunning(true);
                    setCurrentWordIndex(displayText.split(/\s+/).filter(w => w.length > 0).length);
                    currentAudioRef.current = null;
                    URL.revokeObjectURL(audioUrl);
                };
                audio.onerror = () => {
                    setIsSpeaking(false);
                    setIsTimerRunning(true);
                    URL.revokeObjectURL(audioUrl);
                };

                await audio.play().catch(async () => {
                    console.warn("Autoplay blocked, retrying...");
                    await new Promise(res => setTimeout(res, 300));
                    audio.play();
                });
                console.log('✅ ElevenLabs successfully played');
                return;
            } catch (err) {
                console.error("ElevenLabs Error, falling back to Groq TTS:", err);
            }
        }

        // ========== PRIORITY 2: Groq Orpheus TTS (Fallback) ==========
        try {
            setIsSpeaking(true);
            console.log('🎤 Falling back to Groq Orpheus TTS...');
            const audioBlob = await groqTextToSpeech(cleanText);
            if (currentSpeakId !== speakIdRef.current) return;

            if (audioBlob) {
                const audioUrl = URL.createObjectURL(audioBlob);
                const audio = new Audio(audioUrl);
                currentAudioRef.current = audio;

                audio.onloadedmetadata = () => {
                    if (audio.duration === Infinity) {
                        audio.currentTime = 1e101;
                        audio.ontimeupdate = () => {
                            audio.ontimeupdate = null;
                            audio.currentTime = 0;
                            const durMs = audio.duration * 1000;
                            startWordHighlight(displayText, durMs, audio);
                            setupVoiceSync(audio);
                        };
                    } else {
                        let dur = audio.duration * 1000;
                        if (!dur || dur === Infinity || Number.isNaN(dur)) {
                            dur = estimateSpeechDuration(cleanText);
                        }
                        startWordHighlight(displayText, dur, audio);
                        setupVoiceSync(audio);
                    }
                };

                audio.onended = () => {
                    setIsSpeaking(false);
                    setIsTimerRunning(true);
                    setCurrentWordIndex(displayText.split(/\s+/).filter(w => w.length > 0).length);
                    currentAudioRef.current = null;
                    URL.revokeObjectURL(audioUrl);
                };
                audio.onerror = () => {
                    setIsSpeaking(false);
                    setIsTimerRunning(true);
                    URL.revokeObjectURL(audioUrl);
                };

                await audio.play().catch(async () => {
                    console.warn("Autoplay blocked, retrying...");
                    await new Promise(res => setTimeout(res, 300));
                    audio.play();
                });
                console.log('✅ Groq Orpheus TTS playing successfully');
                return;
            }
        } catch (err) {
            console.error("Groq TTS failed, trying browser default:", err);
        }

        // ========== PRIORITY 3: Browser TTS (last resort) ==========
        console.warn("API TTS failed, falling back to Browser TTS...");
        setIsSpeaking(true);
        const utterance = new SpeechSynthesisUtterance(cleanText);
        const voices = window.speechSynthesis.getVoices();
        const femaleVoice = voices.find(v => v.name.includes("Female") || v.name.includes("Samantha") || v.name.includes("Google US English") || v.name.includes("Zira"));
        if (femaleVoice) utterance.voice = femaleVoice;
        
        utterance.rate = 0.95;
        
        const dur = estimateSpeechDuration(cleanText);
        startWordHighlight(displayText, dur);
        
        utterance.onstart = () => {
            setIsSpeaking(true);
            (window as any).isUsingRealPCM = false; 
        };
        
        utterance.onend = () => {
            setIsSpeaking(false);
            setIsTimerRunning(true);
            setCurrentWordIndex(displayText.split(/\s+/).filter(w => w.length > 0).length);
        };
        
        utterance.onerror = () => {
            setIsSpeaking(false);
            setIsTimerRunning(true);
        };
        
        window.speechSynthesis.speak(utterance);
    }, [startWordHighlight, estimateSpeechDuration, formatDisplay]);

    const startAudioVisualizer = useCallback((stream: MediaStream) => {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;

        const updateLevels = () => {
            if (!analyserRef.current) return;
            const data = new Uint8Array(analyserRef.current.frequencyBinCount);
            analyserRef.current.getByteFrequencyData(data);
            const levels = Array.from(data).map(v => v / 255);
            setAudioLevels(levels);
            animationFrameRef.current = requestAnimationFrame(updateLevels);
        };
        updateLevels();
    }, []);

    const stopAudioVisualizer = useCallback(() => {
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
        }
        analyserRef.current = null;
        setAudioLevels(new Array(32).fill(0));
    }, []);

    const toggleRecording = useCallback(async () => {
        if (isRecording) {
            mediaRecorderRef.current?.stop();
            setIsRecording(false);
            stopAudioVisualizer();
        } else {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                streamRef.current = stream;
                const mediaRecorder = new MediaRecorder(stream);
                mediaRecorderRef.current = mediaRecorder;
                audioChunksRef.current = [];

                startAudioVisualizer(stream);

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        audioChunksRef.current.push(event.data);
                    }
                };

                const interimInterval = setInterval(async () => {
                    if (audioChunksRef.current.length > 0) {
                        const interimBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                        try {
                            const interimText = await transcribeAudio(interimBlob);
                            if (interimText) {
                                setLiveRecordingText(interimText);
                            }
                        } catch { }
                    }
                }, 3000);

                mediaRecorder.onstop = async () => {
                    clearInterval(interimInterval);
                    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                    setIsProcessingAudio(true);
                    try {
                        const transcript = await transcribeAudio(audioBlob);
                        if (transcript) {
                            setCurrentInput(prev => (prev + ' ' + transcript).trim());
                        }
                    } catch (err) {
                        console.error("Transcription failed:", err);
                    } finally {
                        setIsProcessingAudio(false);
                        setLiveRecordingText('');
                        stream.getTracks().forEach(track => track.stop());
                        stopAudioVisualizer();
                    }
                };

                mediaRecorder.start(1000);
                setIsRecording(true);
            } catch (err) {
                console.error("Could not start recording:", err);
                alert("Microphone access denied or not supported.");
            }
        }
    }, [isRecording, startAudioVisualizer, stopAudioVisualizer]);

    const startViva = useCallback(async () => {
        if (!topic.trim()) return;

        setIsSessionActive(true);
        setQuestionCount(1);
        setTimeLeft(60);
        setIsTimerRunning(false);
        setMessages([]);
        setFeedback(null);
        setIsTyping(true);
        setLiveTranscriptWords([]);
        setCurrentWordIndex(-1);
        setMemory({
            topicsStudied: [topic],
            weakAreas: [],
            correctCount: 0,
            incorrectCount: 0,
            totalScore: 0,
            questionsAnswered: 0,
            lastScores: []
        });

        const systemPrompt = `You are Bella, a warm, friendly, and slightly energetic AI teacher conducting a Viva Voce exam session.
Your goal is to make the student feel like they are learning with a real, caring teacher — not a machine.

PERSONALITY:
- Use natural, human phrases like "Hmm okay!", "Nice try!", "You're doing really well!", "Let's work on this together!"
- Be encouraging, motivating, and conversational
- Avoid robotic or stiff language
- Sound like a friendly female teacher who genuinely cares about the student's progress

SESSION DETAILS:
- Topic: ${topic}
- Difficulty: ${difficulty.toUpperCase()}
- Mode: ${mode === 'beginner' ? 'BEGINNER — Use very simple language, short explanations, and extra encouragement' : 'NORMAL — Use standard academic language, clear but not overwhelming'}

BEHAVIOR RULES:
1. Ask ONE question at a time — never multiple questions together
2. Be adaptive: if the student struggles, simplify; if they excel, increase depth
3. After asking a question, suggest an action: e.g., "Want me to break this down differently?"
4. Keep responses concise and structured — use bullet points when helpful

STRICT FORMATTING RULE:
Every response MUST use exactly these XML tags:
<review>Warm evaluation of the previous answer — skip only for the very first question</review>
<score>A number from 0 to 10 rating the student's answer — skip only for the very first question</score>
<question>One clear, focused academic question</question>

On the 5th answer, provide a final summary in <review>, a total session score recap, and write "Session Complete" inside <question>.
IMPORTANT: DO NOT use markdown headers like ###. DO NOT output <think> tags or internal reasoning intents.`;

        try {
            const responseStream = await streamChatResponse([], [{ text: `Let's start the viva on ${topic}. Please ask me the first question!` }], 'Viva Mode', mode, systemPrompt);

            let fullResponse = "";
            for await (const chunk of responseStream) {
                fullResponse += chunk;
            }

            setMessages([{ role: 'examiner', text: fullResponse, display_text: formatChatbarDisplay(fullResponse) }]);
            speakText(fullResponse);
        } catch (err) {
            console.error(err);
        } finally {
            setIsTyping(false);
        }
    }, [topic, difficulty, mode, formatDisplay, speakText]);

    const parseScore = useCallback((text: string): number | undefined => {
        const match = text.match(/<score>(\d+(?:\.\d+)?)<\/score>/i);
        if (match) {
            const val = parseFloat(match[1]);
            return Math.min(10, Math.max(0, val));
        }
        return undefined;
    }, []);

    const handleSendAnswer = useCallback(async (forced = false) => {
        if ((!currentInput.trim() && !forced) || isTyping) return;

        const userMsg = currentInput.trim() || "[Student ran out of time — no answer provided]";
        if (isRecording) {
            mediaRecorderRef.current?.stop();
            stopAudioVisualizer();
        }
        setIsRecording(false);
        setIsTimerRunning(false);
        setLiveTranscriptWords([]);
        setCurrentWordIndex(-1);

        setMessages(prev => [...prev, { role: 'student', text: userMsg }]);
        setCurrentInput('');
        setLiveRecordingText('');
        setIsTyping(true);
        setQuestionCount(prev => prev + 1);

        // Adaptive difficulty hint from memory
        const avgScore = memory.questionsAnswered > 0 ? memory.totalScore / memory.questionsAnswered : 5;
        const adaptiveHint = avgScore >= 7
            ? 'The student is excelling. Increase depth and complexity of questions.'
            : avgScore <= 4
            ? 'The student is struggling. Simplify the next question a bit, be extra encouraging, and offer a hint.'
            : 'The student is doing okay. Maintain current difficulty.';

        const weakAreasSummary = memory.weakAreas.length > 0
            ? `The student has shown weakness in: ${memory.weakAreas.slice(-3).join(', ')}. Consider revisiting.`
            : 'No significant weak areas detected yet.';

        try {
            const systemPrompt = `You are Bella, a warm and energetic AI teacher continuing a Viva Voce exam session.

SESSION CONTEXT:
- Topic: ${topic}
- Difficulty: ${difficulty.toUpperCase()}
- Current Question: ${questionCount + 1} of 5
- Student Avg Score So Far: ${avgScore.toFixed(1)} / 10
- Adaptive Hint: ${adaptiveHint}
- Memory: ${weakAreasSummary}
- Mode: ${mode === 'beginner' ? 'BEGINNER — extra simple and encouraging' : 'NORMAL'}

PERSONALITY:
- Speak in a soft, friendly, slightly playful tone.
- Use natural fillers like "hmm", "okay", "alright".
- Sound like a kind young female teacher. Avoid robotic tone completely.
- If score is low (< 5): be extra supportive, explain the correct answer briefly, and offer a simpler follow-up
- If score is high (>= 8): compliment genuinely, then increase challenge

STRICT FORMATTING RULE:
Every response MUST use EXACTLY these XML tags:
<review>Warm, human evaluation of the student's answer. Mention what was correct, what was missing. Be specific but encouraging.</review>
<score>A single integer from 0 to 10</score>
<question>One focused, clear follow-up academic question. On the 5th answer, write "Session Complete" here and include a motivating session summary in the review.</question>

IMPORTANT: DO NOT use ### headers. Use plain text only. DO NOT output <think> tags or verbose reasoning intents.`;

            const history = messages.map(m => ({
                role: m.role === 'examiner' ? 'assistant' : 'user',
                parts: [{ text: m.text }]
            }));

            const responseStream = await streamChatResponse(history, [{ text: userMsg }], 'Viva Mode', mode, systemPrompt);

            let fullResponse = "";
            for await (const chunk of responseStream) {
                fullResponse += chunk;
            }

            // Parse score from response and update memory
            const score = parseScore(fullResponse);
            if (score !== undefined) {
                setMemory(prev => {
                    const newScores = [...prev.lastScores, score];
                    const isWeak = score < 5;
                    const newTotal = prev.totalScore + score;
                    const newCount = prev.questionsAnswered + 1;
                    return {
                        ...prev,
                        totalScore: newTotal,
                        questionsAnswered: newCount,
                        correctCount: score >= 7 ? prev.correctCount + 1 : prev.correctCount,
                        incorrectCount: score < 5 ? prev.incorrectCount + 1 : prev.incorrectCount,
                        weakAreas: isWeak && topic ? [...prev.weakAreas, topic] : prev.weakAreas,
                        lastScores: newScores
                    };
                });
            }

            const chatDisplayText = formatChatbarDisplay(fullResponse);
            setMessages(prev => [...prev, { role: 'examiner', text: fullResponse, display_text: chatDisplayText, score }]);
            setEmotion(fullResponse);
            speakText(fullResponse);

            if (questionCount >= 4 || fullResponse.toLowerCase().includes('session complete')) {
                if (!feedback) {
                    const xpEarned = Math.round(((memory.totalScore + (score ?? 5)) / (memory.questionsAnswered + 1)) * 10);
                    addXP(Math.max(50, xpEarned));
                    const avgFinal = ((memory.totalScore + (score ?? 5)) / (memory.questionsAnswered + 1)).toFixed(1);
                    setFeedback(`🎉 Session Complete! Average Score: ${avgFinal}/10 · XP +${Math.max(50, xpEarned)} earned!`);
                    onVivaCompleted();
                }
            }
        } catch (err) {
            console.error(err);
        } finally {
            setIsTyping(false);
        }
    }, [currentInput, isTyping, isRecording, stopAudioVisualizer, topic, difficulty, questionCount, messages, feedback, memory, addXP, onVivaCompleted, speakText, formatDisplay, parseScore, mode]);

    useEffect(() => {
        scrollToBottom();
    }, [messages, isTyping, scrollToBottom]);

    useEffect(() => {
        if (liveTranscriptRef.current && currentWordIndex >= 0) {
            const activeWord = liveTranscriptRef.current.querySelector('.viva-word-active');
            if (activeWord) activeWord.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        }
    }, [currentWordIndex]);

    useEffect(() => {
        let interval: NodeJS.Timeout | null = null;
        if (isSessionActive && isTimerRunning && !isTyping && !feedback && questionCount <= 5) {
            interval = setInterval(() => {
                setTimeLeft(prev => {
                    if (prev <= 1) {
                        if (interval) clearInterval(interval);
                        setIsTimerRunning(false);
                        handleSendAnswer(true);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isSessionActive, isTimerRunning, isTyping, feedback, questionCount, handleSendAnswer]);

    useEffect(() => {
        const loadVoices = () => window.speechSynthesis.getVoices();
        loadVoices();
        if (window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = loadVoices;
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
            if (wordTimerRef.current) clearInterval(wordTimerRef.current);
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
            window.speechSynthesis.cancel();
        };
    }, []);

    const renderLiveTranscript = () => {
        if (!isSpeaking && currentWordIndex < 0) return null;
        if (liveTranscriptWords.length === 0) return null;

        return (
            <div className="viva-live-transcript" ref={liveTranscriptRef} style={{
                margin: '0 2rem',
                padding: '1.25rem 1.75rem',
                background: 'linear-gradient(135deg, rgba(0, 122, 255, 0.06) 0%, rgba(139, 92, 246, 0.06) 100%)',
                borderRadius: '20px',
                border: '1px solid rgba(0, 122, 255, 0.15)',
                position: 'relative',
                overflow: 'hidden',
            }}>
                {isSpeaking && (
                    <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: '2px',
                        background: 'linear-gradient(90deg, transparent, #007aff, #8b5cf6, #007aff, transparent)',
                        backgroundSize: '200% 100%',
                        animation: 'shimmerSlide 2s linear infinite',
                    }} />
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <Volume2 size={14} style={{ color: '#007aff', animation: isSpeaking ? 'pulse 1.5s infinite' : 'none' }} />
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#007aff' }}>Live Transcript</span>
                    {isSpeaking && (
                        <div style={{ display: 'flex', gap: '3px', marginLeft: '0.5rem' }}>
                            {[0, 1, 2].map(i => <div key={i} style={{ width: '3px', height: '12px', borderRadius: '2px', background: '#007aff', animation: `voiceBar 0.8s ease-in-out ${i * 0.15}s infinite alternate` }} />)}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px', lineHeight: '1.8', maxHeight: '120px', overflowY: 'auto' }}>
                    {liveTranscriptWords.map((word, idx) => {
                        const isActive = idx === currentWordIndex;
                        const isSpoken = idx < currentWordIndex;
                        const isUnspoken = idx > currentWordIndex;
                        return (
                            <span key={idx} className={isActive ? 'viva-word-active' : ''} style={{
                                display: 'inline-block',
                                padding: '2px 5px',
                                borderRadius: '6px',
                                fontSize: '0.95rem',
                                fontWeight: isActive ? 700 : 400,
                                color: isActive ? '#fff' : isSpoken ? 'var(--text-primary)' : 'var(--text-muted)',
                                background: isActive ? 'linear-gradient(135deg, #007aff, #8b5cf6)' : 'transparent',
                                boxShadow: isActive ? '0 0 12px rgba(0, 122, 255, 0.4), 0 0 24px rgba(139, 92, 246, 0.2)' : 'none',
                                opacity: isUnspoken ? 0.3 : 1,
                                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                                transform: isActive ? 'scale(1.1)' : 'scale(1)',
                            }}>
                                {word}
                            </span>
                        );
                    })}
                </div>
            </div>
        );
    };

    const renderWaveform = () => {
        if (!isRecording) return null;
        return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', height: '32px', padding: '0 8px' }}>
                {audioLevels.slice(0, 20).map((level, i) => (
                    <div key={i} style={{ width: '3px', height: `${Math.max(4, level * 28)}px`, borderRadius: '2px', background: `linear-gradient(180deg, #ef4444, #f97316)`, transition: 'height 0.05s ease-out', opacity: 0.8 + level * 0.2 }} />
                ))}
            </div>
        );
    };

    if (!isSessionActive) {
        return (
            <div className="view-container">
                <div className="viva-setup-card crystal-shimmer" style={{
                    maxWidth: '600px',
                    margin: '4rem auto',
                    padding: '3.5rem',
                    background: 'linear-gradient(145deg, #0a0a0a 0%, #151515 100%)',
                    borderRadius: '32px',
                    border: '1px solid rgba(255, 255, 255, 0.05)',
                    textAlign: 'center',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                    position: 'relative',
                    overflow: 'hidden'
                }}>
                    <div style={{ position: 'absolute', top: '-50px', left: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(0, 122, 255, 0.15) 0%, transparent 70%)', zIndex: 0 }} />
                    <div style={{ position: 'relative', zIndex: 1 }}>
                        <div style={{ width: '90px', height: '90px', background: 'rgba(0, 122, 255, 0.08)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 2rem', color: 'var(--brand-primary)', border: '1px solid rgba(0, 122, 255, 0.2)', boxShadow: '0 0 20px rgba(0, 122, 255, 0.1)' }}>
                            <UserCheck size={44} />
                        </div>
                        <h1 style={{ marginBottom: '1rem', fontSize: '2.2rem', fontWeight: 700, letterSpacing: '-0.02em', background: 'linear-gradient(to bottom, #fff, #999)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>AI Viva Voice Mode</h1>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '3rem', fontSize: '1.1rem', lineHeight: '1.6', maxWidth: '400px', marginInline: 'auto' }}>Professional Exam Simulator with high-accuracy Groq Whisper transcription and timed pressure.</p>
                        <div style={{ textAlign: 'left', marginBottom: '2rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Target Difficulty</label>
                            <div style={{ display: 'flex', gap: '0.75rem', background: 'rgba(255,255,255,0.03)', padding: '0.4rem', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
                                {(['easy', 'medium', 'hard'] as const).map((level) => (
                                    <button key={level} onClick={() => setDifficulty(level)} style={{ flex: 1, padding: '0.85rem', borderRadius: '12px', border: 'none', background: difficulty === level ? 'var(--accent-blue)' : 'transparent', color: difficulty === level ? 'white' : 'var(--text-secondary)', textTransform: 'capitalize', cursor: 'pointer', fontWeight: 600, transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', boxShadow: difficulty === level ? '0 4px 12px rgba(0, 122, 255, 0.3)' : 'none' }}>{level}</button>
                                ))}
                            </div>
                        </div>
                        <div style={{ textAlign: 'left', marginBottom: '2.5rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Subject Area</label>
                            <input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Data Structures, React, Modern History" style={{ width: '100%', padding: '1.2rem', borderRadius: '16px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', fontSize: '1.1rem', outline: 'none' }} />
                        </div>
                        <button className="primary-btn" onClick={startViva} disabled={!topic.trim()} style={{ width: '100%', padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', fontSize: '1.15rem', borderRadius: '16px', background: 'var(--accent-blue)', color: 'white', border: 'none', fontWeight: 600, cursor: 'pointer' }}>
                            <Play size={20} fill="currentColor" /> Initialize Examiner
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const avatarStatus = isRecording ? 'listening' : isTyping ? 'thinking' : isSpeaking ? 'speaking' : 'idle';

    return (
        <div className="view-container" style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 0 }}>
            <div className="view-header" style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-primary)', margin: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h2 style={{ fontSize: '1.25rem' }}>Viva: {topic}</h2>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Question {Math.min(questionCount, 5)} of 5</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {/* Memory Stats */}
                        {memory.questionsAnswered > 0 && (
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <div title="Average Score" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.35rem 0.75rem', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                                    ⭐ {(memory.totalScore / memory.questionsAnswered).toFixed(1)}/10
                                </div>
                                {memory.correctCount > 0 && <div title="Strong answers" style={{ background: 'rgba(0, 122, 255, 0.08)', color: '#007aff', padding: '0.35rem 0.75rem', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, border: '1px solid rgba(0, 122, 255, 0.15)' }}>✓ {memory.correctCount}</div>}
                                {memory.incorrectCount > 0 && <div title="Needs work" style={{ background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444', padding: '0.35rem 0.75rem', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, border: '1px solid rgba(239, 68, 68, 0.15)' }}>✗ {memory.incorrectCount}</div>}
                            </div>
                        )}
                        <button onClick={() => setShowLiveTranscript(!showLiveTranscript)} title={showLiveTranscript ? "Hide live transcript" : "Show live transcript"} style={{ background: showLiveTranscript ? 'rgba(0, 122, 255, 0.1)' : 'var(--bg-secondary)', border: showLiveTranscript ? '1px solid rgba(0, 122, 255, 0.3)' : '1px solid var(--border-color)', color: showLiveTranscript ? '#007aff' : 'var(--text-secondary)', padding: '0.5rem 0.75rem', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, transition: 'all 0.2s' }}>
                            <Type size={14} /> CC
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: timeLeft <= 10 ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-secondary)', color: timeLeft <= 10 ? '#ef4444' : 'var(--brand-primary)', padding: '0.5rem 1rem', borderRadius: '30px', fontWeight: 600 }}>
                            <Timer size={18} /> <span>00:{timeLeft.toString().padStart(2, '0')}</span>
                        </div>
                        <button className="danger-ghost-btn" onClick={() => { window.speechSynthesis.cancel(); if (currentAudioRef.current) { currentAudioRef.current.pause(); currentAudioRef.current = null; } if (wordTimerRef.current) clearInterval(wordTimerRef.current); stopAudioVisualizer(); setIsSessionActive(false); }}>End Session</button>
                    </div>
                </div>
            </div>
            
            <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
                    <div className="viva-chat-area" style={{ flex: 1, overflowY: 'auto', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        {messages.map((m, i) => (
                            <div key={i} className={`viva-message ${m.role}`} style={{ maxWidth: '80%', alignSelf: m.role === 'examiner' ? 'flex-start' : 'flex-end', background: m.role === 'examiner' ? 'var(--bg-secondary)' : 'var(--brand-primary)', color: m.role === 'examiner' ? 'var(--text-primary)' : 'white', padding: '1rem 1.5rem', borderRadius: m.role === 'examiner' ? '2px 20px 20px 20px' : '20px 20px 2px 20px', lineHeight: '1.6', position: 'relative' }}>
                                {m.role === 'examiner' && (
                                    <div style={{ fontSize: '0.7rem', color: isSpeaking && i === messages.length - 1 ? '#007aff' : 'var(--brand-primary)', marginBottom: '0.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        {isSpeaking && i === messages.length - 1 ? <><Volume2 size={10} className="animate-pulse" /> BELLA IS SPEAKING...</> : <><AlertCircle size={10} /> BELLA · AI TUTOR</>}
                                        {/* Score chip on examiner messages (shows previous answer's score) */}
                                        {m.score !== undefined && (
                                            <span style={{
                                                marginLeft: 'auto',
                                                background: m.score >= 7 ? 'rgba(16,185,129,0.15)' : m.score >= 5 ? 'rgba(251,191,36,0.15)' : 'rgba(239,68,68,0.15)',
                                                color: m.score >= 7 ? '#10b981' : m.score >= 5 ? '#f59e0b' : '#ef4444',
                                                border: `1px solid ${m.score >= 7 ? 'rgba(16,185,129,0.3)' : m.score >= 5 ? 'rgba(251,191,36,0.3)' : 'rgba(239,68,68,0.3)'}`,
                                                borderRadius: '20px',
                                                padding: '1px 8px',
                                                fontSize: '0.7rem',
                                                fontWeight: 800,
                                                letterSpacing: '0.03em'
                                            }}>
                                                {m.score >= 7 ? '🟢' : m.score >= 5 ? '🟡' : '🔴'} {m.score}/10
                                            </span>
                                        )}
                                    </div>
                                )}
                                {m.role === 'student' && <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)', marginBottom: '0.25rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem', justifyContent: 'flex-end' }}><Mic size={10} /> YOUR ANSWER</div>}
                                <div style={{ whiteSpace: 'pre-wrap' }}>{m.display_text || m.text}</div>
                            </div>
                        ))}
                        {isTyping && <div className="viva-message examiner" style={{ alignSelf: 'flex-start', background: 'var(--bg-secondary)', padding: '1rem 1.5rem', borderRadius: '2px 20px 20px 20px' }}><div style={{ fontSize: '0.7rem', color: 'var(--brand-primary)', marginBottom: '0.5rem', fontWeight: 700 }}>💬 Bella is thinking...</div><div className="typing-dots"><div className="typing-dot"></div><div className="typing-dot"></div><div className="typing-dot"></div></div></div>}
                        {feedback && <div style={{ textAlign: 'center', padding: '1.25rem', background: 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(0,122,255,0.05))', color: '#10b981', borderRadius: '16px', fontWeight: 700, fontSize: '1.05rem', border: '1px solid rgba(16,185,129,0.2)' }}>{feedback}</div>}
                        <div ref={messagesEndRef} />
                    </div>
                    {showLiveTranscript && renderLiveTranscript()}
                </div>
                <div style={{ width: '50%', maxWidth: '600px', flexShrink: 0, borderLeft: '1px solid var(--border-color)', background: 'var(--bg-secondary)', padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                        <VRMAvatar status={avatarStatus as any} />
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 600, letterSpacing: '0.05em' }}>AI EXAMINER: BELLA</div>
                </div>
            </div>

            <div className="viva-footer" style={{ padding: '1rem 2rem 1.5rem', background: 'var(--bg-primary)', borderTop: '1px solid var(--border-color)' }}>
                {(isRecording || liveRecordingText) && (
                    <div style={{ maxWidth: '800px', margin: '0 auto 0.75rem', padding: '0.6rem 1rem', background: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.15)', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', animation: 'pulse 1s infinite', flexShrink: 0 }} />
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontStyle: liveRecordingText ? 'normal' : 'italic' }}>{liveRecordingText || 'Listening... speak now'}</span>
                        {renderWaveform()}
                    </div>
                )}
                <div style={{ display: 'flex', gap: '0.75rem', maxWidth: '800px', margin: '0 auto', alignItems: 'center' }}>
                    <div style={{ position: 'relative' }}>
                        {isRecording && <div style={{ position: 'absolute', inset: '-4px', borderRadius: '50%', border: '2px solid rgba(239, 68, 68, 0.4)', animation: 'rippleRing 1.5s ease-out infinite' }} />}
                        <button onClick={toggleRecording} disabled={isProcessingAudio || isSpeaking} style={{ width: '50px', height: '50px', borderRadius: '50%', background: isRecording ? 'linear-gradient(135deg, #ef4444, #f97316)' : 'var(--bg-secondary)', color: isRecording ? 'white' : 'var(--text-primary)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: isSpeaking ? 'not-allowed' : 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', boxShadow: isRecording ? '0 0 20px rgba(239, 68, 68, 0.4)' : 'none', transform: isRecording ? 'scale(1.05)' : 'scale(1)', opacity: isSpeaking ? 0.5 : 1, position: 'relative', zIndex: 1 }}>
                            {isProcessingAudio ? <Loader2 size={24} className="animate-spin" /> : (isRecording ? <Mic size={24} /> : <MicOff size={24} />)}
                        </button>
                    </div>
                    <div style={{ flex: 1, position: 'relative' }}>
                        <input type="text" value={currentInput} onChange={(e) => setCurrentInput(e.target.value)} onKeyDown={(e) => (e.key === 'Enter') && handleSendAnswer()} placeholder={isSpeaking ? "Examiner is speaking..." : isRecording ? "🎙 Speaking... (also type here)" : isProcessingAudio ? "Transcribing with Groq..." : "Type or speak your answer..."} style={{ width: '100%', padding: '1rem 1.5rem', borderRadius: '30px', background: 'var(--bg-secondary)', border: isRecording ? '1px solid rgba(239, 68, 68, 0.4)' : isSpeaking ? '1px solid rgba(0, 122, 255, 0.3)' : '1px solid var(--border-color)', color: 'var(--text-primary)', outline: 'none', transition: 'all 0.3s', fontSize: '0.95rem' }} disabled={isTyping || isProcessingAudio} />
                        {isRecording && currentInput && <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(139, 92, 246, 0.1)', padding: '0.25rem 0.6rem', borderRadius: '20px', border: '1px solid rgba(139, 92, 246, 0.2)' }}><Mic size={10} style={{ color: '#8b5cf6' }} /><span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#8b5cf6', letterSpacing: '0.05em' }}>VOICE + TEXT</span></div>}
                    </div>
                    <button className="send-btn" onClick={() => handleSendAnswer()} disabled={isTyping || (!currentInput.trim() && !isRecording)} style={{ width: '50px', height: '50px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: currentInput.trim() ? 'var(--accent-blue)' : undefined, transition: 'all 0.3s' }}><Send size={20} /></button>
                </div>
            </div>
        </div>
    );
}
