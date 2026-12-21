'use strict';
// Shared TIFF strip/tile decompression
const microTIFF=(()=>{
 function check(ok,why='Incomplete TIFF data.'){if(!ok)throw Error(why)}
  // Each dictionary entry is a contiguous run of already emitted bytes in this strip.
  // Copy forward to support the LZW special case where the last byte overlaps the run.
  function lzw(src, dst, starts, lengths) {
    let ip=0, op=0, bits=0, nb=0, width=9, next=258, prev=-1, prevLen=0;
    while(op < dst.length) {
      while(nb < width) {
        if(ip >= src.length) throw new Error('Truncated LZW data in TIFF.');
        bits = (bits<<8) | src[ip++];
        nb += 8;
      }
      nb -= width;
      const code = (bits>>>nb) & ((1<<width)-1);
      if(code === 256) {width=9; next=258; prev=-1; continue;}
      if(code === 257) break;
      let n=1;
      if(code < 256) dst[op] = code;
      else {
        check(code <= next && prev >= 0);
        const offset = code === next ? prev : starts[code];
        n = code === next ? prevLen+1 : lengths[code];
        check(op+n <= dst.length);
        for(let k=0; k<n; ++k) dst[op+k] = dst[offset+k];
      }
      if(prev >= 0 && next < 4096) {
        starts[next] = prev;
        lengths[next++] = prevLen+1;
        if(width<12 && next === (1<<width)-1) ++width;
      }
      prev = op; prevLen = n; op += n;
    }
    check(op === dst.length);
  }
  function unpack(src, dst) {
    let ip=0, op=0;
    while(ip < src.length && op < dst.length) {
      const b=src[ip++];
      if(b === 128) continue;
      const n = b < 128 ? b+1 : 257-b;
      check(op+n <= dst.length);
      if(b < 128) {
        check(ip+n <= src.length);
        dst.set(src.subarray(ip,ip+n),op); ip+=n;
      } else { check(ip < src.length); dst.fill(src[ip++],op,op+n); }
      op+=n;
    }
    check(op === dst.length);
  }
  async function inflate(src,dst) {
    check(typeof DecompressionStream !== 'undefined','Update Edge or Chrome to read compressed TIFF files.');
    const reader = new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    let offset=0;
    try {
      while(true) {
        const {done,value} = await reader.read();
        if(done) break;
        check(offset+value.length <= dst.length);
        dst.set(value,offset); offset+=value.length;
      }
    } finally { await reader.cancel().catch(()=>{}); }
    check(offset === dst.length);
  }
  return {lzw,unpack,inflate}
})();

