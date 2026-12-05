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

function reveal(target) {
  target.classList.add('is-visible');
  const step = target.dataset.step;
  if (!step) return;
  target.closest('.programme-events').classList.add('step-' + step);
  if (step === '1') {
    window.setTimeout(() => {
      if (inViewport(target)) playGlassChime();
    }, 875);
  }
}

function startReveal() {
  const items = [...details.querySelectorAll('.reveal, .star, [data-settle]')];
  let observer;
  function observe() {
    observer?.disconnect();
    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      root.classList.remove('motion');
      details.querySelector('.calendar').classList.add('is-visible');
      return;
    }
    const ahead = Math.round(window.innerHeight * .17);
    const behind = Math.round(window.innerHeight * .035);
    root.classList.add('motion');
    observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        if (!isIntersecting || intersectionRatio < .16) continue;
        observer.unobserve(target);
        reveal(target);
      }
    }, { rootMargin: '-' + behind + 'px 0px -' + ahead + 'px 0px', threshold: .16 });
    items.filter(item => !item.classList.contains('is-visible')).forEach(item => observer.observe(item));
  }

  observe();
  window.addEventListener('resize', observe);
  reduceMotion.addEventListener?.('change', observe);
  details.addEventListener('focusin', ({ target }) => {
    const item = target.closest('.reveal');
    if (!item || item.classList.contains('is-visible')) return;
    observer?.unobserve(item);
    reveal(item);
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
