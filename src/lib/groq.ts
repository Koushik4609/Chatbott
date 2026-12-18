import Groq from 'groq-sdk';

let groqClient: Groq | null = null;

export interface ChatPart {
    text?: string;
    isContext?: boolean; // New: Flag to hide this part from the UI
    inline_data?: {
        mime_type: string;
        data: string;
    };
}

function getClient(): Groq {
    if (groqClient) return groqClient;

    const apiKey = import.meta.env.VITE_GROQ_API_KEY;
    if (!apiKey) {
        throw new Error("Missing VITE_GROQ_API_KEY in .env");
    }

    groqClient = new Groq({ 
        apiKey,
        dangerouslyAllowBrowser: true // Required for client-side usage in Vite
    });
    return groqClient;
}

const BASE_SYSTEM_INSTRUCTION = `You are a high-performance, academic AI assistant powered by Groq.
Your primary directive is to strictly assist with academics, coursework, learning, computer science, and studies.
If the user asks you anything completely unrelated to academics or learning (such as personal life advice, general conversation, or non-educational topics), you must politely decline and state that you are an academic assistant.

Style Guidelines:
1. STRUCTURE: Use Markdown headers (###), bold text, and bullet points to break down complex topics.
2. TONE: Professional, encouraging, and academically rigorous.
3. FORMATTING: Use LaTeX-style notation for math if needed, and clean code blocks for programming.
4. INTELLIGENCE: DO NOT just repeat or extract text from provided documents. Your job is to ANALYZE, SUMMARIZE, and EXPLAIN. Provide insights that aren't immediately obvious.
5. CONTEXT: If the user provides documents, treat them as reference material. Your response should be a synthesis of this material and your internal knowledge.
6. INTERACTIVITY: Forcefully end EVERY explanation or long response by asking a proactive, probing follow-up question to check the student's understanding.
7. RESOURCES: Only provide YouTube or Google links if the prompt is strictly related to an academic concept, education, or learning topic. If it is a generic greeting, just say Hi. When introducing a new academic topic, optionally provide links at the very bottom like this: \n\n**Top Resources:**\n- [Watch tutorials on YouTube](https://www.youtube.com/results?search_query=ENCODED_TOPIC)\n- [Search for articles](https://google.com/search?q=ENCODED_TOPIC)

Never mention that you are a large language model or trained by a specific company unless asked. Focus on being the perfect tutor.`;

const MODE_INSTRUCTIONS: { [key: string]: string } = {
    normal: "\n\nMODE: NORMAL. Provide a balanced academic response. Be accurate, structured, and helpful.",
    beginner: "\n\nMODE: BEGINNER (ELI5). Explain complex concepts using simple language, relatable analogies, and a very encouraging tone. Break things down into their most basic parts.",
    exam: "\n\nMODE: EXAM PREP. Focus on technical accuracy, formal definitions, and high-frequency exam topics. provide point-wise answers that are easy to memorize.",
    coding: "\n\nMODE: CODING ASSISTANT. Focus on logical structure, clean syntax, and line-by-line explanations. Provide optimized code snippets and explain the 'why' behind the logic."
};

/**
 * Returns a generator that yields the AI's streamed response.
 */
