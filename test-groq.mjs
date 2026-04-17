import fs from 'fs/promises';
const API_KEY = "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";
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

async function test() {
    const prompt = `Generate exactly 2 extremely tough, advanced multiple-choice questions for C. Respond strictly in JSON format as an array of objects.`;
    const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: "llama-3.1-8b-instant",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.2,
            max_tokens: 1000
        })
    });
    const data = await response.json();
    console.log(data.choices?.[0]?.message?.content?.substring(0, 100));
}
test();
