import React from 'react';
import './MahoragaFigure.css';

/**
 * Decorative Mahoraga with his dharma wheel spinning above his head, tucked
 * under the "About" label on the home page. Purely ornamental, so it is hidden
 * from assistive tech and from pointer events. The still frame is swapped in
 * when the visitor prefers reduced motion.
 */
const MahoragaFigure: React.FC = () => (
  <div className="mahoraga" aria-hidden="true">
    <picture>
      <source srcSet="/mahoraga-peek-still.png" media="(prefers-reduced-motion: reduce)" />
      <img src="/mahoraga-peek.webp" alt="" />
    </picture>
  </div>
);

export default MahoragaFigure;
