import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError, validateProject } from './validate.mjs';

const derive = promisify(scrypt);
const token = () => randomBytes(32).toString('base64url');
const digest = s => createHash('sha256').update(s).digest('hex');
const sessionDays = 7;
const day = 86_400_000;
const missing = () => { throw new ApiError(404, 'Project, version or link unavailable.'); };

async function passwordHash(password, salt) {
  return derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
}

function cookie(request, name) {
  const header = request.headers.cookie || '';
  return header.split(';').map(c => c.trim()).find(c => c.startsWith(name+'='))?.slice(name.length+1);
}

function cookieHeader(name, value, days, secure) {
  return name+'='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(days*86400)+(secure?'; Secure':'');
}

export function createStore(file, { secure = false } = {}) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, secret BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS user_projects ON projects(owner);
    CREATE TABLE IF NOT EXISTS versions (
      project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL,
      document TEXT NOT NULL, PRIMARY KEY(project,revision));
    CREATE TABLE IF NOT EXISTS shares (
      token TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
      document TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER);
    CREATE INDEX IF NOT EXISTS share_owners ON shares(owner);
    CREATE INDEX IF NOT EXISTS share_expiry ON shares(expires);
  `);

  function transaction(write) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = write();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function cleanup() {
    const now = Date.now();
    db.prepare('DELETE FROM shares WHERE expires<=?').run(now);
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
  }
  cleanup();
  const timer = setInterval(cleanup, day / 24).unref();
  const getUser = req => db.prepare(`
    SELECT u.id, u.email FROM users u JOIN sessions s ON u.id=s.owner
    WHERE s.digest=? AND s.expires>?`).get(digest(cookie(req,'robo_session') || ''), Date.now());

  async function authenticate(mode, data, req, res) {
    const prev = digest(cookie(req, 'robo_session') || '');
    const https = secure || req.socket.encrypted;
    if (mode === 'logout') {
      db.prepare('DELETE FROM sessions WHERE digest=?').run(prev);
      res.setHeader('Set-Cookie', cookieHeader('robo_session','',0,https));
      return { user:null };
    }
    const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof data?.password !== 'string' || data.password.length < 12 || data.password.length > 256)
      throw new ApiError(400, 'Enter a valid email and a password with 12 to 256 characters.');
    let user = db.prepare('SELECT id,salt,secret FROM users WHERE email=?').get(email);
    const salt = user?.salt || token();
    const secret = await passwordHash(data.password, salt);
    if (mode === 'register') {
      const created = db.prepare('INSERT OR IGNORE INTO users(email,salt,secret) VALUES (?,?,?)').run(email,salt,secret);
      if (!created.changes) throw new ApiError(409, 'That email is registered. Try signing in.');
      user = {id:created.lastInsertRowid};
    } else if (!user || !timingSafeEqual(secret, user.secret)) {
      throw new ApiError(401, 'Incorrect email or password.');
    }
    const value = token();
    transaction(() => {
      db.prepare('DELETE FROM sessions WHERE digest=?').run(prev);
      db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(value),user.id,Date.now()+sessionDays*day);
    });
    res.setHeader('Set-Cookie',cookieHeader('robo_session',value,sessionDays,https));
    return {user:{email}};
  }

  function projects(user, method, id, revisions, version, data) {
    if (!user) throw new ApiError(401, 'Sign in to access cloud projects.');
    if (method==='GET') {
      if (!id) return {projects:db.prepare(`
        SELECT p.id,v.revision,v.title,v.updated FROM projects p JOIN versions v
        ON v.project=p.id AND v.revision=p.revision WHERE p.owner=? ORDER BY v.updated DESC
      `).all(user.id)};
      const project = db.prepare('SELECT revision FROM projects WHERE id=? AND owner=?').get(id,user.id);
      if (!project) missing();
      if (revisions && !version)
        return {versions:db.prepare('SELECT revision,title,updated FROM versions WHERE project=? ORDER BY revision DESC').all(id)};
      const record = db.prepare('SELECT document FROM versions WHERE project=? AND revision=?')
        .get(id,version || project.revision);
      if (!record) missing();
      return {document:JSON.parse(record.document)};
    }
    if (revisions) missing();
    if (method==='DELETE' && id) {
      if (!db.prepare('DELETE FROM projects WHERE id=? AND owner=?').run(id,user.id).changes) missing();
      return {deleted:true};
    }
    if (!((method==='POST' && !id) || (method==='PUT' && id))) missing();
    const text = validateProject(data?.document);
    return transaction(() => {
      let revision = 1;
      if (id) {
        const current = db.prepare('SELECT revision FROM projects WHERE id=? AND owner=?').get(id,user.id);
        if (!current) missing();
        if (current.revision !== data.revision)
          throw new ApiError(409, 'This project changed. Refresh the project list before saving.');
        revision = current.revision + 1;
        db.prepare('UPDATE projects SET revision=? WHERE id=? AND owner=?').run(revision,id,user.id);
      } else {
        if (db.prepare('SELECT COUNT(*) AS n FROM projects WHERE owner=?').get(user.id).n >= 100)
          throw new ApiError(409, 'Remove an old project to make space for a new one.');
        id = token();
        db.prepare('INSERT INTO projects VALUES (?,?,?)').run(id,user.id,revision);
      }
      db.prepare('INSERT INTO versions VALUES (?,?,?,?,?)').run(id,revision,data.document.title,Date.now(),text);
      db.prepare('DELETE FROM versions WHERE project=? AND revision<=?').run(id,revision-25);
      return {id, revision};
    });
  }

  function shares(user, method, key, data, req, res) {
    const now = Date.now();
    if (method==='GET' && key) {
      const snapshot = db.prepare('SELECT document FROM shares WHERE token=? AND (expires IS NULL OR expires>?)').get(key,now);
      if (!snapshot) missing();
      return {document:JSON.parse(snapshot.document)};
    }
    // A guest can manage only links created from the same browser profile.
    const guest = cookie(req,'robo_guest');
    const capability = guest && /^[A-Za-z0-9_-]{43}$/.test(guest) ? guest : token();
    const owner = user ? 'user:'+user.id : 'guest:'+digest(capability);
    if (method==='GET' && !key)
      return {shares:db.prepare(`
        SELECT token,title,created,expires FROM shares
        WHERE owner=? AND (expires IS NULL OR expires>?) ORDER BY created DESC`).all(owner,now)};
    if (method==='DELETE' && key) {
      if (!db.prepare('DELETE FROM shares WHERE owner=? AND token=?').run(owner,key).changes) missing();
      return {deleted:true};
    }
    if (method==='POST' && !key) {
      const text = validateProject(data?.document);
      if (db.prepare('SELECT COUNT(*) AS n FROM shares WHERE owner=? AND (expires IS NULL OR expires>?)')
          .get(owner,now).n >= (user ? 100 : 20))
        throw new ApiError(409, 'Revoke an older snapshot before sharing another project.');
      const value = token();
      const expires = user ? null : now+30*day;
      db.prepare('INSERT INTO shares VALUES (?,?,?,?,?,?)').run(value,owner,data.document.title,text,now,expires);
      if (!user) res.setHeader('Set-Cookie',cookieHeader('robo_guest',capability,31,secure || req.socket.encrypted));
      return {token:value, title:data.document.title, created:now, expires};
    }
    missing();
  }

  return {
    async handle(req,res,path,data) {
      const user = getUser(req);
      const method = req.method;
      if (path==='/api/session' && method==='GET') return {user:user?{email:user.email}:null};
      const auth = path.match(/^\/api\/auth\/(register|login|logout)$/);
      if (auth && method==='POST') return authenticate(auth[1],data,req,res);
      const project = path.match(/^\/api\/projects(?:\/([\w-]{43})(?:\/(versions)(?:\/([1-9]\d{0,8}))?)?)?$/);
      if (project) return projects(user,method,project[1],project[2],Number(project[3]),data);
      const share = path.match(/^\/api\/shares(?:\/([\w-]{43}))?$/);
      if (share) return shares(user,method,share[1],data,req,res);
      missing();
    },
    close() { clearInterval(timer); db.close(); },
  };
}
