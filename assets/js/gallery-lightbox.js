(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.photo-grid .photo-card, .photo-feature'));
  if (!cards.length) return;

  var items = cards.map(function (card) {
    var img = card.querySelector('img');
    var cap = card.querySelector('figcaption');
    return {
      src: img ? img.getAttribute('src') : '',
      alt: img ? img.getAttribute('alt') : '',
      caption: cap ? cap.textContent.trim() : (img ? img.getAttribute('alt') : '')
    };
  }).filter(function (item) { return Boolean(item.src); });

  var overlay = document.createElement('div');
  overlay.className = 'lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Photo viewer');
  overlay.hidden = true;
  overlay.innerHTML =
    '<button type="button" class="lightbox-close" aria-label="Close photo viewer">&times;</button>' +
    '<button type="button" class="lightbox-nav lightbox-prev" aria-label="Previous photo">&#8249;</button>' +
    '<figure class="lightbox-figure"><img alt=""><figcaption></figcaption></figure>' +
    '<button type="button" class="lightbox-nav lightbox-next" aria-label="Next photo">&#8250;</button>';
  document.body.appendChild(overlay);

  var lbImg = overlay.querySelector('img');
  var lbCap = overlay.querySelector('figcaption');
  var btnClose = overlay.querySelector('.lightbox-close');
  var btnPrev = overlay.querySelector('.lightbox-prev');
  var btnNext = overlay.querySelector('.lightbox-next');
  var current = 0;

  function show(index) {
    current = (index + items.length) % items.length;
    var item = items[current];
    lbImg.src = item.src;
    lbImg.alt = item.alt;
    lbCap.textContent = item.caption + ' (' + (current + 1) + ' / ' + items.length + ')';
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function close() {
    overlay.hidden = true;
    document.body.style.overflow = '';
  }

  cards.forEach(function (card, idx) {
    var img = card.querySelector('img');
    if (!img) return;
    img.style.cursor = 'zoom-in';
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.addEventListener('click', function () { show(idx); });
    img.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        show(idx);
      }
    });
  });

  btnClose.addEventListener('click', close);
  btnPrev.addEventListener('click', function () { show(current - 1); });
  btnNext.addEventListener('click', function () { show(current + 1); });
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', function (e) {
    if (overlay.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
})();
