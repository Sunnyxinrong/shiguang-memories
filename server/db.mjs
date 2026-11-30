import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const defaultSettings = { name: '朋友', birthYear: null, dialogue: true, speakReplies: false, browserSpeech: false, cloudConsent: false, asrCloudConsent: false, speechMode: 'browser', includeByDefault: true, largeText: false };
export function createStore(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'shiguang.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, text TEXT NOT NULL, created_at TEXT NOT NULL, audio_id TEXT, is_demo INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS audio (id TEXT PRIMARY KEY, data BLOB NOT NULL, mime TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, data TEXT NOT NULL, included INTEGER NOT NULL DEFAULT 1, favorite INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, source_id TEXT REFERENCES sources(id) ON DELETE CASCADE, role TEXT NOT NULL, text TEXT NOT NULL, mode TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS submissions (id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, fingerprint TEXT NOT NULL, result TEXT);
    CREATE TABLE IF NOT EXISTS transcriptions (id TEXT PRIMARY KEY, source_id TEXT REFERENCES sources(id) ON DELETE CASCADE, text TEXT NOT NULL, evidence TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS asr_trials (id TEXT PRIMARY KEY, audio_id TEXT NOT NULL REFERENCES audio(id), transcription_id TEXT NOT NULL REFERENCES transcriptions(id), details TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS immutable_transcript BEFORE UPDATE OF text,evidence,created_at ON transcriptions BEGIN SELECT RAISE(ABORT, 'Original transcript is immutable'); END;
    CREATE INDEX IF NOT EXISTS idx_stories_source ON stories(source_id);
    CREATE TRIGGER IF NOT EXISTS immutable_source BEFORE UPDATE ON sources BEGIN SELECT RAISE(ABORT, 'Original sources are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS immutable_audio BEFORE UPDATE ON audio BEGIN SELECT RAISE(ABORT, 'Original audio is immutable'); END;`);
  db.prepare('INSERT OR IGNORE INTO settings VALUES (1,?)').run(JSON.stringify(defaultSettings));
  const settings = () => ({ ...defaultSettings, ...JSON.parse(db.prepare('SELECT value FROM settings WHERE id=1').get().value) });
  const allStories = () => db.prepare('SELECT stories.*, sources.created_at, sources.text AS original, sources.audio_id, sources.is_demo FROM stories JOIN sources ON sources.id=stories.source_id').all().map(r => ({ ...JSON.parse(r.data), id: r.id, sourceId: r.source_id, included: !!r.included, favorite: !!r.favorite, createdAt: r.created_at, original: r.original, audioId: r.audio_id, isDemo: !!r.is_demo })).sort((a,b) => (a.year ?? 9999) - (b.year ?? 9999) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  function transaction(fn) { db.exec('BEGIN IMMEDIATE'); try { const v = fn(); db.exec('COMMIT'); return v; } catch(e) { db.exec('ROLLBACK'); throw e; } }
  return {
    db, settings, allStories, transaction,
    updateSettings(patch) { const next = { ...settings(), ...patch }; db.prepare('UPDATE settings SET value=? WHERE id=1').run(JSON.stringify(next)); return next; },
    source(id) { return db.prepare('SELECT * FROM sources WHERE id=?').get(id); },
    addAudio(data, mime) { const id = randomUUID(); db.prepare('INSERT INTO audio VALUES (?,?,?,?)').run(id, data, mime, new Date().toISOString()); return id; },
    audio(id) { return db.prepare('SELECT * FROM audio WHERE id=?').get(id); },
    addTranscript(text,evidence) { const id=randomUUID();db.prepare('INSERT INTO transcriptions VALUES (?,NULL,?,?,?)').run(id,text,JSON.stringify(evidence),new Date().toISOString());return id; },
    transcript(id) { const row=db.prepare('SELECT * FROM transcriptions WHERE id=?').get(id);return row ? {...row,evidence:JSON.parse(row.evidence)} : null; },
    linkTranscript(id,sourceId) { const row=db.prepare('SELECT source_id FROM transcriptions WHERE id=?').get(id);if(!row || row.source_id && row.source_id!==sourceId)throw new Error('转写记录已关联其他讲述。');db.prepare('UPDATE transcriptions SET source_id=? WHERE id=?').run(sourceId,id); },
    addTrial(audioId,transcriptId,details) { const id=randomUUID();db.prepare('INSERT INTO asr_trials VALUES (?,?,?,?,?)').run(id,audioId,transcriptId,JSON.stringify(details),new Date().toISOString());return id; },
    trials() { return db.prepare('SELECT a.*,t.text AS hypothesis,t.evidence FROM asr_trials a JOIN transcriptions t ON t.id=a.transcription_id ORDER BY a.created_at DESC').all().map(r=>({id:r.id,audioId:r.audio_id,transcriptId:r.transcription_id,createdAt:r.created_at,hypothesis:r.hypothesis,evidence:JSON.parse(r.evidence),...JSON.parse(r.details)})); },
    deleteTrial(id) { return transaction(()=>{const row=db.prepare('SELECT * FROM asr_trials WHERE id=?').get(id);if(!row)return false;db.prepare('DELETE FROM asr_trials WHERE id=?').run(id);db.prepare('DELETE FROM transcriptions WHERE id=? AND source_id IS NULL AND id NOT IN (SELECT transcription_id FROM asr_trials)').run(row.transcription_id);db.prepare('DELETE FROM audio WHERE id=? AND id NOT IN (SELECT audio_id FROM sources WHERE audio_id IS NOT NULL) AND id NOT IN (SELECT audio_id FROM asr_trials)').run(row.audio_id);return true;}); },
    addSource(text, audioId = null, isDemo = false) { const id = randomUUID(); db.prepare('INSERT INTO sources VALUES (?,?,?,?,?)').run(id, text, new Date().toISOString(), audioId, Number(isDemo)); return id; },
    addStories(sourceId, extracted, included) { return extracted.map(story => { const id = randomUUID(); db.prepare('INSERT INTO stories VALUES (?,?,?,?,0)').run(id, sourceId, JSON.stringify(story), Number(included)); return id; }); },
    addMessage(sourceId, role, text, mode = null) { db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?)').run(randomUUID(), sourceId, role, text, mode, new Date().toISOString()); },
    messages() { return db.prepare('SELECT id,source_id AS sourceId,role,text,mode,created_at AS createdAt FROM messages ORDER BY created_at,rowid').all(); },
    submission(id) { return db.prepare('SELECT * FROM submissions WHERE id=?').get(id); },
    addSubmission(id,sourceId,fingerprint) { db.prepare('INSERT INTO submissions VALUES (?,?,?,NULL)').run(id,sourceId,fingerprint); },
    completeSubmission(id,result) { db.prepare('UPDATE submissions SET result=? WHERE id=?').run(JSON.stringify(result),id); },
    updateStory(id, patch) {
      const row = db.prepare('SELECT * FROM stories WHERE id=?').get(id); if (!row) return null;
      const { included, favorite, ...dataPatch } = patch;
      db.prepare('UPDATE stories SET data=?,included=?,favorite=? WHERE id=?').run(JSON.stringify({ ...JSON.parse(row.data), ...dataPatch }), included === undefined ? row.included : Number(included), favorite === undefined ? row.favorite : Number(favorite), id);
      return allStories().find(s => s.id === id);
    },
    deleteSource(id) { return transaction(() => { const row = db.prepare('SELECT audio_id FROM sources WHERE id=?').get(id); if (!row) return false;const ids=[row.audio_id,...db.prepare("SELECT json_extract(evidence,'$.audioId') AS id FROM transcriptions WHERE source_id=?").all(id).map(r=>r.id)].filter(Boolean);db.prepare('DELETE FROM sources WHERE id=?').run(id);for(const audioId of ids)db.prepare('DELETE FROM audio WHERE id=? AND id NOT IN (SELECT audio_id FROM sources WHERE audio_id IS NOT NULL) AND id NOT IN (SELECT audio_id FROM asr_trials)').run(audioId);return true; }); },
    stats() { const stories = allStories(); const dates = stories.map(s => s.year).filter(y => y !== null); return { stories: stories.length, sources: db.prepare('SELECT COUNT(*) AS n FROM sources').get().n, days: db.prepare("SELECT COUNT(DISTINCT date(created_at,'+8 hours')) AS n FROM sources").get().n, people: new Set(stories.flatMap(s => s.people)).size, included: stories.filter(s => s.included).length, span: dates.length ? Math.max(...dates) - Math.min(...dates) : 0 }; },
    cleanOrphanAudio() { const cutoff=new Date(Date.now()-86400_000).toISOString();db.prepare('DELETE FROM transcriptions WHERE source_id IS NULL AND id NOT IN (SELECT transcription_id FROM asr_trials) AND created_at < ?').run(cutoff);db.prepare("DELETE FROM audio WHERE id NOT IN (SELECT audio_id FROM sources WHERE audio_id IS NOT NULL) AND id NOT IN (SELECT audio_id FROM asr_trials) AND id NOT IN (SELECT json_extract(evidence,'$.audioId') FROM transcriptions WHERE json_extract(evidence,'$.audioId') IS NOT NULL) AND created_at < ?").run(cutoff); },
    close() { db.close(); },
  };
}
