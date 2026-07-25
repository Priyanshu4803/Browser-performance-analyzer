import 'dotenv/config';
import { GoogleGenAI } from "@google/genai";

// Reads GEMINI_API_KEY from the environment (same key aiDiagnosis.js uses).
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const response = await ai.models.generateContent({
  model: "gemini-2.0-flash",
  contents: "Explain how AI works in a few words",
});

console.log(response.text);
