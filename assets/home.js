(() => {
  'use strict';
  const scene = document.querySelector('.gallery');
  const background = scene.querySelector('.scene__background');
  const lights = scene.querySelector('.scene__lights');
  const tooltip = document.querySelector('.object-title');
  const overlay = document.querySelector('.white-transition');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 701px) and (min-aspect-ratio: 1/1)');
  const links = [...scene.querySelectorAll('.exhibit')];
  let active = null;
  let keyboard = false;
  let titleTimer = 0;
  let navigationTimer = 0;
  let recoveryTimer = 0;
  let navigating = false;
  let flash = null;
  let target = {x:0,y:0};
  let current = {x:0,y:0};
  let frame = 0;
  let previousTime = 0;
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

  function tick(time) {
    frame=0;
    const elapsed=previousTime?Math.min(time-previousTime,50):16.7;
    previousTime=time;
    const blend=1-Math.exp(-elapsed/85);
    current.x+=(target.x-current.x)*blend;
    current.y+=(target.y-current.y)*blend;
    background.style.transform='translate3d('+current.x.toFixed(3)+'px,'+current.y.toFixed(3)+'px,0)';
    lights.style.transform='translate3d('+(current.x*.45).toFixed(3)+'px,'+(current.y*.45).toFixed(3)+'px,0)';
    if(Math.abs(target.x-current.x)>.01||Math.abs(target.y-current.y)>.01)frame=requestAnimationFrame(tick);
    else previousTime=0;
  }
  function requestFrame(){if(!frame)frame=requestAnimationFrame(tick);}

  function linkCenter(link,box) {
    if (link.dataset.project !== 'metro') return box.left+box.width/2;
    // Keep lettering aligned with the front door, not the receding left flank.
    const matrix=link.querySelector('.train').getScreenCTM();
    return matrix ? matrix.e + 809*matrix.a : box.left+box.width/2;
  }
  function placeTitle() {
    if (!active) return;
    const box = active.getBoundingClientRect();
    const half = tooltip.offsetWidth/2;
    const x = clamp(linkCenter(active,box),half+16,innerWidth-half-16);
    const y = clamp(box.bottom+10,16,innerHeight-tooltip.offsetHeight-20);
    tooltip.style.left = x+'px';
    tooltip.style.top = y+'px';
  }

  function hideTitle() {
    clearTimeout(titleTimer);
    tooltip.classList.remove('is-visible');
    tooltip.setAttribute('aria-hidden','true');
    active = null;
    delete scene.dataset.active;
  }
  function select(link,fromKeyboard) {
    hideTitle();
    active = link;
    keyboard = fromKeyboard;
    scene.dataset.active = link.dataset.project;
    tooltip.dataset.project = link.dataset.project;
    tooltip.querySelector('.object-title__name').textContent = link.dataset.title;
    tooltip.querySelector('.object-title__action').textContent = link.dataset.action;
    placeTitle();
    const show = () => {
      if (active !== link) return;
      tooltip.classList.add('is-visible');
      tooltip.setAttribute('aria-hidden','false');
    };
    if (fromKeyboard) show();
    else titleTimer = setTimeout(show,200);
  }

  scene.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||navigating||!fine.matches||reduced.matches)return;
    const rect=scene.getBoundingClientRect();
    target.x=clamp(((event.clientX-rect.left)/rect.width-.5)*-16,-8,8);
    target.y=clamp(((event.clientY-rect.top)/rect.height-.5)*-8,-4,4);
    requestFrame();
  },{passive:true});
  scene.addEventListener('pointerleave',() => {
    target={x:0,y:0};requestFrame();
    if (!keyboard) hideTitle();
  });

  function reset() {
    clearTimeout(navigationTimer);
    clearTimeout(recoveryTimer);
    if (flash) flash.cancel();
    navigating = false;
    document.body.classList.remove('is-transitioning');
    target={x:0,y:0};current={x:0,y:0};
    cancelAnimationFrame(frame);frame=0;previousTime=0;
    background.style.transform='none';lights.style.transform='none';
    hideTitle();
  }
  for (const link of links) {
    link.addEventListener('pointerenter',event => {
      if (event.pointerType !== 'mouse') return;
      select(link,false);
    });
    link.addEventListener('pointerleave',() => { if (active===link && !keyboard) hideTitle(); });
    link.addEventListener('focus',() => { if (link.matches(':focus-visible')) select(link,true); });
    link.addEventListener('blur',() => { if (active===link) hideTitle(); });
    link.addEventListener('click',event => {
      if (event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (reduced.matches || event.detail === 0) return;
      if (link.target==='_blank' || link.hasAttribute('download')) {
        if (flash) flash.cancel();
        flash = overlay.animate([{opacity:0},{opacity:.88,offset:.45},{opacity:0}],{duration:220,easing:'cubic-bezier(.23,1,.32,1)'});
        return; // Native links execute immediately, including IDM-managed PDF downloads.
      }
      event.preventDefault();
      if (navigating) return;
      navigating = true;
      hideTitle();
      document.body.classList.add('is-transitioning');
      navigationTimer = setTimeout(() => {
        location.assign(link.href);
        recoveryTimer = setTimeout(reset,1200);
      },220);
    });
  }
  reduced.addEventListener('change',reset);
  fine.addEventListener('change',reset);
  addEventListener('resize',reset);
  addEventListener('pageshow',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;previousTime=0;}});
})();
