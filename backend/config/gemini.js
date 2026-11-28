const { GoogleGenAI } = require('@google/genai');
const env = require('./env');

const ai = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;
module.exports = { ai, model: env.GEMINI_MODEL };
