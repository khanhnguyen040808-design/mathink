// MathInk Storage & Free User Accounts (IndexedDB + Local Auth — Zero License Keys)

const DB_NAME = 'MathInkDB_v2';
const DB_VERSION = 1;
const STORE_LECTURES = 'lectures';
const STORE_DRAFT = 'drafts';

const USERS_KEY = 'mathink_users_v2';
const SESSION_KEY = 'mathink_session_v2';
const SUBJECTS_KEY = 'mathink_subjects_v2';
const SETTINGS_KEY = 'mathink_settings_v2';

export const DEFAULT_SUBJECTS = [
  'Toán học',
  'Vật Lý',
  'Hóa học',
  'Tiếng Anh',
  'Chung'
];

export const DEFAULT_SETTINGS = {
  autoSave: true,
  showMarginTitle: true,
  autoReturnPen: true,
  holdToSnap: true,
  penOnly: false,
  pressureSensitivity: 'balanced', // light | balanced | heavy
  eraserTip: true,
  theme: 'light' // light | dark
};

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LECTURES)) {
        const store = db.createObjectStore(STORE_LECTURES, { keyPath: 'id' });
        store.createIndex('ownerId', 'ownerId', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFT)) {
        db.createObjectStore(STORE_DRAFT, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ==================== SETTINGS & SUBJECTS ====================

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadSubjects() {
  try {
    const raw = localStorage.getItem(SUBJECTS_KEY);
    const list = raw ? JSON.parse(raw) : DEFAULT_SUBJECTS;
    return Array.isArray(list) && list.length ? list : [...DEFAULT_SUBJECTS];
  } catch {
    return [...DEFAULT_SUBJECTS];
  }
}

export function addSubject(name) {
  const clean = name.trim();
  if (!clean) return loadSubjects();
  const list = loadSubjects();
  if (!list.includes(clean)) {
    list.push(clean);
    localStorage.setItem(SUBJECTS_KEY, JSON.stringify(list));
  }
  return list;
}

// ==================== FREE AUTH (TEACHER / STUDENT) ====================

function getUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
  } catch {
    return [];
  }
}

function setUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getActiveOwnerId() {
  const u = getCurrentUser();
  return u ? u.id : 'guest_local';
}

export async function registerUser({ fullName, email, password, role }) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Vui lòng nhập họ tên (ít nhất 2 ký tự).');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Email chưa đúng định dạng.');
  }
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu cần ít nhất 6 ký tự.');
  }

  const users = getUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.');
  }

  const salt = crypto.randomUUID().slice(0, 12);
  const hash = await sha256(`${salt}:${password}`);
  const user = {
    id: `u_${crypto.randomUUID().slice(0, 10)}`,
    fullName: cleanName,
    email: cleanEmail,
    role: role === 'teacher' ? 'teacher' : 'student',
    salt,
    hash,
    createdAt: Date.now()
  };
  users.push(user);
  setUsers(users);

  const session = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export async function loginUser({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const users = getUsers();
  const found = users.find((u) => u.email === cleanEmail);
  if (!found) {
    throw new Error('Không tìm thấy tài khoản với email này.');
  }
  const hash = await sha256(`${found.salt}:${password}`);
  if (hash !== found.hash) {
    throw new Error('Mật khẩu không chính xác.');
  }
  const session = {
    id: found.id,
    fullName: found.fullName,
    email: found.email,
    role: found.role
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
}

// ==================== LECTURES (INDEXEDDB) ====================

export async function saveLecture(lecture) {
  const db = await openDB();
  const ownerId = getActiveOwnerId();
  const record = {
    ...lecture,
    id: lecture.id || `lec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId,
    subject: lecture.subject || 'Toán học',
    folder: lecture.folder || '',
    updatedAt: Date.now(),
    createdAt: lecture.createdAt || Date.now()
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LECTURES, 'readwrite');
    tx.objectStore(STORE_LECTURES).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listLectures() {
  const db = await openDB();
  const ownerId = getActiveOwnerId();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LECTURES, 'readonly');
    const idx = tx.objectStore(STORE_LECTURES).index('ownerId');
    const req = idx.getAll(ownerId);
    req.onsuccess = () => {
      const items = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getLecture(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LECTURES, 'readonly');
    const req = tx.objectStore(STORE_LECTURES).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLecture(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LECTURES, 'readwrite');
    tx.objectStore(STORE_LECTURES).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveDraft(data) {
  try {
    const db = await openDB();
    const key = `draft_${getActiveOwnerId()}`;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFT, 'readwrite');
      tx.objectStore(STORE_DRAFT).put({ key, data, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function loadDraft() {
  try {
    const db = await openDB();
    const key = `draft_${getActiveOwnerId()}`;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFT, 'readonly');
      const req = tx.objectStore(STORE_DRAFT).get(key);
      req.onsuccess = () => resolve(req.result?.data || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}
