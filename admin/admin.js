// Gopal Bhanda admin panel: add, edit and remove online stories, then
// publish. Saved to GitHub through /api/publish (Cloudflare Pages Function);
// the app downloads stories/or.json and stories/en.json from GitHub Pages.

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const FIRST_ID = 1001; // ids below this belong to stories inside the app
const GROUPS = [
  ['fun', 'ମଜା କଥା', 'Funny'],
  ['moral', 'ନୀତି କଥା', 'Moral'],
  ['court', 'ରାଜା ଓ ଗୋପାଳ', 'King and Gopal'],
  ['village', 'ଗାଁ ଜୀବନ', 'Village life'],
];

/** Escape text for HTML. */
const h = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let S = null; // { repo, sha, data: { or: {stories}, en: {stories} } }
let lang = location.hash === '#en' ? 'en' : 'or';
let dirty = false;
let password = '';
try { password = sessionStorage.getItem('admin_pw') || ''; } catch { /* private mode */ }

window.addEventListener('beforeunload', (e) => {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});

function toast(msg, ms = 5000) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, ms);
}

class ApiError extends Error {
  constructor(code, detail, extra = {}) {
    super(detail || code);
    this.code = code;
    Object.assign(this, extra);
  }
}

async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(password ? { 'x-admin-password': password } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline', 'No internet, or the sign-in expired.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `http_${res.status}`, data.detail, data);
  return data;
}

const raw = (path) => `${S.rawBase || `https://raw.githubusercontent.com/${S.repo}/`}${S.sha}/${path}`;

async function loadData() {
  const out = {};
  for (const l of ['or', 'en']) {
    const res = await fetch(raw(`stories/${l}.json`), { cache: 'no-store' });
    out[l] = res.ok ? await res.json() : { stories: [] };
    if (!Array.isArray(out[l].stories)) out[l].stories = [];
  }
  S.data = out;
}

// ---------------------------------------------------------------- start

async function start() {
  try {
    const s = await api('session');
    S = { repo: s.repo, sha: s.sha, rawBase: s.raw_base };
    await loadData();
    $('#live').textContent = s.email === 'admin' ? 'Signed in' : s.email;
    $('#live').hidden = false;
    $('#tabs').hidden = false;
    showList();
  } catch (e) {
    if (e.code === 'not_signed_in') return showSignIn(e.auth);
    app.innerHTML = `<div class="errors">Could not open the admin panel: ${h(e.code)} ${h(e.message)}</div>`;
  }
}

function showSignIn(mode) {
  if (mode === 'not_configured' || mode === 'weak_password') {
    app.innerHTML = `<div class="card"><h1>Admin is not set up yet</h1>
      <p>In Cloudflare → this Pages project → Settings → Variables and Secrets, add
      <b>ADMIN_PASSWORD</b> (at least 12 characters) and <b>GITHUB_TOKEN</b>, then redeploy.</p>
      ${mode === 'weak_password' ? '<p class="warn">The password is shorter than 12 characters.</p>' : ''}</div>`;
    return;
  }
  app.innerHTML = `<form class="card" id="signin">
      <h1>ସାଇନ୍ ଇନ୍ <span class="muted small">Sign in</span></h1>
      <div class="field"><label for="pw">Admin password</label>
      <input type="password" id="pw" autocomplete="current-password" required></div>
      <button class="primary" type="submit">Sign in</button>
      <p class="muted small" id="msg"></p></form>`;
  $('#signin').addEventListener('submit', async (e) => {
    e.preventDefault();
    password = $('#pw').value;
    $('#msg').textContent = 'Checking…';
    try {
      await api('session');
      try { sessionStorage.setItem('admin_pw', password); } catch { /* ignore */ }
      start();
    } catch {
      $('#msg').textContent = 'Wrong password.';
    }
  });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-tab]');
  if (!a || !S) return;
  e.preventDefault();
  if (dirty && !confirm('Leave without publishing? Your changes will be lost.')) return;
  dirty = false;
  lang = a.dataset.tab;
  history.replaceState(null, '', `#${lang}`);
  showList();
});

function markTabs() {
  for (const a of document.querySelectorAll('[data-tab]')) {
    a.classList.toggle('on', a.dataset.tab === lang);
  }
}

// ---------------------------------------------------------------- list

