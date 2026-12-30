(() => {
    'use strict';

    const videoIcons = {
        play: 'M7 4.5a1 1 0 0 0-1.6.8v9.4a1 1 0 0 0 1.6.8l7-4.7a1 1 0 0 0 0-1.6Z',
        pause: 'M6 4.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1Zm6 0a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1Z'
    };

    document.querySelectorAll('[data-carousel]').forEach((carousel) => {
        const viewport = carousel.querySelector('.case-slider__viewport');
        const track = carousel.querySelector('.case-slider__track');
        const slides = Array.from(carousel.querySelectorAll('[data-carousel-slide]'));
        const dotContainer = carousel.querySelector('[data-carousel-dots]');
        const prev = carousel.querySelector('[data-carousel-prev]');
        const next = carousel.querySelector('[data-carousel-next]');
        const status = carousel.querySelector('[data-carousel-status]');

        if (!viewport || !track || !dotContainer || !prev || !next || !status || slides.length < 2) return;

        let index = 0;
        let gesture = null;
        const clamp = (position) => Math.max(0, Math.min(position, slides.length - 1));

        // Video slides are optional; image-only carousels keep their original behavior.
        const videoSlides = slides.flatMap((slide, i) => {
            const video = slide.querySelector('video');
            if (!video) return [];
            return [{
                index: i,
                video,
                toggle: slide.querySelector('[data-video-toggle]'),
                pausedByUser: false,
                startedByUser: false
            }];
        });
        let videoVisible = !('IntersectionObserver' in window);
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        function updateVideoToggle(item) {
            if (!item.toggle) return;
            const playing = !item.video.paused && !item.video.ended;
            item.toggle.setAttribute('data-playing', String(playing));
            item.toggle.setAttribute('aria-label', playing ? 'Приостановить видео' : 'Воспроизвести видео');
            const icon = item.toggle.querySelector('[data-video-icon]');
            const path = playing ? videoIcons.pause : videoIcons.play;
            if (icon && icon.getAttribute('d') !== path) icon.setAttribute('d', path);
        }

        function preloadVideo(item) {
            const video = item.video;
            if (video.preload === 'auto') return;
            video.preload = 'auto';
            // Do not reset a video that is already loading or playing.
            if (video.paused && video.readyState === 0 && video.networkState !== 2) {
                video.load();
            }
        }

        function playVideo(item) {
            preloadVideo(item);
            item.video.muted = true;
            const playback = item.video.play();
            updateVideoToggle(item);
            if (playback) playback.then(
                () => updateVideoToggle(item),
                () => updateVideoToggle(item)
            );
        }

        function syncVideos() {
            for (const item of videoSlides) {
                const shouldPlay = index === item.index && videoVisible &&
                    !document.hidden && !item.pausedByUser &&
                    (!reducedMotion.matches || item.startedByUser);
                if (shouldPlay) {
                    if (item.video.paused) playVideo(item);
                } else if (!item.video.paused) {
                    item.video.pause();
                    updateVideoToggle(item);
                }
            }
        }

        if (videoSlides.length) {
            for (const item of videoSlides) {
                for (const event of ['play', 'playing', 'pause', 'ended', 'emptied', 'error']) {
                    item.video.addEventListener(event, () => updateVideoToggle(item));
                }
                updateVideoToggle(item);
                item.toggle?.addEventListener('click', () => {
                    if (index !== item.index) return;
                    if (item.video.paused || item.video.ended) {
                        item.pausedByUser = false;
                        item.startedByUser = true;
                        // Run play() inside the user gesture, including on iOS.
                        playVideo(item);
                    } else {
                        item.pausedByUser = true;
                        item.video.pause();
                        updateVideoToggle(item);
                    }
                });
            }

            if ('IntersectionObserver' in window) {
                // Start fetching only when the user approaches the carousel.
                const preloadObserver = new IntersectionObserver((entries, observer) => {
                    if (!entries.some(entry => entry.isIntersecting)) return;
                    videoSlides.forEach(preloadVideo);
                    observer.disconnect();
                }, { rootMargin: '600px 0px', threshold: 0 });
                preloadObserver.observe(viewport);

                const visibilityObserver = new IntersectionObserver((entries) => {
                    const entry = entries[0];
                    videoVisible = entry.isIntersecting && entry.intersectionRatio >= .25;
                    syncVideos();
                }, { threshold: .25 });
                visibilityObserver.observe(viewport);
            }

            document.addEventListener('visibilitychange', syncVideos);
            reducedMotion.addEventListener?.('change', syncVideos);
        }

        const dots = slides.map((slide, i) => {
            slide.setAttribute('role', 'group');
            slide.setAttribute('aria-roledescription', 'слайд');
            slide.setAttribute('aria-label', `${i + 1} из ${slides.length}`);

            const dot = document.createElement('span');
            dot.className = 'case-slider__dot';
            dotContainer.appendChild(dot);
            return dot;
        });

        function stopDrag() {
            const previousGesture = gesture;
            gesture = null;
            if (!previousGesture) return;

            // Commit the final dragged position before restoring the CSS transition.
            // Keep the inline position until the transition is active, then release
            // it so the track animates from that exact position to the centered slide.
            track.getBoundingClientRect();
            carousel.classList.remove('is-dragging');
            track.style.removeProperty('transition');
            track.getBoundingClientRect();
            track.style.removeProperty('transform');

            if (viewport.hasPointerCapture(previousGesture.id)) {
                viewport.releasePointerCapture(previousGesture.id);
            }
        }

        function goTo(requestedIndex) {
            index = clamp(Math.round(requestedIndex));
            carousel.style.setProperty('--active-index', String(index));
            stopDrag();

            slides.forEach((slide, i) => {
                const active = i === index;
                slide.setAttribute('aria-current', String(active));
                slide.setAttribute('aria-hidden', String(!active));
                dots[i].setAttribute('data-active', String(active));
            });

            prev.setAttribute('aria-disabled', String(index === 0));
            next.setAttribute('aria-disabled', String(index === slides.length - 1));

            const alt = slides[index].querySelector('img')?.alt ||
                slides[index].querySelector('video')?.getAttribute('aria-label') || '';
            status.textContent = `Слайд ${index + 1} из ${slides.length}. ${alt}`;
            syncVideos();
        }

        prev.addEventListener('click', () => goTo(index - 1));
        next.addEventListener('click', () => goTo(index + 1));

        carousel.addEventListener('keydown', (event) => {
            const targets = {
                ArrowLeft: index - 1,
                ArrowRight: index + 1,
                Home: 0,
                End: slides.length - 1
            };
            if (!Object.hasOwn(targets, event.key)) return;
            event.preventDefault();
            goTo(targets[event.key]);
        });

        // Measure the actual rendered slide position, even during a snap animation.
        function measure() {
            const first = slides[0].getBoundingClientRect();
            const second = slides[1].getBoundingClientRect();
            const view = viewport.getBoundingClientRect();
            const trackRect = track.getBoundingClientRect();
            // Distance between slide centers also handles desktop/mobile screenshot pairs.
            const step = (second.left + second.width / 2) - (first.left + first.width / 2);
            const position = step > 0
                ? (view.left + view.width / 2 - first.left - first.width / 2) / step
                : index;
            const centerOffset = trackRect.left + view.width / 2 - first.left - first.width / 2;
            return { step, position: clamp(position), centerOffset };
        }

        function moveTo(position) {
            gesture.position = clamp(position);
            const x = gesture.centerOffset - gesture.position * gesture.step;
            // Directly move the track on every pointer event without a transition.
            track.style.setProperty('transform', `translateX(${x}px)`);
        }

        function updateGesture(event) {
            const dx = event.clientX - gesture.x;
            const dy = event.clientY - gesture.y;

            gesture.maxDistance = Math.max(gesture.maxDistance, Math.abs(dx), Math.abs(dy));

            // A mouse drag follows horizontal movement immediately. Touch retains
            // directional locking so vertical page scrolling keeps working.
            if (!gesture.axis) {
                if (gesture.pointerType === 'mouse' && Math.abs(dx) >= 2) {
                    gesture.axis = 'x';
                } else if (gesture.pointerType !== 'mouse' &&
                           Math.max(Math.abs(dx), Math.abs(dy)) >= 6) {
                    gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
                }
            }

            if (gesture.axis === 'x') {
                moveTo(gesture.startPosition - dx / gesture.step);
            }

            return { dx, dy };
        }

        viewport.addEventListener('pointerdown', (event) => {
            if (gesture || !event.isPrimary || event.button !== 0 ||
                event.target.closest('[data-video-toggle]')) return;
            const { step, position, centerOffset } = measure();
            if (step <= 0) return;

            gesture = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                time: event.timeStamp,
                slide: event.target.closest('[data-carousel-slide]'),
                step,
                centerOffset,
                pointerType: event.pointerType,
                maxDistance: 0,
                startPosition: position,
                position,
                axis: null
            };

            // Freeze an in-progress snap at its current visual position.
            carousel.classList.add('is-dragging');
            track.style.setProperty('transition', 'none');
            moveTo(position);
            viewport.setPointerCapture(event.pointerId);
        });

        viewport.addEventListener('pointermove', (event) => {
            if (!gesture || gesture.id !== event.pointerId) return;
            if (gesture.pointerType === 'mouse' && !(event.buttons & 1)) {
                cancelGesture(event);
                return;
            }
            updateGesture(event);
        });

        viewport.addEventListener('pointerup', (event) => {
            if (!gesture || gesture.id !== event.pointerId) return;

            const { dx } = updateGesture(event);
            let target = index;

            if (gesture.maxDistance < 8 && gesture.slide) {
                target = slides.indexOf(gesture.slide);
            } else if (gesture.axis === 'x') {
                // Normally snap to the slide that is closest to the viewport center.
                const start = Math.round(gesture.startPosition);
                target = Math.round(gesture.position);

                // Keep short, deliberate flicks useful on both mouse and touch.
                const elapsed = event.timeStamp - gesture.time;
                if (target === start && Math.abs(dx) >= 40 &&
                    elapsed > 0 && elapsed <= 250 && Math.abs(dx) / elapsed >= .4) {
                    target = start + (dx < 0 ? 1 : -1);
                }
            }

            goTo(target);
        });

        function cancelGesture(event) {
            if (!gesture || gesture.id !== event.pointerId) return;
            goTo(gesture.axis === 'x' ? gesture.position : index);
        }

        viewport.addEventListener('pointercancel', cancelGesture);
        viewport.addEventListener('lostpointercapture', cancelGesture);

        window.addEventListener('resize', () => {
            if (gesture) goTo(index);
        });

        window.addEventListener('blur', () => {
            if (gesture) goTo(gesture.axis === 'x' ? gesture.position : index);
        });

        goTo(0);
        carousel.classList.add('is-ready');
    });
})();
