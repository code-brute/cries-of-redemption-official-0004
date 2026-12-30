/**
 * fan-auth.js — Cries Of Redemption
 *
 * Handles:
 *  1. Fan Subscription to Mailing List (via 'subscribers' table) & Subscribe Modal.
 *  2. Passwordless Magic Link Authentication (via Supabase Auth signInWithOtp).
 *  3. Custom Fan Playlist ("My Playlist") with Supabase sync and local fallback.
 *  4. Dedicated Fan Playlist Drawer + Full-Screen Player Bookmark Sync.
 */
(function () {
  'use strict';

  var client = null;
  var currentUser = null;
  var fanPlaylist = [];

  function initClient() {
    var c = window.SUPABASE_CONFIG;
    if (!c || !c.url || !c.anonKey || !window.supabase) {
      return null;
    }
    try {
      return window.supabase.createClient(c.url, c.anonKey);
    } catch (e) {
      console.warn('[fan-auth] Could not initialize Supabase client:', e);
      return null;
    }
  }

  function showNotice(message, isError) {
    var toast = document.getElementById('fan-auth-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'fan-auth-toast';
      toast.className = 'fan-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    if (isError) {
      toast.className = 'fan-toast is-visible is-error';
    } else {
      toast.className = 'fan-toast is-visible is-success';
    }
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      toast.className = 'fan-toast';
    }, 6000);
  }

  function openSubscribeModal() {
    var modal = document.getElementById('subscribe-modal');
    if (!modal) {
      return;
    }
    modal.classList.add('is-active');
    document.body.style.overflow = 'hidden';
    var input = document.getElementById('subscribe-email');
    if (input) {
      input.focus({ preventScroll: true });
    }
  }

  function closeSubscribeModal() {
    var modal = document.getElementById('subscribe-modal');
    if (!modal) {
      return;
    }
    modal.classList.remove('is-active');
    document.body.style.overflow = '';
  }

  function getLocalPlaylist(userId) {
    try {
      var suffix = userId || 'guest';
      var raw = localStorage.getItem('cor_playlist_' + suffix);
      if (raw) {
        return JSON.parse(raw);
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  function setLocalPlaylist(userId, list) {
    try {
      var suffix = userId || 'guest';
      localStorage.setItem('cor_playlist_' + suffix, JSON.stringify(list));
    } catch (e) {
      console.warn('[fan-auth] Local storage unavailable');
    }
  }

  async function saveUserPlaylist(user, list) {
    fanPlaylist = list;
    if (user) {
      setLocalPlaylist(user.id, list);
    }

    if (client && user) {
      try {
        await client.from('user_playlists').upsert({
          user_id: user.id,
          name: 'My Playlist',
          song_titles: list,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,name' });
      } catch (e) {
        console.warn('[fan-auth] Remote playlist sync failed:', e.message);
      }
    }

    updatePlaylistUI();
  }

  async function loadUserPlaylist(user) {
    if (!user) {
      fanPlaylist = [];
      updatePlaylistUI();
      return;
    }

    var localList = getLocalPlaylist(user.id);
    fanPlaylist = localList;

    if (client) {
      try {
        var res = await client
          .from('user_playlists')
          .select('song_titles')
          .eq('user_id', user.id)
          .maybeSingle();

        if (res.data && Array.isArray(res.data.song_titles)) {
          fanPlaylist = res.data.song_titles;
          setLocalPlaylist(user.id, fanPlaylist);
        } else if (localList.length > 0) {
          await saveUserPlaylist(user, localList);
        }
      } catch (e) {
        console.info('[fan-auth] Using local playlist fallback:', e.message);
      }
    }

    updatePlaylistUI();
  }

  function toggleSongInPlaylist(songTitle) {
    if (!songTitle) {
      return;
    }
    if (!currentUser) {
      showNotice('Please subscribe with your email to create and save your own playlist!', false);
      openSubscribeModal();
      return;
    }

    var index = fanPlaylist.indexOf(songTitle);
    var updated = fanPlaylist.slice();
    if (index > -1) {
      updated.splice(index, 1);
      showNotice('Removed "' + songTitle + '" from your playlist.', false);
    } else {
      updated.push(songTitle);
      showNotice('Added "' + songTitle + '" to your playlist!', false);
    }

    saveUserPlaylist(currentUser, updated);
  }

  function updateCurrentPlayerBookmarkButton() {
    var iconEl = document.getElementById('icon-bookmark-current');
    var btnEl = document.getElementById('btn-bookmark-current');
    if (!iconEl || !btnEl) {
      return;
    }

    var currentSong = null;
    if (window.corPlayer && typeof window.corPlayer.getCurrentSong === 'function') {
      currentSong = window.corPlayer.getCurrentSong();
    }

    var isSaved = false;
    if (currentSong && currentSong.title) {
      isSaved = fanPlaylist.indexOf(currentSong.title) > -1;
    }

    if (isSaved) {
      iconEl.textContent = 'bookmark';
      iconEl.classList.add('icon-filled');
      iconEl.style.color = 'var(--primary)';
      btnEl.setAttribute('aria-label', 'Remove current track from playlist');
    } else {
      iconEl.textContent = 'bookmark_add';
      iconEl.classList.remove('icon-filled');
      iconEl.style.color = '';
      btnEl.setAttribute('aria-label', 'Bookmark current track');
    }
  }

  function setBookmarkIconState(btn, isSaved) {
    btn.innerHTML = '';
    var icon = document.createElement('span');
    icon.className = 'material-symbols-outlined';
    icon.style.fontSize = '18px';
    icon.setAttribute('aria-hidden', 'true');
    if (isSaved) {
      icon.classList.add('icon-filled');
      icon.textContent = 'bookmark';
      btn.classList.add('is-saved');
      btn.title = 'Remove from My Playlist';
    } else {
      icon.textContent = 'bookmark_add';
      btn.classList.remove('is-saved');
      btn.title = 'Add to My Playlist';
    }
    btn.setAttribute('aria-label', btn.title);
    btn.appendChild(icon);
  }

  function updatePlaylistUI() {
    var countEl = document.getElementById('playlist-count');
    if (countEl) {
      countEl.textContent = String(fanPlaylist.length);
    }

    document.querySelectorAll('.song-row').forEach(function (row) {
      var titleEl = row.querySelector('.song-title');
      if (!titleEl) {
        return;
      }
      var title = titleEl.textContent.trim();
      var btn = row.querySelector('.song-playlist-btn');
      if (btn) {
        var isIn = fanPlaylist.indexOf(title) > -1;
        setBookmarkIconState(btn, isIn);
      }
    });

    updateCurrentPlayerBookmarkButton();
    renderPlaylistDrawerContent();
  }

  function injectPlaylistButtonsToTracklist() {
    var rows = document.querySelectorAll('.song-row');
    rows.forEach(function (row) {
      if (row.querySelector('.song-playlist-btn')) {
        return;
      }

      var infoBtn = row.querySelector('.song-info-btn');
      var container = null;
      if (infoBtn) {
        container = infoBtn.parentElement;
      }
      if (!container) {
        return;
      }

      var titleEl = row.querySelector('.song-title');
      var title = '';
      if (titleEl) {
        title = titleEl.textContent.trim();
      }

      var btn = document.createElement('button');
      btn.className = 'song-playlist-btn';
      btn.type = 'button';
      var isIn = fanPlaylist.indexOf(title) > -1;
      setBookmarkIconState(btn, isIn);

      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSongInPlaylist(title);
      });

      container.insertBefore(btn, infoBtn);
    });
  }

  function setAuthState(user) {
    currentUser = user;
    var subOpenBtn = document.getElementById('btn-open-subscribe');
    var fanBar = document.getElementById('fan-logged-in-bar');
    var greeting = document.getElementById('fan-greeting');

    if (user) {
      if (subOpenBtn) {
        subOpenBtn.classList.add('is-hidden');
      }
      if (fanBar) {
        fanBar.classList.remove('is-hidden');
      }
      if (greeting) {
        var emailStr = user.email || '';
        var name = emailStr.split('@')[0];
        greeting.textContent = 'Fan: ' + name;
        greeting.title = emailStr;
      }
    } else {
      if (subOpenBtn) {
        subOpenBtn.classList.remove('is-hidden');
      }
      if (fanBar) {
        fanBar.classList.add('is-hidden');
      }
    }

    loadUserPlaylist(user);
    injectPlaylistButtonsToTracklist();
  }

  function openPlaylistDrawer() {
    var drawer = document.getElementById('fan-playlist-drawer');
    if (drawer) {
      drawer.classList.add('is-active');
      document.body.style.overflow = 'hidden';
      renderPlaylistDrawerContent();
      var closeBtn = document.getElementById('fan-playlist-close');
      if (closeBtn) {
        closeBtn.focus({ preventScroll: true });
      }
    }
  }

  function closePlaylistDrawer() {
    var drawer = document.getElementById('fan-playlist-drawer');
    if (drawer) {
      drawer.classList.remove('is-active');
      document.body.style.overflow = '';
    }
  }

  function renderPlaylistDrawerContent() {
    var listContainer = document.getElementById('fan-playlist-items');
    if (!listContainer) {
      return;
    }

    listContainer.innerHTML = '';

    if (!fanPlaylist || fanPlaylist.length === 0) {
      var emptyWrap = document.createElement('div');
      emptyWrap.className = 'surface-card';
      emptyWrap.style.textAlign = 'center';
      emptyWrap.style.alignItems = 'center';
      emptyWrap.style.padding = '32px 16px';

      var emptyTitle = document.createElement('p');
      emptyTitle.className = 'body-muted';
      emptyTitle.style.color = 'var(--on-ground)';
      emptyTitle.textContent = 'Your playlist is currently empty.';

      var emptySub = document.createElement('p');
      emptySub.className = 'body-sm-muted';
      emptySub.textContent = 'Tap the bookmark icon on any song to build your custom collection.';

      emptyWrap.appendChild(emptyTitle);
      emptyWrap.appendChild(emptySub);
      listContainer.appendChild(emptyWrap);
      return;
    }

    var fragment = document.createDocumentFragment();
    fanPlaylist.forEach(function (songTitle, idx) {
      var item = document.createElement('div');
      item.className = 'song-row';
      item.style.backgroundColor = 'var(--surface-container-low)';
      item.style.border = '1px solid var(--outline-variant)';
      item.style.marginBottom = '8px';

      var leftWrap = document.createElement('div');
      leftWrap.className = 'song-info';

      var idxSpan = document.createElement('span');
      idxSpan.className = 'track-number';
      idxSpan.textContent = String(idx + 1);

      var titleSpan = document.createElement('span');
      titleSpan.className = 'song-title';
      titleSpan.textContent = songTitle;

      leftWrap.appendChild(idxSpan);
      leftWrap.appendChild(titleSpan);

      var rightWrap = document.createElement('div');
      rightWrap.className = 'song-row-actions';

      var playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'icon-btn';
      playBtn.title = 'Play track';
      playBtn.setAttribute('aria-label', 'Play ' + songTitle);
      var playIcon = document.createElement('span');
      playIcon.className = 'material-symbols-outlined icon-filled';
      playIcon.style.fontSize = '18px';
      playIcon.textContent = 'play_arrow';
      playBtn.appendChild(playIcon);

      playBtn.addEventListener('click', function () {
        playTrackByTitle(songTitle);
        closePlaylistDrawer();
      });

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'icon-btn';
      removeBtn.title = 'Remove track';
      removeBtn.setAttribute('aria-label', 'Remove ' + songTitle);
      var removeIcon = document.createElement('span');
      removeIcon.className = 'material-symbols-outlined';
      removeIcon.style.fontSize = '18px';
      removeIcon.textContent = 'delete';
      removeBtn.appendChild(removeIcon);

      removeBtn.addEventListener('click', function () {
        toggleSongInPlaylist(songTitle);
      });

      rightWrap.appendChild(playBtn);
      rightWrap.appendChild(removeBtn);

      item.appendChild(leftWrap);
      item.appendChild(rightWrap);
      fragment.appendChild(item);
    });

    listContainer.appendChild(fragment);
  }

  function playTrackByTitle(title) {
    if (window.corPlayer && typeof window.corPlayer.playSongByTitle === 'function') {
      if (window.corPlayer.playSongByTitle(title)) {
        return;
      }
    }
    var allRows = document.querySelectorAll('.song-row');
    for (var i = 0; i < allRows.length; i++) {
      var row = allRows[i];
      var titleEl = row.querySelector('.song-title');
      if (titleEl && titleEl.textContent.trim().toLowerCase() === title.trim().toLowerCase()) {
        row.click();
        return;
      }
    }
  }

  function playAllPlaylist() {
    if (!fanPlaylist || fanPlaylist.length === 0) {
      return;
    }
    if (window.corPlayer && typeof window.corPlayer.playQueueByTitles === 'function') {
      window.corPlayer.playQueueByTitles(fanPlaylist);
    } else {
      playTrackByTitle(fanPlaylist[0]);
    }
    closePlaylistDrawer();
  }

  async function handleSubscribeSubmit(e) {
    e.preventDefault();
    var emailInput = document.getElementById('subscribe-email');
    var btn = document.getElementById('subscribe-btn');
    if (!emailInput) {
      return;
    }

    var email = (emailInput.value || '').trim();
    if (!email || email.indexOf('@') === -1) {
      showNotice('Please enter a valid email address.', true);
      return;
    }

    if (!client) {
      showNotice('Subscription service is temporarily unreachable. Please try again shortly.', true);
      return;
    }

    var origText = 'Send Magic Link';
    if (btn) {
      origText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Sending...';
    }

    try {
      try {
        await client.from('subscribers').insert([{ email: email, source: 'pwa_subscribe' }]);
      } catch (subErr) {
        console.info('[fan-auth] Subscribers table note:', subErr.message);
      }

      var redirectUrl = window.location.origin + window.location.pathname;
      var authRes = await client.auth.signInWithOtp({
        email: email,
        options: {
          emailRedirectTo: redirectUrl
        }
      });

      if (authRes.error) {
        throw authRes.error;
      }

      emailInput.value = '';
      closeSubscribeModal();
      showNotice('Magic link sent to ' + email + '! Check your inbox to sign in and save your personal playlist.', false);
    } catch (err) {
      console.error('[fan-auth] Subscribe error:', err);
      showNotice(err.message || 'Could not send magic link. Please check your email and try again.', true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  function setup() {
    client = initClient();

    var form = document.getElementById('subscribe-form');
    if (form) {
      form.addEventListener('submit', handleSubscribeSubmit);
    }

    var openSubscribeBtn = document.getElementById('btn-open-subscribe');
    if (openSubscribeBtn) {
      openSubscribeBtn.addEventListener('click', openSubscribeModal);
    }

    var bioSubscribeBtn = document.getElementById('btn-bio-subscribe');
    if (bioSubscribeBtn) {
      bioSubscribeBtn.addEventListener('click', openSubscribeModal);
    }

    var closeSubscribeBtn = document.getElementById('subscribe-modal-close');
    if (closeSubscribeBtn) {
      closeSubscribeBtn.addEventListener('click', closeSubscribeModal);
    }

    var subscribeModal = document.getElementById('subscribe-modal');
    if (subscribeModal) {
      subscribeModal.addEventListener('click', function (e) {
        if (e.target === subscribeModal) {
          closeSubscribeModal();
        }
      });
    }

    var signoutBtn = document.getElementById('fan-signout-btn');
    if (signoutBtn) {
      signoutBtn.addEventListener('click', async function () {
        if (client) {
          await client.auth.signOut();
        }
        setAuthState(null);
        showNotice('Signed out successfully.', false);
      });
    }

    var openBtn = document.getElementById('btn-open-playlist');
    if (openBtn) {
      openBtn.addEventListener('click', openPlaylistDrawer);
    }

    var closeBtn = document.getElementById('fan-playlist-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', closePlaylistDrawer);
    }

    var drawerOverlay = document.getElementById('fan-playlist-drawer');
    if (drawerOverlay) {
      drawerOverlay.addEventListener('click', function (e) {
        if (e.target === drawerOverlay) {
          closePlaylistDrawer();
        }
      });
    }

    var playAllBtn = document.getElementById('btn-play-all-playlist');
    if (playAllBtn) {
      playAllBtn.addEventListener('click', playAllPlaylist);
    }

    var bookmarkCurrentBtn = document.getElementById('btn-bookmark-current');
    if (bookmarkCurrentBtn) {
      bookmarkCurrentBtn.addEventListener('click', function () {
        if (window.corPlayer && typeof window.corPlayer.getCurrentSong === 'function') {
          var currentSong = window.corPlayer.getCurrentSong();
          if (currentSong && currentSong.title) {
            toggleSongInPlaylist(currentSong.title);
          }
        }
      });
    }

    window.addEventListener('cor:trackchange', function () {
      updateCurrentPlayerBookmarkButton();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') {
        return;
      }
      if (subscribeModal && subscribeModal.classList.contains('is-active')) {
        closeSubscribeModal();
        return;
      }
      if (drawerOverlay && drawerOverlay.classList.contains('is-active')) {
        closePlaylistDrawer();
      }
    });

    var songList = document.getElementById('song-list');
    if (songList && window.MutationObserver) {
      var observer = new MutationObserver(function () {
        injectPlaylistButtonsToTracklist();
        updatePlaylistUI();
      });
      observer.observe(songList, { childList: true });
    }

    if (client) {
      client.auth.getSession().then(function (res) {
        var session = res.data && res.data.session;
        if (session) {
          setAuthState(session.user);
        } else {
          setAuthState(null);
        }
      });

      client.auth.onAuthStateChange(function (event, session) {
        if (session) {
          setAuthState(session.user);
        } else {
          setAuthState(null);
        }
        if (event === 'SIGNED_IN') {
          showNotice('Welcome back! Your personal playlist is ready.', false);
        }
      });
    } else {
      setAuthState(null);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }
})();
