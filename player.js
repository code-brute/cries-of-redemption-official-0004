'use strict';

(function () {
  var allSongs = [];
  var activeQueue = [];
  var currentIndex = -1;
  var currentActiveSong = null;
  var isShuffle = false;
  var repeatMode = 'off';
  var isScrubbing = false;
  var albumsList = [];
  var currentSelectedAlbumId = null;
  var allVideos = [];
  var activeStageVideo = null;
  var activeVideoFilter = 'all';

  var audio = document.getElementById('audio-player');
  var playerSheet = document.getElementById('audio-player-sheet');
  var scrubber = document.getElementById('audio-scrubber');

  function loadSiteData(file) {
    if (window.CORData && typeof window.CORData.load === 'function') {
      return window.CORData.load(file);
    }
    return fetch(file).then(function (res) {
      return res.json();
    });
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) {
      return '00:00';
    }
    var totalSeconds = Math.floor(seconds);
    var mins = Math.floor(totalSeconds / 60);
    var secs = totalSeconds % 60;
    var minStr = String(mins);
    var secStr = String(secs);
    if (mins < 10) {
      minStr = '0' + minStr;
    }
    if (secs < 10) {
      secStr = '0' + secStr;
    }
    return minStr + ':' + secStr;
  }

  function getAlbumTitleById(albumId) {
    for (var i = 0; i < albumsList.length; i++) {
      var alb = albumsList[i];
      var idVal = alb.id || (i + 1);
      if (Number(idVal) === Number(albumId)) {
        return alb.title;
      }
    }
    if (albumsList.length > 0 && albumsList[0].title) {
      return albumsList[0].title;
    }
    return 'A Collection of Singles';
  }

  function updatePlayPauseIcons(isPlaying) {
    var iconMini = document.getElementById('icon-mini-play-pause');
    var iconFull = document.getElementById('icon-play-pause');
    var iconName = 'play_arrow';
    if (isPlaying) {
      iconName = 'pause';
    }
    if (iconMini) {
      iconMini.textContent = iconName;
    }
    if (iconFull) {
      iconFull.textContent = iconName;
    }
  }

  function updateMediaSession(song) {
    if (!('mediaSession' in navigator) || !song) {
      return;
    }
    var artworkSrc = song.artwork || 'assets/images/album-cover.jpg';
    var artistText = 'Cries of Redemption';
    if (song.collaborators) {
      artistText = 'Cries of Redemption (feat. ' + song.collaborators + ')';
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.title,
        artist: artistText,
        album: getAlbumTitleById(song.album_id || 1),
        artwork: [
          { src: artworkSrc, sizes: '512x512', type: 'image/jpeg' }
        ]
      });
    } catch (err) {
      console.warn('[player] MediaMetadata unavailable:', err);
    }
  }

  function highlightActiveSongRow(songTitle) {
    var rows = document.querySelectorAll('.song-row');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var titleEl = row.querySelector('.song-title');
      if (titleEl && titleEl.textContent.trim() === songTitle) {
        row.classList.add('active');
      } else {
        row.classList.remove('active');
      }
    }
  }

  function updatePlayerDisplay(song) {
    if (!song) {
      return;
    }
    var artSrc = song.artwork || 'assets/images/album-cover.jpg';
    var miniTitle = document.getElementById('now-playing-title');
    var miniSub = document.getElementById('now-playing-subtitle');
    var miniArt = document.getElementById('mini-artwork');
    var fullArt = document.getElementById('player-art');
    var fullTitle = document.getElementById('player-title');
    var fullCollab = document.getElementById('player-collab');
    var fullComposer = document.getElementById('player-composer');
    var releaseName = document.getElementById('player-release-name');

    if (miniTitle) {
      miniTitle.textContent = song.title;
    }
    if (miniSub) {
      if (song.collaborators) {
        miniSub.textContent = 'feat. ' + song.collaborators;
      } else {
        miniSub.textContent = 'Cries of Redemption';
      }
    }
    if (miniArt) {
      miniArt.src = artSrc;
    }
    if (fullArt) {
      fullArt.src = artSrc;
    }
    if (fullTitle) {
      fullTitle.textContent = song.title;
    }
    if (fullCollab) {
      if (song.collaborators) {
        fullCollab.textContent = 'feat. ' + song.collaborators;
      } else {
        fullCollab.textContent = 'Cries of Redemption';
      }
    }
    if (fullComposer) {
      var composerName = song.composers || 'Ed Silva';
      fullComposer.textContent = 'Composer: ' + composerName + ' · Cries of Redemption';
    }
    if (releaseName) {
      releaseName.textContent = getAlbumTitleById(song.album_id || 1);
    }

    highlightActiveSongRow(song.title);
    updateMediaSession(song);
    window.dispatchEvent(new CustomEvent('cor:trackchange', { detail: { song: song } }));
  }

  function findSongIndexInQueue(queue, title) {
    var target = String(title || '').trim().toLowerCase();
    for (var i = 0; i < queue.length; i++) {
      if (queue[i] && String(queue[i].title).trim().toLowerCase() === target) {
        return i;
      }
    }
    return -1;
  }

  function loadTrack(song, autoPlay) {
    if (!song || !audio) {
      return;
    }
    currentActiveSong = song;
    var foundIdx = findSongIndexInQueue(activeQueue, song.title);
    if (foundIdx !== -1) {
      currentIndex = foundIdx;
    } else {
      activeQueue = allSongs.slice();
      currentIndex = findSongIndexInQueue(activeQueue, song.title);
    }

    updatePlayerDisplay(song);

    if (audio.getAttribute('data-loaded-src') !== song.file) {
      audio.src = song.file;
      audio.setAttribute('data-loaded-src', song.file);
      if (scrubber) {
        scrubber.value = 0;
      }
      var elapsedEl = document.getElementById('time-elapsed');
      if (elapsedEl) {
        elapsedEl.textContent = '00:00';
      }
      var miniFill = document.getElementById('mini-progress-fill');
      if (miniFill) {
        miniFill.style.width = '0%';
      }
    }

    if (autoPlay) {
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function (err) {
          console.warn('[player] Playback interrupted:', err.message);
        });
      }
    }
  }

  function togglePlayPause() {
    if (!audio) {
      return;
    }
    if (!currentActiveSong && allSongs.length > 0) {
      loadTrack(allSongs[0], true);
      return;
    }
    if (audio.paused) {
      audio.play().catch(function (err) {
        console.warn('[player] Play failed:', err.message);
      });
    } else {
      audio.pause();
    }
  }

  function playNext() {
    if (!activeQueue || activeQueue.length === 0) {
      return;
    }
    if (isShuffle && activeQueue.length > 1) {
      var randomIdx = Math.floor(Math.random() * activeQueue.length);
      if (randomIdx === currentIndex) {
        randomIdx = (currentIndex + 1) % activeQueue.length;
      }
      loadTrack(activeQueue[randomIdx], true);
      return;
    }
    var nextIdx = currentIndex + 1;
    if (nextIdx >= activeQueue.length) {
      nextIdx = 0;
    }
    loadTrack(activeQueue[nextIdx], true);
  }

  function playPrevious() {
    if (!activeQueue || activeQueue.length === 0) {
      return;
    }
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    var prevIdx = currentIndex - 1;
    if (prevIdx < 0) {
      prevIdx = activeQueue.length - 1;
    }
    loadTrack(activeQueue[prevIdx], true);
  }

  function toggleShuffle() {
    isShuffle = !isShuffle;
    var btn = document.getElementById('btn-shuffle');
    if (btn) {
      if (isShuffle) {
        btn.classList.add('is-active');
      } else {
        btn.classList.remove('is-active');
      }
    }
  }

  function cycleRepeat() {
    var btn = document.getElementById('btn-repeat');
    var icon = document.getElementById('icon-repeat');
    if (repeatMode === 'off') {
      repeatMode = 'all';
    } else if (repeatMode === 'all') {
      repeatMode = 'one';
    } else {
      repeatMode = 'off';
    }

    if (btn) {
      if (repeatMode === 'off') {
        btn.classList.remove('is-active');
      } else {
        btn.classList.add('is-active');
      }
    }
    if (icon) {
      if (repeatMode === 'one') {
        icon.textContent = 'repeat_one';
      } else {
        icon.textContent = 'repeat';
      }
    }
  }

  function openPlayerSheet() {
    if (!playerSheet) {
      return;
    }
    playerSheet.classList.add('is-active');
    document.body.style.overflow = 'hidden';
    var closeBtn = document.getElementById('btn-player-close');
    if (closeBtn) {
      closeBtn.focus({ preventScroll: true });
    }
  }

  function closePlayerSheet() {
    if (!playerSheet) {
      return;
    }
    playerSheet.classList.remove('is-active');
    document.body.style.overflow = '';
  }

  function openSongDetails(song) {
    var drawer = document.getElementById('song-details-drawer');
    if (!song || !drawer) {
      return;
    }
    var drawerArtwork = document.getElementById('drawer-artwork');
    var drawerTitle = document.getElementById('drawer-title');
    var drawerComposers = document.getElementById('drawer-composers');
    var drawerCollaborators = document.getElementById('drawer-collaborators');
    var drawerLyrics = document.getElementById('drawer-lyrics');

    if (drawerArtwork) {
      drawerArtwork.src = song.artwork || 'assets/images/album-cover.jpg';
    }
    if (drawerTitle) {
      drawerTitle.textContent = song.title;
    }
    if (drawerComposers) {
      drawerComposers.textContent = song.composers || 'Ed Silva';
    }
    if (drawerCollaborators) {
      drawerCollaborators.textContent = song.collaborators || '—';
    }
    if (drawerLyrics) {
      drawerLyrics.textContent = song.lyrics || 'Lyrics currently unavailable for this track.';
    }

    drawer.classList.add('is-active');
    document.body.style.overflow = 'hidden';
    var closeBtn = document.getElementById('song-details-close');
    if (closeBtn) {
      closeBtn.focus({ preventScroll: true });
    }
  }

  function closeSongDetails() {
    var drawer = document.getElementById('song-details-drawer');
    if (!drawer) {
      return;
    }
    drawer.classList.remove('is-active');
    if (!playerSheet || !playerSheet.classList.contains('is-active')) {
      document.body.style.overflow = '';
    }
  }

  function setupAudioEvents() {
    if (!audio) {
      return;
    }

    audio.addEventListener('play', function () {
      updatePlayPauseIcons(true);
    });

    audio.addEventListener('pause', function () {
      updatePlayPauseIcons(false);
    });

    audio.addEventListener('loadedmetadata', function () {
      if (scrubber && isFinite(audio.duration)) {
        scrubber.max = Math.floor(audio.duration);
      }
      var totalEl = document.getElementById('time-total');
      if (totalEl) {
        totalEl.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('timeupdate', function () {
      if (!isScrubbing && scrubber && isFinite(audio.duration) && audio.duration > 0) {
        scrubber.max = Math.floor(audio.duration);
        scrubber.value = Math.floor(audio.currentTime);
      }
      var elapsedEl = document.getElementById('time-elapsed');
      if (elapsedEl) {
        elapsedEl.textContent = formatTime(audio.currentTime);
      }
      var miniFill = document.getElementById('mini-progress-fill');
      if (miniFill && isFinite(audio.duration) && audio.duration > 0) {
        var pct = (audio.currentTime / audio.duration) * 100;
        miniFill.style.width = pct.toFixed(1) + '%';
      }
    });

    audio.addEventListener('ended', function () {
      if (repeatMode === 'one') {
        audio.currentTime = 0;
        audio.play();
        return;
      }
      if (repeatMode === 'off' && !isShuffle && currentIndex === activeQueue.length - 1) {
        updatePlayPauseIcons(false);
        return;
      }
      playNext();
    });

    if (scrubber) {
      scrubber.addEventListener('input', function () {
        isScrubbing = true;
        var elapsedEl = document.getElementById('time-elapsed');
        if (elapsedEl) {
          elapsedEl.textContent = formatTime(Number(scrubber.value));
        }
      });
      scrubber.addEventListener('change', function () {
        if (audio && isFinite(audio.duration)) {
          audio.currentTime = Number(scrubber.value);
        }
        isScrubbing = false;
      });
    }

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', function () {
          togglePlayPause();
        });
        navigator.mediaSession.setActionHandler('pause', function () {
          togglePlayPause();
        });
        navigator.mediaSession.setActionHandler('previoustrack', function () {
          playPrevious();
        });
        navigator.mediaSession.setActionHandler('nexttrack', function () {
          playNext();
        });
      } catch (err) {
        console.warn('[player] MediaSession handlers unavailable:', err);
      }
    }
  }

  function renderSongList(songs) {
    var songContainer = document.getElementById('song-list');
    var trackCountLabel = document.getElementById('track-count-label');
    if (!songContainer) {
      return;
    }

    if (trackCountLabel) {
      trackCountLabel.textContent = songs.length + ' tracks';
    }

    var fragment = document.createDocumentFragment();
    songs.forEach(function (song, index) {
      var row = document.createElement('div');
      row.className = 'song-row';
      row.setAttribute('data-album-id', String(song.album_id || 1));

      var infoWrap = document.createElement('div');
      infoWrap.className = 'song-info';

      var idxContainer = document.createElement('div');
      idxContainer.className = 'track-index-container';

      var numSpan = document.createElement('span');
      numSpan.className = 'track-number';
      numSpan.textContent = String(index + 1);

      var playIcon = document.createElement('span');
      playIcon.className = 'material-symbols-outlined icon-filled play-icon';
      playIcon.setAttribute('aria-hidden', 'true');
      playIcon.textContent = 'play_arrow';

      idxContainer.appendChild(numSpan);
      idxContainer.appendChild(playIcon);

      var titleSpan = document.createElement('span');
      titleSpan.className = 'song-title';
      titleSpan.textContent = song.title;

      infoWrap.appendChild(idxContainer);
      infoWrap.appendChild(titleSpan);

      var actionsWrap = document.createElement('div');
      actionsWrap.className = 'song-row-actions';

      var infoBtn = document.createElement('button');
      infoBtn.type = 'button';
      infoBtn.className = 'song-info-btn';
      infoBtn.title = 'View credits & lyrics';
      infoBtn.setAttribute('aria-label', 'View credits and lyrics for ' + song.title);

      var infoIcon = document.createElement('span');
      infoIcon.className = 'material-symbols-outlined';
      infoIcon.style.fontSize = '18px';
      infoIcon.setAttribute('aria-hidden', 'true');
      infoIcon.textContent = 'lyrics';
      infoBtn.appendChild(infoIcon);

      infoBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openSongDetails(song);
      });

      var durSpan = document.createElement('span');
      durSpan.className = 'song-duration';
      durSpan.textContent = song.duration || '';

      actionsWrap.appendChild(infoBtn);
      actionsWrap.appendChild(durSpan);

      row.appendChild(infoWrap);
      row.appendChild(actionsWrap);

      row.addEventListener('click', function () {
        loadTrack(song, true);
      });

      fragment.appendChild(row);
    });

    songContainer.innerHTML = '';
    songContainer.appendChild(fragment);
  }

  function filterSongsByAlbum(albumId) {
    currentSelectedAlbumId = albumId;
    var songRows = document.querySelectorAll('.song-row');
    var visibleSongs = [];

    allSongs.forEach(function (song, idx) {
      var row = songRows[idx];
      if (!row) {
        return;
      }
      var songAlbum = song.album_id || 1;
      var matches = !albumId || Number(songAlbum) === Number(albumId);
      if (matches) {
        row.style.display = 'flex';
        visibleSongs.push(song);
      } else {
        row.style.display = 'none';
      }
    });

    if (visibleSongs.length > 0) {
      activeQueue = visibleSongs;
    } else {
      activeQueue = allSongs.slice();
    }

    var albumGrid = document.getElementById('album-grid');
    if (albumGrid) {
      var cards = albumGrid.querySelectorAll('.album-box-card');
      cards.forEach(function (card) {
        if (card.dataset.albumId && Number(card.dataset.albumId) === Number(albumId)) {
          card.classList.add('is-active-album');
        } else {
          card.classList.remove('is-active-album');
        }
      });
    }

    var banner = document.getElementById('album-filter-banner');
    if (!banner) {
      return;
    }

    if (albumId) {
      var albumTitle = getAlbumTitleById(albumId);
      banner.innerHTML = '';

      var labelSpan = document.createElement('span');
      labelSpan.className = 'body-sm-muted';
      labelSpan.textContent = 'Showing: ' + albumTitle + ' (' + visibleSongs.length + ' tracks)';

      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn-secondary';
      clearBtn.style.minHeight = '32px';
      clearBtn.style.padding = '4px 12px';
      clearBtn.style.fontSize = '12px';
      clearBtn.textContent = 'Show All';
      clearBtn.addEventListener('click', function () {
        filterSongsByAlbum(null);
      });

      banner.appendChild(labelSpan);
      banner.appendChild(clearBtn);
      banner.classList.remove('is-hidden');
    } else {
      banner.classList.add('is-hidden');
    }
  }

  function renderAlbums(albums) {
    var albumGrid = document.getElementById('album-grid');
    if (!albumGrid || !albums || albums.length === 0) {
      return;
    }

    var fragment = document.createDocumentFragment();
    albums.forEach(function (album, idx) {
      var col = document.createElement('div');
      if (albums.length === 1) {
        col.className = 'column is-12';
      } else {
        col.className = 'column is-half-tablet is-one-third-desktop';
      }

      var albId = album.id || (idx + 1);
      var card = document.createElement('div');
      card.className = 'album-box-card';
      card.setAttribute('data-album-id', String(albId));
      card.title = 'Click to view album tracks';

      var img = document.createElement('img');
      img.className = 'album-cover-thumb';
      img.src = album.cover || album.cover_url || 'assets/images/album-cover.jpg';
      img.alt = album.title || 'Album Cover';

      var meta = document.createElement('div');
      meta.style.minWidth = '0';

      var titleEl = document.createElement('div');
      titleEl.className = 'album-card-title';
      titleEl.textContent = album.title || 'Untitled Release';

      var subEl = document.createElement('div');
      subEl.className = 'body-sm-muted';
      subEl.textContent = album.subtitle || '';

      meta.appendChild(titleEl);
      meta.appendChild(subEl);

      if (album.year) {
        var yearBadge = document.createElement('span');
        yearBadge.className = 'album-year-badge';
        yearBadge.textContent = String(album.year);
        meta.appendChild(yearBadge);
      }

      card.appendChild(img);
      card.appendChild(meta);

      card.addEventListener('click', function () {
        if (currentSelectedAlbumId === Number(albId)) {
          filterSongsByAlbum(null);
        } else {
          filterSongsByAlbum(Number(albId));
          var songListEl = document.getElementById('song-list');
          if (songListEl) {
            songListEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      });

      col.appendChild(card);
      fragment.appendChild(col);
    });

    albumGrid.innerHTML = '';
    albumGrid.appendChild(fragment);
  }

  function renderPhotos(photos) {
    var photoContainer = document.getElementById('photo-grid');
    if (!photoContainer || !Array.isArray(photos)) {
      return;
    }
    var fragment = document.createDocumentFragment();
    photos.forEach(function (src, idx) {
      var img = document.createElement('img');
      img.src = src;
      img.alt = 'Cries of Redemption Photo ' + (idx + 1);
      img.className = 'photo-thumb';
      img.loading = 'lazy';
      fragment.appendChild(img);
    });
    photoContainer.innerHTML = '';
    photoContainer.appendChild(fragment);
  }

  function classifyVideo(video) {
    var titleLower = String(video.title || '').toLowerCase();
    if (titleLower.indexOf('instrumental') !== -1) {
      return 'instrumental';
    }
    return 'vocal';
  }

  function loadStageVideo(video, autoPlay) {
    if (!video) {
      return;
    }
    activeStageVideo = video;
    var frame = document.getElementById('stage-video-frame');
    var catEl = document.getElementById('stage-category');
    var titleEl = document.getElementById('stage-title');
    var metaEl = document.getElementById('stage-meta');
    var rawId = String(video.id || '').split('?')[0];
    var thumbUrl = 'https://img.youtube.com/vi/' + rawId + '/hqdefault.jpg';

    if (catEl) {
      if (classifyVideo(video) === 'instrumental') {
        catEl.textContent = 'Instrumental Release';
      } else {
        catEl.textContent = 'Featured Collaboration';
      }
    }
    if (titleEl) {
      titleEl.textContent = video.title || 'Untitled Video';
    }
    if (metaEl) {
      metaEl.textContent = 'Cries of Redemption · Official YouTube Release';
    }

    if (frame) {
      frame.innerHTML = '';
      if (autoPlay) {
        var iframe = document.createElement('iframe');
        iframe.src = 'https://www.youtube.com/embed/' + video.id + '&autoplay=1';
        iframe.title = video.title || 'YouTube Video';
        iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
        iframe.setAttribute('allowfullscreen', '');
        frame.appendChild(iframe);
      } else {
        var img = document.createElement('img');
        img.id = 'stage-thumb';
        img.src = thumbUrl;
        img.alt = video.title || 'Video Thumbnail';

        var scrim = document.createElement('div');
        scrim.className = 'video-scrim';

        var playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.id = 'btn-stage-play';
        playBtn.className = 'play-circle-lg';
        playBtn.setAttribute('aria-label', 'Play active video');

        var playIcon = document.createElement('span');
        playIcon.className = 'material-symbols-outlined icon-xl icon-filled';
        playIcon.setAttribute('aria-hidden', 'true');
        playIcon.textContent = 'play_arrow';
        playBtn.appendChild(playIcon);

        playBtn.addEventListener('click', function () {
          loadStageVideo(video, true);
        });

        scrim.appendChild(playBtn);
        frame.appendChild(img);
        frame.appendChild(scrim);
      }
    }

    var cards = document.querySelectorAll('.video-facade-card');
    cards.forEach(function (card) {
      if (card.getAttribute('data-video-id') === video.id) {
        card.classList.add('is-active-video');
      } else {
        card.classList.remove('is-active-video');
      }
    });
  }

  function renderVideoGrid(videos) {
    var videoContainer = document.getElementById('video-grid');
    if (!videoContainer) {
      return;
    }

    var filtered = videos.filter(function (v) {
      if (activeVideoFilter === 'all') {
        return true;
      }
      return classifyVideo(v) === activeVideoFilter;
    });

    var fragment = document.createDocumentFragment();
    filtered.forEach(function (video) {
      var col = document.createElement('div');
      col.className = 'column is-one-third-desktop is-half-tablet is-full-mobile';

      var rawId = String(video.id || '').split('?')[0];
      var thumbUrl = 'https://img.youtube.com/vi/' + rawId + '/hqdefault.jpg';

      var card = document.createElement('div');
      card.className = 'video-facade-card';
      card.setAttribute('data-video-id', video.id);
      card.title = 'Load ' + video.title;
      if (activeStageVideo && activeStageVideo.id === video.id) {
        card.classList.add('is-active-video');
      }

      var thumbWrap = document.createElement('div');
      thumbWrap.style.position = 'relative';

      var img = document.createElement('img');
      img.src = thumbUrl;
      img.alt = video.title;
      img.className = 'video-thumb-img';
      img.loading = 'lazy';

      var overlay = document.createElement('div');
      overlay.className = 'video-play-overlay';

      var btnDiv = document.createElement('div');
      btnDiv.className = 'video-play-btn';

      var iconSpan = document.createElement('span');
      iconSpan.className = 'material-symbols-outlined icon-filled';
      iconSpan.setAttribute('aria-hidden', 'true');
      iconSpan.textContent = 'play_arrow';
      btnDiv.appendChild(iconSpan);
      overlay.appendChild(btnDiv);

      thumbWrap.appendChild(img);
      thumbWrap.appendChild(overlay);

      var titleBar = document.createElement('div');
      titleBar.className = 'video-title-bar';
      titleBar.textContent = video.title;

      card.appendChild(thumbWrap);
      card.appendChild(titleBar);

      card.addEventListener('click', function () {
        loadStageVideo(video, true);
        var stage = document.getElementById('stage-video-frame');
        if (stage) {
          stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });

      col.appendChild(card);
      fragment.appendChild(col);
    });

    videoContainer.innerHTML = '';
    videoContainer.appendChild(fragment);
  }

  function renderPress(pressArticles) {
    var pressContainer = document.getElementById('press-list');
    if (!pressContainer || !Array.isArray(pressArticles)) {
      return;
    }
    var fragment = document.createDocumentFragment();
    pressArticles.forEach(function (article) {
      var card = document.createElement('article');
      card.className = 'surface-card';

      var headerRow = document.createElement('div');
      headerRow.className = 'card-header-row';

      var pubSpan = document.createElement('span');
      pubSpan.className = 'press-pub-name';
      pubSpan.textContent = article.publication || 'Press';

      var dateSpan = document.createElement('span');
      dateSpan.className = 'mono-meta';
      dateSpan.style.color = 'var(--slate-muted)';
      dateSpan.textContent = article.date || '';

      headerRow.appendChild(pubSpan);
      headerRow.appendChild(dateSpan);

      var quote = document.createElement('p');
      quote.className = 'press-quote-text';
      quote.textContent = '"' + (article.headline || '') + '"';

      card.appendChild(headerRow);
      card.appendChild(quote);

      if (article.writer) {
        var writerEl = document.createElement('span');
        writerEl.className = 'body-sm-muted';
        writerEl.textContent = 'By ' + article.writer;
        card.appendChild(writerEl);
      }

      if (article.url) {
        var link = document.createElement('a');
        link.href = article.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'press-link-text';
        link.textContent = 'Read Full Article ->';
        card.appendChild(link);
      }

      fragment.appendChild(card);
    });

    pressContainer.innerHTML = '';
    pressContainer.appendChild(fragment);
  }

  function renderBlog(posts) {
    var blogContainer = document.getElementById('blog-list');
    if (!blogContainer || !Array.isArray(posts)) {
      return;
    }
    var fragment = document.createDocumentFragment();
    posts.forEach(function (post) {
      var article = document.createElement('article');
      article.className = 'blog-article';

      var h3 = document.createElement('h3');
      h3.className = 'blog-header';
      h3.textContent = post.title || '';

      var dateDiv = document.createElement('div');
      dateDiv.className = 'blog-date';
      dateDiv.textContent = post.date || '';

      article.appendChild(h3);
      article.appendChild(dateDiv);

      if (post.image) {
        var img = document.createElement('img');
        img.src = post.image;
        img.alt = post.title || 'Chronicle image';
        img.className = 'blog-image';
        img.loading = 'lazy';
        article.appendChild(img);
      }

      var bodyDiv = document.createElement('div');
      bodyDiv.className = 'blog-body';
      var contentList = Array.isArray(post.content) ? post.content : [];
      contentList.forEach(function (paragraphText) {
        var p = document.createElement('p');
        p.textContent = paragraphText;
        bodyDiv.appendChild(p);
      });

      article.appendChild(bodyDiv);
      fragment.appendChild(article);
    });

    blogContainer.innerHTML = '';
    blogContainer.appendChild(fragment);
  }

  function activateEditorialTab(panelKey) {
    var tabs = document.querySelectorAll('.ed-tab');
    var panels = {
      press: document.getElementById('panel-press'),
      blog: document.getElementById('panel-blog'),
      bio: document.getElementById('panel-bio'),
      photos: document.getElementById('panel-photos')
    };

    tabs.forEach(function (tab) {
      var tabPanel = tab.getAttribute('data-panel');
      if (tabPanel === panelKey) {
        tab.classList.add('is-selected');
        tab.setAttribute('aria-selected', 'true');
      } else {
        tab.classList.remove('is-selected');
        tab.setAttribute('aria-selected', 'false');
      }
    });

    Object.keys(panels).forEach(function (key) {
      var panelEl = panels[key];
      if (!panelEl) {
        return;
      }
      if (key === panelKey) {
        panelEl.classList.remove('is-hidden');
      } else {
        panelEl.classList.add('is-hidden');
      }
    });
  }

  function switchView(rawTarget) {
    var target = String(rawTarget || 'home').replace(/^#/, '').toLowerCase();
    var viewId = 'home';
    var editorialSubTab = null;

    if (target === 'videos') {
      viewId = 'videos';
    } else if (target === 'editorial') {
      viewId = 'editorial';
    } else if (target === 'press' || target === 'blog' || target === 'bio' || target === 'photos') {
      viewId = 'editorial';
      editorialSubTab = target;
    } else {
      viewId = 'home';
    }

    var views = document.querySelectorAll('.view-section');
    views.forEach(function (view) {
      if (view.id === viewId) {
        view.classList.remove('is-hidden');
      } else {
        view.classList.add('is-hidden');
      }
    });

    if (editorialSubTab) {
      activateEditorialTab(editorialSubTab);
    }

    var navLinks = document.querySelectorAll('.nav-trigger');
    navLinks.forEach(function (link) {
      var linkView = link.getAttribute('data-view');
      var matches = false;
      if (linkView === target) {
        matches = true;
      } else if (viewId === 'home' && linkView === 'home') {
        matches = true;
      } else if (viewId === 'editorial' && linkView === 'editorial') {
        matches = true;
      }
      if (matches) {
        link.classList.add('is-active');
      } else {
        link.classList.remove('is-active');
      }
    });

    window.scrollTo(0, 0);
  }

  function setupNavigationAndControls() {
    var navLinks = document.querySelectorAll('.nav-trigger');
    navLinks.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var href = link.getAttribute('href') || '#home';
        if (window.location.hash !== href) {
          history.pushState(null, null, href);
        }
        switchView(href);
      });
    });

    window.addEventListener('hashchange', function () {
      switchView(window.location.hash);
    });

    var edTabs = document.querySelectorAll('.ed-tab');
    edTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var panelKey = tab.getAttribute('data-panel') || 'press';
        activateEditorialTab(panelKey);
        history.replaceState(null, null, '#' + panelKey);
      });
    });

    var videoFilters = document.querySelectorAll('.video-filter-btn');
    videoFilters.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeVideoFilter = btn.getAttribute('data-filter') || 'all';
        videoFilters.forEach(function (other) {
          if (other === btn) {
            other.classList.add('is-selected');
            other.setAttribute('aria-selected', 'true');
          } else {
            other.classList.remove('is-selected');
            other.setAttribute('aria-selected', 'false');
          }
        });
        renderVideoGrid(allVideos);
      });
    });

    var heroPlayBtn = document.getElementById('btn-hero-play-all');
    if (heroPlayBtn) {
      heroPlayBtn.addEventListener('click', function () {
        if (activeQueue.length > 0) {
          loadTrack(activeQueue[0], true);
          openPlayerSheet();
        }
      });
    }

    var heroVideosBtn = document.getElementById('btn-hero-videos');
    if (heroVideosBtn) {
      heroVideosBtn.addEventListener('click', function () {
        history.pushState(null, null, '#videos');
        switchView('videos');
      });
    }

    var miniExpand = document.getElementById('btn-mini-expand');
    if (miniExpand) {
      miniExpand.addEventListener('click', openPlayerSheet);
    }

    var navPlayerBtn = document.getElementById('btn-nav-player');
    if (navPlayerBtn) {
      navPlayerBtn.addEventListener('click', openPlayerSheet);
    }

    var playerCloseBtn = document.getElementById('btn-player-close');
    if (playerCloseBtn) {
      playerCloseBtn.addEventListener('click', closePlayerSheet);
    }

    var miniPlayBtn = document.getElementById('btn-mini-play-pause');
    if (miniPlayBtn) {
      miniPlayBtn.addEventListener('click', togglePlayPause);
    }

    var miniNextBtn = document.getElementById('btn-mini-next');
    if (miniNextBtn) {
      miniNextBtn.addEventListener('click', playNext);
    }

    var fullPlayBtn = document.getElementById('btn-play-pause');
    if (fullPlayBtn) {
      fullPlayBtn.addEventListener('click', togglePlayPause);
    }

    var prevBtn = document.getElementById('btn-prev');
    if (prevBtn) {
      prevBtn.addEventListener('click', playPrevious);
    }

    var nextBtn = document.getElementById('btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', playNext);
    }

    var shuffleBtn = document.getElementById('btn-shuffle');
    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', toggleShuffle);
    }

    var repeatBtn = document.getElementById('btn-repeat');
    if (repeatBtn) {
      repeatBtn.addEventListener('click', cycleRepeat);
    }

    var drawerCloseBtn = document.getElementById('song-details-close');
    if (drawerCloseBtn) {
      drawerCloseBtn.addEventListener('click', closeSongDetails);
    }

    var drawerOverlay = document.getElementById('song-details-drawer');
    if (drawerOverlay) {
      drawerOverlay.addEventListener('click', function (e) {
        if (e.target === drawerOverlay) {
          closeSongDetails();
        }
      });
    }

    var playerInfoBtn = document.getElementById('btn-current-song-info');
    if (playerInfoBtn) {
      playerInfoBtn.addEventListener('click', function () {
        if (currentActiveSong) {
          openSongDetails(currentActiveSong);
        } else if (allSongs.length > 0) {
          openSongDetails(allSongs[0]);
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') {
        return;
      }
      var detailsDrawer = document.getElementById('song-details-drawer');
      if (detailsDrawer && detailsDrawer.classList.contains('is-active')) {
        closeSongDetails();
        return;
      }
      if (playerSheet && playerSheet.classList.contains('is-active')) {
        closePlayerSheet();
      }
    });
  }

  window.corPlayer = {
    playSongByTitle: function (title) {
      var idx = findSongIndexInQueue(allSongs, title);
      if (idx !== -1) {
        activeQueue = allSongs.slice();
        loadTrack(allSongs[idx], true);
        return true;
      }
      return false;
    },
    playQueueByTitles: function (titles) {
      if (!Array.isArray(titles) || titles.length === 0) {
        return false;
      }
      var queue = [];
      titles.forEach(function (t) {
        var idx = findSongIndexInQueue(allSongs, t);
        if (idx !== -1) {
          queue.push(allSongs[idx]);
        }
      });
      if (queue.length > 0) {
        activeQueue = queue;
        loadTrack(activeQueue[0], true);
        return true;
      }
      return false;
    },
    getCurrentSong: function () {
      return currentActiveSong;
    },
    openPlayerSheet: openPlayerSheet,
    closePlayerSheet: closePlayerSheet
  };

  setupAudioEvents();
  setupNavigationAndControls();

  if (window.location.hash) {
    switchView(window.location.hash);
  }

  loadSiteData('band-data.json')
    .then(function (data) {
      var taglineEl = document.getElementById('band-tagline');
      var locationEl = document.getElementById('band-location');
      var bioEl = document.getElementById('band-bio');

      if (taglineEl && data.tagline) {
        taglineEl.textContent = data.tagline;
      }
      if (locationEl && data.location) {
        locationEl.textContent = data.location;
      }
      if (bioEl && data.bio) {
        bioEl.textContent = data.bio;
      }

      if (data.albums && data.albums.length > 0) {
        albumsList = data.albums;
      } else if (data.album) {
        albumsList = [data.album];
      } else {
        albumsList = [];
      }

      renderAlbums(albumsList);
      renderPhotos(data.photos || []);

      allSongs = Array.isArray(data.songs) ? data.songs : [];
      activeQueue = allSongs.slice();
      renderSongList(allSongs);

      if (allSongs.length > 0 && !currentActiveSong) {
        loadTrack(allSongs[0], false);
      }
    })
    .catch(function (err) {
      console.error('Error loading band data:', err);
    });

  loadSiteData('videos-data.json')
    .then(function (videos) {
      allVideos = Array.isArray(videos) ? videos : [];
      if (allVideos.length > 0) {
        loadStageVideo(allVideos[0], false);
      }
      renderVideoGrid(allVideos);
    })
    .catch(function (err) {
      console.error('Error loading video data:', err);
    });

  loadSiteData('press-data.json')
    .then(function (pressArticles) {
      renderPress(pressArticles);
    })
    .catch(function (err) {
      console.error('Error loading press data:', err);
    });

  loadSiteData('blog-data.json')
    .then(function (posts) {
      renderBlog(posts);
    })
    .catch(function (err) {
      console.error('Error loading blog data:', err);
    });

  window.addEventListener('load', function () {
    if ('serviceWorker' in navigator) {
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        navigator.serviceWorker.register('./sw.js').catch(function (err) {
          console.warn('[pwa] Service worker registration failed:', err);
        });
      }
    }
  });
})();
