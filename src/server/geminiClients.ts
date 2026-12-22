import { GoogleGenAI } from '@google/genai';

const defaultHeaders = { 'User-Agent': 'aistudio-build' };

function getApiKey(): string {
  return process.env.GEMINI_API_KEY ?? '';
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

// Default v1 client for gemini-helium, gemini-3.5-flash-lite, gemini-4-neon, gemini-4-carbon, gemini-embedding-2, deep-research
export const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: { headers: defaultHeaders },
});

// v1beta client with 300s timeout for Lyria 4/3.5 music & Omni 1.2 Flash video
export const mediaBetaAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { timeout: 300_000, headers: defaultHeaders },
});

// v1beta client for Nano Banana 3 layered SVG generation
export const imageBetaAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { timeout: 120_000, headers: defaultHeaders },
});

// v1beta client for pre-recorded audio transcription (gemini-3.5-transcribe)
export const audioAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { timeout: 120_000, headers: defaultHeaders },
});

// v1beta client for Live API (gemini-4-live, gemini-4-live-translate, gemini-3.5-transcribe-live)
export const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: defaultHeaders },
});

// v1beta client for Decisions API (gemini-decision-2)
export const decisionsAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: defaultHeaders },
});

// v1beta client for Genie 4 interactive worlds & ephemeral auth tokens
export const genieAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: defaultHeaders },
});
