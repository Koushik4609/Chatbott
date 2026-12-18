import { Groq } from 'groq-sdk';

const apiKey = process.env.VITE_GROQ_API_KEY;
if (!apiKey) {
  throw new Error('VITE_GROQ_API_KEY is not set');
}

const client = new Groq({ apiKey });

async function test() {
  console.log("Testing Groq API Key directly...");
  try {
    const chatCompletion = await client.chat.completions.create({
      messages: [{ role: 'user', content: 'Say "hello" if you receive this.' }],
      model: process.env.VITE_GROQ_MODEL || 'openai/gpt-oss-20b',
    });
    console.log("SUCCESS! The key is valid.");
    console.log(chatCompletion.choices[0].message.content);
  } catch (error) {
    console.error("ERROR! The key failed validation:");
    if (error.status) {
        console.error("Status:", error.status);
    }
    console.error(error.message);
  }
}

test();
