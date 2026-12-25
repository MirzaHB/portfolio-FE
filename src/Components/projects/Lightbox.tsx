import React, { useEffect, useRef } from 'react';
import { ProjectPhoto } from '../../api/project-api';
import './Lightbox.css';

interface LightboxProps {
  photos: ProjectPhoto[];
  index: number | null;
  onChange: (index: number | null) => void;
}

/**
 * Full-screen view of one photo with its caption. Uses <dialog> so focus is
 * trapped and Escape closes it; arrow keys step through the set.
 */
const Lightbox: React.FC<LightboxProps> = ({ photos, index, onChange }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = index !== null && photos[index] !== undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onChange((index! + 1) % photos.length);
      if (e.key === 'ArrowLeft') onChange((index! - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, photos.length, onChange]);

  const photo = open ? photos[index!] : null;

  return (
    <dialog
      ref={dialogRef}
      className="lightbox"
      aria-label="Photo viewer"
      onClose={() => onChange(null)}
      onClick={(e) => {
        // A click on the backdrop (the dialog itself, not its content) closes it.
        if (e.target === e.currentTarget) onChange(null);
      }}
    >
      {photo && (
        <div className="lightbox-inner">
          <img className="lightbox-img" src={photo.url} alt={photo.caption || ''} />
          <div className="lightbox-bar">
            <p className="lightbox-caption">{photo.caption}</p>
            <div className="lightbox-controls">
              {photos.length > 1 && (
                <>
                  <span className="lightbox-count">{index! + 1} of {photos.length}</span>
                  <button type="button" onClick={() => onChange((index! - 1 + photos.length) % photos.length)}
                    aria-label="Previous photo">←</button>
                  <button type="button" onClick={() => onChange((index! + 1) % photos.length)}
                    aria-label="Next photo">→</button>
                </>
              )}
              <button type="button" onClick={() => onChange(null)} aria-label="Close">×</button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};

export default Lightbox;
