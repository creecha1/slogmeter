import {APERTURES, SUBJECTS, CAMERAS, LOGNAME, linear, luminance, recommend, readExif, exifDebug, ire} from './meter.js?v=22';
window.__slog = true;

const $ = id => document.getElementById(id);
// Werte aus der Adresse, z. B. ?iso=400&t=120&f=1.78 (t = Nenner der Verschlusszeit, oder Sekunden als Dezimalzahl)
const qs = new URLSearchParams(location.search);
const urlExif = (() => {
  const iso = parseFloat(qs.get('iso')), t = parseFloat(qs.get('t')), f = parseFloat(qs.get('f'));
  return iso > 0 && t > 0 && f > 0 ? {iso, time: t >= 1 ? 1 / t : t, fnumber: f} : null;
})();
let shot = null;            // {exif, lum: Float32Array, w, h}
let tap = {x: 0.5, y: 0.5};
let type = 'average';
let falseColor = false;

// Einstellungen merken
const FIELDS = ['fps','ndMin','ndMax','lens','over','headroom','cal'];
let saved = {};
try { saved = JSON.parse(localStorage.getItem('lm') || '{}'); } catch {}
// nur Werte übernehmen, die es im Menü gibt
for (const f of FIELDS) if ([...$(f).options].some(o => Number(o.value) === saved[f])) $(f).value = String(saved[f]);
if (SUBJECTS[saved.type]) type = saved.type;
let aperture = saved.aperture || 4;
const camSel = $('cam');
for (const [k, c] of Object.entries(CAMERAS)) camSel.append(new Option(c.label + (c.check ? ' *' : ''), k));
camSel.value = CAMERAS[saved.cam] ? saved.cam : 'a6700';
let cam = CAMERAS[camSel.value];
const irc = s => ire(s, cam.log);
function camInfo() {
  const L = LOGNAME[cam.log];
  $('hdrCam').textContent = cam.label.toUpperCase();
  $('hdrLog').textContent = (L + ' · ' + cam.gamut).toUpperCase();
  $('levelTitle').textContent = L + ' Pegel';
  $('iGamut').textContent = cam.gamut + ' / ' + L;
  $('iIso').textContent = cam.isos.join(' und ');
  $('iGrey').textContent = Math.round(irc(0)) + ' %';
  $('iGrey2').textContent = 'ca. ' + Math.round(irc(1.7)) + ' %';
  $('camNote').hidden = !cam.check;
  $('ndFixed').hidden = !cam.ndSteps;
  if (cam.ndSteps) $('ndFixed').textContent = 'Fester ND der Kamera: ' + cam.ndSteps.join(' / ') + ' Blenden, nur ein oder aus. Minimum und Maximum gelten hier nicht.';
  $('ndMin').disabled = $('ndMax').disabled = !!cam.ndSteps;
  $('iName').textContent = cam.label;
  $('iLog').textContent = L;
  const g = `linear-gradient(90deg,#000 ${irc(-30)}%,#555 ${irc(0)}%,#aaa ${irc(2.3)}%,#fff ${irc(+$('headroom').value)}%,#ff3b30 ${irc(+$('headroom').value)}%)`;
  document.querySelector('.scale').style.background = g;
}
camSel.onchange = () => {
  cam = CAMERAS[camSel.value];
  if (cam.lens && [...$('lens').options].some(o => Number(o.value) === cam.lens)) $('lens').value = String(cam.lens);
  if (cam.log === 'slog2') $('headroom').value = '5.7'; else if ($('headroom').value === '5.7') $('headroom').value = '6';
  update();
};

function choices() {
  const max = Number($('lens').value) || 2.8;
  return [...new Set([max, ...APERTURES.filter(a => a > max)])];
}
function syncSlider() {
  const list = choices(), s = $('aperture');
  s.min = 0; s.max = list.length - 1;
  let i = 0;
  list.forEach((a, j) => { if (Math.abs(Math.log2(a / aperture)) < Math.abs(Math.log2(list[i] / aperture))) i = j; });
  s.value = i; aperture = list[i];
  $('apLabel').textContent = 'f/' + aperture;
}

