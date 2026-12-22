import { useEffect, useRef, useState } from 'react';
import { Subtitles } from 'lucide-react';
import { resolveCachedMediaUrl } from '../lib/cache';
import type { MediaAsset } from '../types/exhibit';

export function useCachedMediaUrl(url?: string): string {
  const [resolved, setResolved] = useState<string>(url || '');

  useEffect(() => {
    let active = true;
    let revokeFn: (() => void) | undefined;

    if (!url) {
      setResolved('');
      return;
    }

    resolveCachedMediaUrl(url).then((result) => {
      if (!active) {
        result.revoke?.();
        return;
      }
      revokeFn = result.revoke;
      setResolved(result.resolvedUrl);
    });

    return () => {
      active = false;
      revokeFn?.();
    };
  }, [url]);

  return resolved;
}

interface CachedImageProps {
  asset?: MediaAsset;
  className?: string;
  altOverride?: string;
}

export function CachedImage({ asset, className, altOverride }: CachedImageProps) {
  const src = useCachedMediaUrl(asset?.url);
  if (!asset || !src) return null;

  return (
    <img
      src={src}
      alt={altOverride ?? asset.altText ?? asset.caption ?? 'Museum exhibit media'}
      className={className}
      draggable={false}
    />
  );
}

interface CachedVideoProps {
  asset?: MediaAsset;
  className?: string;
  autoPlay?: boolean;
  onVideoRef?: (el: HTMLVideoElement | null) => void;
}

export function CachedVideo({ asset, className, autoPlay = false, onVideoRef }: CachedVideoProps) {
  const src = useCachedMediaUrl(asset?.url);
  const captionsSrc = useCachedMediaUrl(asset?.captionsUrl);
  const [captionsOn, setCaptionsOn] = useState<boolean>(Boolean(asset?.captionsUrl));
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    onVideoRef?.(videoRef.current);
    return () => onVideoRef?.(null);
  }, [onVideoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = captionsOn ? 'showing' : 'hidden';
    }
  }, [captionsOn, captionsSrc]);

  if (!asset || !src) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <video
        ref={videoRef}
        src={src}
        className={className}
        controls
        playsInline
        autoPlay={autoPlay}
        controlsList="nodownload noplaybackrate"
        aria-label={asset.altText || asset.caption || 'Exhibit video'}
      >
        {captionsSrc ? (
          <track
            kind="captions"
            src={captionsSrc}
            srcLang="en"
            label={asset.captionsLabel || 'English captions'}
            default
          />
        ) : null}
      </video>
      {captionsSrc ? (
        <div className="video-controls-strip">
          <button
            type="button"
            className={`video-cc-btn ${captionsOn ? 'active' : ''}`}
            onClick={() => setCaptionsOn((prev) => !prev)}
            aria-pressed={captionsOn}
          >
            <Subtitles size={18} />
            {captionsOn ? 'Captions: On' : 'Captions: Off'}
          </button>
          {asset.credit ? <span className="media-credit-line">{asset.credit}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
