const GH_TOKEN_KEY = 'tardis_scarlet_gh_token_v1';
const LAST_SHA_KEY = 'tardis_scarlet_last_good_sha_v1';
const KEYS_STORE = 'tardis_scarlet_keys_v1';
const RETRY_CODES = new Set([409, 429, 500, 502, 503, 504]);

function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
function fromB64(b64) {
  const raw = atob((b64 || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function checkSyntaxSafe(path, content) {
  if (/\.json$/i.test(path)) {
    try { JSON.parse(content); return null; } catch (e) { return 'Invalid JSON: ' + e.message; }
  }
  if (/\.m?js$/i.test(path)) {
    const isMod = /^\s*(?:import|export)\b/m.test(content);
    try {
      if (!isMod) { new Function(content); return null; }
      const stripped = content
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?/gm, '')
        .replace(/^\s*import\s+['"][^'"]+['"]\s*;?/gm, '')
        .replace(/^\s*export\s+default\s+/gm, 'void ')
        .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '')
        .replace(/^\s*export\s*\{[^}]*\}\s*(?:from\s*['"][^'"]+['"])?\s*;?/gm, '');
      new Function(stripped);
      return null;
    } catch (e) {
      if (/import|export/i.test(e.message)) return null;
      return 'JS SyntaxError: ' + e.message;
    }
  }
  if (/\.html?$/i.test(path)) {
    const bC = (content.match(/<\/body\s*>/gi) || []).length;
    const hC = (content.match(/<\/html\s*>/gi) || []).length;
    if (bC !== 1 || hC !== 1) return `HTML tag check failed (body:${bC}, html:${hC})`;
  }
  return null;
}

async function ghRetry(url, opts = {}, log = null, max = 4) {
  const delays = [900, 1800, 3200];
  for (let i = 1; i <= max; i++) {
    const res = await fetch(url, { cache: 'no-store', ...opts });
    if (!RETRY_CODES.has(res.status) || i === max) return res;
    log?.(`[RETRY ${i}] GitHub HTTP ${res.status}...`);
    await new Promise(r => setTimeout(r, delays[i - 1] || 2000));
  }
}

