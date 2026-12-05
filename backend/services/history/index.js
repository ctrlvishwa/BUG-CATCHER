import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

let supabaseClient = null;

if (config.supabase.isConfigured) {
  try {
    supabaseClient = createClient(config.supabase.url, config.supabase.serviceRoleKey);
    logger.info('Supabase client initialized successfully');
  } catch (err) {
    logger.warn('Supabase client initialization failed:', err.message);
  }
}

const DATA_DIR = path.resolve('data');
const LOCAL_HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const MAX_LOCAL_RECORDS = 500;

async function ensureLocalStore() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      await fs.access(LOCAL_HISTORY_FILE);
    } catch {
      await fs.writeFile(LOCAL_HISTORY_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  } catch (err) {
    logger.error('Error ensuring local storage:', err.message);
  }
}

async function getLocalRecords() {
  await ensureLocalStore();
  try {
    const data = await fs.readFile(LOCAL_HISTORY_FILE, 'utf-8');
    return JSON.parse(data) || [];
  } catch {
    return [];
  }
}

async function saveLocalRecords(records) {
  await ensureLocalStore();
  const tmp = `${LOCAL_HISTORY_FILE}.tmp.${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(records.slice(0, MAX_LOCAL_RECORDS), null, 2), 'utf-8');
  await fs.rename(tmp, LOCAL_HISTORY_FILE);
}

/**
 * Saves an analysis session to Supabase or local storage fallback
 */
export async function saveAnalysisSession({
  userId = 'guest',
  userEmail = 'guest@bugcatcher.pro',
  projectName = 'Untitled',
  language = 'javascript',
  code = '',
  score = 100,
  summary = '',
  metrics = {},
  diagnostics = [],
  fixedCode = '',
  report = {}
}) {
  const sessionId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const snippet = code.trim().slice(0, 160).replace(/\r\n|\r|\n/g, ' ');

  // 1. Try Supabase if configured
  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('analysis_sessions')
        .insert([
          {
            id: sessionId,
            user_id: userId,
            user_email: userEmail,
            project_name: projectName,
            language,
            snippet,
            score,
            summary,
            metrics,
            diagnostics,
            fixed_code: fixedCode,
            report,
            created_at: timestamp
          }
        ])
        .select()
        .single();

      if (!error && data) {
        logger.info(`Session [${sessionId}] saved to Supabase`);
        return { id: sessionId, ...data };
      }
      logger.warn('Supabase insert failed, falling back to local storage:', error?.message);
    } catch (err) {
      logger.warn('Supabase error:', err.message);
    }
  }

  // 2. Local fallback
  const records = await getLocalRecords();
  const entry = {
    id: sessionId,
    userId,
    userEmail: userEmail.toLowerCase(),
    projectName,
    language,
    snippet,
    code: code.slice(0, 50000), // store up to 50k chars locally
    score,
    summary,
    metrics,
    diagnostics,
    fixedCode,
    report,
    createdAt: timestamp
  };

  records.unshift(entry);
  await saveLocalRecords(records);
  logger.info(`Session [${sessionId}] saved to local storage`);
  return entry;
}

/**
 * Retrieves paginated analysis history for a user
 */
export async function fetchUserHistory({ userId, userEmail, limit = 50, offset = 0 }) {
  // 1. Try Supabase
  if (supabaseClient && userId && userId !== 'guest') {
    try {
      const { data, error } = await supabaseClient
        .from('analysis_sessions')
        .select('id, project_name, language, snippet, score, summary, metrics, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (!error && Array.isArray(data)) {
        return data.map(d => ({
          id: d.id,
          projectName: d.project_name,
          language: d.language,
          snippet: d.snippet,
          score: d.score,
          summary: d.summary,
          metrics: d.metrics,
          createdAt: d.created_at
        }));
      }
    } catch (err) {
      logger.warn('Supabase fetch failed:', err.message);
    }
  }

  // 2. Local fallback with strict user isolation
  const records = await getLocalRecords();
  const effectiveUid = userId || 'guest';

  return records
    .filter(r => {
      if (effectiveUid === 'guest') {
        return r.userId === 'guest';
      }
      return r.userId === effectiveUid;
    })
    .slice(offset, offset + limit)
    .map(r => ({
      id: r.id,
      projectName: r.projectName || 'Source',
      language: r.language,
      snippet: r.snippet,
      score: r.score,
      summary: r.summary,
      metrics: r.metrics,
      diagnosticsCount: r.diagnostics?.length || 0,
      createdAt: r.createdAt
    }));
}

/**
 * Retrieves single session details by ID (enforcing ownership)
 */
export async function fetchSessionById(sessionId, userId = 'guest') {
  const effectiveUid = userId || 'guest';
  if (supabaseClient) {
    try {
      const query = supabaseClient
        .from('analysis_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', effectiveUid);
      const { data, error } = await query.single();
      if (!error && data) {
        return {
          id: data.id,
          projectName: data.project_name,
          language: data.language,
          snippet: data.snippet,
          score: data.score,
          summary: data.summary,
          metrics: data.metrics,
          diagnostics: data.diagnostics,
          fixedCode: data.fixed_code,
          report: data.report,
          createdAt: data.created_at
        };
      }
    } catch (err) {
      logger.warn('Supabase single fetch failed:', err.message);
    }
  }

  const records = await getLocalRecords();
  const found = records.find(r => r.id === sessionId);
  if (!found) return null;
  if (found.userId !== effectiveUid) return null;
  return found;
}

/**
 * Deletes a session by ID (enforcing ownership)
 */
export async function deleteSessionById(sessionId, userId = 'guest') {
  const effectiveUid = userId || 'guest';
  if (supabaseClient && effectiveUid !== 'guest') {
    try {
      const { error } = await supabaseClient
        .from('analysis_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', effectiveUid);
      if (!error) return true;
    } catch (err) {
      logger.warn('Supabase delete error:', err.message);
    }
  }

  const records = await getLocalRecords();
  const filtered = records.filter(r => {
    if (r.id !== sessionId) return true;
    return r.userId !== effectiveUid; // Keep if owned by another user
  });

  const removed = filtered.length !== records.length;
  if (removed) {
    await saveLocalRecords(filtered);
  }
  return removed;
}

/**
 * Clears all saved history for the verified user
 */
export async function clearUserHistory(userId = 'guest') {
  const effectiveUid = userId || 'guest';
  if (supabaseClient && effectiveUid !== 'guest') {
    try {
      const { error } = await supabaseClient
        .from('analysis_sessions')
        .delete()
        .eq('user_id', effectiveUid);
      if (!error) return true;
    } catch (err) {
      logger.warn('Supabase clear history error:', err.message);
    }
  }

  const records = await getLocalRecords();
  const remaining = records.filter(r => r.userId !== effectiveUid);
  const removedCount = records.length - remaining.length;
  if (removedCount > 0) {
    await saveLocalRecords(remaining);
  }
  return removedCount;
}
