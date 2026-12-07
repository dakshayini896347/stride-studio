import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

const DEFAULT_CAMPAIGN_SCENES = [
  {
    id: 'aero-pace-runner',
    code: '01',
    series: 'Aero Pace · Track Series',
    headline: 'Engineered For Every Stride',
    subcopy:
      'Sculpted carbon-inspired cushioning, featherweight breathability, and high-visibility orange energy built for daily road miles.',
    categoryLabel: 'Running',
    imageSrc: '/images/hero-campaign-runner.jpg',
    imageAlt: 'STRIDE STUDIO performance running shoe campaign artwork on dark obsidian stage',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Running',
    secondaryCtaTo: '/shop?collection=running',
    accentPosition: '76% 36%',
  },
  {
    id: 'nocturne-block-heels',
    code: '02',
    series: 'Evening Edit · Sculpted Heels',
    headline: 'Elevated Poise After Dark',
    subcopy:
      'Architectural block heels, sleek strappy silhouettes, and balanced evening comfort curated across modern women’s footwear.',
    categoryLabel: 'Heels',
    imageSrc: '/images/hero-campaign-heels.jpg',
    imageAlt: 'STRIDE STUDIO sculpted black block heel campaign artwork with burnt-orange rim reflection',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Heels',
    secondaryCtaTo: '/women?type=women-heels',
    accentPosition: '74% 40%',
  },
  {
    id: 'executive-formal-derby',
    code: '03',
    series: 'Tailored Studio · Formal & Loafers',
    headline: 'Precision In Polished Leather',
    subcopy:
      'Clean-lined derby formals, refined penny loafers, and office-ready silhouettes built for sharp tailoring and all-day comfort.',
    categoryLabel: 'Formal',
    imageSrc: '/images/hero-campaign-formal.jpg',
    imageAlt: 'STRIDE STUDIO formal leather derby shoe campaign artwork on dark basalt floor',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Formal Shoes',
    secondaryCtaTo: '/men?type=men-formal-shoes',
    accentPosition: '72% 44%',
  },
  {
    id: 'court-strike-hightop',
    code: '04',
    series: 'Court Strike · Street Architecture',
    headline: 'Command Every Surface',
    subcopy:
      'High-cut ankle geometry, crisp architectural cupsoles, and multi-brand sneaker silhouettes designed for street and court presence.',
    categoryLabel: 'Sneakers',
    imageSrc: '/images/hero-campaign-court.jpg',
    imageAlt: 'STRIDE STUDIO architectural high-top sneaker campaign artwork with orange light trails',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Sneakers',
    secondaryCtaTo: '/shop?type=sneakers',
    accentPosition: '74% 44%',
  },
  {
    id: 'ridge-trail-hybrid',
    code: '05',
    series: 'Ridge Trail · Boots & Terrain',
    headline: 'Built Beyond Asphalt',
    subcopy:
      'Weather-ready lugged outsoles, locked-in lace geometry, and rugged urban boots across Men, Women, and Kids collections.',
    categoryLabel: 'Boots',
    imageSrc: '/images/hero-campaign-trail.jpg',
    imageAlt: 'STRIDE STUDIO technical trail boot campaign artwork on reflective obsidian floor',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Boots',
    secondaryCtaTo: '/shop?type=boots',
    accentPosition: '72% 48%',
  },
  {
    id: 'stratum-slides-sandals',
    code: '06',
    series: 'Recovery Form · Sandals & Slides',
    headline: 'Dual-Strap Cushion Architecture',
    subcopy:
      'Contoured everyday slides, contoured straps, and breathable comfort sandals engineered for warm Indian summers and travel.',
    categoryLabel: 'Sandals',
    imageSrc: '/images/hero-campaign-sandals.jpg',
    imageAlt: 'STRIDE STUDIO contoured slide sandal campaign artwork over dark reflective glass',
    primaryCtaLabel: 'Shop All Footwear',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'Explore Sandals',
    secondaryCtaTo: '/shop?type=sandals',
    accentPosition: '75% 42%',
  },
];

const SCENE_DURATION_MS = 5600;
const SCENE_EXIT_MS = 620;