export function createScarletArchitect({ onStatus, onSound }) {
  const $ = id => document.getElementById(id);
  let repoFiles = [];
  let ownerCache = '';

  const getGhToken = () => localStorage.getItem(GH_TOKEN_KEY) || localStorage.getItem('app_forge_gh_token_v1') || $('scArchToken')?.value.trim() || '';
  const getAiKeys = () => { try { return JSON.parse(localStorage.getItem(KEYS_STORE) || '{}'); } catch { return {}; } };
  const getHeaders = () => ({
    Authorization: 'Bearer ' + getGhToken(),
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  });
  const getRepo = () => ($('scArchRepo')?.value || 'TARDIS-OS').trim();
  const log = (m) => {
    const el = $('scArchLog');
    if (el) { el.value += (el.value ? '\n' : '') + m; el.scrollTop = el.scrollHeight; }
    if ($('scStatusLine')) $('scStatusLine').textContent = m;
    onStatus?.(m);
  };

  async function getOwner() {
    if (ownerCache) return ownerCache;
    const r = await ghRetry('https://api.github.com/user', { headers: getHeaders() }, log);
    if (!r.ok) throw new Error('Connect a valid GitHub token first (HTTP ' + r.status + ')');
    ownerCache = (await r.json()).login;
    return ownerCache;
  }

  async function loadRepoFileList() {
    if (!getGhToken()) return;
    try {
      const owner = await getOwner(), repo = getRepo();
      const r = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`, { headers: getHeaders() }, log);
      if (!r.ok) return;
      repoFiles = ((await r.json()).tree || []).filter(i => i.type === 'blob' && /\.(html?|m?js|json|css)$/i.test(i.path) && (i.size || 0) < 95000).map(i => i.path);
      renderFileChecks();
    } catch {}
  }

  function renderFileChecks() {
    const box = $('scArchFiles'); if (!box) return;
    if (!repoFiles.length) { box.innerHTML = `<div class='col-span-2 text-[10px] text-slate-400'>Tap <b>Load Files</b> after connecting GitHub token.</div>`; return; }
    const defaults = new Set(['index.html', 'scarlet-core.js']);
    box.innerHTML = repoFiles.map(p => `<label class='flex items-center gap-1 bg-slate-900/80 px-1.5 py-1 rounded truncate cursor-pointer'><input type='checkbox' class='sc-af-chk' value='${p}' ${defaults.has(p) ? 'checked' : ''}><span class='truncate'>${p}</span></label>`).join('');
  }

  async function fetchSelectedFiles() {
    const owner = await getOwner(), repo = getRepo(), headers = getHeaders();
    const picked = [...document.querySelectorAll('.sc-af-chk:checked')].map(c => c.value).slice(0, 4);
    if (!picked.length) throw new Error('Check 1 to 3 target files first.');
    const out = [];
    for (const p of picked) {
      const r = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/contents/${p}`, { headers }, log);
      if (r.ok) { const d = await r.json(); if (d.content) out.push({ path: p, text: fromB64(d.content) }); }
    }
    return out;
  }

  async function callFreeCoderAI(promptText) {
    const keys = getAiKeys();
    const sys = 'You are Scarlet Architect, an expert Three.js/WebXR code editor. Return ONLY raw valid JSON (no markdown commentary outside JSON) in this exact App Forge format: {"repo":"TARDIS-OS","commitMessage":"short summary","ops":[{"action":"replace","file":"exact.js","find":"exact snippet from provided file","replace":"new code"}]}. Every find snippet MUST match the provided file verbatim.';
    if (keys.gemini) {
      for (const m of ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys.gemini },
            body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: promptText }] }] })
          });
          if (!r.ok) continue;
          const d = await r.json();
          const txt = d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (txt) return txt;
        } catch {}
      }
    }
    if (keys.groq) {
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.groq },
          body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{ role: 'system', content: sys }, { role: 'user', content: promptText }], max_tokens: 2600 })
        });
        if (r.ok) { const d = await r.json(); const txt = d.choices?.[0]?.message?.content || ''; if (txt) return txt; }
      } catch {}
    }
    if (keys.openrouter) {
      try {
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keys.openrouter, 'X-Title': 'TARDIS-OS Architect' },
          body: JSON.stringify({ model: 'openrouter/free', messages: [{ role: 'system', content: sys }, { role: 'user', content: promptText }], max_tokens: 2600 })
        });
        if (r.ok) { const d = await r.json(); const txt = d.choices?.[0]?.message?.content || ''; if (txt) return txt; }
      } catch {}
    }
    throw new Error('Add a free Gemini/Groq/OpenRouter key in 🔑 Free Keys, or tap Copy for Gemini Chat ($0).');
  }

  async function draftPatchWithAI() {
    const req = ($('scArchReq')?.value || '').trim();
    if (!req) return log('Describe the feature or edit you want Scarlet to build first.');
    if ($('scArchLog')) $('scArchLog').value = '';
    try {
      log('1/3 Reading checked files from GitHub...');
      const files = await fetchSelectedFiles();
      const bundle = files.map(f => `=== FILE: ${f.path} ===\n${f.text.slice(0, 18000)}`).join('\n\n');
      log('2/3 Drafting JSON patch via free AI key...');
      const raw = await callFreeCoderAI(`REPO: ${getRepo()}\nUSER REQUEST: ${req}\n\n${bundle}`);
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const m = cleaned.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('AI did not return a JSON patch block.');
      if ($('scArchPatchIn')) $('scArchPatchIn').value = m[0];
      log('3/3 Patch drafted! Running Dry Run + Syntax Check automatically...');
      await validateOrDeploy(true);
    } catch (e) { log('❌ ' + e.message); }
  }

  async function copyChatHandoff() {
    const req = ($('scArchReq')?.value || '').trim() || 'Upgrade these files';
    if ($('scArchLog')) $('scArchLog').value = '';
    try {
      const files = await fetchSelectedFiles();
      const out = [
        `SCARLET ARCHITECT HANDOFF (${getRepo()})`,
        `REQUEST: ${req}`,
        'Please return a single App Forge JSON patch for these files:',
        '----------------------------------------',
        ...files.map(f => `\n=== FILE: ${f.path} ===\n${f.text}`)
      ].join('\n');
      await navigator.clipboard.writeText(out);
      log('📋 Copied request + ' + files.length + ' file(s)! Paste into Gemini chat for $0, then paste the JSON patch below.');
    } catch (e) { log('❌ ' + e.message); }
  }

  async function validateOrDeploy(dryRun = true) {
    const raw = ($('scArchPatchIn')?.value || '').trim();
    if (!raw) return log('Paste or draft a JSON patch first.');
    if ($('scArchLog')) $('scArchLog').value = '';
    let payload;
    try { payload = JSON.parse(raw); } catch (e) { return log('❌ Invalid JSON: ' + e.message); }
    const repo = String(payload.repo || getRepo()).trim();
    const ops = Array.isArray(payload.ops) ? payload.ops : [];
    const msg = payload.commitMessage || 'Scarlet Architect atomic self-edit';
    if (!ops.length) return log('❌ Patch has 0 ops.');

    try {
      const owner = await getOwner(), headers = getHeaders();
      log(`${dryRun ? '[DRY RUN + SYNTAX GUARD]' : '[ATOMIC DEPLOY]'} ${owner}/${repo} (${ops.length} ops)`);
      const working = new Map();
      const getW = async (path) => {
        if (working.has(path)) return working.get(path);
        const r = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, { headers }, log);
        if (r.status === 404) { const s = { exists: false, orig: false, content: '', mod: false, del: false }; working.set(path, s); return s; }
        if (!r.ok) throw new Error('GET ' + path + ' HTTP ' + r.status);
        const d = await r.json();
        const s = { exists: true, orig: true, content: d.content ? fromB64(d.content) : '', mod: false, del: false };
        working.set(path, s); return s;
      };

      let passed = 0, failed = 0;
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        try {
          const st = await getW(op.file);
          if (op.action === 'replace') {
            if (!st.exists || st.del) throw new Error('File missing');
            if (!st.content.includes(op.find)) throw new Error('Find snippet not matched');
            st.content = op.all ? st.content.split(op.find).join(op.replace ?? '') : st.content.replace(op.find, () => (op.replace ?? ''));
            st.mod = true; passed++; log(`  [OK] #${i + 1} REPLACE ${op.file}`);
          } else if (op.action === 'write' || op.action === 'create') {
            st.content = op.content || ''; st.exists = true; st.del = false; st.mod = true; passed++; log(`  [OK] #${i + 1} WRITE ${op.file}`);
          } else if (op.action === 'delete') {
            st.del = true; st.exists = false; st.mod = true; passed++; log(`  [OK] #${i + 1} DELETE ${op.file}`);
          } else throw new Error('Unknown action ' + op.action);
        } catch (err) { failed++; log(`  [FAIL] #${i + 1} ${op.file}: ${err.message}`); }
      }

      // Module-Safe Syntax Validation on every modified file
      for (const [path, st] of working.entries()) {
        if (!st.mod || st.del) continue;
        const synErr = checkSyntaxSafe(path, st.content);
        if (synErr) { failed++; log(`  [SYNTAX FAIL] ${path}: ${synErr}`); }
        else log(`  [SYNTAX OK] ${path}`);
      }

      if (failed > 0) { log(`❌ BLOCKED: ${failed} error(s) caught — repo untouched.`); return; }
      if (dryRun) { log(`✅ SAFE TO DEPLOY: ${passed} ops passed + syntax verified! Tap Approve & Deploy.`); onSound?.(700, 0.08); return; }

      // Atomic 1-Commit Git Trees API Push
      const changed = [...working.entries()].filter(([, s]) => s.mod && !(s.del && !s.orig));
      const rRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}`, { headers }, log);
      const branch = (await rRes.json()).default_branch || 'main';
      const refRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${branch}`, { headers }, log);
      const headSha = (await refRes.json()).object.sha;
      // Save Rollback Anchor BEFORE pushing
      localStorage.setItem(LAST_SHA_KEY, JSON.stringify({ owner, repo, branch, sha: headSha, ts: Date.now() }));

      const cRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/commits/${headSha}`, { headers }, log);
      const baseTree = (await cRes.json()).tree.sha;
      const treeEntries = [];
      for (const [path, st] of changed) {
        if (st.del) treeEntries.push({ path, mode: '100644', type: 'blob', sha: null });
        else {
          const bRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/blobs`, { method: 'POST', headers, body: JSON.stringify({ content: toB64(st.content), encoding: 'base64' }) }, log);
          const blob = await bRes.json();
          treeEntries.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
        }
      }
      const tRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/trees`, { method: 'POST', headers, body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }) }, log);
      const newTree = (await tRes.json()).sha;
      const ncRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/commits`, { method: 'POST', headers, body: JSON.stringify({ message: msg, tree: newTree, parents: [headSha] }) }, log);
      const newCommit = (await ncRes.json()).sha;
      const pRes = await ghRetry(`https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`, { method: 'PATCH', headers, body: JSON.stringify({ sha: newCommit }) }, log);
      if (!pRes.ok) throw new Error('Branch ref update failed HTTP ' + pRes.status);

      onSound?.(860, 0.14, 'triangle');
      log(`🚀 DEPLOYED atomic commit ${newCommit.slice(0, 7)}! Rollback anchor saved (${headSha.slice(0, 7)}).`);
      log('⏳ GitHub Pages rebuild takes ~45s — tap Reload App below when ready.');
      $('scArchReloadBtn')?.classList.remove('hidden');
      render();
    } catch (e) { log('❌ ' + e.message); }
  }

  async function emergencyRollback() {
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem(LAST_SHA_KEY) || 'null'); } catch {}
    if (!snap?.sha) return log('No Scarlet rollback snapshot saved yet.');
    if (!confirm(`Roll back ${snap.repo} to pre-edit commit ${snap.sha.slice(0, 7)}?`)) return;
    try {
      const r = await ghRetry(`https://api.github.com/repos/${snap.owner}/${snap.repo}/git/refs/heads/${snap.branch}`, {
        method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ sha: snap.sha, force: true })
      }, log);
      if (!r.ok) throw new Error('Rollback failed HTTP ' + r.status);
      onSound?.(520, 0.12);
      log(`⏪ ROLLED BACK ${snap.repo} to ${snap.sha.slice(0, 7)}! Wait ~45s then Reload App.`);
      $('scArchReloadBtn')?.classList.remove('hidden');
    } catch (e) { log('❌ ' + e.message); }
  }

  function render() {
    const tok = getGhToken();
    if ($('scArchToken') && !$('scArchToken').value && tok) $('scArchToken').value = tok;
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem(LAST_SHA_KEY) || 'null'); } catch {}
    const rb = $('scArchRollbackBtn');
    if (rb) rb.textContent = snap?.sha ? `⏪ Emergency Rollback (${snap.sha.slice(0, 7)})` : '⏪ Emergency Rollback (None Yet)';
    if (tok && !repoFiles.length) loadRepoFileList();
  }

  function wireUi() {
    $('scArchSaveTokBtn')?.addEventListener('click', () => {
      const v = ($('scArchToken')?.value || '').trim();
      if (v) localStorage.setItem(GH_TOKEN_KEY, v);
      ownerCache = ''; log('✅ GitHub token saved on this device.');
      loadRepoFileList();
    });
    $('scArchLoadBtn')?.addEventListener('click', loadRepoFileList);
    $('scArchDraftBtn')?.addEventListener('click', draftPatchWithAI);
    $('scArchHandoffBtn')?.addEventListener('click', copyChatHandoff);
    $('scArchDryBtn')?.addEventListener('click', () => validateOrDeploy(true));
    $('scArchDeployBtn')?.addEventListener('click', () => validateOrDeploy(false));
    $('scArchRollbackBtn')?.addEventListener('click', emergencyRollback);
    $('scArchReloadBtn')?.addEventListener('click', () => location.reload());
  }
  wireUi();

  return { render };
}