for (const [key, s] of Object.entries(SUBJECTS)) {
  const b = document.createElement('button');
  b.textContent = s.label; b.dataset.key = key;
  b.onclick = () => { type = key; update(); };
  $('types').append(b);
}

$('aperture').oninput = e => { aperture = choices()[e.target.value]; update(); };
for (const f of FIELDS) $(f).onchange = update;
$('fcBtn').onclick = () => { falseColor = !falseColor; update(); };

$('photo').onclick = e => {
  const r = e.target.getBoundingClientRect();
  tap = {x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height};
  update();
};

async function handleFile(file, input) {
  if (!file) return;
  let url;
  try {
    $('msg').textContent = 'Foto wird geladen …';
    const buf = await file.arrayBuffer();   // erst komplett lesen, dann Auswahl zurücksetzen (iOS)
    if (input) input.value = '';
    url = URL.createObjectURL(new Blob([buf], {type: file.type || 'image/jpeg'}));
    const img = new Image();
    img.src = url;
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('Bild nicht lesbar (' + (file.type || 'unbekanntes Format') + ').')); });
    const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = $('photo');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    $('stage').hidden = false;
    layoutPhoto();
    shot = null;
    const exif = readExif(buf);
    const part = exif ? null : readExif(buf, true);
    // verkleinertes Messraster
    const w = Math.max(1, Math.round(canvas.width / 5)), h = Math.max(1, Math.round(canvas.height / 5));
    const small = Object.assign(document.createElement('canvas'), {width: w, height: h});
    const ctx = small.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(canvas, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const lin = new Float32Array(w * h), peak = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = [px[4*i], px[4*i+1], px[4*i+2]];
      lin[i] = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      peak[i] = Math.max(r, g, b);
    }
    const blown = peak.filter(v => v >= 253).length / peak.length;
    shot = {exif, lin, w, h, blown};
    tap = {x: 0.5, y: 0.5};
    $('manual').hidden = false;
    let last = {};
    try { last = JSON.parse(localStorage.getItem('lmx') || '{}'); } catch {}
    const start = exif || urlExif || {iso: part?.iso || last.iso || 100, time: part?.time || 1 / (last.den || 120), fnumber: part?.fnumber || last.f || 1.78};
    shot.exif = start;
    setManual(start);
    $('msg').textContent = !exif && urlExif
      ? `Werte aus dem Kurzbefehl: ISO ${urlExif.iso}, ${urlExif.time < 1 ? '1/' + Math.round(1 / urlExif.time) : urlExif.time} s, f/${urlExif.fnumber}. Zum Messen auf das Motiv tippen.`
      : exif
      ? `Belichtungsdaten aus dem Foto übernommen. Zum Messen auf das Motiv tippen. Bei Bedarf unten ändern.`
      : (window.__captureVia ? 'Quelle: ' + window.__captureVia + '. ' : '') + 'Diese Datei hat keine Belichtungsdaten. Werte unten von Hand wählen. [' + exifDebug(buf) + ']';
    update();
  } catch (err) {
    shot = null;
    for (const id of ['iso','nd','shutter','subj','high','shade']) $(id).textContent = '––';
    $('warn').replaceChildren();
    for (const m of document.querySelectorAll('.mark')) m.style.display = 'none';
    $('msg').textContent = 'Fehler: ' + (err && (err.message || err.name) || 'Foto nicht lesbar');
  } finally {
    if (input) input.value = '';
    if (url) URL.revokeObjectURL(url);
  }
}

// Manuelle Wahl der Foto-Belichtung (Dropdowns, wirkt sofort)
const M_ISO = [25,32,40,50,64,80,100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000,2500,3200,4000,5000,6400];
const M_DEN = [2,4,8,10,15,20,25,30,40,50,60,80,100,120,160,200,250,320,400,500,640,800,1000,1250,1600,2000,3000,4000,8000];
const M_F = [1.4,1.6,1.78,1.8,2,2.2,2.4,2.8,3.5,4,4.5,5.6,8];
const nearest = (list, v, ratio) => list.reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a);
function fillSel(id, list, label) { for (const v of list) $(id).append(new Option(label(v), v)); }
fillSel('mIso', M_ISO, v => 'ISO ' + v);
fillSel('mTime', M_DEN, v => '1/' + v + ' s');
fillSel('mF', M_F, v => 'f/' + v);
function setManual(ex) {
  $('mIso').value = nearest(M_ISO, ex.iso);
  $('mTime').value = nearest(M_DEN, 1 / ex.time);
  $('mF').value = nearest(M_F, ex.fnumber);
}
function manualChanged() {
  if (!shot) return;
  const iso = Number($('mIso').value), den = Number($('mTime').value), f = Number($('mF').value);
  shot.exif = {iso, time: 1 / den, fnumber: f};
  try { localStorage.setItem('lmx', JSON.stringify({iso, den, f})); } catch {}
  $('msg').textContent = `Foto-Belichtung: ISO ${iso}, 1/${den} s, f/${f}. Zum Messen auf das Motiv tippen.`;
  update();
}
for (const id of ['mIso', 'mTime', 'mF']) $(id).onchange = manualChanged;