export function HeroFootwearShowcase({
  heroBanner = null,
  scenes = DEFAULT_CAMPAIGN_SCENES,
  autoPlayMs = SCENE_DURATION_MS,
}) {
  const effectiveScenes = scenes.length > 0 ? scenes : DEFAULT_CAMPAIGN_SCENES;
  const [activeIndex, setActiveIndex] = useState(0);
  const [exitingScene, setExitingScene] = useState(null);
  const [isHovered, setIsHovered] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const canvasRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setPrefersReducedMotion(mq.matches);
      if (mq.matches) {
        setParallax({ x: 0, y: 0 });
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const safeIndex = activeIndex % effectiveScenes.length;
  const activeScene = effectiveScenes[safeIndex];
  const isPaused = isHovered || userPaused || prefersReducedMotion;

  const goToScene = useCallback(
    (nextIdx) => {
      if (effectiveScenes.length <= 1) return;
      const target = ((nextIdx % effectiveScenes.length) + effectiveScenes.length) % effectiveScenes.length;
      if (target === safeIndex) return;

      if (!prefersReducedMotion && effectiveScenes[safeIndex]) {
        setExitingScene({
          ...effectiveScenes[safeIndex],
          exitKey: `${effectiveScenes[safeIndex].id}-${safeIndex}`,
        });
      } else {
        setExitingScene(null);
      }
      setActiveIndex(target);
    },
    [effectiveScenes, safeIndex, prefersReducedMotion]
  );

  useEffect(() => {
    if (!exitingScene) return undefined;
    const timer = setTimeout(() => setExitingScene(null), SCENE_EXIT_MS);
    return () => clearTimeout(timer);
  }, [exitingScene]);

  useEffect(() => {
    if (isPaused || effectiveScenes.length <= 1) return undefined;
    const timer = setInterval(() => {
      goToScene(safeIndex + 1);
    }, autoPlayMs);
    return () => clearInterval(timer);
  }, [isPaused, effectiveScenes.length, autoPlayMs, safeIndex, goToScene]);

  // Lightweight 60fps burnt-orange ember & ambient light-mote particle field
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion || typeof window === 'undefined') {
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let animId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(320, Math.floor(rect.height));
      canvas.width = width;
      canvas.height = height;
    };
    resize();

    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + (i % 4) * 0.55,
      vx: 0.18 + Math.random() * 0.36,
      vy: -0.14 - Math.random() * 0.25,
      alpha: 0.16 + Math.random() * 0.42,
      isOrange: i % 3 !== 0,
    }));

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x > width + 16) p.x = -12;
        if (p.y < -16) p.y = height + 12;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.isOrange
          ? `rgba(254, 102, 1, ${p.alpha})`
          : `rgba(255, 255, 255, ${p.alpha * 0.5})`;
        ctx.fill();
      }
      animId = window.requestAnimationFrame(renderFrame);
    };

    window.addEventListener('resize', resize);
    animId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  function handleMouseMove(e) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({
      x: Number((normX * -14).toFixed(2)),
      y: Number((normY * -9).toFixed(2)),
    });
  }

  function handleMouseLeave() {
    setParallax({ x: 0, y: 0 });
    setIsHovered(false);
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToScene(safeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToScene(safeIndex - 1);
    }
  }

  const displayHeadline = heroBanner?.title || activeScene.headline;
  const displaySubcopy = heroBanner?.subtitle || activeScene.subcopy;
  const displayPrimaryLabel = heroBanner?.cta_label || activeScene.primaryCtaLabel;
  const displayPrimaryTo = heroBanner?.cta_url || activeScene.primaryCtaTo;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="STRIDE STUDIO Footwear Campaign"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsHovered(false);
        }
      }}
      className="relative flex min-h-[82vh] lg:min-h-[88vh] flex-col justify-between overflow-hidden bg-[#060608] text-white outline-none"
    >
      {/* Dynamic radial orange lighting & deep obsidian vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-1000"
        style={{
          backgroundImage: `radial-gradient(circle at ${activeScene.accentPosition || '74% 40%'}, rgba(254, 102, 1, 0.22) 0%, rgba(254, 102, 1, 0.06) 28%, transparent 60%)`,
        }}
      />

      {/* Animated horizontal laser orange light-trail glow */}
      <div
        aria-hidden="true"
        className="hero-light-trail pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-4 bg-gradient-to-r from-transparent via-brand-orange/70 to-transparent shadow-[0_0_24px_3px_rgba(254,102,1,0.5)]"
      />

      {/* Subtle ambient orange particle canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full opacity-80"
      />

      {/* Full-bleed campaign artwork stage (occupies right & center smoothly) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end overflow-hidden"
      >
        <div
          className="relative h-full w-full lg:w-[82%] transition-transform duration-500 ease-out"
          style={
            prefersReducedMotion
              ? undefined
              : {
                  transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)`,
                }
          }
        >
          {/* Outgoing scene */}
          {exitingScene && (
            <div
              key={`exit-${exitingScene.exitKey}`}
              className="hero-scene-out absolute inset-0"
            >
              <img
                src={exitingScene.imageSrc}
                alt=""
                className="hero-feather-mask h-full w-full object-cover object-center lg:object-right opacity-95"
              />
            </div>
          )}

          {/* Active scene with smooth entrance, slow camera zoom, and floating depth */}
          <div key={`enter-${activeScene.id}-${safeIndex}`} className="hero-scene-in absolute inset-0">
            <div className="hero-artwork-float h-full w-full">
              <img
                src={activeScene.imageSrc}
                alt={activeScene.imageAlt}
                className="hero-camera-zoom hero-feather-mask h-full w-full object-cover object-center lg:object-right opacity-95"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Cinematic multi-stop vignette overlays keeping left copy ultra-sharp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#060608] via-[#060608]/88 sm:via-[#060608]/72 lg:via-[#060608]/45 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-44 bg-gradient-to-t from-[#060608] via-[#060608]/75 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-[#060608]/80 to-transparent"
      />

      {/* Foreground editorial hero copy */}
      <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-1 items-center px-4 pt-12 pb-6 sm:px-6 lg:pt-16">
        <div className="max-w-xl space-y-5 sm:space-y-6">
          <div
            key={`kicker-${activeScene.id}-${safeIndex}`}
            className="hero-copy-reveal flex flex-wrap items-center gap-2.5"
          >
            <span className="inline-flex items-center gap-2 rounded bg-brand-orange px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-ink shadow-[0_8px_24px_-6px_rgba(254,102,1,0.75)]">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
              {heroBanner ? 'Featured Campaign' : activeScene.series}
            </span>
            <span className="rounded border border-white/15 bg-black/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white/65 backdrop-blur-sm">
              Promotional Campaign Visual
            </span>
          </div>

          <h1
            key={`title-${activeScene.id}-${safeIndex}`}
            className="hero-copy-reveal font-display text-5xl font-extrabold uppercase leading-[0.88] tracking-tight text-white sm:text-6xl lg:text-[4.85rem] drop-shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
            style={{ animationDelay: '70ms' }}
          >
            {displayHeadline}
          </h1>

          <p
            key={`copy-${activeScene.id}-${safeIndex}`}
            className="hero-copy-reveal max-w-md text-sm leading-relaxed text-white/80 sm:text-base"
            style={{ animationDelay: '140ms' }}
          >
            {displaySubcopy}
          </p>

          <div
            key={`ctas-${activeScene.id}-${safeIndex}`}
            className="hero-copy-reveal flex flex-wrap items-center gap-3.5 pt-2"
            style={{ animationDelay: '210ms' }}
          >
            <Link
              to={displayPrimaryTo}
              className="inline-flex items-center gap-2.5 rounded-lg bg-brand-orange px-7 py-3.5 text-xs font-bold uppercase tracking-widest text-ink shadow-[0_14px_34px_-8px_rgba(254,102,1,0.7)] hover:-translate-y-0.5 hover:bg-brand-orange-hover transition-all duration-200"
            >
              <span>{displayPrimaryLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              to={activeScene.secondaryCtaTo}
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-black/45 px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white backdrop-blur-md hover:border-brand-orange hover:bg-white/10 transition-all duration-200"
            >
              <span>{activeScene.secondaryCtaLabel}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom cinematic campaign selector & smooth scroll dock */}
      <div className="relative z-20 mx-auto w-full max-w-7xl px-4 pb-6 pt-4 sm:px-6">
        <div className="flex flex-col gap-4 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Scene selector tabs */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Campaign scenes"
          >
            {effectiveScenes.map((scene, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={scene.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => goToScene(idx)}
                  className={`group relative overflow-hidden rounded-lg px-3.5 py-2 text-left transition-all duration-200 ${
                    selected
                      ? 'border border-brand-orange/60 bg-white/10 text-white backdrop-blur-md'
                      : 'border border-white/10 bg-white/[0.03] text-white/60 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
                    <span className={selected ? 'text-brand-orange' : 'text-white/40'}>
                      {scene.code}
                    </span>
                    <span>{scene.categoryLabel}</span>
                  </span>
                  {selected && !isPaused && effectiveScenes.length > 1 && (
                    <span
                      key={`bar-${safeIndex}`}
                      aria-hidden="true"
                      className="hero-progress-bar absolute inset-x-0 bottom-0 h-0.5 bg-brand-orange"
                      style={{ animationDuration: `${autoPlayMs}ms` }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Playback controls + Scroll anchor */}
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            {effectiveScenes.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => goToScene(safeIndex - 1)}
                  aria-label="Previous campaign scene"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/75 hover:border-brand-orange hover:text-brand-orange transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setUserPaused((p) => !p)}
                  aria-label={userPaused ? 'Resume campaign animation' : 'Pause campaign animation'}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/75 hover:border-brand-orange hover:text-brand-orange transition-colors"
                >
                  {userPaused ? (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => goToScene(safeIndex + 1)}
                  aria-label="Next campaign scene"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/75 hover:border-brand-orange hover:text-brand-orange transition-colors"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <a
              href="#campaign-men"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white/70 hover:text-brand-orange transition-colors"
            >
              <span>Scroll</span>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {/* Bottom orange accent hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px bg-gradient-to-r from-transparent via-brand-orange/60 to-transparent"
      />
    </section>
  );
}
