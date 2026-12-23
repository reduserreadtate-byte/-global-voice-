/**
 * Minimal MP4/MOV video-track reader for WebCodecs. Returns null for anything it
 * does not fully understand, so the caller can use the slower playback path.
 */
export interface Mp4VideoSample {
  offset: number;
  size: number;
  timestampUs: number;
  durationUs: number;
  isKey: boolean;
}

export interface Mp4VideoTrack {
  config: VideoDecoderConfig;
  samples: Mp4VideoSample[];
  rotation: 0 | 90 | 180 | 270;
  durationSec: number;
}

interface Box {
  type: string;
  start: number; // payload start
  end: number;
}

function boxes(view: DataView, start: number, end: number): Box[] {
  const list: Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos);
    const type = fourcc(view, pos + 4);
    let header = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < header || pos + size > end) break;
    list.push({ type, start: pos + header, end: pos + size });
    pos += size;
  }
  return list;
}

function fourcc(view: DataView, pos: number): string {
  return String.fromCharCode(
    view.getUint8(pos),
    view.getUint8(pos + 1),
    view.getUint8(pos + 2),
    view.getUint8(pos + 3)
  );
}

const hex = (n: number) => n.toString(16).padStart(2, "0");
const two = (n: number) => String(n).padStart(2, "0");

function codecString(type: string, c: Uint8Array): string | null {
  if (type === "avc1" || type === "avc3") {
    return `${type}.${hex(c[1])}${hex(c[2])}${hex(c[3])}`;
  }
  if (type === "hvc1" || type === "hev1") {
    const space = ["", "A", "B", "C"][c[1] >> 6];
    const tier = (c[1] >> 5) & 1 ? "H" : "L";
    const compat = ((c[2] << 24) | (c[3] << 16) | (c[4] << 8) | c[5]) >>> 0;
    let reversed = 0;
    for (let i = 0; i < 32; i++) reversed = ((reversed << 1) | ((compat >>> i) & 1)) >>> 0;
    const constraints = Array.from(c.slice(6, 12));
    while (constraints.length && constraints[constraints.length - 1] === 0) constraints.pop();
    const tail = constraints.map((b) => `.${b.toString(16).toUpperCase()}`).join("");
    return `${type}.${space}${c[1] & 31}.${reversed.toString(16).toUpperCase()}.${tier}${c[12]}${tail}`;
  }
  if (type === "vp09") {
    // vpcC payload starts with version and flags (4 bytes)
    return `vp09.${two(c[4])}.${two(c[5])}.${two(c[6] >> 4)}`;
  }
  if (type === "av01") {
    const depth = c[2] & 0x40 ? (c[2] & 0x20 ? 12 : 10) : 8;
    return `av01.${c[1] >> 5}.${two(c[1] & 31)}${c[2] & 0x80 ? "H" : "M"}.${two(depth)}`;
  }
  return null;
}

async function readMoov(blob: Blob): Promise<DataView | null> {
  let pos = 0;
  while (pos + 8 <= blob.size) {
    const head = new DataView(await blob.slice(pos, pos + 16).arrayBuffer());
    let size = head.getUint32(0);
    const type = fourcc(head, 4);
    let header = 8;
    if (size === 1 && head.byteLength >= 16) {
      size = Number(head.getBigUint64(8));
      header = 16;
    } else if (size === 0) {
      size = blob.size - pos;
    }
    if (size < header) return null;
    if (type === "moov") {
      if (size > 64 * 1024 * 1024) return null;
      return new DataView(await blob.slice(pos + header, pos + size).arrayBuffer());
    }
    pos += size;
  }
  return null;
}