// Foto genau so groß anzeigen, dass Rahmen, Messpunkt und Antippen übereinstimmen
function layoutPhoto() {
  const c = $('photo');
  if (!c.width) return;
  const maxW = $('stage').parentElement.clientWidth - 12, maxH = window.innerHeight * 0.55;
  const s = Math.min(maxW / c.width, maxH / c.height);
  c.style.width = Math.round(c.width * s) + 'px';
  c.style.height = Math.round(c.height * s) + 'px';
}
window.addEventListener('resize', layoutPhoto);

const onFile = e => handleFile(e.target.files[0], e.target);

// Kamera direkt in der App: ImageCapture.takePhoto() liefert die Originaldatei der Kamera mit Belichtungsdaten
let stream = null;
function closeCam() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; $('vid').srcObject = null; $('camView').hidden = true;
}
$('auto').onclick = async () => {
  if (!navigator.mediaDevices?.getUserMedia) { $('msg').textContent = 'Dieser Browser erlaubt keinen Kamerazugriff. „FOTO WÄHLEN" nutzen.'; return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio: false,
      video: {facingMode: {ideal: 'environment'}, width: {ideal: 4032}, height: {ideal: 3024}}});
    $('vid').srcObject = stream;
    $('camView').hidden = false;
    await $('vid').play().catch(() => {});
  } catch (err) {
    closeCam();
    $('msg').textContent = 'Kamera nicht verfügbar: ' + (err.message || err.name) + '. In Safari unter „aA" → Website-Einstellungen → Kamera „Erlauben" wählen.';
  }
};
$('camClose').onclick = closeCam;
$('snap').onclick = async () => {
  const track = stream?.getVideoTracks()[0];
  if (!track) return;
  $('snap').disabled = true;
  try {
    let blob, via;
    if (window.ImageCapture) {
      blob = await new ImageCapture(track).takePhoto();
      via = 'Kamera-Foto';
    } else {
      const v = $('vid'), c = Object.assign(document.createElement('canvas'), {width: v.videoWidth, height: v.videoHeight});
      c.getContext('2d').drawImage(v, 0, 0);
      blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      via = 'Videobild (ohne Belichtungsdaten)';
    }
    closeCam();
    window.__captureVia = via;
    await handleFile(new File([blob], 'kamera.jpg', {type: blob.type || 'image/jpeg'}), null);
  } catch (err) {
    closeCam();
    $('msg').textContent = 'Aufnahme fehlgeschlagen: ' + (err.message || err.name);
  } finally { $('snap').disabled = false; }
};
$('file').onchange = onFile;

// Kurzbefehl: Foto als Base64 im Adress-Anker (#img=...), Werte in der Adresse (?iso=&t=&f=)
if (location.hash.startsWith('#img=')) {
  try {
    const raw = decodeURIComponent(location.hash.slice(5)).replace(/\s/g, '+').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(raw), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    history.replaceState(null, '', location.pathname + location.search);
    handleFile(new File([bytes], 'kurzbefehl.jpg', {type: 'image/jpeg'}), null);
  } catch (err) { $('msg').textContent = 'Foto aus dem Kurzbefehl nicht lesbar: ' + err.message; }
}

const fmt = s => (s >= 0 ? '+' : '−') + Math.abs(s).toFixed(1);