function showList() {
  markTabs();
  const list = [...S.data[lang].stories].sort((a, b) => b.id - a.id);
  const groupName = (g) => (GROUPS.find((x) => x[0] === g) || [, g])[1];
  app.innerHTML = `
    <div class="hint">${lang === 'or'
      ? 'ଏଠାରେ ଯୋଡ଼ିଥିବା ଗପ ସମସ୍ତଙ୍କ ଆପ୍‌ରେ ଉପରେ ‘ନୂଆ’ ଚିହ୍ନ ସହ ଦେଖାଯିବ । ଆପ୍ ଭିତରେ ଥିବା ପୁରୁଣା ଗପ ଏଠାରେ ଦେଖାଯାଏ ନାହିଁ ।'
      : 'Stories added here appear at the top of everyone\'s app with a NEW badge. Stories built into the app are not listed here.'}</div>
    <button class="primary newbtn" id="add">➕ ${lang === 'or' ? 'ନୂଆ ଗପ ଯୋଡ଼ନ୍ତୁ' : 'Add a new story'}</button>
    <div class="card">
      <h2>${lang === 'or' ? 'ଅନଲାଇନ ଗପ' : 'Online stories'} <span class="badge">${list.length}</span></h2>
      ${list.length ? `<ul class="list">${list.map((s) => `
        <li data-id="${s.id}">
          ${s.art ? `<img class="thumb" src="${h(raw(s.art))}" alt="">` : '<div class="thumb"></div>'}
          <div class="names"><div class="or">${h(s.title)}</div>
          <div class="date">#${s.id} · ${h(s.added || '')} · ${(s.tags || []).map(groupName).map(h).join(', ')}</div></div>
          <span class="muted">›</span>
        </li>`).join('')}</ul>`
        : `<p class="muted">${lang === 'or' ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅନଲାଇନ ଗପ ନାହିଁ ।' : 'No online stories yet.'}</p>`}
    </div>`;
  $('#add').onclick = () => showForm(null);
  for (const li of app.querySelectorAll('li[data-id]')) {
    li.onclick = () => showForm(S.data[lang].stories.find((s) => s.id === Number(li.dataset.id)));
  }
}

// ---------------------------------------------------------------- form

let newImage = null; // { b64, url } for a picked picture
let removeImage = false;

function showForm(story) {
  newImage = null;
  removeImage = false;
  dirty = false;
  const odia = lang === 'or';
  const s = story || { title: '', paras: [], tags: [] };
  app.innerHTML = `
    <form class="card" id="form">
      <h1>${story ? (odia ? 'ଗପ ବଦଳାନ୍ତୁ' : 'Edit story') : (odia ? 'ନୂଆ ଗପ' : 'New story')}
        <span class="muted small">${story ? `#${story.id}` : ''}</span></h1>
      <div class="field"><label for="title">${odia ? 'ଗପର ନାମ' : 'Title'} (Title)</label>
        <input type="text" id="title" value="${h(s.title)}" required maxlength="120"></div>
      <div class="field"><label for="text">${odia ? 'ଗପ — ପ୍ରତ୍ୟେକ ଅନୁଚ୍ଛେଦ ନୂଆ ଧାଡ଼ିରେ' : 'Story — one paragraph per line'}</label>
        <textarea id="text" class="story" required>${h(s.paras.join('\n\n'))}</textarea>
        <p class="muted small" id="count"></p><p class="warn" id="latin" hidden></p></div>
      <div class="field"><label>${odia ? 'ଗପର ଗୋଷ୍ଠୀ (ହୋମ ପୃଷ୍ଠାରେ)' : 'Groups (on the home screen)'}</label>
        <div class="groups">${GROUPS.map(([id, o, e]) => `
          <label class="check"><input type="checkbox" name="g" value="${id}" ${(s.tags || []).includes(id) ? 'checked' : ''}> ${odia ? o : e}</label>`).join('')}</div></div>
      <div class="field"><label>${odia ? 'ଚିତ୍ର (ଇଚ୍ଛାଧୀନ)' : 'Picture (optional)'}</label>
        <div class="photo">
          <img id="pic" class="square" alt="" ${s.art ? `src="${h(raw(s.art))}"` : 'hidden'}>
          <div><input type="file" id="file" accept="image/*">
          <p class="muted small">${odia ? 'ବର୍ଗାକାର ଭାବେ କଟାଯିବ । ଚିତ୍ର ନ ଦେଲେ ଗପ କହୁଥିବା ଗୋପାଳଙ୍କ ଚିତ୍ର ଦେଖାଯିବ ।' : 'Cropped to a square. Without a picture the app shows Gopal telling a story.'}</p>
          ${s.art ? `<label class="check"><input type="checkbox" id="nopic"> ${odia ? 'ଚିତ୍ର ହଟାନ୍ତୁ' : 'Remove picture'}</label>` : ''}</div>
        </div></div>
    </form>
    ${story ? `<button class="danger" id="del">🗑 ${odia ? 'ଏହି ଗପ ହଟାନ୍ତୁ' : 'Remove this story'}</button>` : ''}
    <div class="actions">
      <button type="button" id="back">← ${odia ? 'ପଛକୁ' : 'Back'}</button>
      <button class="primary" type="button" id="pub">${odia ? 'ପ୍ରକାଶ କରନ୍ତୁ' : 'Publish'} ✓</button>
    </div>`;

  const text = $('#text');
  const update = () => {
    const paras = toParas(text.value);
    $('#count').textContent = `${paras.length} ${odia ? 'ଅନୁଚ୍ଛେଦ' : 'paragraphs'} · ${paras.join('').length} ${odia ? 'ଅକ୍ଷର' : 'characters'}`;
    const latin = odia && /[A-Za-z]{3,}/.test(text.value + $('#title').value);
    $('#latin').hidden = !latin;
    $('#latin').textContent = 'ଇଂରାଜୀ ଅକ୍ଷର ଅଛି । Odia story contains English letters.';
  };
  update();
  $('#form').addEventListener('input', () => { dirty = true; update(); });
  $('#file').onchange = async () => {
    const f = $('#file').files[0];
    if (!f) return;
    try {
      newImage = await squareJpeg(f);
      $('#pic').src = newImage.url;
      $('#pic').hidden = false;
      dirty = true;
    } catch {
      toast('This picture could not be read.');
    }
  };
  if ($('#nopic')) $('#nopic').onchange = (e) => { removeImage = e.target.checked; dirty = true; };
  $('#back').onclick = () => {
    if (dirty && !confirm('Leave without publishing? Your changes will be lost.')) return;
    dirty = false;
    showList();
  };
  $('#pub').onclick = () => save(story);
  if ($('#del')) {
    $('#del').onclick = async () => {
      if (!confirm(odia ? `“${story.title}” ହଟାଇବେ? ଏହା ସମସ୍ତଙ୍କ ଆପ୍‌ରୁ ଚାଲିଯିବ ।` : `Remove “${story.title}” from everyone's app?`)) return;
      const stories = S.data[lang].stories.filter((x) => x.id !== story.id);
      await publish(stories, {}, `Remove ${lang} story ${story.id}: ${story.title}`);
    };
  }
}