export async function demuxMp4Video(blob: Blob): Promise<Mp4VideoTrack | null> {
  try {
    const view = await readMoov(blob);
    if (!view) return null;
    const moov = boxes(view, 0, view.byteLength);
    if (moov.some((b) => b.type === "mvex")) return null; // fragmented MP4

    const child = (parent: Box, type: string) =>
      boxes(view, parent.start, parent.end).find((b) => b.type === type);
    const movieHeader = moov.find((b) => b.type === "mvhd");
    if (!movieHeader) return null;
    const movieScale = view.getUint32(
      movieHeader.start + (view.getUint8(movieHeader.start) === 1 ? 20 : 12)
    );

    for (const trak of moov.filter((b) => b.type === "trak")) {
      const mdia = child(trak, "mdia");
      const hdlr = mdia && child(mdia, "hdlr");
      if (!mdia || !hdlr || fourcc(view, hdlr.start + 8) !== "vide") continue;

      const tkhd = child(trak, "tkhd");
      const mdhd = child(mdia, "mdhd");
      const minf = child(mdia, "minf");
      const stbl = minf && child(minf, "stbl");
      if (!tkhd || !mdhd || !stbl) return null;
      const table = (type: string) => child(stbl, type);
      const stsd = table("stsd");
      const stts = table("stts");
      const stsz = table("stsz");
      const stsc = table("stsc");
      const stco = table("stco");
      const co64 = table("co64");
      const ctts = table("ctts");
      const stss = table("stss");
      if (!stsd || !stts || !stsz || !stsc || !(stco || co64)) return null;

      const timescale = view.getUint32(
        mdhd.start + (view.getUint8(mdhd.start) === 1 ? 20 : 12)
      );

      // Sample description -> decoder configuration
      const entry = boxes(view, stsd.start + 8, stsd.end)[0];
      if (!entry) return null;
      const configType =
        entry.type === "avc1" || entry.type === "avc3"
          ? "avcC"
          : entry.type === "hvc1" || entry.type === "hev1"
          ? "hvcC"
          : entry.type === "vp09"
          ? "vpcC"
          : entry.type === "av01"
          ? "av1C"
          : "";
      const configBox = boxes(view, entry.start + 78, entry.end).find(
        (b) => b.type === configType
      );
      if (!configBox) return null;
      const configBytes = new Uint8Array(
        view.buffer.slice(configBox.start, configBox.end)
      );
      const codec = codecString(entry.type, configBytes);
      if (!codec) return null;
      const config: VideoDecoderConfig = {
        codec,
        codedWidth: view.getUint16(entry.start + 24),
        codedHeight: view.getUint16(entry.start + 26),
        ...(configType === "avcC" || configType === "hvcC" || configType === "av1C"
          ? { description: configBytes }
          : {}),
      };

      // Rotation from the track matrix (phone videos)
      const matrix = tkhd.start + (view.getUint8(tkhd.start) === 1 ? 52 : 40);
      const a = view.getInt32(matrix) / 65536;
      const b = view.getInt32(matrix + 4) / 65536;
      const angle = (Math.round((Math.atan2(b, a) * 180) / Math.PI / 90) * 90 + 360) % 360;

      // Edit list: media start offset and optional initial delay
      let mediaStart = 0;
      let delayUs = 0;
      const edts = child(trak, "edts");
      const elst = edts && child(edts, "elst");
      if (elst) {
        const v1 = view.getUint8(elst.start) === 1;
        const count = view.getUint32(elst.start + 4);
        let pos = elst.start + 8;
        let edits = 0;
        for (let i = 0; i < count; i++, pos += v1 ? 20 : 12) {
          const duration = v1 ? Number(view.getBigUint64(pos)) : view.getUint32(pos);
          const time = v1 ? Number(view.getBigInt64(pos + 8)) : view.getInt32(pos + 4);
          if (time < 0) delayUs += (duration / movieScale) * 1e6;
          else {
            mediaStart = time;
            edits += 1;
          }
        }
        if (edits > 1) return null; // cut/spliced timeline
      }

      const sampleSize = view.getUint32(stsz.start + 4);
      const count = view.getUint32(stsz.start + 8);
      if (!count) return null;

      const chunkBase = (stco || co64)!;
      const chunkCount = view.getUint32(chunkBase.start + 4);
      const chunkOffset = (i: number) =>
        stco
          ? view.getUint32(chunkBase.start + 8 + i * 4)
          : Number(view.getBigUint64(chunkBase.start + 8 + i * 8));

      const offsets: number[] = [];
      const sizes: number[] = [];
      const runs = view.getUint32(stsc.start + 4);
      for (let r = 0; r < runs; r++) {
        const base = stsc.start + 8 + r * 12;
        const first = view.getUint32(base) - 1;
        const perChunk = view.getUint32(base + 4);
        const last = r + 1 < runs ? view.getUint32(base + 12) - 1 : chunkCount;
        for (let c = first; c < last && offsets.length < count; c++) {
          let at = chunkOffset(c);
          for (let s = 0; s < perChunk && offsets.length < count; s++) {
            const size = sampleSize || view.getUint32(stsz.start + 12 + offsets.length * 4);
            offsets.push(at);
            sizes.push(size);
            at += size;
          }
        }
      }
      if (offsets.length !== count) return null;

      const expand = (box: Box, signed: boolean) => {
        const out: number[] = [];
        const entries = view.getUint32(box.start + 4);
        for (let i = 0; i < entries && out.length < count; i++) {
          const n = view.getUint32(box.start + 8 + i * 8);
          const value = signed
            ? view.getInt32(box.start + 12 + i * 8)
            : view.getUint32(box.start + 12 + i * 8);
          for (let k = 0; k < n && out.length < count; k++) out.push(value);
        }
        return out;
      };
      const durations = expand(stts, false);
      const shifts = ctts ? expand(ctts, true) : [];
      const keys = new Set<number>();
      if (stss) {
        const n = view.getUint32(stss.start + 4);
        for (let i = 0; i < n; i++) keys.add(view.getUint32(stss.start + 8 + i * 4) - 1);
      }

      let dts = 0;
      const samples: Mp4VideoSample[] = offsets.map((offset, i) => {
        const pts = dts + (shifts[i] || 0) - mediaStart;
        const duration = durations[i] ?? durations[durations.length - 1];
        dts += duration;
        return {
          offset,
          size: sizes[i],
          timestampUs: Math.round((pts / timescale) * 1e6 + delayUs),
          durationUs: Math.round((duration / timescale) * 1e6),
          isKey: !stss || keys.has(i),
        };
      });

      return {
        config,
        samples,
        rotation: angle as 0 | 90 | 180 | 270,
        durationSec: dts / timescale,
      };
    }
    return null;
  } catch {
    return null;
  }
}
