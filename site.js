const root = document.documentElement;
const invitation = document.querySelector('.invitation');
const openButton = document.querySelector('.open-invitation');
const musicButton = document.querySelector('.music-toggle');
const music = document.querySelector('#music');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

root.classList.replace('no-js', 'js');

const backgroundLevel = 0.19;
const fadeInSeconds = 3.8;
const fadeOutSeconds = 8;
let audioContext;
let gain;
let volumeFrame;
let musicWanted = false;

function setLevel(level, duration) {
  if (gain) {
    const now = audioContext.currentTime;
    gain.gain.cancelAndHoldAtTime?.(now);
    if (!gain.gain.cancelAndHoldAtTime) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
    }
    gain.gain.linearRampToValueAtTime(level, now + duration);
    return;
  }
  cancelAnimationFrame(volumeFrame);
  const started = performance.now();
  const from = music.volume;
  const animate = (time) => {
    const elapsed = Math.min(1, (time - started) / (duration * 1000));
    music.volume = from + (level - from) * elapsed;
    if (elapsed < 1) volumeFrame = requestAnimationFrame(animate);
  };
  volumeFrame = requestAnimationFrame(animate);
}

function setMusicButton(playing) {
  musicButton.setAttribute('aria-pressed', String(playing));
  musicButton.textContent = playing ? 'Выключить музыку' : 'Включить музыку';
}

function playMusic() {
  musicWanted = true;
  try {
    if (!audioContext && (window.AudioContext || window.webkitAudioContext)) {
      const Context = window.AudioContext || window.webkitAudioContext;
      audioContext = new Context();
      const source = audioContext.createMediaElementSource(music);
      gain = audioContext.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(audioContext.destination);
    }
    audioContext?.resume().catch(() => {});
  } catch {
    gain = null;
  }

  if (!gain) music.volume = 0;

  music.play().then(() => {
    if (!musicWanted) return;
    setMusicButton(true);
    setLevel(backgroundLevel, fadeInSeconds);
  }).catch(() => {
    musicWanted = false;
    setMusicButton(false);
  });
}

let endFadeStarted = false;
music.addEventListener('timeupdate', () => {
  const remaining = music.duration - music.currentTime;
  if (!musicWanted || endFadeStarted || !(remaining > 0 && remaining < fadeOutSeconds)) return;
  endFadeStarted = true;
  setLevel(0, remaining);
});
music.addEventListener('ended', () => {
  musicWanted = false;
  endFadeStarted = false;
  setMusicButton(false);
});
musicButton.addEventListener('click', () => {
  if (!musicWanted) {
    endFadeStarted = false;
    playMusic();
    return;
  }
  musicWanted = false;
  setLevel(0, 0.28);
  setMusicButton(false);
  window.setTimeout(() => {
    if (!musicWanted) music.pause();
  }, 300);
});

function revealOnScroll() {
  if (!('IntersectionObserver' in window) || reduceMotion.matches) {
    document.querySelectorAll('.calendar').forEach((item) => item.classList.add('is-visible'));
    return;
  }
  root.classList.add('motion');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.classList.add('is-visible');
      observer.unobserve(target);
    });
  }, { rootMargin: '0px 0px -36px 0px', threshold: .12 });
  document.querySelectorAll('.reveal, #invitation-details .star').forEach((item) => observer.observe(item));
}

openButton.addEventListener('click', () => {
  playMusic();
  invitation.classList.add('is-open');
  openButton.setAttribute('aria-expanded', 'true');
  openButton.disabled = true;
  musicButton.focus({ preventScroll: true });
  revealOnScroll();
}, { once: true });

const form = document.querySelector('.rsvp-form');
const submitButton = form.querySelector('button');
const result = form.querySelector('.form-result');
let pendingAnswer;
let requestId;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const endpoint = form.getAttribute('action');
  if (!endpoint) {
    result.textContent = 'Прием ответов пока закрыт. Пожалуйста, попробуйте чуть позже.';
    return;
  }
  const data = new FormData(form);
  const names = data.get('names').trim();
  if (!names) {
    result.textContent = 'Пожалуйста, укажите имена гостей.';
    form.querySelector('textarea').focus();
    return;
  }
  data.set('names', names);
  const body = new URLSearchParams(data);
  const answer = body.toString();
  if (pendingAnswer !== answer) requestId = crypto.randomUUID();
  pendingAnswer = answer;
  body.set('requestId', requestId);

  submitButton.disabled = true;
  form.setAttribute('aria-busy', 'true');
  result.textContent = 'Отправляем ответ…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint, { method: 'POST', body, signal: controller.signal });
    const data = await response.json();
    if (!response.ok || data.ok !== true) throw new Error('Ответ не подтвержден');
    form.reset();
    pendingAnswer = undefined;
    result.textContent = 'Спасибо! Мы получили ваш ответ.';
  } catch {
    result.textContent = 'Не удалось подтвердить отправку. Пожалуйста, попробуйте еще раз.';
  } finally {
    clearTimeout(timeout);
    submitButton.disabled = false;
    form.removeAttribute('aria-busy');
  }
});
