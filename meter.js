// Rechenlogik: S-Log3, Leuchtdichte, Vorschlag für die Sony a6700.
export const K = 12.5;
export const APERTURES = [1.4,1.6,1.8,2,2.2,2.5,2.8,3.2,3.5,4,4.5,5,5.6,6.3,7.1,8,9,10,11,13,14,16,18,20,22];
export const SHUTTER = {24:50, 25:50, 30:60, 50:100, 60:125, 100:200, 120:250};
export const SUBJECTS = {
  average: {label:'Motiv', stops:0}, grayCard: {label:'Graukarte', stops:0},
  lightSkin: {label:'Haut hell', stops:0.8}, darkSkin: {label:'Haut dunkel', stops:-0.7},
  white: {label:'Weiß', stops:2.3},
};

// Kamera-Profile. isos = Basis-ISO bei Log-Aufnahme (Dual Base ISO: zwei Werte), check = Werte an der Kamera gegenprüfen
export const CAMERAS = {
  a6700:   {label:'Sony α6700',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[800, 2500]},
  a6500:   {label:'Sony α6500',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[800]},
  a6300:   {label:'Sony α6300',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[800]},
  zv1a:    {label:'Sony ZV-1A',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[640], ndSteps:[3], lens:1.8, check:true},
  zve10:   {label:'Sony ZV-E10',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[800], check:true},
  zve10m2: {label:'Sony ZV-E10 II', log:'slog3', gamut:'S-Gamut3.Cine', isos:[800, 2500], check:true},
  a7v:     {label:'Sony α7 V',     log:'slog3', gamut:'S-Gamut3.Cine', isos:[800], check:true},
  a7m4:    {label:'Sony α7 IV',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[640]},
  a7m3:    {label:'Sony α7 III',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[640]},
  a7m2:    {label:'Sony α7 II',    log:'slog2', gamut:'S-Gamut',       isos:[800]},
  a7c:     {label:'Sony α7C',      log:'slog3', gamut:'S-Gamut3.Cine', isos:[640]},
  a7c2:    {label:'Sony α7C II',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[800, 4000]},
  a7cr:    {label:'Sony α7CR',     log:'slog3', gamut:'S-Gamut3.Cine', isos:[800], check:true},
  a7s3:    {label:'Sony α7S III',  log:'slog3', gamut:'S-Gamut3.Cine', isos:[640, 12800]},
  a7s2:    {label:'Sony α7S II',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[1600]},
  a7s:     {label:'Sony α7S',      log:'slog2', gamut:'S-Gamut',       isos:[3200], check:true},
  a7r3:    {label:'Sony α7R III',  log:'slog3', gamut:'S-Gamut3.Cine', isos:[640]},
  a7r4:    {label:'Sony α7R IV',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[640]},
  a7r5:    {label:'Sony α7R V',    log:'slog3', gamut:'S-Gamut3.Cine', isos:[640], check:true},
  a7r6:    {label:'Sony α7R VI',   log:'slog3', gamut:'S-Gamut3.Cine', isos:[800], check:true},
  a7r2:    {label:'Sony α7R II',   log:'slog2', gamut:'S-Gamut',       isos:[800]},
};
export const LOGNAME = {slog3: 'S-Log3', slog2: 'S-Log2'};

// Offizielle Sony-Kurven, Ergebnis in Prozent (IRE-Anzeige)
export function ireFromReflectance(x, log = 'slog3') {
  if (log === 'slog2')
    return Math.min(Math.max((0.432699 * Math.log10(155 * x / 219.9 + 0.037584) + 0.616596 + 0.03) * 100, 0), 100);
  const code = x >= 0.01125
    ? 420 + Math.log10((x + 0.01) / 0.19) * 261.5
    : x * (171.2102946929 - 95) / 0.01125 + 95;
  return Math.min(Math.max(code / 1023 * 100, 0), 100);
}
export const ire = (stops, log = 'slog3') => ireFromReflectance(0.18 * 2 ** stops, log);

export const linear = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

// Leuchtdichte (cd/m²) aus linearem Pixelwert und den Belichtungsdaten des Fotos
export function luminance(lin, exif, calibration = 0) {
  return Math.max(lin, 0.0003) / 0.18 * K * exif.fnumber ** 2 / (exif.time * exif.iso) * 2 ** calibration;
}