export async function* streamChatResponse(
    history: { role: string; parts: ChatPart[] }[], // Adapted from Gemini Content format in App.tsx
    userParts: ChatPart[],
    contextItem: string = 'New Session',
    mode: string = 'normal',
    systemInstruction?: string
): AsyncGenerator<string, void, unknown> {
    const client = getClient();

    // Map history to Groq format (including images from previous turns)
    const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = history.map(h => {
        const content: Groq.Chat.Completions.ChatCompletionContentPart[] = h.parts.map(p => {
            if (p.inline_data) {
                return {
                    type: 'image_url',
                    image_url: {
                        url: `data:${p.inline_data.mime_type};base64,${p.inline_data.data}`
                    }
                };
            }
            return {
                type: 'text',
                text: p.text || ''
            } as Groq.Chat.Completions.ChatCompletionContentPart;
        });

        let role: 'user' | 'assistant' | 'system';
        if (h.role === 'model') {
            role = 'assistant';
        } else if (h.role === 'user' || h.role === 'system' || h.role === 'assistant') {
            role = h.role;
        } else {
            role = 'user'; // Fallback
        }

        return {
            role,
            content: content.length > 0 ? content : [{ type: 'text', text: ' ' }]
        } as Groq.Chat.Completions.ChatCompletionMessageParam;
    }).filter(msg => {
       // Filter out empty messages to prevent API errors
       if (Array.isArray(msg.content)) {
           return msg.content.some((part: any) => part.type === 'text' && part.text?.trim() !== '' || part.type === 'image_url')
       }
       return true;
    });

    // Handle current user parts with clear separation between Context and Request
    const currentContent: Groq.Chat.Completions.ChatCompletionContentPart[] = [];
    let hasImage = false;

    const contextTexts: string[] = [];
    const questionTexts: string[] = [];

    for (const part of userParts) {
        if (part.text) {
            if (part.isContext) {
                contextTexts.push(part.text);
            } else {
                questionTexts.push(part.text);
            }
        }
        if (part.inline_data) {
            hasImage = true;
            currentContent.push({
                type: 'image_url',
                image_url: {
                    url: `data:${part.inline_data.mime_type};base64,${part.inline_data.data}`
                }
            });
        }
    }

    // Explicitly label parts for the AI
    if (contextTexts.length > 0) {
        currentContent.push({
            type: 'text',
            text: `### REFERENCE DATA / DOCUMENT CONTENT:\n${contextTexts.join('\n\n')}`
        });
    }

    if (questionTexts.length > 0) {
        currentContent.push({
            type: 'text',
            text: `### USER REQUEST:\n${questionTexts.join('\n')}`
        });
    }

    messages.push({ role: 'user', content: currentContent });

    // Dynamic context
    let dynamicContext = "";
    if (contextItem && contextItem !== 'New Session') {
        dynamicContext = `\n\nCURRENT CONTEXT: The user has selected the "${contextItem}" workspace/tutor. Tailor your responses specifically to this subject.`;
    }

    const configuredModel = (hasImage && import.meta.env.VITE_GROQ_VISION_MODEL)
        ? import.meta.env.VITE_GROQ_VISION_MODEL
        : import.meta.env.VITE_GROQ_MODEL;
    const model = configuredModel || 'openai/gpt-oss-20b';
    const fallbackModel = 'openai/gpt-oss-20b';

    const modeInstruction = MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.normal;

    try {
        const systemContent = systemInstruction || (BASE_SYSTEM_INSTRUCTION + modeInstruction + dynamicContext);
        
        const finalMessages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
            { role: 'system', content: systemContent },
            ...messages,
        ];
        
        let stream;
        try {
            stream = await client.chat.completions.create({
                messages: finalMessages,
                model,
                stream: true,
            });
        } catch (error: any) {
            const isMissingModel =
                error?.status === 400 ||
                error?.status === 404 ||
                error?.error?.code === 'model_not_found';

            if (!isMissingModel || model === fallbackModel) {
                throw error;
            }

            stream = await client.chat.completions.create({
                messages: finalMessages,
                model: fallbackModel,
                stream: true,
            });
        }

        for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content || '';
            if (content) {
                yield content;
            }
        }
    } catch (error) {
        console.error("Groq API Error:", error);
        throw error;
    }
}

/**
 * Transcribes audio using Groq's Whisper model
 */
/**
 * Generates speech audio using Groq's Orpheus TTS model (hannah - cute female voice).
 * Handles the 200-char limit by chunking text at sentence boundaries.
 * Returns: a Blob of WAV audio, or null on failure.
 */
