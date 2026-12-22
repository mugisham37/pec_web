"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "starting" | "on" | "denied" | "off";

type Options = {
  facing?: "environment" | "user";
  /** false stops the stream (sheet open, tab hidden). */
  enabled?: boolean;
  /** Called every `frameMs` with the live video while not paused (QR decode, stability check). */
  onFrame?: (video: HTMLVideoElement) => void | Promise<void>;
  frameMs?: number;
  paused?: boolean;
};

/**
 * Rear camera stream for a <video>. Shared by check-in (QR) and receipt capture.
 * Stops tracks on unmount/disable; reports "denied" when there is no camera or permission.
 */
export function useCamera({
  facing = "environment",
  enabled = true,
  onFrame,
  frameMs = 200,
  paused,
}: Options = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | undefined>(undefined);
  const frame = useRef(onFrame);
  const pausedRef = useRef(paused);
  const [status, setStatus] = useState<CameraStatus>(
    enabled ? "starting" : "off",
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torch, setTorchState] = useState(false);
  useEffect(() => {
    frame.current = onFrame;
    pausedRef.current = paused;
  });

  useEffect(() => {
    if (!enabled) return;
    let stream: MediaStream | undefined;
    let timer = 0;
    let stop = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
        });
        if (stop) return;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorchSupported(Boolean(caps.torch));
        setStatus("on");
        const tick = async () => {
          if (stop) return;
          if (frame.current && !pausedRef.current && v.readyState >= 2)
            await frame.current(v);
          timer = window.setTimeout(
            () => requestAnimationFrame(() => void tick()),
            frameMs,
          );
        };
        void tick();
      } catch {
        if (!stop) setStatus("denied");
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = undefined;
      setTorchState(false);
      setStatus("starting");
    };
  }, [enabled, facing, frameMs]);

  const setTorch = useCallback(async (on: boolean) => {
    const t = trackRef.current;
    if (!t) return;
    try {
      await t.applyConstraints({
        advanced: [{ torch: on } as MediaTrackConstraintSet],
      });
      setTorchState(on);
    } catch {
      setTorchSupported(false);
    }
  }, []);

  /** Current frame as JPEG, downscaled to ≤ `max` px on the long side. */
  const capture = useCallback(
    async (max = 1600, quality = 0.8): Promise<Blob | undefined> => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return undefined;
      const scale = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      return new Promise((res) =>
        c.toBlob((b) => res(b ?? undefined), "image/jpeg", quality),
      );
    },
    [],
  );

  return {
    videoRef,
    status: enabled ? status : ("off" as const),
    torchSupported,
    torch,
    setTorch,
    capture,
  };
}
