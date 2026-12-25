import React from 'react';
import { ProjectPhoto } from '../../api/project-api';
import './Polaroid.css';

interface PolaroidProps {
  photo: ProjectPhoto;
  /** Handwritten line under the photo. Falls back to the photo's own caption. */
  caption?: string | null;
  /** Small tilt in degrees, so a row of prints doesn't look machine-placed. */
  tilt?: number;
  /** When set, the print is a button (e.g. to open the photo larger). */
  onOpen?: () => void;
  eager?: boolean;
  sizes?: string;
}

/**
 * A photo mounted like an instant print: white border, thicker at the bottom,
 * with the caption written underneath in the handwritten face.
 */
const Polaroid: React.FC<PolaroidProps> = ({ photo, caption, tilt = 0, onOpen, eager = false, sizes }) => {
  const text = caption ?? photo.caption;
  const ratio = photo.width && photo.height ? `${photo.width} / ${photo.height}` : '4 / 3';

  const inner = (
    <>
      <span className="polaroid-photo" style={{ aspectRatio: ratio }}>
        <img
          src={photo.url}
          alt={photo.caption || ''}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          sizes={sizes}
        />
      </span>
      {text && <span className="polaroid-caption">{text}</span>}
    </>
  );

  const style = { '--tilt': `${tilt}deg` } as React.CSSProperties;

  return onOpen ? (
    <button type="button" className="polaroid polaroid--button" style={style} onClick={onOpen}
      aria-label={photo.caption ? `View photo: ${photo.caption}` : 'View photo'}>
      {inner}
    </button>
  ) : (
    <figure className="polaroid" style={style}>
      {inner}
    </figure>
  );
};

/** Deterministic tilts so a page looks the same on every visit. */
export const tiltFor = (index: number): number => [-2, 1.4, -0.8, 2.2, -1.6, 0.6][index % 6];

export default Polaroid;
