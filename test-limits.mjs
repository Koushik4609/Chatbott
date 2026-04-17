import fs from 'fs';
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const API_KEY = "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";

async function testModel(model) {
    console.log("Testing:", model);
    try {
        const res = await fetch(ENDPOINT, {
            method: 'POST',
            headers: {'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json'},
            body: JSON.stringify({
                model: model,
                messages: [{role: "user", content: "Say hi"}],
                max_tokens: 10
            })
        });
        const data = await res.json();
        if (data.error) console.log(data.error.message);
        else console.log("Success");
    } catch(e) { console.log(e); }
}

async function run() {
    await testModel("llama3-8b-8192");
    await testModel("mixtral-8x7b-32768");
    await testModel("gemma2-9b-it");
}
run();