export function recommend({subject, highlight, shadow, type, aperture, fps, ndMin, ndMax, over, headroom, isos = [800, 2500], ndSteps = null}) {
  const base = SUBJECTS[type].stops, wanted = base + over;
  const spread = Math.max(Math.log2(highlight / subject), 0);
  let target = wanted, reduced = false;
  if (target + spread > headroom) {
    // Lichter schützen, das Motiv aber nie unter Normalbelichtung drücken
    target = Math.max(headroom - spread, Math.min(base, wanted));
    reduced = target < wanted - 0.1;
  }
  const t = 1 / (SHUTTER[fps] ?? fps * 2);

  // Die Blende ist fest (Regler). ISO und ND werden passend gewählt.
  const solve = (iso, n) => {
    const surplus = Math.log2(subject / 2 ** target * t * iso / K) - 2 * Math.log2(n);
    let nd = 0;
    if (ndSteps) nd = [0, ...ndSteps].reduce((a, b) => Math.abs(surplus - b) < Math.abs(surplus - a) ? b : a);
    else if (ndMax > 0 && surplus > 0.17 && surplus >= ndMin - 0.17)
      nd = Math.round(Math.min(Math.max(surplus, ndMin), ndMax) * 3) / 3;
    return {iso, aperture: n, nd, error: surplus - nd};
  };
  const better = (a, b) => Math.abs(b.error) < Math.abs(a.error) - 0.2 ? b : a;
  const r = isos.map(i => solve(i, aperture)).reduce(better);

  let suggestion = null;
  if (Math.abs(r.error) > 0.34) {
    const best = APERTURES.flatMap(n => isos.map(i => solve(i, n)))
      .sort((a, b) => (Math.round(Math.abs(a.error) * 3) - Math.round(Math.abs(b.error) * 3))
        || (Math.abs(Math.log2(a.aperture / aperture)) - Math.abs(Math.log2(b.aperture / aperture)))
        || (a.iso - b.iso))[0];
    if (Math.abs(best.error) < Math.abs(r.error) - 0.2) suggestion = best;
  }

  const reference = K * r.aperture ** 2 * 2 ** r.nd / (t * r.iso);
  const stops = l => Math.log2(l / reference);
  return {...r, shutter: Math.round(1 / t), suggestion, reduced, reference,
    subjectStops: stops(subject), highlightStops: stops(highlight), shadowStops: stops(shadow),
    clipping: stops(highlight) > headroom + 0.2};
}

// Belichtungsdaten aus JPEG oder HEIC lesen (sucht den Exif/TIFF-Block)
export function readExif(buffer, partial = false) {
  let best = null;
  const b = new Uint8Array(buffer), view = new DataView(buffer);
  for (let i = 0; i + 14 < b.length; i++) {
    if (b[i] !== 0x45 || b[i+1] !== 0x78 || b[i+2] !== 0x69 || b[i+3] !== 0x66 || b[i+4] || b[i+5]) continue;
    const tiff = i + 6, mark = view.getUint16(tiff);
    if (mark !== 0x4949 && mark !== 0x4d4d) continue;
    const le = mark === 0x4949, out = {tags: []};
    const u16 = o => view.getUint16(o, le), u32 = o => view.getUint32(o, le);
    const walk = offset => {
      let p = tiff + offset;
      if (p + 2 > b.length) return;
      for (let n = u16(p), e = p + 2; n > 0 && e + 12 <= b.length; n--, e += 12) {
        const tag = u16(e);
        out.tags.push(tag.toString(16) + ':' + u16(e + 2) + 'x' + u32(e + 4));
        const q = tiff + u32(e + 8);
        const rational = () => q + 8 <= b.length && u32(q + 4) ? u32(q) / u32(q + 4) : undefined;
        const srational = () => q + 8 <= b.length && view.getInt32(q + 4, le) ? view.getInt32(q, le) / view.getInt32(q + 4, le) : undefined;
        const num = () => { const t = u16(e + 2), c = u32(e + 4); return t === 3 ? (c > 2 ? u16(q) : u16(e + 8)) : t === 4 ? (c > 1 ? u32(q) : u32(e + 8)) : undefined; };
        if (tag === 0x8769) walk(u32(e + 8));
        else if (tag === 0x829a) out.time = rational();
        else if (tag === 0x829d) out.fnumber = rational();
        else if (tag === 0x8827) out.iso = num();
        else if (tag === 0x8833 || tag === 0x8832) out.iso2 = out.iso2 || num();
        else if (tag === 0x9201) out.sv = srational();
        else if (tag === 0x9202) out.av = rational();
      }
    };
    walk(u32(tiff + 4));
    out.iso = out.iso || out.iso2;
    out.time = out.time || (out.sv !== undefined ? 2 ** -out.sv : undefined);
    out.fnumber = out.fnumber || (out.av !== undefined ? Math.SQRT2 ** out.av : undefined);
    if (out.time > 0 && out.fnumber > 0 && out.iso > 0) return out;
    if (!best || ['time', 'fnumber', 'iso'].filter(k => out[k] > 0).length > ['time', 'fnumber', 'iso'].filter(k => best[k] > 0).length) best = out;
  }
  return partial ? best : null;
}

// Diagnose: was steckt in der Datei?
export function exifDebug(buffer, file) {
  const b = new Uint8Array(buffer);
  const head = [...b.slice(0, 12)].map(x => x.toString(16).padStart(2, '0')).join('');
  const kind = b[0] === 0xff && b[1] === 0xd8 ? 'JPEG' : (String.fromCharCode(...b.slice(4, 8)) === 'ftyp' ? 'HEIC/' + String.fromCharCode(...b.slice(8, 12)) : head);
  let marker = 0, tiff = 0;
  for (let i = 0; i + 8 < b.length; i++) {
    if (b[i] === 0x45 && b[i+1] === 0x78 && b[i+2] === 0x69 && b[i+3] === 0x66 && !b[i+4] && !b[i+5]) marker++;
    if (b[i] === 0x4d && b[i+1] === 0x4d && b[i+2] === 0 && b[i+3] === 0x2a) tiff++;
    if (b[i] === 0x49 && b[i+1] === 0x49 && b[i+2] === 0x2a && b[i+3] === 0) tiff++;
  }
  const x = readExif(buffer), p = readExif(buffer, true);
  return `${kind}, ${Math.round(b.length / 1024)} KB, Exif-Marker ${marker}, TIFF ${tiff}, ` + (x ? 'Werte gefunden' : 'keine Werte') + (p ? `, ISO ${p.iso}, t ${p.time}, f ${p.fnumber}, Felder ${p.tags.slice(0, 40).join(' ')}` : ', nichts lesbar');
}
