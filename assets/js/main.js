(function () {
  'use strict';

  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('primary-nav');

  if (!toggle || !nav) return;

  var desktop = window.matchMedia('(min-width: 1081px)');

  function open() {
    nav.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
  }

  function close() {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', function () {
    if (nav.classList.contains('is-open')) {
      close();
    } else {
      open();
    }
  });

  nav.addEventListener('click', function (event) {
    if (event.target.closest('a')) close();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      close();
      toggle.focus();
    }
  });

  desktop.addEventListener('change', function (event) {
    if (event.matches) close();
  });

  // Video source: change this URL to swap the front-page video.
  // The DVIDS embed key came from the source page; rotate it if the stream is redistributed.
  var VIDEO_SOURCE = 'https://api.dvidshub.net/hls/video/791123.m3u8?api_key=REDACTED';
  var DVIDS_PAGE = 'https://www.dvidshub.net/video/791123/we-airpower-feat-csaf-gen-cq-brown-jr-video-series-official-trailer';

  var band = document.querySelector('.hero-video') || document.querySelector('.video-band') || document.querySelector('.video-player');
  if (band) {
    var video = band.querySelector('video');
    var playButton = band.querySelector('.hero-play') || band.querySelector('.video-band-play');
    var note = band.querySelector('.video-error-note');
    var label = playButton ? playButton.querySelector('.video-band-play-label, .hero-play-label') : null;
    var icon = playButton ? playButton.querySelector('.play-icon') : null;
    var wantsPlay = false;
    var hls = null;
    var hlsRetries = 0;
    var retryTimer = null;

    function showNote(message, linkHref) {
      if (!note) {
        note = document.createElement('p');
        note.className = 'video-caption video-error-note';
        band.appendChild(note);
      }
      note.hidden = false;
      note.textContent = message + ' ';
      if (linkHref) {
        var link = document.createElement('a');
        link.href = linkHref;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Watch it on DVIDS';
        note.appendChild(link);
      }
    }

    function clearNote() {
      if (note) note.hidden = true;
    }

    function setPlayState(playing) {
      if (!playButton || !label) return;
      playButton.classList.toggle('is-playing', playing);
      label.textContent = playing ? 'Pause' : 'Play the mission';
      if (icon) icon.textContent = playing ? '❚❚' : '▶';
      playButton.setAttribute('aria-label', playing ? 'Pause the mission statement' : 'Play the mission statement');
      playButton.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }

    function attemptPlay() {
      if (!video) return;
      var promise = video.play();
      if (promise && promise.catch) {
        promise.catch(function () {
          // If the HLS manifest has not loaded yet, MANIFEST_PARSED will retry.
          if (!hls || hls.media) {
            video.muted = true;
            video.play().catch(function () {
              showNote('The video could not be loaded.', DVIDS_PAGE);
            });
          }
        });
      }
    }

    if (video) {
      if (window.Hls && Hls.isSupported()) {
        hls = new Hls({ autoStartLoad: false });
        window.__missionHls = hls;
        window.__hlsErrors = [];
        hls.loadSource(VIDEO_SOURCE);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, function () {
          clearNote();
          if (wantsPlay) attemptPlay();
        });

        hls.on(Hls.Events.PLAYING, function () {
          setPlayState(true);
        });

        hls.on(Hls.Events.ERROR, function (event, data) {
          if (window.__hlsErrors) window.__hlsErrors.push(data);
          if (!data || !data.fatal) return;

          if (hlsRetries < 1 && (data.type === Hls.ErrorTypes.NETWORK_ERROR || data.type === Hls.ErrorTypes.MSE_ERROR)) {
            hlsRetries++;
            showNote('The video is retrying to load…');
            hls.startLoad();
            retryTimer = setTimeout(function () {
              if (video.readyState < 2) {
                clearTimeout(retryTimer);
                retryTimer = null;
                showNote('The video could not be loaded.', DVIDS_PAGE);
              }
            }, 6000);
            return;
          }

          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = null;
          setPlayState(false);
          showNote('The video could not be loaded.', DVIDS_PAGE);
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = VIDEO_SOURCE;
        video.addEventListener('loadedmetadata', function () {
          if (wantsPlay) attemptPlay();
        });
      } else {
        showNote('This browser cannot play the HLS stream.', DVIDS_PAGE);
      }
    }

    if (playButton) {
      playButton.addEventListener('click', function () {
        if (!video) return;
        if (!video.paused) {
          video.pause();
          return;
        }
        wantsPlay = true;
        if (label) label.textContent = 'Loading…';
        playButton.disabled = false;
        if (hls) hls.startLoad();
        attemptPlay();
      });
    }

    if (video) {
      video.addEventListener('play', function () { setPlayState(true); });
      video.addEventListener('pause', function () { setPlayState(false); });
      video.addEventListener('ended', function () { setPlayState(false); });
    }
  }
})();
