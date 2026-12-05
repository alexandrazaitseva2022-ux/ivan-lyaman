const root = document.documentElement;
const invitation = document.querySelector('.invitation');
const openButton = document.querySelector('.open-invitation');
const musicButton = document.querySelector('.music-toggle');
const music = document.querySelector('#music');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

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

// The music uses the native player. Web Audio only adds the optional glass chime.
let effectsContext;
function prepareEffects() {
  if (reduceMotion.matches) return;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return;
  try {
    effectsContext ??= new AudioEngine();
    if (effectsContext.state !== 'running') effectsContext.resume().catch(() => {});
  } catch {
    // The animation and music still work without the optional sound.
  }
}

function playGlassChime() {
  if (music.paused || music.muted || reduceMotion.matches || effectsContext?.state !== 'running') return;
  const start = effectsContext.currentTime;
  const tones = [
    { frequency: 1167, level: .033, duration: .47 },
    { frequency: 1748, level: .014, duration: .31 },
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
  return bottom > 0 && top < window.innerHeight;
}

function revealOnScroll() {
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    document.querySelector('.calendar').classList.add('is-visible');
    return;
  }
  root.classList.add('motion');
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('is-visible');
      observer.unobserve(target);
      const step = target.dataset.step;
      if (!step) continue;
      target.closest('.programme-events').classList.add('step-' + step);
      if (step === '1') {
        setTimeout(() => {
          if (inViewport(target)) playGlassChime();
        }, 950);
      }
    }
  }, { rootMargin: '0px 0px -3% 0px', threshold: .12 });

  document.querySelectorAll('#invitation-details .reveal, #invitation-details .star').forEach(item => observer.observe(item));
}

openButton.addEventListener('click', () => {
  playMusic();
  prepareEffects();
  invitation.classList.add('is-open');
  openButton.setAttribute('aria-expanded', 'true');
  openButton.disabled = true;
  musicButton.disabled = false;
  revealOnScroll();
  if (openButton.matches(':focus-visible')) {
    musicButton.focus({ preventScroll: true });
  }
}, { once: true });
