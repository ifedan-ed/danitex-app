// Some Linux WebKit windows stopped responding on the first Play of a
// stream. Request media on that tap and let WebKit show the first frame
// before starting its clock. Keep other players on the direct user gesture.
export function linuxWebKit({ platform, userAgent }: Pick<Navigator, 'platform' | 'userAgent'>): boolean {
  return (platform.startsWith('Linux') || /Linux/.test(userAgent)) &&
    /AppleWebKit\//.test(userAgent) && !/Chrom|Android/.test(userAgent);
}

export function firstFrame(video: HTMLVideoElement) {
  if (typeof MediaSource === 'undefined' || !linuxWebKit(navigator)) return null;
  let load: (() => void) | null = null;
  let pending: ((play: boolean) => void) | null = null;
  const stop = () => pending?.(false);
  const frame = () => pending?.(true);
  return {
    stop,
    // Loading the playlist and pressing Play can happen in either order.
    ready(request: () => void) {
      load = request;
      if (pending) load();
    },
    prepare(): Promise<boolean> {
      if (pending) return Promise.resolve(false);
      return new Promise((resolve) => {
        // Bound the wait in case this decoder needs play() to deliver data.
        const timer = setTimeout(frame, 2600);
        pending = (play) => {
          pending = null;
          clearTimeout(timer);
          video.removeEventListener('loadeddata', frame);
          video.removeEventListener('play', stop);
          video.removeEventListener('error', stop);
          resolve(play);
        };
        video.addEventListener('loadeddata', frame);
        // Native controls may already have taken over while preparing.
        video.addEventListener('play', stop);
        video.addEventListener('error', stop);
        load?.();
      });
    },
  };
}
