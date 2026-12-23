import React, { useEffect, useRef } from 'react';
import { NOMAG_HEADER_ICON_URLS, NOMAG_LOGO_512_URL } from '@nomag/lib';

const AREA_PER_ICON = 13000; // ~40 icônes sur une zone de 960x540
const RESIZE_DEBOUNCE_MS = 150;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function shuffledIconUrls(count: number): string[] {
  const available = NOMAG_HEADER_ICON_URLS;
  const pool: string[] = [];
  while (pool.length < count) {
    const batch = [...available];
    for (let i = batch.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [batch[i], batch[j]] = [batch[j], batch[i]];
    }
    pool.push(...batch);
  }
  return pool.slice(0, count);
}

export interface NomagHeaderProps {
  onLogoClick: () => void;
  onOpenSettings?: () => void;
}

export const NomagHeader: React.FC<NomagHeaderProps> = ({ onLogoClick, onOpenSettings }) => {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const iconsLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const iconsLayer = iconsLayerRef.current;
    if (!scene || !iconsLayer) return;

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let lastWidth = 0;
    let lastHeight = 0;

    function buildScene() {
      if (!scene || !iconsLayer) return;
      const width = scene.clientWidth;
      const height = scene.clientHeight;

      if (width <= 0 || height <= 0) {
        iconsLayer.replaceChildren();
        return;
      }

      scene.style.setProperty('--scene-height', `${height}px`);

      const area = width * height;
      const count = Math.max(1, Math.round(area / AREA_PER_ICON));
      const columns = Math.max(1, Math.round(Math.sqrt((count * width) / height)));
      const rows = Math.ceil(count / columns);
      const cellWidth = width / columns;
      const icons = shuffledIconUrls(count);

      const fragment = document.createDocumentFragment();

      for (let i = 0; i < count; i++) {
        const track = document.createElement('div');
        track.className = 'nm-icon-track';

        const img = document.createElement('img');
        img.className = 'nm-floating-icon';
        img.src = icons[i];
        img.alt = '';
        img.draggable = false;

        const size = Math.round(randomBetween(36, 60));
        const travelDistance = height + size;
        const speedPxPerSec = randomBetween(16, 30);
        const floatDuration = travelDistance / speedPxPerSec;

        // Distribution sur grille perturbée pour une densité homogène
        const col = i % columns;
        const row = Math.floor(i / columns);

        const maxLeft = Math.max(0, width - size);
        const baseX = (col + 0.5) * cellWidth - size / 2;
        const jitterX = randomBetween(-cellWidth * 0.25, cellWidth * 0.25);
        const leftPx = Math.min(maxLeft, Math.max(0, baseX + jitterX));

        const rowFraction = (row + randomBetween(0.15, 0.85)) / rows;
        const floatDelay = -rowFraction * floatDuration;

        const spinDuration = randomBetween(10, 28);
        const spinDirection = Math.random() < 0.5 ? 'normal' : 'reverse';
        const spinDelay = -Math.random() * spinDuration;
        const startAngle = Math.round(randomBetween(0, 360));

        track.style.left = `${leftPx.toFixed(1)}px`;
        track.style.setProperty('--size', `${size}px`);
        track.style.setProperty('--float-duration', `${floatDuration.toFixed(2)}s`);
        track.style.setProperty('--float-delay', `${floatDelay.toFixed(2)}s`);

        img.style.setProperty('--spin-duration', `${spinDuration.toFixed(2)}s`);
        img.style.setProperty('--spin-direction', spinDirection);
        img.style.setProperty('--spin-delay', `${spinDelay.toFixed(2)}s`);
        img.style.setProperty('--start-angle', `${startAngle}deg`);

        track.appendChild(img);
        fragment.appendChild(track);
      }

      iconsLayer.replaceChildren(fragment);
      lastWidth = width;
      lastHeight = height;
    }

    function scheduleRebuild() {
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!scene) return;
        const width = scene.clientWidth;
        const height = scene.clientHeight;
        if (width !== lastWidth || height !== lastHeight) {
          buildScene();
        }
      }, RESIZE_DEBOUNCE_MS);
    }

    buildScene();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(scheduleRebuild);
      observer.observe(scene);
      return () => {
        if (resizeTimer !== null) clearTimeout(resizeTimer);
        observer.disconnect();
      };
    }

    window.addEventListener('resize', scheduleRebuild);
    return () => {
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      window.removeEventListener('resize', scheduleRebuild);
    };
  }, []);

  return (
    <div className="nm-banner-wrap">
      <div className="nm-banner-scene" ref={sceneRef}>
        <div className="nm-banner-icons-layer" ref={iconsLayerRef} aria-hidden="true" />
        <button
          type="button"
          className="nm-banner-logo-btn"
          onClick={onLogoClick}
          aria-label="NoMag — Retour aux jeux unitaires"
        >
          <img
            className="nm-banner-logo"
            src={NOMAG_LOGO_512_URL}
            alt="NoMag"
            width={512}
            height={256}
            draggable={false}
          />
        </button>
        {onOpenSettings && (
          <button
            type="button"
            className="nm-banner-settings-btn"
            onClick={onOpenSettings}
            aria-label="Configuration"
            title="Configuration"
            aria-haspopup="dialog"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};
