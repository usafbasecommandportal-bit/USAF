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
  var FALLBACK_VIDEO = 'https://d34w7g4gy10iej.cloudfront.net/video/2104/DOD_108288378/DOD_108288378-1280x720-2765k.mp4';
  var DVIDS_PAGE = 'https://www.dvidshub.net/video/791123/we-airpower-feat-csaf-gen-cq-brown-jr-video-series-official-trailer';

  document.querySelectorAll('.video-stream-link').forEach(function (link) {
    link.href = VIDEO_SOURCE;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  });

  var player = document.querySelector('.video-player');
  if (player) {
    player.setAttribute('data-hls', VIDEO_SOURCE);
    var video = player.querySelector('video');
    var source = player.getAttribute('data-hls');
    if (video && source) {
      if (window.Hls && Hls.isSupported()) {
        var hls = new Hls({ autoStartLoad: true });
        window.__missionHls = hls;
        window.__hlsErrors = [];
        var hlsRetries = 0;
        var fallbackStarted = false;
        hls.loadSource(source);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, function (event, data) {
          if (window.__hlsErrors) window.__hlsErrors.push(data);
          if (!data || !data.fatal) return;

          var note = player.querySelector('.video-error-note');
          if (!note) {
            note = document.createElement('p');
            note.className = 'video-caption video-error-note';
            player.appendChild(note);
          }

          if (hlsRetries < 1 && (data.type === Hls.ErrorTypes.NETWORK_ERROR || data.type === Hls.ErrorTypes.MSE_ERROR)) {
            hlsRetries++;
            note.textContent = 'The video is retrying to load…';
            hls.startLoad();
            return;
          }

          if (fallbackStarted) {
            note.textContent = 'The video could not be loaded. ';
            var link = document.createElement('a');
            link.href = DVIDS_PAGE;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = 'Watch it on DVIDS';
            note.appendChild(link);
            return;
          }

          fallbackStarted = true;
          note.textContent = 'The HLS stream could not be loaded. Playing the direct video fallback…';
          video.src = FALLBACK_VIDEO;
          video.load();
          video.addEventListener('error', function onVideoError() {
            video.removeEventListener('error', onVideoError);
            note.textContent = 'The video could not be loaded. ';
            var fallbackLink = document.createElement('a');
            fallbackLink.href = DVIDS_PAGE;
            fallbackLink.target = '_blank';
            fallbackLink.rel = 'noopener noreferrer';
            fallbackLink.textContent = 'Watch it on DVIDS';
            note.appendChild(fallbackLink);
          }, {once: true});
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = source;
      } else {
        player.classList.add('has-error');
        var fallback = document.createElement('p');
        fallback.className = 'video-caption';
        fallback.textContent = 'This browser cannot play the HLS stream. Use a modern browser or the direct stream link.';
        player.appendChild(fallback);
      }
    }
  }
})();
