const root = document.documentElement;
const invitation = document.querySelector('.invitation');
const openButton = document.querySelector('.open-invitation');
const musicButton = document.querySelector('.music-toggle');
const music = document.querySelector('#music');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const details = document.querySelector('#invitation-details');
const guestNames = document.querySelector('#guest-names');

root.classList.replace('no-js', 'js');

function syncMusicButton() {
  const playing = !music.paused && !music.ended && !music.error;
  musicButton.textContent = playing ? 'Выключить музыку' : 'Включить музыку';
  musicButton.setAttribute('aria-pressed', String(playing));
}

for (const event of ['play', 'playing', 'pause', 'ended', 'error']) {
  music.addEventListener(event, syncMusicButton);
}

function playMusic() {
  music.play().catch(syncMusicButton);
}

let effectsContext;
function prepareEffects() {
  if (reduceMotion.matches) return;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return;
  try {
    effectsContext ??= new AudioEngine();
    if (effectsContext.state !== 'running') effectsContext.resume().catch(() => {});
  } catch {
    // The effect is optional when the browser cannot start a second audio stream.
  }
}

function playGlassChime() {
  if (music.paused || music.muted || document.hidden || reduceMotion.matches ||
      effectsContext?.state !== 'running') return;
  const start = effectsContext.currentTime;
  const tones = [
    { frequency: 1167, level: .037, duration: .47 },
    { frequency: 1748, level: .016, duration: .31 },
    { frequency: 2415, level: .008, duration: .19 }
  ];
  for (const { frequency, level, duration } of tones) {
    const tone = effectsContext.createOscillator();
    const envelope = effectsContext.createGain();
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + .008);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    tone.connect(envelope).connect(effectsContext.destination);
    tone.start(start);
    tone.stop(start + duration);
  }
}

musicButton.addEventListener('click', () => {
  if (!music.paused) {
    music.pause();
    return;
  }
  playMusic();
  prepareEffects();
});

function inViewport(element) {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 42 && top < window.innerHeight - 42;
}

function reveal(target, passed) {
  target.classList.toggle('reveal-passed', passed);
  target.classList.add('is-visible');

  if ('paperEntry' in target.dataset) target.closest('.welcome').classList.add('paper-arrived');
  if ('velvetEntry' in target.dataset && !passed) {
    target.closest('.velvet-sections').classList.add('velvet-arrived');
  }

  const step = target.dataset.step;
  if (!step) return;
  target.closest('.programme-events').classList.add('step-' + step);
  if (step === '1' && !passed) {
    window.setTimeout(() => {
      if (inViewport(target)) playGlassChime();
    }, 960);
  }
}

function startReveal() {
  const items = [...details.querySelectorAll('.reveal, .star, [data-settle], [data-paper-entry]')];
  const endingItems = [...details.querySelectorAll('[data-ending-reveal]')];
  const endingTitle = details.querySelector('#ending-title');
  const endingSignature = details.querySelector('#ending-signature');
  const sequence = new Map(items.map(item => [
    item,
    {
      previous: item.dataset.revealAfter ? document.getElementById(item.dataset.revealAfter) : null,
      gap: Number(item.dataset.revealGap || 0)
    }
  ]));
  const entered = new Set();
  const shownAt = new WeakMap();
  let observer;
  let edgeObserver;
  let endingObserver;
  let timer;
  let topInset = 0;

  function show(item, passed = false) {
    if (shownAt.has(item)) return;
    shownAt.set(item, passed ? -Infinity : performance.now());
    entered.delete(item);
    observer?.unobserve(item);
    edgeObserver?.unobserve(item);
    reveal(item, passed);
  }

  function showPassed(item) {
    if (shownAt.has(item)) return;
    const previous = sequence.get(item).previous;
    if (previous) showPassed(previous);
    show(item, true);
  }

  function flush() {
    window.clearTimeout(timer);
    let nextAt = Infinity;
    let progressed = false;
    for (const item of entered) {
      if (!inViewport(item)) continue;
      const { previous, gap } = sequence.get(item);
      if (previous && !shownAt.has(previous)) {
        const { bottom, height } = previous.getBoundingClientRect();
        if (bottom > Math.max(42, topInset + height * .16)) continue;
        showPassed(previous);
        progressed = true;
      }
      const due = previous ? shownAt.get(previous) + gap : -Infinity;
      if (due > performance.now()) {
        nextAt = Math.min(nextAt, due);
        continue;
      }
      show(item);
      progressed = true;
    }
    if (!entered.size) return;
    if (progressed) queueMicrotask(flush);
    else if (Number.isFinite(nextAt)) timer = window.setTimeout(flush, Math.max(0, nextAt - performance.now()));
  }

  function observe() {
    observer?.disconnect();
    edgeObserver?.disconnect();
    endingObserver?.disconnect();
    window.clearTimeout(timer);
    entered.clear();
    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      root.classList.remove('motion');
      items.forEach(showPassed);
      return;
    }

    const ahead = Math.round(window.innerHeight * .17);
    topInset = Math.round(window.innerHeight * .035);
    root.classList.add('motion');
    const updateVisibility = entries => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        if (isIntersecting && intersectionRatio >= .16) entered.add(target);
        else entered.delete(target);
      }
      flush();
    };
    observer = new IntersectionObserver(updateVisibility, {
      rootMargin: '-' + topInset + 'px 0px -' + ahead + 'px 0px',
      threshold: .16
    });
    edgeObserver = new IntersectionObserver(updateVisibility, {
      rootMargin: '-' + topInset + 'px 0px -' + topInset + 'px 0px',
      threshold: .16
    });
    for (const item of items) {
      if (shownAt.has(item) || item.hasAttribute('data-ending-reveal')) continue;
      (item.closest('.ending') || item.matches('.banquet') ? edgeObserver : observer).observe(item);
    }

    // Either text line can enter first when guests flick straight to the bottom.
    if (!shownAt.has(endingSignature)) {
      endingObserver = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        endingObserver.disconnect();
        endingItems.forEach(item => show(item));
      });
      endingObserver.observe(endingTitle);
      endingObserver.observe(endingSignature);
    }
  }

  observe();
  window.addEventListener('resize', observe);
  reduceMotion.addEventListener?.('change', observe);
  details.addEventListener('focusin', ({ target }) => {
    const item = target.closest('.reveal');
    if (!item || shownAt.has(item)) return;
    showPassed(item);
    flush();
  });
}

guestNames.addEventListener('input', () => {
  guestNames.style.height = '';
  guestNames.style.height = guestNames.scrollHeight + 1 + 'px';
});

openButton.addEventListener('click', () => {
  const keyboard = openButton.matches(':focus-visible');
  playMusic();
  prepareEffects();
  invitation.classList.add('is-open');
  openButton.setAttribute('aria-expanded', 'true');
  openButton.disabled = true;
  musicButton.disabled = false;
  startReveal();
  if (keyboard) musicButton.focus({ preventScroll: true });
}, { once: true });
