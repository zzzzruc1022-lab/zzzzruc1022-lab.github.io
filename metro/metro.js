(() => {
  'use strict';

  const reader = document.querySelector('#reader');
  const pages = [...reader.querySelectorAll('.sheet')];
  const rail = document.querySelector('.line');
  const progress = document.createElement('i');
  const motion = document.querySelector('.motion');
  const sound = document.querySelector('.sound');
  let narrated = false;

  function setNarration(on) {
    narrated = on;
    const label = on ? '关闭讲解' : '开启讲解';
    sound.setAttribute('aria-pressed', String(on));
    sound.setAttribute('aria-label', label);
    sound.title = label;
    sound.querySelector('use').setAttribute('href', on ? '#loud' : '#quiet');
  }
  const announce = document.querySelector('#announcement');
  const theme = document.querySelector('meta[name="theme-color"]');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const two = n => String(n).padStart(2, '0');
  const heading = page => page.querySelector('h1,h2').textContent;
  const limit = n => Math.max(0, Math.min(pages.length - 1, n));
  const isMap = film => film.dataset.src.includes('/maps/');
  const titleOf = (page, n) => two(n + 1) + '　' + heading(page);
  let selected = -1;
  let release = () => {};
  let animations = [];

  // Cue points belong to these edits, in seconds from the beginning of each clip.
  // A pause, a slow decode, or a tab switch must never put the words ahead of the film.
  const cues = {
    structure: [
      [0, '三站路线'],
      [8.9, '河湾路站', '广播室和失物厅在站厅的两头。救下罗远后，玩家在失物厅还能听见他按响的报站声。'],
      [18.9, '消防门', '击败站长后，玩家拿到钥匙串。打开站厅的消防门，就到了市中心站。']
    ],
    public: [
      [0, 'B2 站台'],
      [8.0, '检修梯', '门后还有六扇门。玩家听着敲门声找到检修梯，爬上去就是站厅。'],
      [16.2, 'B1 站厅', '检票室和广播室里的两名乘客都在等人救。救援结束后，穿过站厅就是员工通道。']
    ],
    service: [
      [0, '存车线'],
      [6.9, '07 号车', '玩家在车上击败精英怪，获得逆流能力。走到下一节车厢前，正好要用一次逆流。'],
      [20.3, '运输井', '接着，玩家要用逆流把自己送上去。运输车在半层和顶层各有一个下车点。'],
      [26.7, '北线', '两条路在北线汇合。在这里，玩家可以让推车退回来撞倒怪物，也可以让缩回去的桥重新展开。'],
      [36.6, '理货间', '过桥后沿楼梯上到理货间，就回到了站厅这一层。门后是失物厅。']
    ],
    'case-power': [
      [0, '第一趟'],
      [7.43, '绕行', '两个房间之间没有门。等玩家绕回站台，再跑进配电室，怪物已经强化了。'],
      [13.63, '第二趟', '第二次从存档钟出发，玩家直奔配电室，绕过柜子就能开枪打断强化。']
    ],
    'case-rescue': [
      [0, '第一次救援'],
      [7.52, '广播室正门', '我把存档钟放在广播室正门对面。玩家推开绿门，就能看到刚才存档的地方。'],
      [13.13, '第二次救援', '回溯后，玩家从这扇绿门进去，先救罗远。'],
      [19.31, '报站键', '罗远按下报站键，拖住了检票室的怪物。玩家沿着后廊往回跑，就能救下陈屿。']
    ],
    'case-tutorial': [
      [0, '车厢连接处']
    ],
    'case-lift': [
      [0, '主线'],
      [12.65, '南线', '玩家要先避开迎面驶来的列车，再沿着轨道走到西端，从楼梯绕到北线。'],
      [21.02, '北线', '走主线，玩家会从这扇红门前经过。'],
      [25.06, '支线', '如果在半层跳到旁边的平台上，就能进设备间，绕过南线。'],
      [35.25, '设备间', '从设备间出来，顺着楼梯下到 04 号机房，就能看到那扇红门。'],
      [40.48, '两条路汇合', '走支线的玩家会从门里出来。我把门框两面都做成了红色，方便玩家认出这个位置。']
    ],
    'case-boss': [
      [0, '失物厅'],
      [6.82, '广播室支援', '罗远按下报站键，站长听到报站声会短暂僵直。玩家可以趁机开枪。']
    ]
  };
  const fallbackText = pages.map(p => p.querySelector('.copy')?.textContent);
  const stops = pages.map((page, n) => {
    const a = document.createElement('a');
    a.className = page.classList.contains('cover') ? 'stop division' : 'stop';
    a.href = '#' + page.id;
    a.setAttribute('aria-label', titleOf(page, n));
    const label = document.createElement('span');
    label.textContent = titleOf(page, n);
    a.append(label);
    rail.append(a);
    return a;
  });
  progress.className = 'track';
  progress.setAttribute('aria-hidden','true');
  rail.prepend(progress);

  function controls(paused, failed = false) {
    const value = failed ? '重试播放' : paused ? '继续播放' : '暂停本页动画';
    motion.classList.toggle('paused', paused);
    motion.title = value;
    motion.setAttribute('aria-label', value);
    motion.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
  }

  // The labels inside a scaled 16:9 diagram get very small on a phone.
  // Repeat only the landmarks needed at that point, in the reader's type size.
  const keys = {
    structure: {
      '三站路线': ['左下 城南站', '右侧 河湾路站', '左上 市中心站'],
      '河湾路站': ['广播室', '失物厅'],
      '消防门': ['河湾路站', '市中心站 A 口']
    },
    public: {
      'B2 站台': ['西端 值班日志', '东端 密码门'],
      '检修梯': ['B2 六扇门', 'B1 站厅'],
      'B1 站厅': ['检票室与广播室', '员工通道']
    },
    service: {
      '存车线': ['员工通道', '07 号车'],
      '07 号车': ['获得逆流', '车厢挡板'],
      '运输井': ['上车台', '北线'],
      '北线': ['推车', '伸缩桥'],
      '理货间': ['四跑楼梯', '理货间', '失物厅']
    },
    'case-power': {
      '第一趟': ['先去巡视室'],
      '绕行': ['返回站台'],
      '第二趟': ['直奔配电室']
    },
    'case-rescue': {
      '第一次救援': ['先救陈屿'],
      '广播室正门': ['绿门外的钟'],
      '第二次救援': ['先救罗远'],
      '报站键': ['赶回检票室']
    },
    'case-tutorial': {
      '车厢连接处': ['逆流']
    },
    'case-lift': {
      '主线': ['顶层下车'],
      '南线': ['西端楼梯'],
      '北线': ['红门外侧'],
      '支线': ['半层跳车'],
      '设备间': ['04 号机房'],
      '两条路汇合': ['红门内侧']
    },
    'case-boss': {
      '失物厅': ['站长'],
      '广播室支援': ['报站声']
    }
  };
  function routeColor(id,step) {
    if (id === 'case-power') return step === '第二趟' ? 'rust' : 'teal';
    if (id === 'case-rescue') return ['第一次救援','广播室正门'].includes(step) ? 'teal' : 'rust';
    if (id === 'case-lift') return ['主线','南线','北线'].includes(step) ? 'rust' : 'teal';
    return '';
  }
  function waypoint(guide,page,location) {
    const id = location;
    if (guide.dataset.current === id) return;
    guide.dataset.current = id;
    guide.replaceChildren();
    if (!location) return;
    const names = keys[page.id]?.[location];
    function add(text,style) {
      const node = document.createElement('span');
      node.textContent = text;
      node.className = style;
      guide.append(node);
    }
    if (!names || (page.id !== 'structure' && location !== '理货间')) add(location,'phase');
    if (names) names.forEach((name,i) => {
      const tone = page.classList.contains('duo') ? routeColor(page.id,location) : '';
      const separate = i > 0 && (tone || location === '三站路线');
      add(name,'landmark ' + tone + (separate ? ' separate' : i > 0 ? ' connected' : ''));
    });
    if (!reduced.matches) guide.animate([{opacity:.18},{opacity:1}],{duration:250,easing:'ease-out'});
  }
  const phrases = /(罗远|陈屿|[01]\d 号(?:机房|车)|存档钟|站台钟|河湾路站|市中心站|城南站|检票室|后廊|广播室|配电室|巡视室|检修梯|失物厅|理货间|配电柜|员工通道|强化怪|悬臂运输车|运输车|主动回溯|逆流|站长|上车台|消防门|报站键|南线|北线|挡板|存车线|报站声|短暂僵直|时间能力|设备间|检修区|检票口|西端|东端|赶到|开枪|停下|运输井|站厅|站台|顶层|半路|支路)/g;
  function setLine(words, text) {
    const parts = text.split(phrases);
    words.replaceChildren(...parts.map((part,i) => {
      if (!(i % 2)) return part;
      const keep = document.createElement('span');
      keep.textContent = part;
      return keep;
    }));
  }
  function caption(page, video, first) {
    const words = page.querySelector('.copy');
    if (!words) return;
    const guide = page.querySelector('.waypoint');
    const timings = cues[page.id] || [];
    let line = fallbackText[selected], location = '';
    for (const [at, place, copy] of timings) {
      if (video.currentTime < at) break;
      location = place;
      if (copy) line = copy;
    }
    waypoint(guide,page,location);
    if (!first && line === words.textContent) return;
    setLine(words,line);
    if (!first && !reduced.matches) {
      words.animate([{ opacity: .14, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
        { duration: 355, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
  }
  // Both panels belong to the same encoded frame. Duplex layouts keep a single timebase
  // even when the browser skips a frame or suspends the decoder in the background.
  const upright = matchMedia('(max-aspect-ratio:1/1)');
  function present(page, initial) {
    const clip = page.querySelector('video');
    const controller = new AbortController();
    const { signal } = controller;
    const on = (target, event, fn) => target.addEventListener(event, fn, { signal });
    const map = isMap(clip);
    // Each film carries its own timed narration. A new visit starts a fresh reading.
    // The images keep looping silently after the first spoken pass.
    let finished = false, heard = false;
    function applySound() {
      clip.muted = !narrated || finished;
      clip.loop = !map && clip.muted;
    }
    let held = false, failed = false, token = 0, restore = null;
    let timer = 0, due = 0, runAfter = null, remaining = 0;
    function schedule(fn, ms) {
      clearTimeout(timer);
      runAfter = fn;
      remaining = ms;
      if (signal.aborted || document.hidden || held) return;
      due = performance.now() + ms;
      timer = setTimeout(() => {
        timer = 0;
        runAfter = null;
        if (!signal.aborted) fn();
      }, ms);
    }
    function pause() {
      ++token;
      clip.pause();
      if (timer) {
        clearTimeout(timer);
        timer = 0;
        remaining = Math.max(0, due - performance.now());
      }
    }
    function notice(message) {
      const area = clip.parentNode;
      let p = area.querySelector('.error');
      if (!message) return p?.remove();
      if (!p) {
        p = document.createElement('span');
        p.className = 'error';
        p.setAttribute('role','status');
        area.append(p);
      }
      p.textContent = message;
    }
    function blocked(err) {
      if (signal.aborted || document.hidden || err?.name === 'AbortError') return;
      failed = err?.name !== 'NotAllowedError';
      notice(failed ? '片段未能加载，请重试。' : '浏览器暂停了自动播放，按播放键继续。');
      held = true;
      pause();
      controls(true,failed);
    }
    function beginReading() {
      if (!narrated || finished || heard || held || clip.ended || restore !== null) return;
      // Hear a complete sentence when turning the sound on part-way through.
      // While paused, defer the seek until the reader resumes the film.
      let begin = 0;
      for (const [at] of cues[page.id] || []) {
        if (at > clip.currentTime) break;
        begin = at;
      }
      if (clip.currentTime - begin > .18) clip.currentTime = begin;
      heard = true;
    }
    function start() {
      if (document.hidden || held || signal.aborted || restore !== null) return;
      const request = ++token;
      beginReading();
      applySound();
      clip.playbackRate = map ? .94 : 1;
      clip.play().catch(err => {
        if (request !== token || signal.aborted) return;
        // Some browsers require a new gesture for a different media element.
        if (err?.name === 'NotAllowedError' && !clip.muted) {
          heard = false;
          setNarration(false);
          start();
        } else blocked(err);
      });
    }
    function resume() {
      if (signal.aborted || held || document.hidden) return;
      if (runAfter) schedule(runAfter,remaining);
      else start();
    }
    const source = () => upright.matches && clip.dataset.stack ? clip.dataset.stack : clip.dataset.src;
    function loadFilm(keepPosition) {
      const url = source();
      if (keepPosition && url === clip.getAttribute('src')) return;
      const saved = restore ?? clip.currentTime;
      if (keepPosition) pause();
      // If an orientation change interrupts a seek, keep the original destination.
      restore = keepPosition ? saved : null;
      clip.poster = url.replace(/\.mp4$/,'.webp');
      clip.preload = 'auto';
      if (url !== clip.getAttribute('src')) clip.src = url;
      else if (clip.readyState) clip.currentTime = 0;
      if (keepPosition && failed) {
        failed = false;
        notice('');
        controls(held);
      }
    }
    applySound();
    on(sound,'click',() => {
      setNarration(!narrated);
      if (narrated && finished) {
        finished = false;
        heard = false;
      }
      beginReading();
      applySound();
      if (narrated && !held && !runAfter && clip.paused) start();
    });
    on(clip,'error',() => { if (clip.error) blocked(clip.error); });
    on(clip,'loadedmetadata',() => {
      if (restore === null || clip.readyState === 0) return;
      clip.currentTime = Math.max(0,Math.min(restore,clip.duration - .034));
      restore = null;
      caption(page,clip,true);
      resume();
    });
    if (clip.dataset.stack) on(upright,'change',() => loadFilm(true));
    on(clip,'ended',() => {
      if (!clip.ended || restore !== null) return;
      if (!clip.muted) {
        finished = true;
        applySound();
      }
      const rewind = () => {
        clip.currentTime = 0;
        caption(page,clip,true);
        if (map) schedule(start,1650);
        else start();
      };
      if (map) schedule(rewind,2150);
      else rewind();
    });
    if (page.id === 'overview') on(clip,'timeupdate',() => {
      page.classList.toggle('interruption',clip.currentTime >= 6.35 && clip.currentTime < 9);
    });
    if (cues[page.id]) {
      const update = () => {
        if (restore === null && !clip.ended) caption(page,clip,false);
      };
      on(clip,'timeupdate',update);
      on(clip,'seeked',update);
    }
    loadFilm(false);
    caption(page,clip,true);
    on(document,'visibilitychange',() => { if (document.hidden) pause(); else resume(); });
    on(window,'pagehide',pause);
    on(window,'pageshow',e => { if (e.persisted) resume(); });
    on(motion,'click',() => {
      held = !held;
      if (held) pause();
      else {
        notice('');
        if (failed) {
          failed = false;
          clip.load();
        }
        resume();
      }
      controls(held);
    });
    controls(false);
    if (map) schedule(start,initial ? 1900 : 2350);
    else if (!initial && !reduced.matches) schedule(start,page.classList.contains('duo') ? 540 : 395);
    else start();
    return () => {
      controller.abort();
      pause();
      clip.muted = true;
      notice('');
    };
  }

  function settle(page) {
    page.classList.remove('out','interruption');
    if (page === pages[selected]) return;
    for (const film of page.querySelectorAll('video[src]')) {
      film.pause();
      film.removeAttribute('src');
      film.preload = 'none';
      film.load();
    }
  }
  function turn(from,to,direction) {
    animations.forEach(animation => animation.cancel());
    animations = [];
    for (const old of reader.querySelectorAll('.out')) if (old !== from) settle(old);
    if (!from) {
      if (reduced.matches || !to.classList.contains('cover')) return;
      const text = to.querySelectorAll('.stamp,h1,.intro,.actions,.enter,.chapter-no,.chapter-copy h2,.contents,.contact');
      text.forEach((el,i) => animations.push(el.animate(
        [{opacity:.05,transform:'translateY(12px)'}, {opacity:1,transform:'translateY(0)'}],
        {duration:690,delay:i*55,easing:'cubic-bezier(.21,.8,.18,1)',fill:'backwards'})));
      return;
    }
    if (reduced.matches) return settle(from);
    from.classList.add('out');
    const timing = { duration:635, easing:'cubic-bezier(.62,.02,.15,1)' };
    const exit = from.animate([
      { transform:'translateY(0)',opacity:1 },
      { transform:'translateY(' + -direction*26 + '%)',opacity:.58 }
    ],timing);
    const enter = to.animate([
      {transform:'translateY(' + direction*100 + '%)'},
      {transform:'translateY(0)'}
    ],timing);
    const captionArea = to.querySelector('figcaption, .cover-copy');
    const fade = captionArea.animate([{opacity:.14},{opacity:1}],{delay:245,duration:480,fill:'backwards',easing:'ease-out'});
    animations.push(enter,exit,fade);
    if (to.classList.contains('chapter')) {
      const beat = {duration:805,delay:196,easing:'cubic-bezier(.2,.71,.18,1)',fill:'backwards'};
      animations.push(
        to.querySelector('.chapter-art').animate([
          {transform:'scale(1.036)',opacity:.28},{transform:'scale(1)',opacity:1}
        ],{...beat,duration:1120}),
        to.querySelector('.chapter-no i').animate([
          {transform:'scaleX(0)'},{transform:'scaleX(1)'}
        ],{...beat,delay:370,duration:615}),
        to.querySelector('h2').animate([
          {transform:'translateY(.16em)',opacity:.24},{transform:'translateY(0)',opacity:1}
        ],beat),
        to.querySelector('.contents').animate([{opacity:0},{opacity:1}],{...beat,delay:488,duration:556})
      );
    }
    const contact = to.querySelector('.contact');
    if (contact) animations.push(contact.animate(
      [{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
      {delay:575,duration:540,fill:'backwards',easing:'cubic-bezier(.2,.71,.18,1)'}));
    enter.onfinish = () => settle(from);
  }
  function show(number, initial = false) {
    const n = limit(number);
    if (n === selected) return;
    const old = pages[selected], page = pages[n], direction = n > selected ? 1 : -1;
    release();
    if (old?.contains(document.activeElement) || rail.contains(document.activeElement)) document.activeElement.blur();
    selected = n;
    pages.forEach((p,i) => {
      p.inert = n !== i;
      p.classList.toggle('active', i === n);
      if (i === n) stops[i].setAttribute('aria-current','step');
      else stops[i].removeAttribute('aria-current');
    });
    document.body.classList.toggle('paper',page.classList.contains('plan'));
    document.body.classList.toggle('first',page.classList.contains('cover'));
    document.querySelector('#part').textContent = page.dataset.part;
    document.querySelector('#current').textContent = two(n+1);
    const nextName = document.querySelector('.next-page');
    nextName.textContent = n < pages.length - 1 ? '下一页　' + heading(pages[n + 1]) : '全篇结束';
    theme.content = page.classList.contains('plan') ? '#f1f3f0' : '#081518';
    rail.style.setProperty('--distance', String(n/(pages.length-1)));
    announce.textContent = '第 ' + (n+1) + ' 页，共 ' + pages.length + ' 页。' + heading(page);
    if (!initial && location.hash !== '#'+page.id) history.replaceState(null,'','#'+page.id);
    turn(old,page,direction);
    release = present(page,initial);
  }
  function locate(hash) {
    const id = hash.slice(1);
    if (id === 'cases') return pages.findIndex(p => p.id === 'chapter-design');
    return Math.max(0,pages.findIndex(p => p.id === id));
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.body.classList.add('ready');
  window.scrollTo(0,0);
  show(locate(location.hash),true);
  window.addEventListener('hashchange',() => show(locate(location.hash)));
  document.addEventListener('click',e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    show(locate(link.hash));
  });

  // Latch a wheel gesture until it goes quiet. A trackpad can send many
  // decaying deltas after the hand has lifted, past the end of the turn.
  let lastTime = -Infinity, lastTurn = -Infinity, lastSign = 0, sum = 0, taken = false;
  window.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const now = performance.now(), dir = Math.sign(e.deltaY);
    const dy = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1);
    if (now-lastTime > 165 || dir !== lastSign) {
      sum = 0;
      taken = false;
    }
    lastTime = now;
    lastSign = dir;
    if (taken) return;
    sum += dy;
    if (sum < 28 && !e.deltaMode) return;
    taken = true;
    if (now - lastTurn < (reduced.matches ? 190 : 490)) return;
    const next = limit(selected + dir);
    if (next !== selected) {
      lastTurn = now;
      show(next);
    }
  },{passive:false});

  let origin;
  window.addEventListener('touchstart', e => {
    origin = e.touches.length === 1 && (window.visualViewport?.scale || 1) <= 1.01 ? e.touches[0] : null;
  },{passive:true});
  window.addEventListener('touchend', e => {
    if (!origin || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - origin.clientX;
    const dy = e.changedTouches[0].clientY - origin.clientY;
    origin = null;
    if (Math.abs(dy) >= 35 && Math.abs(dy) > Math.abs(dx)*1.2) show(selected - Math.sign(dy));
  },{passive:true});
  window.addEventListener('touchcancel',() => {origin = null;},{passive:true});
  window.addEventListener('keydown',e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing) return;
    if (e.key === ' ' && e.target.closest('button,a')) return;
    let next;
    switch (e.key) {
      case 'ArrowDown': case 'ArrowRight': case 'PageDown': next = selected + 1; break;
      case 'ArrowUp': case 'ArrowLeft': case 'PageUp': next = selected - 1; break;
      case ' ': next = selected + (e.shiftKey ? -1 : 1); break;
      case 'Home': next = 0; break;
      case 'End': next = pages.length - 1; break;
      default: return;
    }
    e.preventDefault();
    if (!e.repeat) show(next);
  });
})();
