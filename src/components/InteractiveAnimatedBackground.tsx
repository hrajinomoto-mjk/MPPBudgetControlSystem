import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { usePreferences } from '../contexts/AppPreferencesContext';

interface InteractiveAnimatedBackgroundProps {
  variant?: 'landing' | 'hero' | 'dark-form';
  isDark?: boolean;
  className?: string;
  showAmbientOrbs?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  pulseSpeed: number;
  isAccent: boolean;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

function parseCssColorToRgb(raw: string, fallback: { r: number; g: number; b: number }): { r: number; g: number; b: number } {
  const value = (raw || '').trim();
  if (!value) return fallback;

  if (value.startsWith('#')) {
    const clean = value.slice(1);
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    if (full.length === 6) {
      const num = parseInt(full, 16);
      if (!Number.isNaN(num)) {
        return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
      }
    }
  }

  const rgbMatch = value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return {
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
    };
  }

  return fallback;
}

export const InteractiveAnimatedBackground: React.FC<InteractiveAnimatedBackgroundProps> = ({
  variant = 'landing',
  isDark = false,
  className = '',
  showAmbientOrbs = true,
}) => {
  const { themeId } = usePreferences();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resolvePalette = () => {
      const rootStyle = getComputedStyle(document.documentElement);
      const accentRgb = parseCssColorToRgb(rootStyle.getPropertyValue('--mpcs-accent'), {
        r: 220,
        g: 38,
        b: 38,
      });

      if (variant === 'hero') {
        return {
          primary: { r: 255, g: 255, b: 255 },
          secondary: { r: 253, g: 224, b: 71 },
          lineAlphaBase: 0.16,
          nodeAlphaBase: 0.45,
          pointerAlpha: 0.34,
        };
      }

      if (variant === 'dark-form') {
        return {
          primary: accentRgb,
          secondary: { r: 148, g: 163, b: 184 },
          lineAlphaBase: 0.14,
          nodeAlphaBase: 0.34,
          pointerAlpha: 0.28,
        };
      }

      // landing variant
      if (isDark) {
        return {
          primary: accentRgb,
          secondary: { r: 96, g: 165, b: 250 },
          lineAlphaBase: 0.17,
          nodeAlphaBase: 0.42,
          pointerAlpha: 0.34,
        };
      }

      return {
        primary: accentRgb,
        secondary: { r: 71, g: 85, b: 105 },
        lineAlphaBase: 0.13,
        nodeAlphaBase: 0.32,
        pointerAlpha: 0.28,
      };
    };

    let palette = resolvePalette();

    const createParticles = (w: number, h: number): Particle[] => {
      const area = w * h;
      const densityDivisor = variant === 'landing' ? 24000 : 16500;
      const maxNodes = variant === 'landing' ? 62 : 38;
      const minNodes = variant === 'landing' ? 22 : 16;
      const count = Math.min(maxNodes, Math.max(minNodes, Math.floor(area / densityDivisor)));

      const list: Particle[] = [];
      for (let i = 0; i < count; i++) {
        const speedScale = variant === 'hero' ? 0.38 : 0.34;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.14 + Math.random() * 0.36) * speedScale * 2;
        list.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 1.4 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          pulseSpeed: 0.015 + Math.random() * 0.025,
          isAccent: i % 3 !== 0,
        });
      }
      return list;
    };

    let particles: Particle[] = createParticles(width, height);
    const ripples: RippleWave[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    const syncCanvasSize = () => {
      if (!container || !canvas) return;
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      if (nextW <= 0 || nextH <= 0) return;

      const prevW = width || nextW;
      const prevH = height || nextH;
      width = nextW;
      height = nextH;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Re-scale existing particles smoothly if dimensions changed noticeably
      if (Math.abs(nextW - prevW) > 40 || Math.abs(nextH - prevH) > 40) {
        particles = createParticles(width, height);
      } else {
        particles.forEach((p) => {
          p.x = (p.x / prevW) * nextW;
          p.y = (p.y / prevH) * nextH;
        });
      }
      palette = resolvePalette();
    };

    syncCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncCanvasSize());
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', syncCanvasSize);

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const inside =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;

      if (inside) {
        pointer.x = clientX - rect.left;
        pointer.y = clientY - rect.top;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 0) {
        updatePointerFromClient(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) return;

      const rx = e.clientX - rect.left;
      const ry = e.clientY - rect.top;
      pointer.x = rx;
      pointer.y = ry;
      pointer.active = true;

      if (!reducedMotion && ripples.length < 4) {
        ripples.push({
          x: rx,
          y: ry,
          radius: 8,
          maxRadius: Math.min(180, Math.max(110, width * 0.18)),
          alpha: 0.36,
        });
      }
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    let rafId: number | null = null;
    let isVisible = typeof document !== 'undefined' ? !document.hidden : true;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const connectionDist = width < 640 ? 105 : 140;
      const pointerRadius = width < 640 ? 120 : 170;

      // Update particle positions & draw nodes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!reducedMotion) {
          p.phase += p.pulseSpeed;

          // Subtle organic drift wave
          p.x += p.vx + Math.sin(p.phase * 0.7) * 0.08;
          p.y += p.vy + Math.cos(p.phase * 0.6) * 0.08;

          // Gentle interactive magnetic attraction & orbital nudge near cursor/touch
          if (pointer.active) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > 400 && distSq < pointerRadius * pointerRadius) {
              const dist = Math.sqrt(distSq);
              const pull = (1 - dist / pointerRadius) * 0.025;
              p.x += (dx / dist) * pull * 8;
              p.y += (dy / dist) * pull * 8;
            }
          }

          // Smooth wrap around edges
          if (p.x < -16) p.x = width + 16;
          else if (p.x > width + 16) p.x = -16;
          if (p.y < -16) p.y = height + 16;
          else if (p.y > height + 16) p.y = -16;
        }
      }

      // Draw connecting lines between neighboring particles
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < connectionDist * connectionDist) {
            const dist = Math.sqrt(distSq);
            const strength = 1 - dist / connectionDist;
            const color = a.isAccent || b.isAccent ? palette.primary : palette.secondary;
            const alpha = strength * palette.lineAlphaBase;
            ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw pointer magnetic lines & soft glow halo
      if (pointer.active) {
        const halo = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, pointerRadius);
        halo.addColorStop(0, `rgba(${palette.primary.r}, ${palette.primary.g}, ${palette.primary.b}, ${(palette.pointerAlpha * 0.25).toFixed(3)})`);
        halo.addColorStop(1, `rgba(${palette.primary.r}, ${palette.primary.g}, ${palette.primary.b}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, pointerRadius, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < pointerRadius * pointerRadius) {
            const dist = Math.sqrt(distSq);
            const strength = 1 - dist / pointerRadius;
            ctx.strokeStyle = `rgba(${palette.primary.r}, ${palette.primary.g}, ${palette.primary.b}, ${(strength * palette.pointerAlpha).toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Draw interactive click/tap ripple rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 2.8;
        r.alpha *= 0.94;
        ctx.strokeStyle = `rgba(${palette.primary.r}, ${palette.primary.g}, ${palette.primary.b}, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        if (r.radius >= r.maxRadius || r.alpha < 0.02) {
          ripples.splice(i, 1);
        }
      }

      // Draw glowing nodes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const pulse = 0.72 + Math.sin(p.phase) * 0.28;
        const color = p.isAccent ? palette.primary : palette.secondary;
        const alpha = palette.nodeAlphaBase * pulse;

        ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle outer halo for select accent nodes
        if (p.isAccent && i % 4 === 0) {
          ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.26).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = () => {
      if (!isVisible) return;
      drawFrame();
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      isVisible = !document.hidden;
      if (isVisible && !reducedMotion) {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      } else if (!isVisible && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    tick();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [variant, isDark, themeId]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden select-none ${className}`}
    >
      {/* Subtle drifting ambient gradient orbs */}
      {showAmbientOrbs && (
        <>
          <motion.div
            animate={{
              x: [0, 36, -24, 0],
              y: [0, -28, 22, 0],
              scale: [1, 1.09, 0.96, 1],
            }}
            transition={{
              duration: 18,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl"
            style={{
              backgroundColor: variant === 'hero' ? 'rgba(255, 255, 255, 0.14)' : 'var(--mpcs-accent)',
              opacity: variant === 'hero' ? 0.25 : isDark ? 0.14 : 0.09,
            }}
          />
          <motion.div
            animate={{
              x: [0, -32, 26, 0],
              y: [0, 26, -20, 0],
              scale: [1, 0.94, 1.08, 1],
            }}
            transition={{
              duration: 22,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute -bottom-24 -right-24 w-80 h-80 sm:w-[28rem] sm:h-[28rem] rounded-full blur-3xl"
            style={{
              backgroundColor:
                variant === 'hero'
                  ? 'rgba(251, 191, 36, 0.22)'
                  : isDark
                  ? 'rgba(59, 130, 246, 0.45)'
                  : 'rgba(37, 99, 235, 0.28)',
              opacity: variant === 'hero' ? 0.24 : isDark ? 0.12 : 0.08,
            }}
          />
        </>
      )}

      {/* Interactive animated particle network canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
