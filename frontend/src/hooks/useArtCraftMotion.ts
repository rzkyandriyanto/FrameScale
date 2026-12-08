import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Applies ArtCraft's exact GSAP + ScrollTrigger choreography inside a scoped container:
 * - [data-reveal]       : Blur-slide-fade (y: 28 -> 0, blur 8px -> 0, 0.9s power3.out)
 * - [data-choreo]       : Section top hairline scaleX(0->1), eyebrow reveal, corner ticks
 * - [data-reveal-group] : Spatial left-to-right horizontal grid wave stagger
 * - .wm-letter          : Per-letter hero wordmark choreography
 */
export function useArtCraftMotion(
  scopeRef: RefObject<HTMLElement | null>,
  deps: unknown[] = [],
): void {
  useEffect(() => {
    const root = scopeRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        // 1. Hero wordmark per-letter entrance
        const letters = root.querySelectorAll<HTMLElement>('.wm-letter');
        if (letters.length > 0) {
          gsap.fromTo(
            letters,
            { autoAlpha: 0, y: 36, filter: 'blur(10px)' },
            {
              autoAlpha: 1,
              y: 0,
              filter: 'blur(0px)',
              duration: 0.85,
              ease: 'power3.out',
              stagger: 0.045,
              clearProps: 'filter,transform',
            },
          );
        }

        // 2. Standalone blur-slide-fade reveals
        const reveals = root.querySelectorAll<HTMLElement>('[data-reveal]');
        reveals.forEach((el) => {
          const isImmediate = el.hasAttribute('data-reveal-immediate');
          const delay = Number(el.getAttribute('data-reveal-delay') ?? '0');

          if (isImmediate) {
            gsap.fromTo(
              el,
              { autoAlpha: 0, y: 24, filter: 'blur(8px)' },
              {
                autoAlpha: 1,
                y: 0,
                filter: 'blur(0px)',
                duration: 0.85,
                delay,
                ease: 'power3.out',
                clearProps: 'filter,transform',
              },
            );
          } else {
            gsap.fromTo(
              el,
              { autoAlpha: 0, y: 28, filter: 'blur(8px)' },
              {
                autoAlpha: 1,
                y: 0,
                filter: 'blur(0px)',
                duration: 0.9,
                delay,
                ease: 'power3.out',
                overwrite: true,
                clearProps: 'filter,transform',
                scrollTrigger: {
                  trigger: el,
                  start: 'top 88%',
                  once: true,
                },
              },
            );
          }
        });

        // 3. Section header line-draw choreography
        const choreos = root.querySelectorAll<HTMLElement>('[data-choreo]');
        choreos.forEach((section) => {
          const rule = section.querySelector<HTMLElement>('[data-draw-rule]');
          const eyebrow = section.querySelector<HTMLElement>('[data-draw-eyebrow]');
          const ticks = section.querySelectorAll<HTMLElement>('[data-draw-tick]');

          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: section,
              start: 'top 88%',
              once: true,
            },
          });

          if (rule) {
            tl.fromTo(
              rule,
              { scaleX: 0, transformOrigin: 'left center' },
              { scaleX: 1, duration: 0.7, ease: 'power2.out' },
              0,
            );
          }
          if (eyebrow) {
            tl.fromTo(
              eyebrow,
              { autoAlpha: 0, y: 18, filter: 'blur(6px)' },
              {
                autoAlpha: 1,
                y: 0,
                filter: 'blur(0px)',
                duration: 0.8,
                ease: 'power3.out',
                clearProps: 'filter,transform',
              },
              0.15,
            );
          }
          if (ticks.length > 0) {
            tl.fromTo(
              ticks,
              { scale: 0, opacity: 0 },
              {
                scale: 1,
                opacity: 1,
                duration: 0.35,
                ease: 'power3.out',
                stagger: 0.06,
              },
              0.35,
            );
          }
        });

        // 4. Spatial horizontal left-to-right grid stagger
        const groups = root.querySelectorAll<HTMLElement>('[data-reveal-group]');
        groups.forEach((group) => {
          const items = Array.from(group.children) as HTMLElement[];
          if (items.length === 0) return;
          const groupRect = group.getBoundingClientRect();
          const groupWidth = Math.max(1, groupRect.width);

          items.forEach((item) => {
            const rect = item.getBoundingClientRect();
            const spatialDelay = Math.max(0, ((rect.left - groupRect.left) / groupWidth) * 0.18);

            gsap.fromTo(
              item,
              { autoAlpha: 0, y: 26, filter: 'blur(8px)' },
              {
                autoAlpha: 1,
                y: 0,
                filter: 'blur(0px)',
                duration: 0.85,
                delay: spatialDelay,
                ease: 'power3.out',
                clearProps: 'filter,transform',
                scrollTrigger: {
                  trigger: group,
                  start: 'top 88%',
                  once: true,
                },
              },
            );
          });
        });
      }, root);

      return () => ctx.revert();
    });

    return () => mm.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
