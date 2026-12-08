/* Fantasm ad library: fetch the manifest, build the wall, keep only visible
   videos decoding. Check marks and the hide-checked filter save in this
   browser. The only UI motion is a 100ms control transition, switched off
   under prefers-reduced-motion. */
(function () {
  'use strict';

  var grid = document.getElementById('grid');
  var empty = document.getElementById('empty');
  var error = document.getElementById('error');
  var retry = document.getElementById('retry');
  var count = document.getElementById('ad-count');
  var topbar = document.querySelector('.topbar');
  var checkedStatus = document.getElementById('checked-status');
  var checkedCount = document.getElementById('checked-count');
  var hideBtn = document.getElementById('hide-checked');
  var hideLabel = document.getElementById('hide-checked-label');
  var hideIcon = hideBtn.querySelector('svg');
  var filteredEmpty = document.getElementById('filtered-empty');
  var showChecked = document.getElementById('show-checked');
  var pauseBtn = document.getElementById('pause-all');
  var pauseLabel = pauseBtn.querySelector('.pause-label');
  var pauseIcon = pauseBtn.querySelector('svg');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var STORAGE_KEY = 'fantasm-tonysite-checked-v1';
  var STORAGE_KEY_HIDE = 'fantasm-tonysite-hide-checked-v1';

  var DOWNLOAD_ICON =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>';

  var CHECK_ICON =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M20 6 9 17l-5-5"/></svg>';

  var EYE_OFF_PATHS =
    '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/>' +
    '<path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/>' +
    '<path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/>' +
    '<path d="m2 2 20 20"/>';

  var EYE_PATHS =
    '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/>' +
    '<circle cx="12" cy="12" r="3"/>';

  var PAUSE_PATHS =
    '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';

  var PLAY_PATHS = '<path d="m6 3 14 9-14 9V3z"/>';

  var pausedAll = reduceMotion.matches;
  var ads = [];
  var tiles = new Map();
  var checked = new Set();
  var hideChecked = false;

  try {
    var saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) {
      saved.forEach(function (id) {
        if (typeof id === 'string') checked.add(id);
      });
    }
  } catch (e) {
    // Private mode or a disabled store: checks live for this page load only.
  }

  try {
    hideChecked = window.localStorage.getItem(STORAGE_KEY_HIDE) === '1';
  } catch (e) {
    // Nothing saved; start with every ad visible.
  }

  function saveChecked() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(checked)));
    } catch (e) {
      // Nothing to save to; the in-memory state still works for this visit.
    }
  }

  function saveHideChecked() {
    try {
      window.localStorage.setItem(STORAGE_KEY_HIDE, hideChecked ? '1' : '0');
    } catch (e) {
      // Nothing to save to.
    }
  }

  function updateCheckedStatus() {
    var total = checked.size;
    checkedStatus.hidden = total === 0;
    checkedCount.textContent = String(total);
    topbar.classList.toggle('has-checks', total > 0);
  }

  function updateHideButton() {
    hideBtn.disabled = checked.size === 0 && !hideChecked;
    hideBtn.setAttribute('aria-pressed', hideChecked ? 'true' : 'false');
    hideBtn.setAttribute('aria-label', hideChecked ? 'Show checked ads' : 'Hide checked ads');
    hideLabel.textContent = hideChecked ? 'Show Checked' : 'Hide Checked';
    hideIcon.innerHTML = hideChecked ? EYE_PATHS : EYE_OFF_PATHS;
    hideBtn.title = hideChecked
      ? 'Show checked ads'
      : checked.size === 0
        ? 'No checked ads yet'
        : 'Hide checked ads';
  }

  function updateVisibility() {
    if (!ads.length) {
      filteredEmpty.hidden = true;
      return;
    }
    var visible = 0;
    tiles.forEach(function (tile, id) {
      var hide = hideChecked && checked.has(id);
      tile.hidden = hide;
      if (!hide) visible += 1;
    });
    filteredEmpty.hidden = !(hideChecked && visible === 0);
    grid.hidden = visible === 0;
  }

  function setHideChecked(next) {
    hideChecked = next;
    saveHideChecked();
    updateHideButton();
    updateVisibility();
  }

  function checkLabel(ad, on) {
    return (on ? 'Unmark ' : 'Mark ') + (ad.title || 'this ad') + (on ? '' : ' as checked');
  }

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

  function toggleChecked(ad, article, button) {
    if (checked.has(ad.id)) {
      checked.delete(ad.id);
    } else {
      checked.add(ad.id);
    }
    saveChecked();
    var on = checked.has(ad.id);
    article.classList.toggle('is-checked', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.setAttribute('aria-label', checkLabel(ad, on));
    button.title = on ? 'Checked' : 'Mark as checked';
    updateCheckedStatus();
    updateHideButton();
    updateVisibility();
  }

  function make(ad) {
    var article = document.createElement('article');
    article.className = 'tile';
    article.dataset.id = ad.id;
    article.setAttribute('aria-label', ad.title || 'Ad');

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

    var on = checked.has(ad.id);
    if (on) article.classList.add('is-checked');

    var check = document.createElement('button');
    check.type = 'button';
    check.className = 'tile-control check';
    check.innerHTML = CHECK_ICON;
    check.setAttribute('aria-pressed', on ? 'true' : 'false');
    check.setAttribute('aria-label', checkLabel(ad, on));
    check.title = on ? 'Checked' : 'Mark as checked';
    check.addEventListener('click', function () {
      toggleChecked(ad, article, check);
    });

    var download = document.createElement('a');
    download.className = 'tile-control dl';
    download.href = ad.download || ad.src;
    download.setAttribute(
      'download',
      ad.filename || (ad.download || ad.src).split('/').pop()
    );
    download.setAttribute('aria-label', 'Download ' + (ad.title || 'this ad') + ' (MP4)');
    download.title = 'Download ' + (ad.title || 'this ad') + ' (MP4)';
    download.innerHTML = DOWNLOAD_ICON;

    media.append(video, check, download);
    article.append(media);
    return article;
  }

  function render() {
    io.disconnect();
    grid.replaceChildren();
    tiles.clear();

    var ids = new Set(
      ads.map(function (ad) {
        return ad.id;
      })
    );
    var stale = false;
    Array.from(checked).forEach(function (id) {
      if (!ids.has(id)) {
        checked.delete(id);
        stale = true;
      }
    });
    if (stale) saveChecked();
    updateCheckedStatus();
    updateHideButton();

    if (!ads.length) {
      grid.hidden = true;
      error.hidden = true;
      empty.hidden = false;
      filteredEmpty.hidden = true;
      count.textContent = '0 ads';
      return;
    }

    empty.hidden = true;
    error.hidden = true;
    filteredEmpty.hidden = true;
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
    updateVisibility();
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
        filteredEmpty.hidden = true;
        count.textContent = '';
        checkedStatus.hidden = true;
        topbar.classList.remove('has-checks');
        hideBtn.disabled = true;
      });
  }

  hideBtn.addEventListener('click', function () {
    setHideChecked(!hideChecked);
  });

  showChecked.addEventListener('click', function () {
    setHideChecked(false);
  });

  pauseBtn.addEventListener('click', function () {
    setPaused(!pausedAll);
  });

  retry.addEventListener('click', load);

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener('change', function (event) {
      if (event.matches) setPaused(true);
    });
  }

  setHideChecked(hideChecked);
  setPaused(pausedAll);
  load();
})();
