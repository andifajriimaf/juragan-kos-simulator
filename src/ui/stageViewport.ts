export function syncStageViewport(mobile: boolean) {
  const vv = window.visualViewport;
  const vw = Math.max(1, Math.round(vv?.width ?? window.innerWidth));
  const vh = Math.max(1, Math.round(vv?.height ?? window.innerHeight));
  const isPhonePortrait = mobile && vh > vw && Math.min(vw, vh) <= 560;
  document.body.classList.toggle('auto-landscape-rotated', isPhonePortrait);
  const container = document.getElementById('game-container') || document.body;
  const w = isPhonePortrait ? vh : Math.max(1, container.clientWidth || vw);
  const h = isPhonePortrait ? vw : Math.max(1, container.clientHeight || vh);
  if (isPhonePortrait) {
    document.body.style.width = `${w}px`;
    document.body.style.height = `${h}px`;
    document.body.style.top = `${Math.round(vv?.offsetTop ?? 0)}px`;
    document.body.style.left = `${Math.round((vv?.offsetLeft ?? 0) + vw)}px`;
  } else {
    document.body.style.width = '';
    document.body.style.height = '';
    document.body.style.top = '';
    document.body.style.left = '';
  }
  return { w, h };
}