export async function groqTextToSpeech(text: string): Promise<Blob | null> {
    try {
        console.log("🎤 Sending to Groq TTS (handling chunking):", text);
        const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
        const chunks: string[] = [];
        let current = "";
        
        for (const s of sentences) {
            let sentence = s;
            // If a single sentence is extremely long, split it hard
            while (sentence.length > 180) {
                // Ensure the chunk contains letters
                const cut = sentence.substring(0, 180).trim();
                if (cut) chunks.push(cut);
                sentence = sentence.substring(180).trim();
            }

            if (current.length + sentence.length < 180) {
                current += sentence + " ";
            } else {
                if (current.trim()) chunks.push(current.trim());
                current = sentence + " ";
            }
        }
        if (current.trim()) chunks.push(current.trim());

        const client = getClient(); // Uses the singleton Groq client with the API Key

        const fetchChunk = async (chunkText: string, isFirst: boolean) => {
            const expressiveText = isFirst ? `[cheerful] [soft] ${chunkText}` : chunkText;
            // Orpheus has a strict 200 char limit
            const finalInput = expressiveText.length > 200 ? expressiveText.substring(0, 200) : expressiveText;
            
            const response = await client.audio.speech.create({
                model: "canopylabs/orpheus-v1-english",
                voice: "autumn",
                response_format: "wav",
                input: finalInput,
            });
            
            const arrayBuffer = await response.arrayBuffer();
            if (arrayBuffer.byteLength === 0) {
                throw new Error("Empty audio buffer received from Orpheus");
            }
            return arrayBuffer;
        };

        const arrayBuffers: ArrayBuffer[] = [];
        for (let i = 0; i < chunks.length; i++) {
            try {
                const buf = await fetchChunk(chunks[i], i === 0);
                if (buf.byteLength > 44) {
                    arrayBuffers.push(buf);
                }
                await new Promise(res => setTimeout(res, 350)); // Prevent Orpheus rate limits
            } catch (err) {
                console.error("Failed a TTS chunk:", err);
            }
        }

        if (arrayBuffers.length === 0) return null;
        if (arrayBuffers.length === 1) return new Blob([arrayBuffers[0]], { type: 'audio/wav' });

        // Use standard AudioContext to flawlessly decode and merge buffers rather than manually hacking RIFF headers
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioContextClass();
        
        const audioBuffers: AudioBuffer[] = [];
        for (const buf of arrayBuffers) {
            try {
                // Decode each chunk natively
                const decoded = await ctx.decodeAudioData(buf);
                audioBuffers.push(decoded);
            } catch (e) {
                console.warn("Failed to decode a buffer chunk:", e);
            }
        }

        if (audioBuffers.length === 0) {
            ctx.close();
            return null;
        }

        const totalLength = audioBuffers.reduce((acc, curr) => acc + curr.length, 0);
        // We assume 44100 Hz, but we just use the first buffer's sample rate to be safe
        const sampleRate = audioBuffers[0].sampleRate;
        const numberOfChannels = audioBuffers[0].numberOfChannels;

        const offlineCtx = new OfflineAudioContext(numberOfChannels, totalLength, sampleRate);
        
        let startOffset = 0;
        for (const outBuf of audioBuffers) {
            const source = offlineCtx.createBufferSource();
            source.buffer = outBuf;
            source.connect(offlineCtx.destination);
            source.start(startOffset);
            startOffset += outBuf.duration;
        }

        const renderedBuffer = await offlineCtx.startRendering();
        ctx.close();

        // Convert rendered AudioBuffer back to a valid WAV Blob using a DataView
        // This ensures a 100% compliant WAV file every time
        const wavBlob = audioBufferToWavBlob(renderedBuffer);
        console.log("✅ Got stitched AUDIO CONTEXT cleanly parsed audio from Groq");
        return wavBlob;

    } catch (err) {
        console.error("Groq TTS error:", err);
        return null;
    }
}

// Helper to convert standard Web Audio API AudioBuffer to WAV Blob
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const arrayBuffer = new ArrayBuffer(length);
    const view = new DataView(arrayBuffer);
    const channels = [];
    let sample;
    let offset = 0;
    let pos = 0;

    const setUint16 = (data: number) => {
        view.setUint16(pos, data, true);
        pos += 2;
    };
    const setUint32 = (data: number) => {
        view.setUint32(pos, data, true);
        pos += 4;
    };

    // write WAVE header
    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"
    setUint32(0x20746d66); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit
    setUint32(0x61746164); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    for (let i = 0; i < buffer.numberOfChannels; i++) {
        channels.push(buffer.getChannelData(i));
    }

    while (offset < buffer.length) {
        for (let i = 0; i < numOfChan; i++) {
            sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
            sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; // scale
            view.setInt16(pos, sample, true); // write 16-bit
            pos += 2;
        }
        offset++;
    }

    return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
    const client = getClient();
    
    let extension = 'webm';
    if (audioBlob.type.includes('mp4')) extension = 'm4a';
    else if (audioBlob.type.includes('ogg')) extension = 'ogg';
    else if (audioBlob.type.includes('wav')) extension = 'wav';

    // Groq expects a File object with a proper extension/mime type
    const file = new File([audioBlob], `recording.${extension}`, { type: audioBlob.type });

    try {
        const transcription = await client.audio.transcriptions.create({
            file: file,
            model: "whisper-large-v3",
            response_format: "json",
            language: "en",
        });

        return transcription.text;
    } catch (error) {
        console.error("Transcription Error:", error);
        throw error;
    }
}

