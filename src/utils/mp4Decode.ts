import type { Mp4VideoTrack } from "./mp4Demux";

/** Decodes every frame in presentation order, as fast as the device allows. */
export async function decodeMp4Frames(
  blob: Blob,
  track: Mp4VideoTrack,
  onFrame: (frame: VideoFrame) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  const frames: VideoFrame[] = [];
  let failure: Error | null = null;
  let wake: (() => void) | null = null;
  const notify = () => wake?.();

  const decoder = new VideoDecoder({
    output: (frame) => {
      frames.push(frame);
      notify();
    },
    error: (err) => {
      failure = err;
      notify();
    },
  });

  // Contiguous read-ahead window so the file is not sliced once per frame
  let windowStart = 0;
  let windowData = new Uint8Array(0);
  const read = async (offset: number, size: number) => {
    if (offset < windowStart || offset + size > windowStart + windowData.length) {
      windowStart = offset;
      const end = offset + Math.max(size, 4 * 1024 * 1024);
      windowData = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
    }
    return windowData.subarray(offset - windowStart, offset - windowStart + size);
  };

  const drain = async () => {
    while (frames.length) {
      const frame = frames.shift()!;
      try {
        await onFrame(frame);
      } finally {
        frame.close();
      }
    }
  };

  try {
    decoder.configure(track.config);
    let next = 0;
    while (next < track.samples.length) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      if (failure) throw failure;
      await drain();

      if (decoder.decodeQueueSize > 8) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("EXPORT_DECODE_STALLED")), 10000);
          wake = () => {
            clearTimeout(timer);
            decoder.removeEventListener("dequeue", notify);
            wake = null;
            resolve();
          };
          decoder.addEventListener("dequeue", notify);
        });
        continue;
      }

      const sample = track.samples[next++];
      decoder.decode(
        new EncodedVideoChunk({
          type: sample.isKey ? "key" : "delta",
          timestamp: sample.timestampUs,
          duration: sample.durationUs,
          data: await read(sample.offset, sample.size),
        })
      );
    }
    await decoder.flush();
    if (failure) throw failure;
    await drain();
  } finally {
    frames.splice(0).forEach((f) => f.close());
    if (decoder.state !== "closed") decoder.close();
  }
}
