(() => {
    'use strict';

    if (!('IntersectionObserver' in window) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const pending = 'case-reveal-pending';
    const revealed = 'case-reveal-in';

    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) reveal(entry.target);
        }
    }, {
        rootMargin: '0px 0px -48px 0px',
        threshold: 0
    });

    function reveal(element, animate = true) {
        observer.unobserve(element);
        element.classList.remove(pending);
        if (!animate) return;
        element.classList.add(revealed);
        element.addEventListener('animationend', () => {
            element.classList.remove(revealed);
        }, { once: true });
    }

    document.querySelectorAll('.case').forEach((page) => {
        // Observe individual text items and images rather than entire sections.
        // The carousel is revealed as one unit, independently of its slides.
        const items = page.querySelectorAll(
            '.case-copy h2, .case-copy p, .case-copy li, ' +
            '.case-gallery > figure, .case-gallery > .case-slider, ' +
            '.case-site-link-row, .case-navigation--bottom'
        );

        for (const item of items) {
            // Keep the content already on screen completely visible.
            if (item.getBoundingClientRect().top < window.innerHeight) continue;
            item.classList.add(pending);
            observer.observe(item);
        }

        // Keyboard navigation must never leave the focused control dimmed.
        page.addEventListener('focusin', (event) => {
            const item = event.target.closest('.' + pending + ', .' + revealed);
            if (!item) return;
            reveal(item, false);
            item.classList.remove(revealed);
        });
    });
})();
