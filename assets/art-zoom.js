// Hover magnifier for the painting on the portrait and original pages (see art-zoom.css).
// Desktop: hover to magnify under the cursor. Touch: tap to magnify, drag to look around, tap again to zoom out.
// The full-size image is only loaded the first time someone zooms in.
(function () {
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Where the mouse was last seen, so a picture that grows under a still cursor doesn't zoom by itself
  var mouseX = -1, mouseY = -1;
  document.addEventListener('mousemove', function (e) { mouseX = e.clientX; mouseY = e.clientY; }, true);

  function setup(box) {
    var img = box.querySelector('img');
    var hint = box.querySelector('.zoom-hint');
    if (hint) hint.textContent = canHover ? 'Hover to magnify' : 'Tap to magnify';

    function loadFull() {
      var full = box.dataset.full;
      if (!full || box.dataset.loaded === full) return;
      box.dataset.loaded = full;
      var pre = new Image();
      pre.onload = function () { if (box.dataset.full === full) img.src = full; };
      pre.src = full;
    }
    function aim(x, y) {
      var r = box.getBoundingClientRect();
      var px = Math.min(100, Math.max(0, (x - r.left) / r.width * 100));
      var py = Math.min(100, Math.max(0, (y - r.top) / r.height * 100));
      img.style.transformOrigin = px + '% ' + py + '%';
    }

    if (canHover) {
      function zoomIn(e) {
        var h = box.holdAt;
        if (h && h[0] === e.clientX && h[1] === e.clientY) return; // cursor hasn't moved since the picture changed
        box.holdAt = null;
        loadFull(); aim(e.clientX, e.clientY); box.classList.add('zoomed');
      }
      box.addEventListener('mouseenter', zoomIn);
      box.addEventListener('mousemove', function (e) { if (box.classList.contains('zoomed')) aim(e.clientX, e.clientY); else zoomIn(e); });
      box.addEventListener('mouseleave', function () { box.classList.remove('zoomed'); });
    } else {
      var sx = 0, sy = 0, moved = false;
      box.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; moved = false; }, { passive: true });
      box.addEventListener('touchmove', function (e) {
        var t = e.touches[0];
        if (Math.abs(t.clientX - sx) > 8 || Math.abs(t.clientY - sy) > 8) moved = true;
        if (box.classList.contains('zoomed')) { e.preventDefault(); aim(t.clientX, t.clientY); }
      }, { passive: false });
      box.addEventListener('touchend', function (e) {
        if (moved) return;
        var t = e.changedTouches[0];
        loadFull(); aim(t.clientX, t.clientY);
        box.classList.toggle('zoomed');
      });
    }
    // Discourage saving the picture with a right-click
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // Switch the picture shown (used by the "views" buttons on the originals pages)
  window.ArtZoom = {
    show: function (box, web, full, alt) {
      box.classList.remove('zoomed');
      box.holdAt = [mouseX, mouseY];
      box.dataset.full = full;
      delete box.dataset.loaded;
      var img = box.querySelector('img');
      img.src = web; if (alt != null) img.alt = alt;
    }
  };

  document.querySelectorAll('.zoom').forEach(setup);
})();
