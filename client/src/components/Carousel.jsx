import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n/index.js';

/** Horizontal scroll-snap carousel with prev/next buttons that hide when not needed. */
export default function Carousel({ children, className = '', ariaLabel }) {
  const { t } = useI18n();
  const trackRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    const update = () => {
      setCanLeft(el.scrollLeft > 8);
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [children]);

  const scrollBy = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.max(260, el.clientWidth * 0.8);
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };

  return (
    <div className={`carousel ${className}`}>
      <button
        type="button"
        className="carousel-btn carousel-prev"
        onClick={() => scrollBy(-1)}
        aria-label={t('common.back')}
        disabled={!canLeft}
        tabIndex={canLeft ? 0 : -1}
      >
        <ChevronLeft size={20} />
      </button>
      <div className="carousel-track" ref={trackRef} role="list" aria-label={ariaLabel}>
        {children}
      </div>
      <button
        type="button"
        className="carousel-btn carousel-next"
        onClick={() => scrollBy(1)}
        aria-label={t('common.next')}
        disabled={!canRight}
        tabIndex={canRight ? 0 : -1}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