function update() {
  syncSlider();
  camInfo();
  for (const b of $('types').children) b.setAttribute('aria-pressed', b.dataset.key === type);
  const settings = {aperture, type, cam: camSel.value};
  for (const f of FIELDS) settings[f] = Number($(f).value);
  try { localStorage.setItem('lm', JSON.stringify(settings)); } catch {}
  if (!shot) return;

  const {lin, w, h, exif} = shot;
  const lum = v => luminance(v, exif, settings.cal);
  const sorted = Float32Array.from(lin).sort();
  const at = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const cx = Math.floor(tap.x * w), cy = Math.floor(tap.y * h), rad = Math.max(2, Math.round(w / 30));
  let sum = 0, n = 0;
  for (let y = Math.max(0, cy - rad); y <= Math.min(h - 1, cy + rad); y++)
    for (let x = Math.max(0, cx - rad); x <= Math.min(w - 1, cx + rad); x++) { sum += lin[y*w+x]; n++; }

  const r = recommend({subject: lum(sum / n), highlight: lum(at(0.995)), shadow: lum(at(0.05)), type,
    aperture, fps: settings.fps, ndMin: settings.ndMin, ndMax: settings.ndMax, over: settings.over, headroom: settings.headroom, isos: cam.isos, ndSteps: cam.ndSteps || null});

  $('spot').style.left = tap.x * 100 + '%';
  $('spot').style.top = tap.y * 100 + '%';
  $('iso').textContent = r.iso;
  $('nd').textContent = r.nd ? r.nd.toFixed(1) : 'ohne';
  $('shutter').textContent = '1/' + r.shutter;
  $('subj').textContent = Math.round(irc(r.subjectStops)) + ' %';
  $('high').textContent = `${Math.round(irc(r.highlightStops))} % (${fmt(r.highlightStops)} Bl.)`;
  $('shade').textContent = `${Math.round(irc(r.shadowStops))} % (${fmt(r.shadowStops)} Bl.)`;

  for (const [id, stops] of [['mLow', r.shadowStops], ['mSub', r.subjectStops], ['mHigh', r.highlightStops]]) {
    $(id).style.left = irc(stops) + '%';
    $(id).style.display = 'block';
  }

  const warnings = [];
  if (Math.abs(r.error) > 0.34) {
    let text = `Mit f/${aperture} wird es ${Math.abs(r.error).toFixed(1)} Blenden zu ${r.error > 0 ? 'hell' : 'dunkel'}.`;
    const s = r.suggestion;
    if (s) text += ` Besser: f/${s.aperture}, ISO ${s.iso}, ${s.nd ? 'ND ' + s.nd.toFixed(1) : 'ohne ND'}.`;
    else text += r.error > 0 ? ' Stärkeren ND verwenden.' : ' Mehr Licht oder lichtstärkeres Objektiv nötig.';
    warnings.push(text);
  }
  if (r.reduced) warnings.push('Weniger überbelichtet als eingestellt, um die Lichter zu schützen.');
  if (r.clipping) warnings.push('Kontrast zu hoch: die hellsten Stellen clippen.');
  if (shot.blown > 0.01) warnings.push('Das iPhone-Foto ist an hellen Stellen ausgefressen. Lichter können höher liegen: dunkler neu aufnehmen (Belichtungsregler der Kamera-App nach unten).');
  $('warn').replaceChildren(...warnings.map(t => Object.assign(document.createElement('div'), {textContent: t})));

  const fc = $('false');
  fc.hidden = !falseColor; $('legend').hidden = !falseColor;
  $('fcBtn').setAttribute('aria-pressed', falseColor);
  if (falseColor) {
    fc.width = w; fc.height = h;
    const ctx = fc.getContext('2d'), out = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const stops = Math.log2(lum(lin[i]) / r.reference);
      const grey = Math.min(255, Math.max(0, irc(stops) * 2.55));
      const c = stops > settings.headroom ? [224,32,32] : stops > settings.headroom - 1 ? [245,208,0]
        : Math.abs(stops - settings.over - 0.8) < 0.3 ? [255,127,176]
        : Math.abs(stops - settings.over) < 0.3 ? [47,191,79]
        : stops < -4 ? [32,96,224] : [grey, grey, grey];
      out.data.set([...c, 255], 4 * i);
    }
    ctx.putImageData(out, 0, 0);
  }
}
update();
