import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_KEY = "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";
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const subjects = ["C", "C++", "Java", "Python", "DSA"];
const outputData = {};

async function generateForSubject(subject) {
    let allQuestions = [];
    for (let batch = 0; batch < 4; batch++) {
        const prompt = `Generate exactly 10 extremely tough, advanced multiple-choice questions for ${subject}. 
Respond strictly in JSON format as an array of objects. Do not include markdown codeblocks or any extra text.

Each object MUST have the following structure:
{
  "question": "The question text",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "correctIndex": 0,
  "explanationRight": "Why this is correct.",
  "explanationWrong": "Common pitfalls and why other options are incorrect."
}`;

        const response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: "llama-3.3-70b-versatile",
                messages: [{ role: "user", content: prompt }],
                temperature: 0.3,
                max_tokens: 2500
            })
        });

        const data = await response.json();
        if (data.choices && data.choices[0] && data.choices[0].message) {
            let text = data.choices[0].message.content.trim();
            if (text.startsWith("```json")) text = text.replace(/^```json/, "");
            if (text.startsWith("```")) text = text.replace(/^```/, "");
            if (text.endsWith("```")) text = text.replace(/```$/, "");
            text = text.trim();
            
            try {
                const batchQuestions = JSON.parse(text);
                if (Array.isArray(batchQuestions)) {
                    allQuestions = allQuestions.concat(batchQuestions);
                    console.log(`Generated batch ${batch + 1}/4 for ${subject}`);
                }
            } catch(e) {
                // Try simple truncation fix
                if (!text.endsWith("]")) {
                    const lastBracket = text.lastIndexOf("}");
                    if (lastBracket !== -1) {
                        try {
                            const fixedQuestions = JSON.parse(text.substring(0, lastBracket + 1) + "\n]");
                            if (Array.isArray(fixedQuestions)) {
                                allQuestions = allQuestions.concat(fixedQuestions);
                                console.log(`Generated batch ${batch + 1}/4 for ${subject} with auto-fix`);
                                continue;
                            }
                        } catch(err) {}
                    }
                }
                console.error(`Failed to parse JSON for ${subject} batch ${batch+1}.`);
            }
        } else {
            console.error(`Failed API response for ${subject} batch ${batch+1}:`, data);
        }
        
        console.log("Waiting 15 seconds for rate limit...");
        await new Promise(r => setTimeout(r, 15000));
    }
    
    outputData[subject] = allQuestions;
    console.log(`Successfully generated total ${outputData[subject].length} questions for ${subject}.`);
}

async function run() {
    for (let i = 0; i < subjects.length; i++) {
        const sub = subjects[i];
        console.log(`Generating for ${sub}...`);
        await generateForSubject(sub);
        if (i < subjects.length - 1) {
            console.log("Waiting 65 seconds for rate limit...");
            await new Promise(r => setTimeout(r, 65000));
        }
    }
    
    await fs.writeFile(path.join(__dirname, 'exams-db.json'), JSON.stringify(outputData, null, 2));
    console.log("Done generating all subjects!");
}

run();
