import Groq from 'groq-sdk';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

let groqClient = null;

function getGroq() {
  if (!groqClient) {
    if (!config.groq.apiKey) {
      throw new Error('GROQ_API_KEY is not configured in environment.');
    }
    groqClient = new Groq({ apiKey: config.groq.apiKey });
  }
  return groqClient;
}

const SYSTEM_PROMPT_ANALYZE = `You are a Principal Software Verification & Security Compiler Engineer.
Analyze the provided code chunk strictly and return a valid JSON object adhering to this schema:

{
  "diagnostics": [
    {
      "id": "ERR-001",
      "file": "source",
      "startLine": 14,
      "startColumn": 5,
      "endLine": 14,
      "endColumn": 25,
      "severity": "critical",
      "category": "security_vulnerability",
      "title": "SQL Injection Vector",
      "message": "Raw string concatenation in SQL query allows arbitrary SQL execution.",
      "rootCause": "Unsanitized user-supplied variable concatenated into query string.",
      "suggestedFix": "const query = 'SELECT * FROM users WHERE id = ?'; db.execute(query, [id]);",
      "confidence": 0.95,
      "source": "ai_auditor",
      "verified": false
    }
  ],
  "fixedChunk": "// Repaired code for this chunk with fixes applied, or empty string if no issues.",
  "chunkSummary": "Summary of observations in this chunk.",
  "securityObservations": ["Observation 1"],
  "performanceObservations": ["Observation 1"]
}

STRICT LOCATION RULES:
1. "startLine" and "endLine" MUST refer to the absolute line numbers shown in the [Source Lines X-Y] header. NEVER invent line numbers outside this range.
2. "severity" MUST be one of: "critical", "high", "medium", "low".
3. "category" MUST be one of: "syntax_error", "security_vulnerability", "runtime_risk", "logic_error", "type_error", "performance", "code_quality".
4. Output strictly the JSON object without markdown formatting.`;

function extractJSON(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  // Strip code block markers
  const unblocked = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(unblocked);
  } catch {
    const firstBrace = unblocked.indexOf('{');
    const lastBrace = unblocked.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(unblocked.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Failed to parse structured JSON from model response');
  }
}

/**
 * Executes an analysis on a single code chunk with automatic retries and fallback
 */
export async function analyzeChunk(chunk, language = 'javascript') {
  const groq = getGroq();
  const modelsToTry = config.groq.candidateModels || [
    config.groq.model,
    config.groq.fallbackModel,
    'openai/gpt-oss-20b'
  ];
  let lastError = null;

  const userPrompt = `Language: ${language}
${chunk.contextHeader || ''}

Source Code:
${chunk.code}

Respond ONLY with the requested JSON object.`;

  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= config.groq.maxRetries; attempt++) {
      // Try with json_object first, fallback to standard completion if json_validate_failed
      for (const useJsonFormat of [true, false]) {
        try {
          const reqPayload = {
            messages: [
              { role: 'system', content: SYSTEM_PROMPT_ANALYZE },
              { role: 'user', content: userPrompt }
            ],
            model,
            temperature: 0.1
          };
          if (useJsonFormat) {
            reqPayload.response_format = { type: 'json_object' };
          }

          const completion = await groq.chat.completions.create(reqPayload);

          const raw = completion.choices[0]?.message?.content;
          if (!raw) continue;

          const parsed = extractJSON(raw);
          if (!parsed) continue;

          // Validate line bounds
          const validDiagnostics = (Array.isArray(parsed.diagnostics) ? parsed.diagnostics : []).map(diag => {
            let line = Number(diag.startLine);
            if (isNaN(line) || line < chunk.startLine || line > chunk.endLine) {
              line = chunk.startLine; // Clamp to chunk range if hallucinated
            }
            return {
              id: diag.id || `DIAG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              file: diag.file || 'source',
              startLine: line,
              startColumn: Number(diag.startColumn) || 1,
              endLine: Number(diag.endLine) || line,
              endColumn: Number(diag.endColumn) || 10,
              severity: ['critical', 'high', 'medium', 'low'].includes(diag.severity) ? diag.severity : 'medium',
              category: diag.category || 'logic_error',
              title: diag.title || 'Potential Bug or Risk',
              message: diag.message || '',
              rootCause: diag.rootCause || '',
              suggestedFix: diag.suggestedFix || '',
              confidence: typeof diag.confidence === 'number' ? Math.max(0, Math.min(1, diag.confidence)) : 0.85,
              source: 'ai_auditor',
              verified: false
            };
          });

          return {
            diagnostics: validDiagnostics,
            fixedChunk: parsed.fixedChunk || '',
            chunkSummary: parsed.chunkSummary || '',
            securityObservations: parsed.securityObservations || [],
            performanceObservations: parsed.performanceObservations || []
          };
        } catch (err) {
          lastError = err;
          // If json_validate_failed and we used jsonFormat, loop will try without jsonFormat
          if (useJsonFormat && (err.message?.includes('json_validate_failed') || err.error?.code === 'json_validate_failed')) {
            logger.warn(`Model [${model}] JSON mode failed, falling back to direct extraction...`);
            continue;
          }

          logger.warn(`Analysis failed on model [${model}], attempt ${attempt}:`, err.message);
          
          // Exponential backoff if rate limited
          if (err.status === 429 || err.message?.includes('rate limit')) {
            await new Promise(r => setTimeout(r, 2000 * attempt));
          } else {
            await new Promise(r => setTimeout(r, 800));
          }
          break; // break inner format loop to proceed to next attempt or model
        }
      }
    }
  }

  throw new Error(`Code analysis engine failed: ${lastError?.message || 'Unknown error'}`);
}
