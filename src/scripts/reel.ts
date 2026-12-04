// Home hero. A silent loop fills it (hero in src/data/site.ts). "Play reel"
// plays the reel over that loop, from the top, with sound, and the button
// becomes "Stop". Stop, the end of the reel, or scrolling the hero out of view
// returns to the loop. Vimeo's controls never show.
//
// The reel's player loads on the first click only, so the home page opens
// without it. Until the reel is actually playing, the loop stays on screen
// with a loading line (Showreel.astro), so there is no black frame.
//
// Two ways to play the reel, picked by what the hero's reel layer holds:
// - the Vimeo player (<iframe>): a background embed, unmuted through Vimeo's
//   player API. Works in desktop browsers. iPhones and iPads refuse sound
//   started this way, so there Play reel stays a plain link to the reel's page
//   (reel.href), where it plays with sound and controls. A desktop browser
//   that refuses goes there too.
// - a direct file (<video>, from reel.file in src/data/site.ts): the click
//   itself unlocks sound, so it works in every browser, iPhones included.
import type Player from '@vimeo/player';
import { isIOS } from './ios';

interface Driver { play(): void; stop(): void }

const hero = document.querySelector<HTMLElement>('[data-reel]');
if (hero) setup(hero);

function setup(hero: HTMLElement) {
  const toggle = hero.querySelector<HTMLAnchorElement>('[data-reel-toggle]')!;
  const label = toggle.querySelector('span')!;
  const loop = hero.querySelector<HTMLVideoElement>(':scope > video')!;
  const layer = hero.querySelector<HTMLElement>('[data-reel-layer]')!;
  let playing = false;

  function set(on: boolean) {
    playing = on;
    hero.classList.toggle('playing', on);
    label.textContent = on ? 'Stop' : 'Play reel';
    toggle.setAttribute('aria-pressed', String(on));
  }

  // The reel is on screen and moving: fade it in and rest the loop under it
  function shown() {
    if (!playing || hero.classList.contains('reel-on')) return;
    hero.classList.add('reel-on');
    loop.pause();
  }

  function stop() {
    if (!playing) return;
    set(false);
    hero.classList.remove('reel-on');
    loop.play().catch(() => {});
    driver.stop();
  }

  const file = layer.querySelector('video');
  // iOS can't unmute the Vimeo player: leave the link alone, it opens the reel's page
  if (!file && isIOS()) return;

  const driver = file
    ? fileDriver(file, shown, stop)
    : vimeoDriver(layer.querySelector('iframe')!, shown, stop, () => location.assign(toggle.href));

  toggle.setAttribute('role', 'button');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('click', (e) => {
    e.preventDefault();
    if (playing) return stop();
    set(true);
    driver.play();
  });
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) stop();
  }).observe(hero);
}

// `shown` is called once the reel is playing; `done` when it ends or the
// browser refuses to play it with sound.

function fileDriver(video: HTMLVideoElement, shown: () => void, done: () => void): Driver {
  video.addEventListener('playing', shown);
  video.addEventListener('ended', done);
  return {
    play() {
      video.currentTime = 0;
      video.muted = false;
      video.volume = 1;
      video.play().catch(done);
    },
    stop() {
      video.pause();
    },
  };
}

// `refused` (Vimeo only): play() was rejected, so open the reel's page instead.
function vimeoDriver(iframe: HTMLIFrameElement, shown: () => void, done: () => void, refused: () => void): Driver {
  let player: Promise<Player> | undefined;
  let active = false;
  let last = 0;
  const quiet = (p: Promise<unknown>) => p.catch(() => {});

  // Loaded on first click only: Vimeo's library, then the reel's player
  const get = () =>
    (player ??= import('@vimeo/player').then(({ default: VimeoPlayer }) => {
      iframe.src = iframe.dataset.src!;
      const p = new VimeoPlayer(iframe);
      // Paused by the browser (sound refused): back to the loop
      p.on('pause', () => active && done());
      // The embed loops, so the end of the reel shows up as time jumping back to the start
      p.on('timeupdate', ({ seconds }) => {
        if (!active) return;
        if (seconds + 1 < last) return done();
        if (seconds >= last + 2) return; // a stale time from before the restart
        last = seconds;
        if (seconds > 0) shown();
      });
      return p;
    }));

  return {
    play() {
      active = true;
      last = 0;
      get().then((p) => {
        // Fire and forget: background embeds don't always answer every call
        quiet(p.setCurrentTime(0));
        quiet(p.setMuted(false));
        quiet(p.setVolume(1));
        p.play().catch(() => { done(); refused(); });
      }, done);
    },
    stop() {
      active = false;
      get().then((p) => quiet(p.pause()), () => {});
    },
  };
}
