import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  onSnapshot
} from 'firebase/firestore';
import {
  Camera,
  Play,
  Pause,
  Square,
  RotateCcw,
  Users,
  Sparkles,
  Tv,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Upload,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  LogOut,
  AlertTriangle,
  Zap,
  Image as ImageIcon,
  Volume2,
  VolumeX,
  Sun,
  Flashlight,
  Printer,
  Trophy,
  Eye,
  X,
  Layers
} from 'lucide-react';

// ============================================================================
// 1. KONFIGURASI FIREBASE (OPSIONAL — OTOMATIS FALLBACK KE REAL-TIME DEMO)
// ============================================================================
const firebaseConfigFromEnv = {
  apiKey: import.meta?.env?.VITE_FIREBASE_API_KEY,
  authDomain: import.meta?.env?.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta?.env?.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta?.env?.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta?.env?.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta?.env?.VITE_FIREBASE_APP_ID
};

const isFirebaseConfigured = Boolean(
  firebaseConfigFromEnv.apiKey && firebaseConfigFromEnv.projectId
);

let db = null;
let auth = null;

if (isFirebaseConfigured) {
  try {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfigFromEnv);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.warn('Firebase init fallback to local/demo mode:', err);
  }
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'makrab-abf-find-me-v4';
const LOCAL_STORAGE_KEY = 'find_me_makrab_abf_v4';
const CHANNEL_NAME = 'find_me_makrab_abf_sync_v4';

// ============================================================================
// 2. MESIN AUDIO (SFX KLIK, KAMERA, TIMER 5 DETIK, PRINTER SOFT, BACKSOUND)
// ============================================================================
const soundEngine = {
  ctx: null,
  muted: false,
  bgTimer: null,
  bgStep: 0,

  getCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  playClick(freq = 660) {
    try {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.055);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch (_) {}
  },

  playShutter() {
    try {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * 0.09);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.02));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    } catch (_) {}
  },

  playCountdownBeep(isFinal = false) {
    try {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isFinal ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isFinal ? 1046 : 784, now);
      gain.gain.setValueAtTime(isFinal ? 0.12 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinal ? 0.34 : 0.14));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (isFinal ? 0.36 : 0.15));
    } catch (_) {}
  },

  playPrinterDispense() {
    try {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Efek mesin cetak yang halus (warm low-pass noise + soft pad)
      const duration = 1.8;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.25;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.Q.setValueAtTime(0.7, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.09, now + 0.25);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);

      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(523.25, now + 0.35);
      chime.frequency.exponentialRampToValueAtTime(659.25, now + 0.9);
      cGain.gain.setValueAtTime(0.001, now + 0.35);
      cGain.gain.linearRampToValueAtTime(0.04, now + 0.55);
      cGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.4);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(now + 0.35);
      chime.stop(now + 1.45);
    } catch (_) {}
  },

  startSessionBacksound(mode) {
    this.stopSessionBacksound();
    if (this.muted || mode === 'home') return;
    const notesMap = {
      rules: [261.63, 329.63, 392.0, 493.88],
      join: [293.66, 369.99, 440.0, 587.33],
      play: [329.63, 392.0, 523.25, 659.25],
      admin: [220.0, 277.18, 329.63, 440.0],
      projector: [261.63, 392.0, 523.25, 659.25]
    };
    const notes = notesMap[mode] || notesMap.play;
    this.bgTimer = window.setInterval(() => {
      if (this.muted) return;
      try {
        const ctx = this.getCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const freq = notes[this.bgStep % notes.length];
        this.bgStep += 1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.linearRampToValueAtTime(0.014, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.95);
      } catch (_) {}
    }, 1150);
  },

  stopSessionBacksound() {
    if (this.bgTimer) {
      clearInterval(this.bgTimer);
      this.bgTimer = null;
    }
  }
};

// ============================================================================
// 3. BANK REFERENSI POSE BAWAAN (SVG DATA URI — BISA DITAMBAH BEBAS OLEH ADMIN)
// ============================================================================
const createPoseSvg = (title, subtitle, accent, symbol) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0d1426"/>
        <stop offset="100%" stop-color="#1b2642"/>
      </linearGradient>
    </defs>
    <rect width="480" height="360" rx="24" fill="url(#bg)"/>
    <circle cx="175" cy="128" r="34" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="3"/>
    <path d="M115 268 C115 208, 235 208, 235 268" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="3"/>
    <circle cx="305" cy="128" r="34" fill="#f3c97a" fill-opacity="0.22" stroke="#f3c97a" stroke-width="3"/>
    <path d="M245 268 C245 208, 365 208, 365 268" fill="#f3c97a" fill-opacity="0.16" stroke="#f3c97a" stroke-width="3"/>
    <text x="240" y="64" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="800">${title}</text>
    <text x="240" y="314" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="16" font-weight="700">${symbol} ${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const DEFAULT_POSE_POOL = [
  { id: 'pose-1', label: 'Glow Peace Sign', url: createPoseSvg('GLOW PEACE', 'DUA JARI MENYALA', '#70f5c6', '✌️') },
  { id: 'pose-2', label: 'Heart Hands', url: createPoseSvg('HEART HANDS', 'HATI BERSAMA', '#fb7185', '🫶') },
  { id: 'pose-3', label: 'Candid Laugh', url: createPoseSvg('CANDID LAUGH', 'TAWA LEPAS', '#f3c97a', '😄') },
  { id: 'pose-4', label: 'Finger Heart', url: createPoseSvg('FINGER HEART', 'MINI LOVE', '#a78bfa', '🫰') },
  { id: 'pose-5', label: 'Rock Glow', url: createPoseSvg('ROCK GLOW', 'MAKRAB VIBES', '#38bdf8', '🤘') },
  { id: 'pose-6', label: 'Side Wink', url: createPoseSvg('SIDE WINK', 'KEDIP BARENG', '#70f5c6', '😉') }
];

// ============================================================================
// 4. UTILITAS BANTUAN (KOMPRESI FOTO, ACAK UNIK, FORMAT WAKTU)
// ============================================================================
const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
};

const generateRoomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
};

const pickRandomDistinct = (list, count, excludeValue = null) => {
  const filtered = excludeValue ? list.filter((item) => item !== excludeValue) : [...list];
  const copy = [...filtered];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
};

const compressImageFile = (file, maxWidth = 800, quality = 0.76) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

const readLocalStore = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return { rooms: {}, assignments: {} };
    return JSON.parse(raw);
  } catch (_) {
    return { rooms: {}, assignments: {} };
  }
};

const writeLocalStore = (data) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (_) {}
};

