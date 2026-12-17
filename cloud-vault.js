import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
const CFG_KEY = 'tardis_firebase_cfg_v1';
const DRV_TOK_KEY = 'tardis_drive_tok_v1';
const DRV_FOLDER_NAME = 'TARDIS-OS-Vault';
const DEFAULT_CFG = {
  apiKey: 'AIzaSyBaAcBLfnUulVRxlGx8YKyXFQrm-fIYsms',
  authDomain: 'skill-tree-4cffd.firebaseapp.com',
  projectId: 'skill-tree-4cffd',
  storageBucket: 'skill-tree-4cffd.firebasestorage.app',
  messagingSenderId: '482405207638',
  appId: '1:482405207638:web:1a2a944ab4d8036e1ab5f7'
};
export function createCloudVault({ onStatus, onAuthUpdate }) {
  let app = null, auth = null, db = null, user = null;
  let driveToken = sessionStorage.getItem(DRV_TOK_KEY) || '';
  let vaultFolderId = null;
  function getSavedConfig() {
    try { const r = localStorage.getItem(CFG_KEY); return r ? JSON.parse(r) : DEFAULT_CFG; } catch { return DEFAULT_CFG; }
  }
  function saveConfig(raw) {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!obj || !obj.apiKey || !obj.projectId) throw new Error('Config needs apiKey and projectId.');
    localStorage.setItem(CFG_KEY, JSON.stringify(obj));
    return init(obj);
  }
  function init(cfgOverride) {
    const cfg = cfgOverride || getSavedConfig();
    app = getApps().length ? getApps()[0] : initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);
    onAuthStateChanged(auth, (u) => {
      user = u || null;
      onAuthUpdate?.({ signedIn: !!user, email: user?.email || '', hasDrive: !!driveToken });
    });
    return true;
  }
  async function signInGoogle() {
    if (!auth) init();
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    provider.addScope('https://www.googleapis.com/auth/drive.readonly');
    provider.setCustomParameters({ prompt: 'consent' });
    const res = await signInWithPopup(auth, provider);
    const cred = GoogleAuthProvider.credentialFromResult(res);
    if (cred && cred.accessToken) {
      driveToken = cred.accessToken;
      try { sessionStorage.setItem(DRV_TOK_KEY, driveToken); } catch {}
    }
    user = res.user;
    onAuthUpdate?.({ signedIn: true, email: user?.email || '', hasDrive: !!driveToken });
    onStatus?.('Signed in: ' + (user?.email || 'Google'));
    return user;
  }
  async function signOutGoogle() {
    driveToken = ''; vaultFolderId = null;
    try { sessionStorage.removeItem(DRV_TOK_KEY); } catch {}
    if (auth) await signOut(auth);
    user = null;
    onAuthUpdate?.({ signedIn: false, email: '', hasDrive: false });
    onStatus?.('Signed out');
  }
  async function pushToFirestore(snapshot) {
    if (!db || !user) throw new Error('Sign in with Google first.');
    onStatus?.('Syncing rooms to Firebase...');
    await setDoc(doc(db, 'users', user.uid, 'tardis', 'main'), {
      updatedAt: Date.now(),
      stateJson: JSON.stringify(snapshot.state),
      extrasJson: JSON.stringify(snapshot.extras)
    });
    await setDoc(doc(db, 'users', user.uid, 'tardis', 'boards'), {
      updatedAt: Date.now(),
      boardsJson: JSON.stringify(snapshot.boards)
    });
    onStatus?.('Firebase Cloud Synced!');
    return true;
  }
  async function pullFromFirestore() {
    if (!db || !user) throw new Error('Sign in with Google first.');
    onStatus?.('Pulling TARDIS from Firebase...');
    const [mainSnap, boardsSnap] = await Promise.all([
      getDoc(doc(db, 'users', user.uid, 'tardis', 'main')),
      getDoc(doc(db, 'users', user.uid, 'tardis', 'boards'))
    ]);
    if (!mainSnap.exists()) return null;
    const md = mainSnap.data();
    const bd = boardsSnap.exists() ? boardsSnap.data() : {};
    return {
      state: md.stateJson ? JSON.parse(md.stateJson) : null,
      extras: md.extrasJson ? JSON.parse(md.extrasJson) : null,
      boards: bd.boardsJson ? JSON.parse(bd.boardsJson) : {}
    };
  }
  async function pushDatabankDomains(domainMap) {
    if (!db || !user) throw new Error('Sign in with Google first.');
    const keys = Object.keys(domainMap || {});
    await Promise.all(keys.map(dom => setDoc(doc(db, 'users', user.uid, 'databank', dom), {
      updatedAt: Date.now(),
      count: (domainMap[dom] || []).length,
      itemsJson: JSON.stringify(domainMap[dom] || [])
    })));
    return true;
  }
  async function pullDatabankDomains(domainList) {
    if (!db || !user) throw new Error('Sign in with Google first.');
    const out = {};
    await Promise.all((domainList || []).map(async dom => {
      const snap = await getDoc(doc(db, 'users', user.uid, 'databank', dom));
      if (snap.exists() && snap.data().itemsJson) {
        try { out[dom] = JSON.parse(snap.data().itemsJson); } catch { out[dom] = []; }
      }
    }));
    return out;
  }
  async function ensureDriveToken() {
    if (!driveToken) await signInGoogle();
    if (!driveToken) throw new Error('Google Drive token missing. Tap Sign in with Google.');
    return driveToken;
  }
  async function ensureVaultFolder() {
    if (vaultFolderId) return vaultFolderId;
    const tok = await ensureDriveToken();
    const q = 'name=' + String.fromCharCode(39) + DRV_FOLDER_NAME + String.fromCharCode(39) + ' and mimeType=' + String.fromCharCode(39) + 'application/vnd.google-apps.folder' + String.fromCharCode(39) + ' and trashed=false';
    const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&fields=files(id,name)', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (r.status === 401) { driveToken = ''; throw new Error('Drive session expired — tap Sign in with Google again.'); }
    if (!r.ok) throw new Error('Drive API error ' + r.status + ' (Enable Google Drive API).');
    const data = await r.json();
    if (data.files && data.files.length) { vaultFolderId = data.files[0].id; return vaultFolderId; }
    const cr = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: DRV_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
    });
    if (!cr.ok) throw new Error('Could not create TARDIS-OS-Vault folder.');
    const created = await cr.json();
    vaultFolderId = created.id;
    return vaultFolderId;
  }
  async function uploadGlbToDrive(fileName, arrayBuffer) {
    const tok = await ensureDriveToken();
    const folderId = await ensureVaultFolder();
    onStatus?.('Uploading ' + fileName + ' to 5TB Drive...');
    const initRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + tok,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'model/gltf-binary',
        'X-Upload-Content-Length': String(arrayBuffer.byteLength)
      },
      body: JSON.stringify({ name: fileName, parents: [folderId] })
    });
    if (initRes.status === 401) { driveToken = ''; throw new Error('Drive token expired — sign in again.'); }
    if (!initRes.ok) throw new Error('Drive upload init failed (' + initRes.status + ')');
    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) throw new Error('Missing Drive resumable upload URL.');
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'model/gltf-binary' },
      body: arrayBuffer
    });
    if (!putRes.ok) throw new Error('Drive upload failed (' + putRes.status + ')');
    const meta = await putRes.json();
    onStatus?.('Saved to 5TB Drive: ' + fileName);
    return meta.id;
  }
  async function downloadGlbFromDrive(fileId, label = '3D Model') {
    const tok = await ensureDriveToken();
    onStatus?.('Downloading ' + label + ' from Drive...');
    const res = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (res.status === 401) { driveToken = ''; throw new Error('Drive token expired — tap Sign in with Google.'); }
    if (!res.ok) throw new Error('Drive download failed (' + res.status + ')');
    return await res.arrayBuffer();
  }
  init();
  return {
    getSavedConfig, saveConfig, signInGoogle, signOutGoogle,
    pushToFirestore, pullFromFirestore, pushDatabankDomains, pullDatabankDomains,
    uploadGlbToDrive, downloadGlbFromDrive,
    isSignedIn: () => !!user,
    hasDriveToken: () => !!driveToken,
    getUserEmail: () => user?.email || ''
  };
}