const toParas = (v) => v.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);

async function save(story) {
  const odia = lang === 'or';
  const title = $('#title').value.trim();
  const paras = toParas($('#text').value);
  const tags = [...document.querySelectorAll('input[name=g]:checked')].map((c) => c.value);
  const errors = [];
  if (!title) errors.push(odia ? 'ଗପର ନାମ ଲେଖନ୍ତୁ ।' : 'Write a title.');
  if (paras.length < 2) errors.push(odia ? 'ଅତି କମରେ ଦୁଇଟି ଅନୁଚ୍ଛେଦ ଲେଖନ୍ତୁ ।' : 'Write at least two paragraphs.');
  if (S.data[lang].stories.some((x) => x.title === title && x.id !== story?.id)) {
    errors.push(odia ? 'ଏହି ନାମରେ ଗପ ଆଗରୁ ଅଛି ।' : 'A story with this title already exists.');
  }
  if (errors.length) return toast(errors.join(' '));
  if (odia && /[A-Za-z]{3,}/.test(title + paras.join(''))
      && !confirm('ଗପରେ ଇଂରାଜୀ ଅକ୍ଷର ଅଛି । ତଥାପି ପ୍ରକାଶ କରିବେ?')) return;

  const stories = [...S.data[lang].stories];
  const id = story ? story.id : Math.max(FIRST_ID - 1, ...stories.map((x) => x.id)) + 1;
  const entry = {
    id,
    title,
    added: story?.added || new Date().toISOString().slice(0, 10),
    tags,
    paras,
  };
  const images = {};
  if (newImage) {
    // A new file name each time, so phones never show an old copy.
    const path = `art/${lang}${id}-${Date.now() % 1000000}.jpg`;
    images[path] = newImage.b64;
    entry.art = path;
  } else if (story?.art && !removeImage) {
    entry.art = story.art;
  }
  const i = stories.findIndex((x) => x.id === id);
  if (i >= 0) stories[i] = entry; else stories.push(entry);
  await publish(stories, images, `${story ? 'Edit' : 'Add'} ${lang} story ${id}: ${title}`);
}

async function publish(stories, images, message) {
  const btn = $('#pub');
  if (btn) { btn.disabled = true; btn.textContent = 'Publishing…'; }
  const body = JSON.stringify({ stories }, null, 1) + '\n';
  try {
    const res = await api('publish', {
      method: 'POST',
      body: { base_sha: S.sha, message, files: { [`stories/${lang}.json`]: body }, images },
    });
    S.sha = res.sha;
    S.data[lang] = { stories };
    dirty = false;
    toast(lang === 'or'
      ? '✓ ପ୍ରକାଶିତ ହେଲା । ୫–୧୦ ମିନିଟରେ ସମସ୍ତଙ୍କ ଆପ୍‌ରେ ଦେଖାଯିବ ।'
      : '✓ Published. It reaches everyone\'s app in 5–10 minutes.', 7000);
    showList();
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Publish ✓'; }
    if (e.code === 'changed_elsewhere') {
      toast('The stories changed in another window. Reloading — please try again.');
      const s = await api('session');
      S.sha = s.sha;
      await loadData();
      showList();
    } else {
      toast(`Could not publish: ${e.code}`);
    }
  }
}

/** Centre-crops a picture to a 640×640 JPEG; returns base64 and a preview URL. */
async function squareJpeg(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 640;
  canvas.getContext('2d').drawImage(
    bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 640, 640,
  );
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { url, b64: url.split(',')[1] };
}

start();