// Read original embedded image bytes lazily. XML is used only for layout and labels.
async function readPptx(file) {
  const MiB = 1048576, decoder = new TextDecoder();
  const bad = (message = 'Invalid or unsupported presentation. Save a standard .pptx file and try again.') => { throw new Error(message); };
  if (file.size < 22) bad();
  if (file.size > 2048 * MiB) bad('The PPTX exceeds 2 GB. Split the presentation before import.');
  const view = async (offset, n) => {
    if (offset < 0 || n < 0 || offset + n > file.size) bad();
    return new DataView(await file.slice(offset, offset + n).arrayBuffer());
  };
  const tailSize = Math.min(65557, file.size);
  const tail = await view(file.size - tailSize, tailSize);
  let end = tailSize - 22;
  while (end >= 0 && (tail.getUint32(end, true) !== 0x06054b50 || end + 22 + tail.getUint16(end + 20, true) !== tailSize)) end--;
  if (end < 0 || tail.getUint32(end + 4, true)) bad();
  const count = tail.getUint16(end + 10, true), cdLen = tail.getUint32(end + 12, true), cdOff = tail.getUint32(end + 16, true);
  if (count > 8192 || cdLen > 8 * MiB || cdOff + cdLen > file.size - tailSize + end) bad('PPTX directory too large or split/ZIP64 archive detected. Import smaller presentations.');
  const cd = await view(cdOff, cdLen), entries = new Map();
  let offset = 0, total = 0;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > cdLen || cd.getUint32(offset, true) !== 0x02014b50) bad();
    const u = j => cd.getUint16(offset + j, true), v = j => cd.getUint32(offset + j, true);
    const n = u(28), stride = 46 + n + u(30) + u(32);
    if (offset + stride > cdLen) bad();
    const path = decoder.decode(new Uint8Array(cd.buffer, offset + 46, n));
    if (entries.has(path) || (u(8) & 1)) bad();
    const entry = {method:u(10), crc:v(16), packed:v(20), size:v(24), pos:v(42)};
    total += entry.size;
    if (total > 3072 * MiB || entry.pos + entry.packed + 30 > cdOff) bad('PPTX data is incomplete or too large when unpacked. Import smaller batches.');
    entries.set(path, entry);
    offset += stride;
  }
  const crcTable = Uint32Array.from({length:256}, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });
  // Raw DEFLATE for offline browsers without the native deflate-raw format.
  // All output goes into the checked, fixed-size buffer declared by ZIP.
  function unpackRaw(src, dst) {
    let bit = 0, pos = 0, last = 0;
    const read = n => {
      if (bit + n > src.length * 8) bad();
      const j = bit >>> 3, k = bit & 7;
      bit += n;
      return ((src[j] | src[j+1]<<8 | src[j+2]<<16) >>> k) & ((1<<n) - 1);
    };
    // Canonical Huffman codes are stored in increasing length, then symbol order.
    function makeTree(lengths) {
      const count = new Int32Array(16), first = new Int32Array(16), base = new Int32Array(16);
      const ordered = new Uint16Array(lengths.length);
      for (const n of lengths) if (n) count[n]++;
      for (let n = 1; n <= 15; n++) {
        first[n] = (first[n-1] + count[n-1]) << 1;
        base[n] = base[n-1] + count[n-1];
        if (first[n] + count[n] > (1<<n)) bad();
      }
      const cursor = base.slice();
      for (let i = 0; i < lengths.length; i++) if (lengths[i]) ordered[cursor[lengths[i]]++] = i;
      return () => {
        let code = 0;
        for (let n = 1; n <= 15; n++) {
          if (bit >= src.length * 8) bad();
          code = (code << 1) | ((src[bit >>> 3] >>> (bit & 7)) & 1);
          bit++;
          const offset = code - first[n];
          if (offset >= 0 && offset < count[n]) return ordered[base[n] + offset];
        }
        bad();
      };
    }
    const order = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    const baseLen = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    const baseDist = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    let fixedLiteral, fixedDistance;
    do {
      last = read(1);
      const type = read(2);
      if (type === 3) bad();
      if (!type) {
        bit = Math.ceil(bit/8)*8;
        const length = read(16);
        if ((read(16) ^ length) !== 65535 || bit/8 + length > src.length || pos + length > dst.length) bad();
        dst.set(src.subarray(bit/8,bit/8 + length),pos);
        pos += length;
        bit += length * 8;
        continue;
      }
      let literal, distance;
      if (type === 1) {
        if (!fixedLiteral) {
          fixedLiteral = makeTree(new Uint8Array(288).fill(8).fill(9,144,256).fill(7,256,280));
          fixedDistance = makeTree(new Uint8Array(32).fill(5));
        }
        literal = fixedLiteral;
        distance = fixedDistance;
      } else {
        const literals = read(5) + 257, distances = read(5) + 1, lengths = read(4) + 4;
        if (literals > 286) bad();
        const table = new Uint8Array(19);
        for (let i = 0; i < lengths; i++) table[order[i]] = read(3);
        const next = makeTree(table), codes = new Uint8Array(literals + distances);
        let i = 0;
        while (i < codes.length) {
          const c = next();
          if (c < 16) codes[i++] = c;
          else {
            if (c === 16 && !i) bad();
            const n = c === 16 ? read(2)+3 : c === 17 ? read(3)+3 : read(7)+11;
            if (i + n > codes.length) bad();
            codes.fill(c === 16 ? codes[i-1] : 0,i,i+n);
            i += n;
          }
        }
        if (!codes[256]) bad();
        literal = makeTree(codes.subarray(0,literals));
        distance = makeTree(codes.subarray(literals));
      }
      for (;;) {
        const c = literal();
        if (c === 256) break;
        if (c < 256) {
          if (pos >= dst.length) bad();
          dst[pos++] = c;
        } else {
          const l = c - 257;
          if (l > 28) bad();
          const length = baseLen[l] + read(l < 8 || l === 28 ? 0 : (l>>2)-1);
          const d = distance();
          if (d > 29) bad();
          const back = baseDist[d] + read(d < 4 ? 0 : (d>>1)-1);
          if (back > pos || pos + length > dst.length) bad();
          for (let j = 0; j < length; j++,pos++) dst[pos] = dst[pos-back];
        }
      }
    } while (!last);
    if (pos !== dst.length || Math.ceil(bit/8) !== src.length) bad();
  }
  async function bytes(entry) {
    if (!entry || entry.size > 256 * MiB) bad('Each image in a PPTX must be 256 MB or smaller.');
    if (!entry.start) {
      const h = await view(entry.pos, 30);
      if (h.getUint32(0, true) !== 0x04034b50 || h.getUint16(8, true) !== entry.method) bad();
      entry.start = entry.pos + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      if (entry.start + entry.packed > cdOff) bad();
    }
    const part = file.slice(entry.start, entry.start + entry.packed);
    let data;
    if (entry.method === 0 && entry.packed === entry.size) {
      data = new Uint8Array(await part.arrayBuffer());
    } else if (entry.method === 8) {
      let inflate;
      try { if (part.stream) inflate = new DecompressionStream('deflate-raw'); }
      catch (_) { inflate = null; }
      data = new Uint8Array(entry.size);
      if (!inflate) {
        if (part.size > 260 * MiB) bad();
        unpackRaw(new Uint8Array(await part.arrayBuffer()), data);
      } else {
        const reader = part.stream().pipeThrough(inflate).getReader();
        let pos = 0;
        try {
          while (true) {
            const {value, done} = await reader.read();
            if (done) break;
            if (pos + value.length > data.length) bad();
            data.set(value, pos);
            pos += value.length;
          }
          if (pos !== entry.size) bad();
        } finally { await reader.cancel().catch(() => {}); }
      }
    } else bad('Unsupported PPTX compression. Save a copy with PowerPoint and retry.');
    let crc = -1;
    for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    if ((~crc >>> 0) !== entry.crc) bad('PPTX integrity check failed. Check the original file.');
    return data.buffer;
  }
  let xmlBudget = 64 * MiB;
  async function xml(path) {
    const e = entries.get(path);
    if (!e || e.size > 8 * MiB || (xmlBudget -= e.size) < 0) bad();
    const raw = await bytes(e);
    const text = decoder.decode(raw);
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) bad();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) bad();
    return doc;
  }
  const all = (el, key) => Array.from(el.getElementsByTagNameNS('*', key));
  const child = (el, key) => el && Array.from(el.children).find(e => e.localName === key);
  const rid = (el, key) => el && Array.from(el.attributes).find(a => a.localName === key && a.namespaceURI)?.value;
  async function rels(path, kind) {
    const result = new Map(), dir = path.slice(0, path.lastIndexOf('/') + 1);
    const relPath = dir + '_rels/' + path.slice(dir.length) + '.rels';
    if (!entries.has(relPath)) return result;
    for (const r of all(await xml(relPath), 'Relationship')) {
      if (!(r.getAttribute('Type') || '').endsWith('/' + kind) || r.getAttribute('TargetMode') === 'External') continue;
      const target = r.getAttribute('Target') || '';
      if (/[\\:?#]/.test(target) || target.startsWith('//')) continue;
      const seg = target.startsWith('/') ? [] : dir.split('/').filter(Boolean);
      for (const k of target.split('/')) {
        if (k === '..') seg.pop();
        else if (k && k !== '.') seg.push(k);
      }
      let key = seg.join('/');
      if (!entries.has(key)) { try { key = decodeURIComponent(key); } catch (_) { continue; } }
      if (entries.has(key) && key.startsWith(kind === 'slide' ? 'ppt/slides/' : 'ppt/media/')) result.set(r.getAttribute('Id'), key);
    }
    return result;
  }
  const mainPath = 'ppt/presentation.xml', slides = await rels(mainPath, 'slide');
  const agenda = all(await xml(mainPath), 'sldId').map(e => slides.get(rid(e, 'id'))).filter(Boolean);
  if (agenda.length > 256) bad('More than 256 slides. Split the presentation before import.');
  const clean = text => text.replace(/[\x00-\x1f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);
  const isTime = s => /^(?:(?:day|d|h|t)\s*[-_]?\s*\d+(?:\.\d+)?|\u7b2c?\s*\d+(?:\.\d+)?\s*(?:\u5929|\u65e5|\u5c0f\u65f6|h|d|hr|hrs|min|days?)|\d{4}[-.]\d{1,2}[-.]\d{1,2})$/i.test(s);
  const groups = [];
  let mediaBudget = 3072 * MiB, shapes = 0;
  for (let page = 0; page < agenda.length; page++) {
    const path = agenda[page], images = await rels(path, 'image');
    if (!images.size) continue;
    const root = all(await xml(path), 'spTree')[0];
    if (!root) continue;
    const pics = [], texts = [];
    function scan(el, tx=0, ty=0, sx=1, sy=1, depth=0) {
      if (depth > 24) bad();
      for (const item of el.children) {
        const tag = item.localName;
        if (!['pic','sp','grpSp'].includes(tag)) continue;
        if (++shapes > 6000) bad('Too many PPTX objects. Import fewer slides at a time.');
        const xf = child(child(item, tag === 'grpSp' ? 'grpSpPr' : 'spPr'), 'xfrm');
        const off = child(xf, 'off'), ext = child(xf, 'ext');
        if (!off || !ext) {
          if (tag === 'grpSp') scan(item, tx, ty, sx, sy, depth+1);
          continue;
        }
        const left = tx + sx * Number(off.getAttribute('x')), top = ty + sy * Number(off.getAttribute('y'));
        const w = sx * Number(ext.getAttribute('cx')), h = sy * Number(ext.getAttribute('cy'));
        if (![left,top,w,h].every(Number.isFinite)) continue;
        if (tag === 'grpSp') {
          const co = child(xf, 'chOff'), ce = child(xf, 'chExt');
          const u = (w / (+ce?.getAttribute('cx') || w || 1)) || sx, v = (h / (+ce?.getAttribute('cy') || h || 1)) || sy;
          scan(item, left - u * (+co?.getAttribute('x') || 0), top - v * (+co?.getAttribute('y') || 0), u, v, depth+1);
          continue;
        }
        const box = {x:left + w/2, y:top + h/2, w, h};
        if (tag === 'sp') {
          const text = clean(all(item, 't').map(e => e.textContent).join(''));
          if (text) texts.push({...box, text, time:isTime(text)});
        } else if (w > 0 && h > 0) {
          const media = images.get(rid(all(item, 'blip')[0], 'embed'));
          if (!media || !/\.(?:tiff?|btf|tf8|bigtiff|png|jpe?g|bmp|webp)$/i.test(media)) continue;
          const e = entries.get(media);
          if (e.size > 256 * MiB || (mediaBudget -= e.size) < 0) bad('PPTX images exceed the processing limit. Import smaller batches.');
          const name = clean(media.split('/').pop());
          pics.push({...box, file:{name, inPptx:true, size:e.size, arrayBuffer:() => bytes(e)}});
        }
      }
    }
    scan(root);
    if (!pics.length) continue;
    const median = key => pics.map(p => p[key]).sort((a,b) => a-b)[Math.floor(pics.length/2)];
    const W = median('w'), H = median('h');
    const times = texts.filter(t => t.time);
    const span = k => Math.max(...times.map(t => t[k])) - Math.min(...times.map(t => t[k]));
    // Default is left-to-right. Explicit time labels down the side reverse the axes.
    const vertical = times.length > 1 && span('y') / H > Math.max(0.45, span('x') / W);
    const across = vertical ? 'x' : 'y', along = vertical ? 'y' : 'x';
    const width = vertical ? W : H, step = vertical ? H : W;
    const start = Math.min(...pics.map(p => p[along]));
    const heads = texts.filter(t => !t.time && t[along] < start - 0.35 * step && t[along] > start - 3 * step);
    const rows = [];
    for (const p of pics.sort((a,b) => a[across] - b[across])) {
      let row = rows[rows.length-1];
      if (!row || p[across] - row.pos > width * 0.4) {
        row = {pos:p[across], members:[]};
        rows.push(row);
      }
      row.members.push(p);
      row.pos += (p[across] - row.pos) / row.members.length;
    }
    const nearest = (list, axis, pos) => list.reduce((best,t) => !best || Math.abs(t[axis]-pos) < Math.abs(best[axis]-pos) ? t : best, null);
    const occurrences = new Map();
    for (const row of rows) {
      row.members.sort((a,b) => a[along] - b[along]);
      const labels = row.members.map(p => {
        const candidate = nearest(times, along, p[along]);
        return candidate && Math.abs(candidate[along] - p[along]) < step * 0.5 ? candidate.text : '';
      });
      const title = nearest(heads, across, row.pos)?.text || 'Field';
      const number = (occurrences.get(title) || 0) + 1;
      occurrences.set(title, number);
      const name = (agenda.length > 1 ? 'P' + (page+1) + ' · ' : '') + title + ' ' + String(number).padStart(2, '0');
      row.members.forEach((p,i)=>{p.file.pptName=file.name;p.file.pptHeading=labels[i]||''});
      groups.push({name, files:row.members.map(p => p.file), labels:labels.every(Boolean) && new Set(labels).size === labels.length ? labels : []});
    }
  }
  if (!groups.length) bad('No readable embedded images. Select the original TIFF, PNG or JPEG files.');
  return groups;
}

// ZIP32 STORE + UTF-8. Keep original Blob bodies, read them in chunks only for CRC.
class LocalZip {
  static crcTable = Uint32Array.from({length: 256}, (_, i) => {
    let n = i;
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n >>> 0;
  });
  constructor() {
    this.bodies = [];
    this.directory = [];
    this.names = new Set();
    this.size = this.dirSize = this.pending = 0;
  }
  async add(path, data) {
    if (this.archive || this.failed) throw new Error('Create a new archive.');
    path = String(path).replace(/\\/g, '/');
    if (/[\x00-\x1F]/.test(path) || path.split('/').some(p => !p || p === '.' || p === '..') || /^[a-z]:/i.test(path))
      throw new Error('Invalid ZIP filename: ' + path);
    if (this.names.has(path)) throw new Error('Duplicate filename in archive: ' + path);
    const name = new TextEncoder().encode(path);
    if (name.length > 65535) throw new Error('ZIP filename too long. Shorten the field name.');
    if (!(data instanceof Blob || data instanceof Uint8Array || typeof data === 'string'))
      throw new TypeError('ZIP data must be a Blob, Uint8Array or string.');
    const body = data instanceof Blob ? data : new Blob([data]);
    const index = this.directory.length, offset = this.size;
    const next = offset + 30 + name.length + body.size;
    const dirSize = this.dirSize + 46 + name.length;
    if (index >= 65534 || next + dirSize + 22 >= 0xffffffff)
      throw new Error('ZIP32 limit reached (about 4 GB or 65,534 files). Export smaller batches.');
    this.names.add(path);
    this.size = next;
    this.dirSize = dirSize;
    this.directory.push(null);
    this.bodies.push(null, body);
    this.pending++;
    try {
      let crc = 0xffffffff;
      const table = LocalZip.crcTable, reader = body.stream().getReader();
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          for (let j = 0; j < value.length; j++) crc = (crc >>> 8) ^ table[(crc ^ value[j]) & 255];
        }
      } finally { reader.releaseLock(); }
      const d = new Date(), year = Math.min(2107, Math.max(1980, d.getFullYear()));
      const local = new Uint8Array(30 + name.length), h = new DataView(local.buffer);
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, 0x0800, true);
      h.setUint16(10, d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, true);
      h.setUint16(12, (year - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), true);
      h.setUint32(14, ~crc, true);
      h.setUint32(18, body.size, true);
      h.setUint32(22, body.size, true);
      h.setUint16(26, name.length, true);
      local.set(name, 30);
      const central = new Uint8Array(46 + name.length), c = new DataView(central.buffer);
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      central.set(local.subarray(4, 30), 6);
      c.setUint32(42, offset, true);
      central.set(name, 46);
      this.bodies[2 * index] = local;
      this.directory[index] = central;
    } catch (e) { this.failed = true; throw e; }
    finally { this.pending--; }
  }
  finish() {
    if (this.archive) return this.archive;
    if (this.failed || this.pending) throw new Error('Cannot finalize the archive while files are pending.');
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, this.directory.length, true);
    end.setUint16(10, this.directory.length, true);
    end.setUint32(12, this.dirSize, true);
    end.setUint32(16, this.size, true);
    this.archive = new Blob([...this.bodies, ...this.directory, end], {type: 'application/zip'});
    this.bodies = this.directory = this.names = null;
    return this.archive;
  }
}
