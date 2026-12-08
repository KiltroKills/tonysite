/* Fantasm ad library: fetch the manifest, build the wall, keep only visible
   videos decoding. Videos are the content; the only UI motion is a 100ms
   opacity change on the download control, and it is switched off under
   prefers-reduced-motion. */
(function () {
  'use strict';

  var grid = document.getElementById('grid');
  var empty = document.getElementById('empty');
  var error = document.getElementById('error');
  var retry = document.getElementById('retry');
  var count = document.getElementById('ad-count');
  var pauseBtn = document.getElementById('pause-all');
  var pauseLabel = pauseBtn.querySelector('.pause-label');
  var pauseIcon = pauseBtn.querySelector('svg');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var DOWNLOAD_ICON =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>';

  var PAUSE_PATHS =
    '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';

  var PLAY_PATHS = '<path d="m6 3 14 9-14 9V3z"/>';

  var pausedAll = reduceMotion.matches;
  var ads = [];
  var tiles = new Map();

  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        var video = entry.target.querySelector('video');
        if (!video) return;
        if (entry.isIntersecting) {
          if (!pausedAll) {
            if (!video.getAttribute('src')) video.src = video.dataset.src;
            var played = video.play();
            if (played && played.catch) played.catch(function () {});
          }
        } else if (!video.paused) {
          video.pause();
        }
      });
    },
    { rootMargin: '30% 0px' }
  );

  function isVisible(el) {
    var rect = el.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < window.innerHeight;
  }

  function setPaused(paused) {
    pausedAll = paused;
    pauseLabel.textContent = paused ? 'Play all' : 'Pause all';
    pauseBtn.setAttribute('aria-label', paused ? 'Play all ads' : 'Pause all ads');
    pauseIcon.innerHTML = paused ? PLAY_PATHS : PAUSE_PATHS;

    var videos = grid.querySelectorAll('video');
    for (var i = 0; i < videos.length; i += 1) {
      var video = videos[i];
      if (paused) {
        video.pause();
      } else if (isVisible(video)) {
        if (!video.getAttribute('src')) video.src = video.dataset.src;
        var played = video.play();
        if (played && played.catch) played.catch(function () {});
      }
    }
  }

  function toggleSound(video) {
    var turningOn = video.muted;
    var videos = grid.querySelectorAll('video');
    for (var i = 0; i < videos.length; i += 1) {
      videos[i].muted = true;
    }
    video.muted = !turningOn;
    video.setAttribute(
      'aria-label',
      turningOn
        ? 'Mute ' + video.dataset.title
        : 'Play ' + video.dataset.title + ' with sound'
    );
    if (turningOn) {
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      var played = video.play();
      if (played && played.catch) played.catch(function () {});
    }
  }

  function makeMeta(ad) {
    var meta = document.createElement('p');
    meta.className = 'meta';
    var parts = [];
    if (ad.seconds) parts.push(Math.round(ad.seconds) + ' s');
    if (ad.width && ad.height) parts.push(ad.width + ' × ' + ad.height);
    if (ad.added) parts.push(dateLabel(ad.added));
    if (!parts.length) {
      meta.hidden = true;
      return meta;
    }
    parts.forEach(function (text) {
      var span = document.createElement('span');
      span.textContent = text;
      meta.append(span);
    });
    return meta;
  }

  function dateLabel(iso) {
    var d = new Date(iso + 'T12:00:00');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function make(ad) {
    var article = document.createElement('article');
    article.className = 'tile';
    article.dataset.id = ad.id;

    var media = document.createElement('div');
    media.className = 'tile-media';
    media.style.setProperty('--ar', (ad.width || 1) + ' / ' + (ad.height || 1));

    var video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'none';
    video.tabIndex = 0;
    video.dataset.src = ad.src || ad.download;
    video.dataset.title = ad.title || 'this ad';
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('role', 'button');
    video.setAttribute('aria-label', 'Play ' + (ad.title || 'this ad') + ' with sound');
    video.setAttribute('title', 'Play with sound');
    if (ad.poster) video.poster = ad.poster;
    video.addEventListener('click', function () {
      toggleSound(video);
    });
    video.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleSound(video);
      }
    });

    var download = document.createElement('a');
    download.className = 'dl';
    download.href = ad.download || ad.src;
    download.setAttribute(
      'download',
      ad.filename || (ad.download || ad.src).split('/').pop()
    );
    download.setAttribute('aria-label', 'Download ' + (ad.title || 'this ad') + ' (MP4)');
    download.title = 'Download ' + (ad.title || 'this ad') + ' (MP4)';
    download.innerHTML = DOWNLOAD_ICON;

    var caption = document.createElement('div');
    caption.className = 'tile-caption';
    var titleEl = document.createElement('h2');
    titleEl.className = 'tile-title';
    titleEl.textContent = ad.title || 'Untitled ad';
    caption.append(titleEl, makeMeta(ad));

    media.append(video, download);
    article.append(media, caption);
    return article;
  }

  function render() {
    io.disconnect();
    grid.replaceChildren();
    tiles.clear();

    if (!ads.length) {
      grid.hidden = true;
      error.hidden = true;
      empty.hidden = false;
      count.textContent = '0 ads';
      return;
    }

    empty.hidden = true;
    error.hidden = true;
    grid.hidden = false;
    count.textContent = ads.length === 1 ? '1 ad' : ads.length + ' ads';

    var fragment = document.createDocumentFragment();
    ads.forEach(function (ad) {
      var tile = make(ad);
      tiles.set(ad.id, tile);
      fragment.append(tile);
    });
    grid.append(fragment);
    tiles.forEach(function (tile) {
      io.observe(tile);
    });
  }

  function load() {
    error.hidden = true;
    empty.hidden = true;
    fetch('ads.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('manifest is not a list');
        ads = data.filter(function (ad) {
          return ad && ad.id && (ad.src || ad.download);
        });
        render();
      })
      .catch(function () {
        io.disconnect();
        grid.replaceChildren();
        grid.hidden = true;
        tiles.clear();
        empty.hidden = true;
        error.hidden = false;
        count.textContent = '';
      });
  }

  pauseBtn.addEventListener('click', function () {
    setPaused(!pausedAll);
  });

  retry.addEventListener('click', load);

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener('change', function (event) {
      if (event.matches) setPaused(true);
    });
  }

  setPaused(pausedAll);
  load();
})();