// ============================================================================
// 5. KOMPONEN UTAMA APP
// ============================================================================
export default function App() {
  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const initialMode = urlParams.get('mode') || 'home';
  const initialRoom = (urlParams.get('room') || '').toUpperCase();
  const isParticipantInviteLink = initialMode === 'join' && Boolean(initialRoom);

  const [page, setPage] = useState(initialMode);
  const [muted, setMuted] = useState(false);

  // Auth Admin
  const [user, setUser] = useState(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isDemoAdmin, setIsDemoAdmin] = useState(false);

  // State Room & Real-time Sync
  const [activeRoomCode, setActiveRoomCode] = useState(initialRoom);
  const [roomData, setRoomData] = useState(null);
  const [assignmentsMap, setAssignmentsMap] = useState({});
  const [localStore, setLocalStore] = useState(() => readLocalStore());

  // Form Buat Room
  const [nimInputText, setNimInputText] = useState(
    '10401\n10402\n10403\n10404\n10405\n10406'
  );
  const [durationSeconds, setDurationSeconds] = useState(180);
  const [posePool, setPosePool] = useState(DEFAULT_POSE_POOL);
  const [newPoseLabel, setNewPoseLabel] = useState('');
  const [newPoseUrl, setNewPoseUrl] = useState('');

  // State Peserta
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoom);
  const [joinNimInput, setJoinNimInput] = useState('');
  const [joinNameInput, setJoinNameInput] = useState('');
  const [currentParticipantNim, setCurrentParticipantNim] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const [webcamModalSlot, setWebcamModalSlot] = useState(null);
  const [printerReplayKey, setPrinterReplayKey] = useState(0);
  const [isSavingStrip, setIsSavingStrip] = useState(false);

  // Modal Verifikasi Pose dari Leaderboard Admin
  const [inspectedParticipant, setInspectedParticipant] = useState(null);

  // Jam Global & 5 Detik Terakhir
  const [nowMs, setNowMs] = useState(Date.now());
  const lastUrgentBeepRef = useRef(null);
  const prevStatusRef = useRef(null);

  // State Proyektor
  const [slideIndex, setSlideIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [morphPhase, setMorphPhase] = useState('pose'); // 'pose' | 'photo'
  const [stripHeaderBrand, setStripHeaderBrand] = useState('✦ MAKRAB AB F ✦');
  const [stripFooterBrand, setStripFooterBrand] = useState('FIND ME · MAKRAB AB F 2026');
  const [isEditingBranding, setIsEditingBranding] = useState(false);

  // Toast & Copy
  const [toast, setToast] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const broadcastRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const navigateTo = useCallback(
    (nextPage, roomOverride = null) => {
      soundEngine.playClick(640);
      setPage(nextPage);
      if (typeof window !== 'undefined') {
        const u = new URL(window.location.href);
        u.searchParams.set('mode', nextPage);
        const code = roomOverride || activeRoomCode;
        if (code) u.searchParams.set('room', code);
        window.history.replaceState({}, '', u.toString());
      }
    },
    [activeRoomCode]
  );

  // Judul tab browser
  useEffect(() => {
    document.title = 'FIND ME — MAKRAB AB F';
  }, []);

  // Backsound per sesi
  useEffect(() => {
    soundEngine.muted = muted;
    if (muted) {
      soundEngine.stopSessionBacksound();
    } else {
      soundEngine.startSessionBacksound(page);
    }
    return () => soundEngine.stopSessionBacksound();
  }, [page, muted]);

  // BroadcastChannel untuk sinkronisasi antar tab
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    broadcastRef.current = ch;
    ch.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg) return;
      const fresh = readLocalStore();
      setLocalStore(fresh);
      if (msg.roomCode && msg.roomCode === activeRoomCode) {
        if (fresh.rooms[msg.roomCode]) setRoomData(fresh.rooms[msg.roomCode]);
        const map = {};
        Object.entries(fresh.assignments).forEach(([key, val]) => {
          if (key.startsWith(`${msg.roomCode}_`)) {
            map[val.nim] = val;
          }
        });
        setAssignmentsMap(map);
      }
    };
    return () => ch.close();
  }, [activeRoomCode]);

  // Firebase Auth listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
      } else {
        try {
          const cred = await signInAnonymously(auth);
          setUser(cred.user);
        } catch (_) {}
      }
    });
    return () => unsub();
  }, []);

  // Listener Room & Assignments
  useEffect(() => {
    if (!activeRoomCode) {
      setRoomData(null);
      setAssignmentsMap({});
      return;
    }

    if (isFirebaseConfigured && db && user) {
      const roomRef = doc(db, 'artifacts', appId, 'public', 'data', 'rooms', activeRoomCode);
      const unsubRoom = onSnapshot(roomRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setRoomData(data);
          if (data.posePool?.length) setPosePool(data.posePool);
        }
      });

      const assignCol = collection(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        `assignments_${activeRoomCode}`
      );
      const unsubAssign = onSnapshot(assignCol, (snap) => {
        const nextMap = {};
        snap.forEach((d) => {
          nextMap[d.id] = d.data();
        });
        setAssignmentsMap(nextMap);
      });

      return () => {
        unsubRoom();
        unsubAssign();
      };
    }

    const fresh = readLocalStore();
    setLocalStore(fresh);
    if (fresh.rooms[activeRoomCode]) {
      const r = fresh.rooms[activeRoomCode];
      setRoomData(r);
      if (r.posePool?.length) setPosePool(r.posePool);
    }
    const map = {};
    Object.entries(fresh.assignments).forEach(([key, val]) => {
      if (key.startsWith(`${activeRoomCode}_`)) {
        map[val.nim] = val;
      }
    });
    setAssignmentsMap(map);
  }, [activeRoomCode, user]);

  // Detak timer setiap 250ms
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!roomData) return durationSeconds;
    if (roomData.status === 'running' && roomData.startedAtMs) {
      const elapsed = Math.floor((nowMs - roomData.startedAtMs) / 1000);
      return Math.max(0, (roomData.remainingAtStart ?? roomData.durationSeconds) - elapsed);
    }
    return roomData.remainingAtStart ?? roomData.durationSeconds;
  }, [roomData, nowMs, durationSeconds]);

  // Bunyi 5 detik terakhir & efek keluar dari mesin cetak saat waktu habis
  useEffect(() => {
    if (!roomData) return;
    const status = roomData.status;

    if (status === 'running' && remainingSeconds <= 5 && remainingSeconds > 0) {
      if (lastUrgentBeepRef.current !== remainingSeconds) {
        lastUrgentBeepRef.current = remainingSeconds;
        soundEngine.playCountdownBeep(remainingSeconds === 1);
      }
    } else if (remainingSeconds > 5) {
      lastUrgentBeepRef.current = null;
    }

    if (prevStatusRef.current === 'running' && remainingSeconds === 0) {
      updateRoomFields({ status: 'ended', remainingAtStart: 0, startedAtMs: null });
    }

    if (prevStatusRef.current !== 'ended' && status === 'ended') {
      if (page === 'play') {
        soundEngine.playPrinterDispense();
        setPrinterReplayKey((k) => k + 1);
      }
    }

    prevStatusRef.current = status;
  }, [roomData, remainingSeconds, page]);

  // Simpan room
  const persistRoom = async (code, payload) => {
    if (isFirebaseConfigured && db && user) {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'rooms', code), payload, {
        merge: true
      });
    } else {
      const fresh = readLocalStore();
      fresh.rooms[code] = payload;
      writeLocalStore(fresh);
      setLocalStore(fresh);
      broadcastRef.current?.postMessage({ type: 'room', roomCode: code });
    }
    setRoomData(payload);
  };

  const updateRoomFields = async (patch) => {
    if (!activeRoomCode || !roomData) return;
    const nextRoom = { ...roomData, ...patch };
    await persistRoom(activeRoomCode, nextRoom);
  };

  const saveAssignment = async (code, nim, payload) => {
    if (isFirebaseConfigured && db && user) {
      await setDoc(
        doc(db, 'artifacts', appId, 'public', 'data', `assignments_${code}`, nim),
        payload,
        { merge: true }
      );
    } else {
      const fresh = readLocalStore();
      fresh.assignments[`${code}_${nim}`] = payload;
      writeLocalStore(fresh);
      setLocalStore(fresh);
      broadcastRef.current?.postMessage({ type: 'assignment', roomCode: code });
    }
    setAssignmentsMap((prev) => ({ ...prev, [nim]: payload }));
  };

  // Login Admin
  const handleAdminEmailLogin = async (e) => {
    e.preventDefault();
    soundEngine.playClick(680);
    setAuthError('');
    if (!isFirebaseConfigured || !auth) {
      setIsDemoAdmin(true);
      showToast('Masuk ke Mode Admin (Demo/Lokal).', 'success');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
      showToast('Login admin berhasil!', 'success');
    } catch (err) {
      setAuthError(err.message || 'Gagal login admin.');
    }
  };

  const handleAdminLogout = async () => {
    soundEngine.playClick(500);
    setIsDemoAdmin(false);
    if (isFirebaseConfigured && auth) {
      try {
        await signOut(auth);
      } catch (_) {}
    }
  };

  const isAdminAuthenticated = Boolean(isDemoAdmin || (user && !user.isAnonymous));

  // Pose Pool
  const handleAddPoseToPool = () => {
    soundEngine.playClick(720);
    const label = newPoseLabel.trim() || `Pose #${posePool.length + 1}`;
    const url = newPoseUrl.trim();
    if (!url) {
      showToast('Masukkan URL gambar pose atau upload file pose.', 'error');
      return;
    }
    const nextPool = [...posePool, { id: `pose-${Date.now()}`, label, url }];
    setPosePool(nextPool);
    setNewPoseLabel('');
    setNewPoseUrl('');
    if (roomData) updateRoomFields({ posePool: nextPool });
    showToast(`Pose "${label}" ditambahkan ke bank acak.`, 'success');
  };

  const handlePoseFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    soundEngine.playClick(740);
    try {
      const dataUrl = await compressImageFile(file, 640, 0.8);
      const label = newPoseLabel.trim() || file.name.replace(/\.[^.]+$/, '');
      const nextPool = [...posePool, { id: `pose-${Date.now()}`, label, url: dataUrl }];
      setPosePool(nextPool);
      setNewPoseLabel('');
      if (roomData) updateRoomFields({ posePool: nextPool });
      showToast(`Referensi pose "${label}" diupload!`, 'success');
    } catch (_) {
      showToast('Gagal memproses gambar pose.', 'error');
    }
  };

  const handleRemovePose = (id) => {
    soundEngine.playClick(460);
    if (posePool.length <= 3) {
      showToast('Minimal pertahankan 3 pose di bank referensi.', 'error');
      return;
    }
    const nextPool = posePool.filter((p) => p.id !== id);
    setPosePool(nextPool);
    if (roomData) updateRoomFields({ posePool: nextPool });
  };

  // Buat Room
  const handleCreateRoom = async (e) => {
    e.preventDefault();
    soundEngine.playClick(760);
    const parsedNims = Array.from(
      new Set(
        nimInputText
          .split(/[\n,;]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      )
    );
    if (parsedNims.length < 2) {
      showToast('Masukkan minimal 2 NIM terakhir peserta.', 'error');
      return;
    }
    if (posePool.length < 3) {
      showToast('Bank referensi pose minimal harus 3 pose.', 'error');
      return;
    }
    const code = generateRoomCode();
    const payload = {
      code,
      nims: parsedNims,
      durationSeconds: Number(durationSeconds) || 180,
      remainingAtStart: Number(durationSeconds) || 180,
      startedAtMs: null,
      status: 'lobby',
      posePool,
      createdAtMs: Date.now()
    };
    setActiveRoomCode(code);
    await persistRoom(code, payload);
    showToast(`Room ${code} berhasil dibuat!`, 'success');
  };

  // Quick Demo Room
  const handleCreateQuickDemo = async () => {
    soundEngine.playClick(820);
    const code = 'AB26F';
    const demoNims = ['10401', '10402', '10403', '10404', '10405', '10406'];
    const payload = {
      code,
      nims: demoNims,
      durationSeconds: 180,
      remainingAtStart: 180,
      startedAtMs: null,
      status: 'lobby',
      posePool: DEFAULT_POSE_POOL,
      createdAtMs: Date.now()
    };

    const sampleNames = ['Raka', 'Nadia', 'Bima', 'Salsa', 'Dimas', 'Ayu'];
    const now = Date.now();
    demoNims.forEach((nim, idx) => {
      const targets = pickRandomDistinct(demoNims, 3, nim);
      const assignedPoses = pickRandomDistinct(DEFAULT_POSE_POOL, 3);
      const photos = [
        idx < 3 ? createPoseSvg(`FOTO ${nim}`, `TARGET ${targets[0]}`, '#70f5c6', '📸') : null,
        idx < 2 ? createPoseSvg(`FOTO ${nim}`, `TARGET ${targets[1]}`, '#f3c97a', '✨') : null,
        null
      ];
      const photoTimestampsMs = [
        photos[0] ? now - (25 + idx * 7) * 1000 : null,
        photos[1] ? now - (12 + idx * 4) * 1000 : null,
        null
      ];
      const assignment = {
        nim,
        name: sampleNames[idx],
        targets,
        assignedPoses,
        photos,
        photoTimestampsMs,
        joinedAtMs: now - 90 * 1000
      };
      const fresh = readLocalStore();
      fresh.assignments[`${code}_${nim}`] = assignment;
      writeLocalStore(fresh);
    });

    setActiveRoomCode(code);
    await persistRoom(code, payload);
    const fresh = readLocalStore();
    const map = {};
    Object.entries(fresh.assignments).forEach(([k, v]) => {
      if (k.startsWith(`${code}_`)) map[v.nim] = v;
    });
    setAssignmentsMap(map);
    showToast('Demo Room AB26F siap diuji!', 'success');
  };

  // Kontrol Timer Admin
  const handleStartGame = () => {
    if (!roomData) return;
    soundEngine.playClick(880);
    const rem = roomData.remainingAtStart ?? roomData.durationSeconds;
    updateRoomFields({ status: 'running', startedAtMs: Date.now(), remainingAtStart: rem });
  };

  const handlePauseGame = () => {
    if (!roomData) return;
    soundEngine.playClick(520);
    updateRoomFields({ status: 'paused', remainingAtStart: remainingSeconds, startedAtMs: null });
  };

  const handleResumeGame = () => {
    if (!roomData) return;
    soundEngine.playClick(840);
    updateRoomFields({ status: 'running', startedAtMs: Date.now(), remainingAtStart: remainingSeconds });
  };

  const handleEndGame = () => {
    if (!roomData) return;
    soundEngine.playClick(420);
    updateRoomFields({ status: 'ended', remainingAtStart: remainingSeconds, startedAtMs: null });
  };

  const handleResetGame = () => {
    if (!roomData) return;
    soundEngine.playClick(560);
    updateRoomFields({
      status: 'lobby',
      remainingAtStart: roomData.durationSeconds,
      startedAtMs: null
    });
  };

  // Peserta Join
  const handleJoinRoom = async (e) => {
    if (e) e.preventDefault();
    soundEngine.playClick(700);
    const code = joinCodeInput.trim().toUpperCase();
    const nim = joinNimInput.trim().toUpperCase();
    const nickname = joinNameInput.trim();

    if (!code || !nim) {
      showToast('Masukkan Kode Room dan NIM terakhir kamu.', 'error');
      return;
    }

    let targetRoom = null;
    if (code === activeRoomCode && roomData) {
      targetRoom = roomData;
    } else if (isFirebaseConfigured && db && user) {
      const snap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'rooms', code));
      if (snap.exists()) targetRoom = snap.data();
    } else {
      targetRoom = localStore.rooms[code] || null;
    }

    if (!targetRoom) {
      showToast(`Room "${code}" tidak ditemukan.`, 'error');
      return;
    }

    if (!targetRoom.nims.includes(nim)) {
      showToast(`NIM terakhir "${nim}" tidak terdaftar pada Room ${code}.`, 'error');
      return;
    }

    setActiveRoomCode(code);
    setCurrentParticipantNim(nim);

    let existingAssign = assignmentsMap[nim];
    if (!existingAssign && isFirebaseConfigured && db && user) {
      const aSnap = await getDoc(
        doc(db, 'artifacts', appId, 'public', 'data', `assignments_${code}`, nim)
      );
      if (aSnap.exists()) existingAssign = aSnap.data();
    } else if (!existingAssign) {
      existingAssign = localStore.assignments[`${code}_${nim}`];
    }

    if (!existingAssign) {
      const pool =
        targetRoom.posePool && targetRoom.posePool.length >= 3
          ? targetRoom.posePool
          : DEFAULT_POSE_POOL;
      const threeTargets = pickRandomDistinct(targetRoom.nims, 3, nim);
      const threeRandomPoses = pickRandomDistinct(pool, 3);

      const newAssignment = {
        nim,
        name: nickname || `NIM ${nim}`,
        targets: threeTargets,
        assignedPoses: threeRandomPoses,
        photos: [null, null, null],
        photoTimestampsMs: [null, null, null],
        joinedAtMs: Date.now()
      };
      await saveAssignment(code, nim, newAssignment);
    } else if (nickname && existingAssign.name !== nickname) {
      await saveAssignment(code, nim, { ...existingAssign, name: nickname });
    }

    navigateTo('play', code);
    showToast(`Selamat berburu, ${nickname || 'NIM ' + nim}!`, 'success');
  };

  const currentAssignment = currentParticipantNim ? assignmentsMap[currentParticipantNim] : null;

  const handleSaveCapturedPhoto = async (slotIdx, dataUrl) => {
    if (!currentAssignment || !activeRoomCode) return;
    soundEngine.playShutter();
    setUploadingSlot(slotIdx);
    try {
      const nextPhotos = [...(currentAssignment.photos || [null, null, null])];
      const nextTimes = [...(currentAssignment.photoTimestampsMs || [null, null, null])];
      nextPhotos[slotIdx] = dataUrl;
      nextTimes[slotIdx] = Date.now();
      await saveAssignment(activeRoomCode, currentAssignment.nim, {
        ...currentAssignment,
        photos: nextPhotos,
        photoTimestampsMs: nextTimes
      });
      showToast(`Foto Target 0${slotIdx + 1} tersimpan!`, 'success');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleFileInputChange = async (slotIdx, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSlot(slotIdx);
    try {
      const compressed = await compressImageFile(file, 800, 0.76);
      await handleSaveCapturedPhoto(slotIdx, compressed);
    } catch (_) {
      showToast('Gagal memproses foto.', 'error');
      setUploadingSlot(null);
    }
  };

  // Leaderboard akhir permainan
  const leaderboard = useMemo(() => {
    const list = Object.values(assignmentsMap || {});
    const roomStartMs = roomData?.startedAtMs || roomData?.createdAtMs || Date.now();
    return list
      .map((a) => {
        const photos = a.photos || [null, null, null];
        const times = a.photoTimestampsMs || [];
        const completedCount = photos.filter(Boolean).length;
        const validTimes = times.filter((t) => typeof t === 'number');
        const lastPhotoMs = validTimes.length ? Math.max(...validTimes) : null;
        const totalSpentSec = lastPhotoMs
          ? Math.max(1, Math.round((lastPhotoMs - roomStartMs) / 1000))
          : null;
        return {
          ...a,
          completedCount,
          totalSpentSec,
          lastPhotoMs: lastPhotoMs ?? Number.MAX_SAFE_INTEGER
        };
      })
      .sort((x, y) => {
        if (y.completedCount !== x.completedCount) return y.completedCount - x.completedCount;
        return x.lastPhotoMs - y.lastPhotoMs;
      });
  }, [assignmentsMap, roomData]);

  // Slideshow Proyektor (Referensi Gaya -> Foto Peserta)
  const projectorEntries = useMemo(() => {
    const entries = [];
    Object.values(assignmentsMap || {}).forEach((assign) => {
      (assign.photos || []).forEach((photoUrl, idx) => {
        if (photoUrl) {
          entries.push({
            id: `${assign.nim}-${idx}`,
            participantNim: assign.nim,
            participantName: assign.name || assign.nim,
            targetNim: assign.targets?.[idx] || '---',
            slot: idx + 1,
            pose: assign.assignedPoses?.[idx] || DEFAULT_POSE_POOL[idx],
            photoUrl
          });
        }
      });
    });
    return entries;
  }, [assignmentsMap]);

  useEffect(() => {
    if (page !== 'projector' || !autoPlay || projectorEntries.length === 0) return;
    setMorphPhase('pose');
    const toPhotoTimer = window.setTimeout(() => {
      setMorphPhase('photo');
    }, 2600);
    const nextSlideTimer = window.setTimeout(() => {
      setSlideIndex((prev) => (prev + 1) % projectorEntries.length);
      setMorphPhase('pose');
    }, 6400);
    return () => {
      clearTimeout(toPhotoTimer);
      clearTimeout(nextSlideTimer);
    };
  }, [page, autoPlay, slideIndex, projectorEntries.length]);

  const activeSlide =
    projectorEntries.length > 0
      ? projectorEntries[slideIndex % projectorEntries.length]
      : null;

  // Render & Download Photobooth Strip PNG (Desain Crimson & Amber Metallic)
  const renderVerticalPhotoboothCanvas = async (assignment) => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 1720;
    const ctx = canvas.getContext('2d');

    const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bgGrad.addColorStop(0, '#4a120a');
    bgGrad.addColorStop(0.28, '#8f2912');
    bgGrad.addColorStop(0.55, '#d96b1f');
    bgGrad.addColorStop(0.78, '#7a1f10');
    bgGrad.addColorStop(1, '#3d0d08');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const glow1 = ctx.createRadialGradient(540, 480, 20, 540, 480, 320);
    glow1.addColorStop(0, 'rgba(255, 145, 50, 0.55)');
    glow1.addColorStop(1, 'rgba(255, 145, 50, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const glow2 = ctx.createRadialGradient(90, 1200, 20, 90, 1200, 300);
    glow2.addColorStop(0, 'rgba(255, 125, 35, 0.45)');
    glow2.addColorStop(1, 'rgba(255, 125, 35, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const loadImg = (src) =>
      new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const photos = assignment.photos || [null, null, null];
    const loadedPhotos = await Promise.all(photos.map(loadImg));

    const drawScallopedStampFrame = (x, y, size) => {
      const r = 10;
      const step = 30;
      ctx.fillStyle = '#f4d284';
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = '#5c1a0e';
      for (let i = x + step / 2; i < x + size; i += step) {
        ctx.beginPath();
        ctx.arc(i, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(i, y + size, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let j = y + step / 2; j < y + size; j += step) {
        ctx.beginPath();
        ctx.arc(x, j, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + size, j, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const frameSize = 440;
    const startX = (canvas.width - frameSize) / 2;

    loadedPhotos.forEach((img, i) => {
      const frameY = 75 + i * 485;
      drawScallopedStampFrame(startX, frameY, frameSize);

      const pad = 22;
      const boxX = startX + pad;
      const boxY = frameY + pad;
      const boxS = frameSize - pad * 2;

      ctx.fillStyle = '#141414';
      ctx.fillRect(boxX, boxY, boxS, boxS);

      if (img) {
        const scale = Math.max(boxS / img.width, boxS / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = boxX + (boxS - drawW) / 2;
        const offsetY = boxY + (boxS - drawH) / 2;

        ctx.save();
        ctx.beginPath();
        ctx.rect(boxX, boxY, boxS, boxS);
        ctx.clip();
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.fillStyle = '#737373';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TIDAK TERFOTO', 320, boxY + boxS / 2);
      }
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8dfa0';
    ctx.font = 'bold 34px "Manrope", sans-serif';
    ctx.fillText('MEMORIES OF', 320, 1585);
    ctx.font = 'bold 68px Georgia, serif';
    ctx.fillText('MAKRAB', 320, 1650);
    ctx.font = 'bold 24px "DM Mono", monospace';
    ctx.fillText('21.12.2026', 320, 1688);

    return canvas;
  };

  const handleSaveParticipantStrip = async () => {
    if (!currentAssignment) return;
    soundEngine.playClick(760);
    setIsSavingStrip(true);
    try {
      const canvas = await renderVerticalPhotoboothCanvas(currentAssignment);
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `FIND-ME_MAKRAB-ABF_NIM-${currentAssignment.nim}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Photobooth strip berhasil diunduh!', 'success');
    } catch (_) {
      showToast('Gagal menyimpan gambar strip.', 'error');
    } finally {
      setIsSavingStrip(false);
    }
  };

  const inviteUrl =
    typeof window !== 'undefined' && activeRoomCode
      ? `${window.location.origin}${window.location.pathname}?mode=join&room=${activeRoomCode}`
      : '';

  const handleCopyInvite = () => {
    if (!inviteUrl) return;
    soundEngine.playClick(740);
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopiedLink(true);
    showToast('Link peserta disalin!', 'success');
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const totalPhotosCount = projectorEntries.length;
  const isUrgent = roomData?.status === 'running' && remainingSeconds <= 5;

  return (
    <div className="min-h-screen bg-[#090d18] text-slate-100 font-sans selection:bg-[#70f5c6]/30 selection:text-white">
      <style>{`
        @keyframes dispensePhotostrip {
          0% {
            transform: translateY(-100%);
            opacity: 0.25;
          }
          18% {
            opacity: 1;
          }
          100% {
            transform: translateY(0%);
            opacity: 1;
          }
        }
        @keyframes floatGlow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        @keyframes pulseIcon {
          0%, 100% { transform: scale(1); opacity: 0.85; }
          50% { transform: scale(1.12); opacity: 1; }
        }
        .animate-photobooth-print {
          animation: dispensePhotostrip 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .icon-float {
          animation: floatGlow 3.2s ease-in-out infinite;
        }
        .icon-pulse {
          animation: pulseIcon 2.2s ease-in-out infinite;
        }
        .icon-spin-hover {
          transition: transform 0.25s ease;
        }
        .group:hover .icon-spin-hover {
          transform: rotate(-8deg) scale(1.08);
        }
        .mint-glow-text {
          text-shadow: 0 0 28px rgba(112, 245, 198, 0.38);
        }
        .stamp-frame {
          background-color: #f4d284;
          padding: 12px;
          position: relative;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
          background-image:
            radial-gradient(circle at 12px 0, transparent 5px, #f4d284 5.5px),
            radial-gradient(circle at 12px 100%, transparent 5px, #f4d284 5.5px);
          background-size: 24px 100%;
          border-radius: 4px;
        }
        .crimson-strip-bg {
          background:
            radial-gradient(circle at 85% 28%, rgba(255, 145, 50, 0.65) 0%, transparent 48%),
            radial-gradient(circle at 15% 74%, rgba(255, 125, 35, 0.5) 0%, transparent 45%),
            linear-gradient(165deg, #4a120a 0%, #8f2912 30%, #c85a17 56%, #7a1f10 80%, #3d0d08 100%);
        }
      `}</style>

      {/* Toast Notifikasi */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-bold shadow-2xl backdrop-blur-md ${
            toast.type === 'error'
              ? 'border-rose-400/50 bg-rose-950/90 text-rose-100'
              : toast.type === 'success'
              ? 'border-[#70f5c6]/50 bg-[#0d2722]/95 text-[#70f5c6]'
              : 'border-[#f3c97a]/50 bg-[#171f36]/95 text-[#f3c97a]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#263750]/80 bg-[#090d18]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => navigateTo(isParticipantInviteLink ? 'join' : 'home')}
            className="group flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#70f5c6]/40 bg-[#12182b] text-[#70f5c6] icon-float">
              <Sparkles className="h-4 w-4 icon-spin-hover" />
            </div>
            <div>
              <span className="block font-mono text-[10px] tracking-[0.22em] text-[#f3c97a]">
                MAKRAB AB F · 2026
              </span>
              <span className="block text-sm font-extrabold tracking-tight text-white">
                FIND <span className="text-[#70f5c6]">ME</span>
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {!isParticipantInviteLink && (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('join')}
                  className={`rounded-xl px-3 py-1.5 font-mono text-xs font-bold transition ${
                    page === 'join' || page === 'play'
                      ? 'bg-[#70f5c6] text-[#090d18]'
                      : 'border border-[#2b3759] bg-[#12182b] text-slate-200 hover:border-[#70f5c6]'
                  }`}
                >
                  Peserta
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className={`rounded-xl px-3 py-1.5 font-mono text-xs font-bold transition ${
                    page === 'admin'
                      ? 'bg-[#f3c97a] text-[#090d18]'
                      : 'border border-[#2b3759] bg-[#12182b] text-slate-200 hover:border-[#f3c97a]'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('projector')}
                  className={`rounded-xl px-3 py-1.5 font-mono text-xs font-bold transition ${
                    page === 'projector'
                      ? 'bg-[#a78bfa] text-[#090d18]'
                      : 'border border-[#2b3759] bg-[#12182b] text-slate-200 hover:border-[#a78bfa]'
                  }`}
                >
                  Proyektor
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#2b3759] bg-[#12182b] text-slate-200 hover:border-[#70f5c6]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#70f5c6]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* HOME */}
        {page === 'home' && (
          <section className="flex min-h-[70vh] flex-col items-center justify-center text-center">
            <span className="rounded-full border border-[#70f5c6]/30 bg-[#12182b] px-4 py-1.5 font-mono text-[11px] tracking-[0.25em] text-[#70f5c6]">
              MAKRAB AB F · NOCTURNAL PHOTOBOOTH GAME
            </span>
            <h1 className="mt-6 text-6xl sm:text-8xl font-extrabold tracking-tight text-white leading-[0.95]">
              FIND
              <span className="block text-[#70f5c6] mint-glow-text mt-1">ME</span>
            </h1>
            <p className="mt-6 text-lg sm:text-2xl font-bold text-slate-100">
              Find your people. Strike the pose.
            </p>
            <p className="mt-2 max-w-md text-sm sm:text-base text-slate-400">
              Temukan tiga target acak dan abadikan pose rahasia bersama mereka.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo('rules')}
                className="group inline-flex items-center gap-2 rounded-2xl bg-[#70f5c6] px-7 py-3.5 font-mono text-sm font-extrabold text-[#090d18] shadow-lg shadow-[#70f5c6]/20 hover:brightness-110 transition"
              >
                <Play className="h-4 w-4 icon-spin-hover" />
                LET&apos;S PLAY
              </button>
              <button
                type="button"
                onClick={() => navigateTo('join')}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#2b3759] bg-[#12182b] px-6 py-3.5 font-mono text-sm font-bold text-white hover:border-[#f3c97a]"
              >
                <Users className="h-4 w-4 text-[#f3c97a]" />
                MASUK ROOM
              </button>
            </div>
          </section>
        )}

        {/* RULES */}
        {page === 'rules' && (
          <section className="mx-auto max-w-2xl rounded-3xl border border-[#263750] bg-[#101a2a] p-6 sm:p-8 shadow-2xl">
            <span className="font-mono text-xs tracking-[0.25em] text-[#f3c97a]">BEFORE WE START</span>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-white">
              THE RULES<span className="text-[#70f5c6]">!</span>
            </h2>

            <div className="mt-6 space-y-3.5">
              {[
                {
                  num: '01',
                  accent: 'text-[#70f5c6] bg-[#70f5c6]/15 border-[#70f5c6]/30',
                  title: 'Cari 3 Target Acak',
                  desc: 'Setiap peserta mendapat 3 target NIM berbeda dan 3 referensi pose acak.'
                },
                {
                  num: '02',
                  accent: 'text-[#a78bfa] bg-[#a78bfa]/15 border-[#a78bfa]/30',
                  title: 'Ikuti Referensi Gaya',
                  desc: 'Samakan pose bersama target sesuai contoh yang muncul di kartu.'
                },
                {
                  num: '03',
                  accent: 'text-[#f3c97a] bg-[#f3c97a]/15 border-[#f3c97a]/35',
                  title: 'Nyalakan Screen Flash / Flash Kamera',
                  desc: 'Aktifkan screen flash bawaan aplikasi atau flash kamera HP saat berfoto agar wajah terlihat jelas.'
                },
                {
                  num: '04',
                  accent: 'text-[#70f5c6] bg-[#70f5c6]/15 border-[#70f5c6]/30',
                  title: 'Penuhi Bingkai Foto',
                  desc: 'Ketuk tombol kamera pada masing-masing kartu target untuk mengambil foto hingga memenuhi bingkai foto.'
                },
                {
                  num: '05',
                  accent: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
                  title: 'Kejar Waktu & Keselamatan',
                  desc: 'Selesaikan sebelum timer global habis. Dilarang berlari di area gelap.'
                }
              ].map((r) => (
                <div
                  key={r.num}
                  className="flex items-start gap-4 rounded-2xl border border-[#263750] bg-[#0b1220] p-4"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-extrabold ${r.accent}`}
                  >
                    {r.num}
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{r.title}</h3>
                    <p className="mt-0.5 text-xs sm:text-sm text-slate-400">{r.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigateTo('join')}
              className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#70f5c6] py-3.5 font-mono text-sm font-extrabold text-[#090d18] hover:brightness-110"
            >
              I&apos;M READY <Play className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* JOIN PESERTA */}
        {page === 'join' && (
          <section className="mx-auto max-w-md rounded-3xl border border-[#263750] bg-[#101a2a] p-6 sm:p-8 shadow-2xl">
            <div className="text-center mb-6">
              <span className="font-mono text-xs uppercase tracking-[0.28em] text-[#a78bfa]">
                PARTICIPANT ACCESS
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-white">
                JOIN <span className="text-[#70f5c6]">FIND ME</span>
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                Masukkan Kode Room dari panitia, <strong>NIM terakhir</strong>, dan nama panggilanmu.
              </p>
            </div>

            <form onSubmit={handleJoinRoom} className="space-y-4">
              <div>
                <label className="block font-mono text-xs text-slate-300 mb-1.5">KODE ROOM</label>
                <input
                  type="text"
                  maxLength={6}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="CONTOH: AB26F"
                  className="w-full rounded-2xl border border-[#2b3759] bg-[#090d18] px-4 py-3.5 text-center font-mono text-xl font-extrabold tracking-[0.25em] text-[#70f5c6] uppercase focus:border-[#70f5c6] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs text-[#f3c97a] mb-1.5">
                  NIM TERAKHIR
                </label>
                <input
                  type="text"
                  value={joinNimInput}
                  onChange={(e) => setJoinNimInput(e.target.value.toUpperCase())}
                  placeholder="Masukkan NIM terakhir kamu"
                  className="w-full rounded-2xl border border-[#2b3759] bg-[#090d18] px-4 py-3.5 text-center font-mono text-base font-bold text-white uppercase focus:border-[#f3c97a] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs text-[#a78bfa] mb-1.5">
                  NAMA PANGGILAN
                </label>
                <input
                  type="text"
                  value={joinNameInput}
                  onChange={(e) => setJoinNameInput(e.target.value)}
                  placeholder="Cukup nama panggilan aja"
                  className="w-full rounded-2xl border border-[#2b3759] bg-[#090d18] px-4 py-3.5 text-center font-sans text-base font-bold text-white focus:border-[#a78bfa] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-[#70f5c6] py-3.5 font-mono text-sm font-extrabold text-[#090d18] hover:brightness-110 transition"
              >
                MASUK &amp; ACAK TARGET
              </button>
            </form>
          </section>
        )}

        {/* PLAY PESERTA */}
        {page === 'play' && (
          <section className="mx-auto max-w-xl space-y-5">
            <div className="flex items-center justify-between rounded-2xl border border-[#263750] bg-[#101a2a] px-4 py-3">
              <div>
                <span className="block font-mono text-[10px] text-[#70f5c6]">
                  ROOM {activeRoomCode || '—'} · {currentAssignment?.name || 'PESERTA'}
                </span>
                <span className="text-base font-extrabold text-white">
                  NIM {currentParticipantNim || '—'}
                </span>
              </div>
              <div
                className={`rounded-xl border px-3.5 py-1.5 font-mono text-xl font-extrabold ${
                  isUrgent
                    ? 'border-rose-400 bg-rose-950/80 text-rose-300 animate-pulse'
                    : 'border-[#70f5c6]/40 bg-[#090d18] text-[#70f5c6]'
                }`}
              >
                {formatTime(remainingSeconds)}
              </div>
            </div>

            {!currentAssignment ? (
              <div className="rounded-3xl border border-[#263750] bg-[#101a2a] p-8 text-center">
                <p className="text-sm text-slate-300">
                  Sesi peserta belum aktif. Silakan masuk menggunakan Kode Room dan NIM terakhir.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('join')}
                  className="mt-4 rounded-xl bg-[#70f5c6] px-5 py-2.5 font-mono text-xs font-extrabold text-[#090d18]"
                >
                  KE HALAMAN JOIN
                </button>
              </div>
            ) : roomData?.status === 'ended' ? (
              <div className="space-y-5">
                {/* Mesin Cetak Photobooth Keluar Saat Timer Habis */}
                <div className="rounded-3xl border border-[#f3c97a]/40 bg-[#101a2a] p-5 shadow-2xl">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-[#f3c97a]">
                      <Printer className="h-5 w-5 icon-float" />
                      <span className="font-mono text-xs font-extrabold tracking-wider">
                        TIME&apos;S UP · PHOTOBOOTH READY
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playPrinterDispense();
                        setPrinterReplayKey((k) => k + 1);
                      }}
                      className="rounded-lg border border-[#2b3759] bg-[#090d18] px-2.5 py-1 font-mono text-[10px] font-bold text-slate-200 hover:border-[#f3c97a]"
                    >
                      ULANGI CETAK
                    </button>
                  </div>

                  {/* Celah Metalik Dispenser */}
                  <div className="h-4 rounded-full bg-gradient-to-b from-[#05070d] via-[#1c2336] to-[#f3c97a]/60 border border-[#f3c97a]/40 shadow-inner" />

                  <div className="relative -mt-1 overflow-hidden pt-1 px-2 pb-3">
                    <div
                      key={printerReplayKey}
                      className="animate-photobooth-print crimson-strip-bg mx-auto w-full px-5 py-6 shadow-[0_18px_45px_rgba(0,0,0,0.85)]"
                    >
                      <div className="space-y-5">
                        {[0, 1, 2].map((i) => {
                          const pUrl = currentAssignment.photos?.[i];
                          return (
                            <div key={i} className="stamp-frame mx-auto w-full">
                              <div className="aspect-square w-full overflow-hidden bg-[#141414] flex items-center justify-center">
                                {pUrl ? (
                                  <img
                                    src={pUrl}
                                    alt={`Hasil Strip ${i + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="font-mono text-[10px] text-neutral-500">
                                    TIDAK TERFOTO
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-6 text-center text-[#f8dfa0] select-none">
                        <span className="block text-sm font-extrabold tracking-[0.22em]">
                          MEMORIES OF
                        </span>
                        <span
                          className="block text-3xl font-bold leading-tight tracking-wider"
                          style={{ fontFamily: 'Georgia, serif' }}
                        >
                          MAKRAB
                        </span>
                        <span className="mt-0.5 block font-mono text-xs font-bold tracking-[0.24em]">
                          21.12.2026
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSavingStrip}
                  onClick={handleSaveParticipantStrip}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f3c97a] py-4 font-mono text-sm font-extrabold text-[#090d18] shadow-lg hover:brightness-110 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  {isSavingStrip ? 'MENYIAPKAN PNG...' : 'SIMPAN PHOTOBOOTH STRIP (PNG)'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {roomData?.status === 'paused' && (
                  <div className="rounded-2xl border border-[#f3c97a]/45 bg-[#f3c97a]/15 p-3 text-center font-mono text-xs font-bold text-[#f3c97a]">
                    ⏸ GAME PAUSED — Tunggu instruksi panitia.
                  </div>
                )}

                {[0, 1, 2].map((slotIdx) => {
                  const targetNim = currentAssignment.targets?.[slotIdx] || '---';
                  const uploadedUrl = currentAssignment.photos?.[slotIdx];
                  const poseObj =
                    currentAssignment.assignedPoses?.[slotIdx] || DEFAULT_POSE_POOL[slotIdx];

                  return (
                    <div
                      key={slotIdx}
                      className="rounded-2xl border border-[#2b3759] bg-[#12182b] p-4 space-y-3 shadow-lg"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#090d18] border border-[#f3c97a]/40 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#f3c97a]">
                            TARGET 0{slotIdx + 1}
                          </span>
                          <span className="font-mono text-sm font-extrabold text-white">
                            NIM: {targetNim}
                          </span>
                        </div>
                        {uploadedUrl ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#70f5c6]">
                            <CheckCircle2 className="h-3 w-3" />
                            TERFOTO
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] font-bold text-[#f3c97a]">
                            BELUM FOTO
                          </span>
                        )}
                      </div>

                      {/* Urutan: Referensi Gaya -> Foto Peserta */}
                      <div className="grid grid-cols-5 gap-2.5 rounded-xl bg-[#090d18] p-2.5">
                        <div className="col-span-2 flex flex-col justify-between">
                          <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#a78bfa]/40 bg-[#171f36]">
                            <img
                              src={poseObj.url}
                              alt={poseObj.label}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <span className="mt-1 truncate font-mono text-[9px] text-[#a78bfa]">
                            Gaya: {poseObj.label}
                          </span>
                        </div>

                        <div className="col-span-3 flex flex-col justify-between">
                          <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-dashed border-[#70f5c6]/40 bg-[#171f36] flex items-center justify-center">
                            <div className="text-center px-2">
                              {uploadedUrl ? (
                                <CheckCircle2 className="mx-auto h-5 w-5 text-[#70f5c6]" />
                              ) : (
                                <Camera className="mx-auto h-5 w-5 text-[#70f5c6]/70 icon-pulse" />
                              )}
                              <span className="mt-1 block font-mono text-[9px] text-slate-400">
                                {uploadedUrl ? 'Foto tersimpan' : `Foto berdua NIM ${targetNim}`}
                              </span>
                            </div>
                          </div>
                          <span className="mt-1 font-mono text-[9px] text-[#70f5c6]">
                            {uploadedUrl ? '✓ Foto tersimpan' : 'Nyalakan flash saat foto!'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick(720);
                            setWebcamModalSlot(slotIdx);
                          }}
                          className="group flex items-center justify-center gap-1.5 rounded-xl bg-[#70f5c6] py-2.5 px-2 font-mono text-[11px] font-extrabold text-[#090d18] hover:brightness-110"
                        >
                          <Sun className="h-3.5 w-3.5 icon-spin-hover" />
                          <span>{uploadedUrl ? 'ULANG (FLASH)' : 'SCREEN FLASH'}</span>
                        </button>

                        <label className="group cursor-pointer flex items-center justify-center gap-1.5 rounded-xl border border-[#70f5c6]/45 bg-[#171f36] py-2.5 px-2 font-mono text-[11px] font-extrabold text-[#70f5c6] hover:bg-[#70f5c6]/15">
                          <Camera className="h-3.5 w-3.5 icon-spin-hover" />
                          <span>{uploadingSlot === slotIdx ? 'PROSES...' : 'KAMERA'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            aria-label="Buka kamera belakang"
                            disabled={uploadingSlot === slotIdx}
                            onChange={(e) => handleFileInputChange(slotIdx, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ADMIN DASHBOARD */}
        {page === 'admin' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xs tracking-[0.25em] text-[#f3c97a]">
                  CONTROL CENTER
                </span>
                <h2 className="text-3xl font-extrabold text-white">ADMIN DASHBOARD</h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateQuickDemo}
                  className="rounded-xl border border-[#70f5c6]/40 bg-[#12182b] px-3.5 py-2 font-mono text-xs font-bold text-[#70f5c6] hover:bg-[#70f5c6]/10"
                >
                  Quick Demo Room (AB26F)
                </button>
                {isAdminAuthenticated && (
                  <button
                    type="button"
                    onClick={handleAdminLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-950/40 px-3 py-2 font-mono text-xs font-bold text-rose-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                )}
              </div>
            </div>

            {!isAdminAuthenticated ? (
              <div className="mx-auto max-w-md rounded-3xl border border-[#263750] bg-[#101a2a] p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#f3c97a]">
                  <Lock className="h-5 w-5" />
                  <h3 className="text-lg font-extrabold text-white">Login Panitia</h3>
                </div>
                {authError && (
                  <p className="rounded-xl border border-rose-400/40 bg-rose-950/50 p-3 text-xs text-rose-200">
                    {authError}
                  </p>
                )}
                <form onSubmit={handleAdminEmailLogin} className="space-y-3">
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="Email Admin (opsional di mode demo)"
                    className="w-full rounded-xl border border-[#2b3759] bg-[#090d18] px-3.5 py-2.5 text-sm text-white"
                  />
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Password Admin"
                    className="w-full rounded-xl border border-[#2b3759] bg-[#090d18] px-3.5 py-2.5 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#f3c97a] py-3 font-mono text-xs font-extrabold text-[#090d18]"
                  >
                    MASUK DASHBOARD
                  </button>
                </form>
              </div>
            ) : (
              <>
                {/* Statistik */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-[#263750] bg-[#101a2a] p-4">
                    <span className="block font-mono text-[10px] text-slate-400">ROOM CODE</span>
                    <strong className="mt-1 block font-mono text-2xl text-[#70f5c6]">
                      {activeRoomCode || '—'}
                    </strong>
                  </div>
                  <div className="rounded-2xl border border-[#263750] bg-[#101a2a] p-4">
                    <span className="block font-mono text-[10px] text-slate-400">STATUS</span>
                    <strong className="mt-1 block font-mono text-2xl uppercase text-[#f3c97a]">
                      {roomData?.status || 'NONE'}
                    </strong>
                  </div>
                  <div className="rounded-2xl border border-[#263750] bg-[#101a2a] p-4">
                    <span className="block font-mono text-[10px] text-slate-400">TIMER</span>
                    <strong className="mt-1 block font-mono text-2xl text-white">
                      {formatTime(remainingSeconds)}
                    </strong>
                  </div>
                  <div className="rounded-2xl border border-[#263750] bg-[#101a2a] p-4">
                    <span className="block font-mono text-[10px] text-slate-400">FOTO MASUK</span>
                    <strong className="mt-1 block font-mono text-2xl text-[#a78bfa]">
                      {totalPhotosCount}
                    </strong>
                  </div>
                </div>

                {/* Kontrol Game */}
                {roomData && (
                  <div className="rounded-3xl border border-[#263750] bg-[#101a2a] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                        <ShieldCheck className="h-4 w-4 text-[#70f5c6]" />
                        Kontrol Permainan
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleStartGame}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#70f5c6] px-3.5 py-2 font-mono text-xs font-extrabold text-[#090d18]"
                        >
                          <Play className="h-3.5 w-3.5" /> Start
                        </button>
                        <button
                          type="button"
                          onClick={handlePauseGame}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#f3c97a]/40 bg-[#12182b] px-3.5 py-2 font-mono text-xs font-bold text-[#f3c97a]"
                        >
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </button>
                        <button
                          type="button"
                          onClick={handleResumeGame}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#70f5c6]/40 bg-[#12182b] px-3.5 py-2 font-mono text-xs font-bold text-[#70f5c6]"
                        >
                          <Play className="h-3.5 w-3.5" /> Resume
                        </button>
                        <button
                          type="button"
                          onClick={handleEndGame}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-[#12182b] px-3.5 py-2 font-mono text-xs font-bold text-rose-300"
                        >
                          <Square className="h-3.5 w-3.5" /> End
                        </button>
                        <button
                          type="button"
                          onClick={handleResetGame}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2b3759] bg-[#12182b] px-3.5 py-2 font-mono text-xs font-bold text-slate-200"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset
                        </button>
                      </div>
                    </div>

                    {inviteUrl && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2b3759] bg-[#090d18] px-4 py-2.5">
                        <code className="text-xs text-[#70f5c6] break-all">{inviteUrl}</code>
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#171f36] px-3 py-1.5 font-mono text-[11px] font-bold text-white"
                        >
                          {copiedLink ? <Check className="h-3.5 w-3.5 text-[#70f5c6]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedLink ? 'Tersalin' : 'Salin Link'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Peringkat & Verifikasi Pose */}
                <div className="rounded-3xl border border-[#263750] bg-[#101a2a] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                      <Trophy className="h-4 w-4 text-[#f3c97a]" />
                      Peringkat Peserta &amp; Verifikasi Pose
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      Klik baris untuk cek kesesuaian pose
                    </span>
                  </div>

                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-slate-400">Belum ada peserta yang bergabung.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-[#263750] font-mono text-[11px] text-slate-400">
                            <th className="py-2.5 pr-3">#</th>
                            <th className="py-2.5 pr-3">Nama / NIM</th>
                            <th className="py-2.5 pr-3">Berhasil Foto</th>
                            <th className="py-2.5 pr-3">Waktu Dihabiskan</th>
                            <th className="py-2.5 text-right">Cek Pose</th>
                          </tr>
                        </thead>
                        <tbody>
                          {leaderboard.map((row, i) => (
                            <tr
                              key={row.nim}
                              onClick={() => {
                                soundEngine.playClick(680);
                                setInspectedParticipant(row);
                              }}
                              className="cursor-pointer border-b border-[#263750]/50 hover:bg-[#171f36] transition"
                            >
                              <td className="py-3 pr-3 font-mono font-extrabold text-[#f3c97a]">
                                {i + 1}
                              </td>
                              <td className="py-3 pr-3">
                                <span className="font-bold text-white">{row.name}</span>
                                <span className="ml-2 font-mono text-[11px] text-slate-400">
                                  ({row.nim})
                                </span>
                              </td>
                              <td className="py-3 pr-3 font-mono font-bold text-[#70f5c6]">
                                {row.completedCount} / 3
                              </td>
                              <td className="py-3 pr-3 font-mono text-slate-300">
                                {row.totalSpentSec ? `${row.totalSpentSec} dtk` : '—'}
                              </td>
                              <td className="py-3 text-right">
                                <span className="inline-flex items-center gap-1 rounded-lg border border-[#a78bfa]/40 bg-[#a78bfa]/15 px-2.5 py-1 font-mono text-[11px] font-bold text-[#a78bfa]">
                                  <Eye className="h-3.5 w-3.5" />
                                  Cek
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Buat Room & Bank Referensi Pose Acak */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <form
                    onSubmit={handleCreateRoom}
                    className="rounded-3xl border border-[#263750] bg-[#101a2a] p-5 space-y-4"
                  >
                    <h3 className="text-base font-extrabold text-white">Buat Room Baru</h3>
                    <div>
                      <label className="block font-mono text-xs text-slate-300 mb-1">
                        Daftar NIM Terakhir (1 per baris)
                      </label>
                      <textarea
                        rows={6}
                        value={nimInputText}
                        onChange={(e) => setNimInputText(e.target.value)}
                        className="w-full rounded-xl border border-[#2b3759] bg-[#090d18] p-3 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-xs text-slate-300 mb-1">
                        Durasi Global (detik)
                      </label>
                      <input
                        type="number"
                        min={30}
                        value={durationSeconds}
                        onChange={(e) => setDurationSeconds(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#2b3759] bg-[#090d18] px-3.5 py-2.5 font-mono text-sm text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-[#70f5c6] py-3 font-mono text-xs font-extrabold text-[#090d18]"
                    >
                      CREATE ROOM
                    </button>
                  </form>

                  <div className="rounded-3xl border border-[#263750] bg-[#101a2a] p-5 space-y-4">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                      <Layers className="h-4 w-4 text-[#a78bfa]" />
                      Bank Referensi Pose Acak ({posePool.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newPoseLabel}
                        onChange={(e) => setNewPoseLabel(e.target.value)}
                        placeholder="Nama pose (opsional)"
                        className="rounded-xl border border-[#2b3759] bg-[#090d18] px-3 py-2 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newPoseUrl}
                          onChange={(e) => setNewPoseUrl(e.target.value)}
                          placeholder="URL gambar pose..."
                          className="w-full rounded-xl border border-[#2b3759] bg-[#090d18] px-3 py-2 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={handleAddPoseToPool}
                          className="rounded-xl bg-[#a78bfa] px-3 py-2 font-mono text-xs font-extrabold text-[#090d18]"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#a78bfa]/50 bg-[#090d18] py-2.5 font-mono text-xs font-bold text-[#a78bfa]">
                      <Upload className="h-4 w-4" />
                      Upload Foto Referensi Pose
                      <input type="file" accept="image/*" onChange={handlePoseFileUpload} className="hidden" />
                    </label>

                    <div className="grid grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                      {posePool.map((p) => (
                        <div
                          key={p.id}
                          className="group relative overflow-hidden rounded-xl border border-[#2b3759] bg-[#090d18]"
                        >
                          <img src={p.url} alt={p.label} className="aspect-[4/3] w-full object-cover" />
                          <div className="p-1.5 flex items-center justify-between gap-1">
                            <span className="truncate font-mono text-[10px] text-slate-200">
                              {p.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePose(p.id)}
                              className="text-rose-400 hover:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* PROJECTOR */}
        {page === 'projector' && (
          <section className="space-y-6 text-center">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#263750] bg-[#101a2a] px-5 py-4 text-left">
              <div>
                <span className="font-mono text-[10px] tracking-[0.25em] text-[#a78bfa]">
                  PROJECTOR SHOWCASE · {activeRoomCode || 'NO ROOM'}
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  {roomData?.status === 'ended' ? "TIME'S UP!" : 'THE MOMENTS WE FOUND'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border border-[#70f5c6]/40 bg-[#090d18] px-3.5 py-1.5 font-mono text-xl font-extrabold text-[#70f5c6]">
                  {formatTime(remainingSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingBranding((v) => !v)}
                  className="rounded-xl border border-[#2b3759] bg-[#12182b] px-3 py-2 font-mono text-xs font-bold text-slate-200"
                >
                  Branding
                </button>
              </div>
            </div>

            {isEditingBranding && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#263750] bg-[#101a2a] p-4 text-left">
                <input
                  type="text"
                  value={stripHeaderBrand}
                  onChange={(e) => setStripHeaderBrand(e.target.value)}
                  className="rounded-xl border border-[#2b3759] bg-[#090d18] px-3 py-2 font-mono text-xs text-white"
                />
                <input
                  type="text"
                  value={stripFooterBrand}
                  onChange={(e) => setStripFooterBrand(e.target.value)}
                  className="rounded-xl border border-[#2b3759] bg-[#090d18] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            )}

            {!activeSlide ? (
              <div className="rounded-3xl border border-[#263750] bg-[#101a2a] py-20 px-6">
                <ImageIcon className="mx-auto h-12 w-12 text-[#70f5c6]/70 icon-float" />
                <h3 className="mt-4 text-lg font-extrabold text-white">Belum ada foto masuk</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Foto peserta akan tampil dan bertransisi halus dari referensi pose ke hasil foto.
                </p>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-4">
                {/* Morphing: Referensi Gaya -> Foto Peserta */}
                <div className="relative mx-auto w-full max-w-md rounded-3xl border border-[#f3c97a]/40 bg-[#f5f0e7] p-5 text-[#111] shadow-2xl">
                  <div className="mb-3 flex items-center justify-between font-mono text-[11px] font-bold text-neutral-700">
                    <span>{stripHeaderBrand}</span>
                    <span className="rounded-full bg-[#12182b] px-2.5 py-0.5 text-[10px] text-[#70f5c6]">
                      {morphPhase === 'pose' ? '1/2 REFERENSI GAYA' : '2/2 HASIL PESERTA'}
                    </span>
                  </div>

                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-neutral-900">
                    <img
                      src={activeSlide.pose?.url}
                      alt={activeSlide.pose?.label || 'Referensi Pose'}
                      className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ease-in-out ${
                        morphPhase === 'pose'
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 scale-105'
                      }`}
                    />
                    <img
                      src={activeSlide.photoUrl}
                      alt={`Foto ${activeSlide.participantName}`}
                      className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ease-in-out ${
                        morphPhase === 'photo'
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 scale-95'
                      }`}
                    />
                  </div>

                  <div className="mt-3">
                    <strong className="block font-mono text-base font-extrabold text-[#090d18]">
                      {activeSlide.participantName} ({activeSlide.participantNim}) → Target{' '}
                      {activeSlide.targetNim}
                    </strong>
                    <small className="block font-mono text-[10px] tracking-widest text-neutral-600">
                      {stripFooterBrand}
                    </small>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setMorphPhase('pose');
                      setSlideIndex(
                        (i) => (i - 1 + projectorEntries.length) % projectorEntries.length
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#2b3759] bg-[#12182b] px-4 py-2 font-mono text-xs font-bold text-white"
                  >
                    <ChevronLeft className="h-4 w-4" /> Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPlay((a) => !a)}
                    className="rounded-xl bg-[#70f5c6] px-4 py-2 font-mono text-xs font-extrabold text-[#090d18]"
                  >
                    {autoPlay ? 'Pause Auto' : 'Play Auto'}
                  </button>
                  <span className="font-mono text-xs text-slate-300">
                    {(slideIndex % projectorEntries.length) + 1} / {projectorEntries.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setMorphPhase('pose');
                      setSlideIndex((i) => (i + 1) % projectorEntries.length);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#2b3759] bg-[#12182b] px-4 py-2 font-mono text-xs font-bold text-white"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#263750]/60 py-5 text-center font-mono text-[11px] tracking-[0.18em] text-slate-500">
        FIND ME <span className="text-[#f3c97a]">·</span> MAKRAB AB F
      </footer>

      {/* Modal Kamera dengan Screen Flash */}
      {webcamModalSlot !== null && currentAssignment && (
        <ScreenFlashCameraModal
          slotIdx={webcamModalSlot}
          targetNim={currentAssignment.targets?.[webcamModalSlot] || '---'}
          poseObj={
            currentAssignment.assignedPoses?.[webcamModalSlot] || DEFAULT_POSE_POOL[webcamModalSlot]
          }
          onClose={() => setWebcamModalSlot(null)}
          onCapture={(dataUrl) => {
            handleSaveCapturedPhoto(webcamModalSlot, dataUrl);
            setWebcamModalSlot(null);
          }}
        />
      )}

      {/* Modal Verifikasi Pose (Referensi Gaya -> Foto Peserta) */}
      {inspectedParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-[#2b3759] bg-[#101a2a] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Verifikasi Pose — {inspectedParticipant.name} ({inspectedParticipant.nim})
                </h3>
                <p className="text-xs text-slate-400">
                  Urutan: Referensi Gaya di kiri, Hasil Foto Peserta di kanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedParticipant(null)}
                className="rounded-xl border border-[#2b3759] bg-[#090d18] p-2 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {[0, 1, 2].map((i) => {
                const pose = inspectedParticipant.assignedPoses?.[i] || DEFAULT_POSE_POOL[i];
                const photo = inspectedParticipant.photos?.[i];
                const target = inspectedParticipant.targets?.[i] || '---';
                return (
                  <div
                    key={i}
                    className="grid grid-cols-2 gap-3 rounded-2xl border border-[#263750] bg-[#090d18] p-3"
                  >
                    <div>
                      <span className="block font-mono text-[10px] text-[#a78bfa] mb-1">
                        REFERENSI GAYA #{i + 1}
                      </span>
                      <img
                        src={pose.url}
                        alt={pose.label}
                        className="aspect-[4/3] w-full rounded-xl object-cover"
                      />
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-[#70f5c6] mb-1">
                        FOTO TARGET {target}
                      </span>
                      {photo ? (
                        <img
                          src={photo}
                          alt={`Foto ${target}`}
                          className="aspect-[4/3] w-full rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-[#12182b] font-mono text-xs text-slate-500">
                          BELUM FOTO
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. SUB-KOMPONEN KAMERA DENGAN SCREEN FLASH & TORCH
// ============================================================================
function ScreenFlashCameraModal({ slotIdx, targetNim, poseObj, onClose, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [screenFlash, setScreenFlash] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [flashBurst, setFlashBurst] = useState(false);

  useEffect(() => {
    let active = true;
    const startCam = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (_) {
        if (active) {
          setErrorMsg('Kamera tidak tersedia atau izin ditolak. Gunakan tombol KAMERA di kartu.');
        }
      }
    };
    startCam();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleTorch = async () => {
    try {
      const track = streamRef.current?.getVideoTracks?.()[0];
      if (!track?.applyConstraints) return;
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch (_) {}
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video) return;
    if (screenFlash) {
      setFlashBurst(true);
      window.setTimeout(() => setFlashBurst(false), 320);
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 540;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    onCapture(dataUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
      {flashBurst && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-white transition-opacity duration-300" />
      )}
      <div className="w-full max-w-md rounded-3xl border border-[#70f5c6]/40 bg-[#101a2a] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-extrabold text-[#70f5c6]">
            TARGET 0{slotIdx + 1} · NIM {targetNim}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#2b3759] bg-[#090d18] p-1.5 text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl bg-[#090d18] p-2">
          <img src={poseObj.url} alt={poseObj.label} className="h-12 w-16 rounded-lg object-cover" />
          <div className="text-left">
            <span className="block font-mono text-[10px] text-[#a78bfa]">REFERENSI GAYA</span>
            <span className="text-xs font-bold text-white">{poseObj.label}</span>
          </div>
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-black">
          {errorMsg ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-xs text-rose-300">
              {errorMsg}
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setScreenFlash((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-xs font-bold ${
              screenFlash
                ? 'bg-[#f3c97a] text-[#090d18]'
                : 'border border-[#2b3759] bg-[#090d18] text-slate-300'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Flash Layar: {screenFlash ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={toggleTorch}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-xs font-bold ${
              torchOn
                ? 'bg-[#70f5c6] text-[#090d18]'
                : 'border border-[#2b3759] bg-[#090d18] text-slate-300'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" />
            Torch
          </button>

          <button
            type="button"
            disabled={Boolean(errorMsg)}
            onClick={handleSnap}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#70f5c6] px-4 py-2 font-mono text-xs font-extrabold text-[#090d18] disabled:opacity-40"
          >
            <Camera className="h-4 w-4" />
            JEPRET
          </button>
        </div>
      </div>
    </div>
  );
}