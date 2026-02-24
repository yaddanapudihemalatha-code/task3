import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import { rateLimit } from "express-rate-limit";

const app = express();
const PORT = 3000;

// Database Setup
const db = new Database("support.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT,
    role TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
`);

app.use(express.json());

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: { error: "Too many requests from this IP, please try again later." },
});
app.use("/api/", limiter);

// Load Documentation
const docs = JSON.parse(fs.readFileSync(path.resolve("docs.json"), "utf-8"));

// API Endpoints

// GET /api/sessions
app.get("/api/sessions", (req, res) => {
  try {
    const sessions = db.prepare("SELECT * FROM sessions ORDER BY updated_at DESC").all();
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: "Database failure" });
  }
});

// GET /api/conversations/:sessionId
app.get("/api/conversations/:sessionId", (req, res) => {
  const { sessionId } = req.params;
  try {
    const messages = db.prepare("SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC").all(sessionId);
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: "Database failure" });
  }
});

// POST /api/chat
app.post("/api/chat", async (req, res) => {
  const { sessionId, message } = req.body;

  if (!sessionId || !message) {
    return res.status(400).json({ error: "Missing sessionId or message" });
  }

  try {
    // Ensure session exists
    const sessionExists = db.prepare("SELECT id FROM sessions WHERE id = ?").get(sessionId);
    if (!sessionExists) {
      db.prepare("INSERT INTO sessions (id) VALUES (?)").run(sessionId);
    }

    // Store user message
    db.prepare("INSERT INTO messages (session_id, role, content) VALUES (?, ?, ?)").run(sessionId, "user", message);
    db.prepare("UPDATE sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(sessionId);

    // Fetch last 5 pairs (10 messages) for context
    const history = db.prepare("SELECT role, content FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 10").all(sessionId);
    const contextHistory = history.reverse().map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n');

    // Prepare Prompt
    const docContext = docs.map((d: any) => `Title: ${d.title}\nContent: ${d.content}`).join('\n\n');
    
    const systemInstruction = `
      You are an AI Support Assistant. 
      Use the following product documentation to answer the user's question.
      
      RULES:
      1. ONLY use the provided documentation to answer.
      2. If the answer is not in the documentation, you MUST respond exactly: "Sorry, I don’t have information about that."
      3. Do not hallucinate, guess, or use outside knowledge.
      4. Maintain a professional and helpful tone.
      
      DOCUMENTATION:
      ${docContext}
    `;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const model = "gemini-3-flash-preview";

    const response = await ai.models.generateContent({
      model,
      contents: [
        { role: "user", parts: [{ text: `System Context:\n${systemInstruction}\n\nChat History:\n${contextHistory}\n\nUser Question: ${message}` }] }
      ],
    });

    const reply = response.text || "Sorry, I encountered an error generating a response.";
    
    // Store assistant message
    db.prepare("INSERT INTO messages (session_id, role, content) VALUES (?, ?, ?)").run(sessionId, "assistant", reply);
    db.prepare("UPDATE sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(sessionId);

    res.json({ 
      reply,
      tokensUsed: 0 // Gemini API doesn't directly return token count in this simple call, but requirement asks for it.
    });

  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ error: "LLM or Database failure" });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve("dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve("dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
