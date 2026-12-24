// Optional bookmark controls for the local gallery. Only move the camera.
// Staying in the same scene preserves the current sun and the tile cache.
export async function landmarks(key, move) {
  const response = await fetch(new URL('./north/views.json', import.meta.url));
  if (!response.ok) throw new Error('Gallery positions unavailable');
  const views = await response.json();
  const deck = document.createElement('aside');
  deck.id = 'north-bookmarks';
  const root = deck.attachShadow({mode:'open'});
  root.innerHTML = `
    <style>
    :host { position:fixed;bottom:calc(78px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:60;pointer-events:auto; }
    nav{display:flex;align-items:center;gap:3px;font:14px system-ui;color:#f4f6f0;background:#101e25f5;
        border:1px solid #ffffff42;border-radius:14px;padding:5px;box-shadow:0 3px 30px #08131936}
    button,select{background:none;color:inherit;border:none;font:inherit;cursor:pointer;border-radius:9px;height:38px}
    button:hover,select:hover{background:#32474c}
    button{font-size:19px;padding:0 11px;color:#aaebcd}
    button:focus-visible,select:focus-visible{outline:2px solid #aaebcd}
    select{max-width:min(270px,46vw);padding:0 5px;text-overflow:ellipsis}
    option,optgroup{background:#101e25;color:#fff}
    nav.small :not(#hide){display:none}
    nav.small #hide{font-size:14px;height:30px}
    @media(max-width:1024px){:host{bottom:calc(max(182px, var(--drive-clear, 182px)) + env(safe-area-inset-bottom))}}
    :host-context(html.has-touch){bottom:calc(max(182px, var(--drive-clear, 182px)) + env(safe-area-inset-bottom))}
    @media(max-height:470px){:host{bottom:auto;top:8px}}
    </style>
    <nav aria-label="Explore Austin">
     <button id="back" aria-label="Previous viewpoint">←</button>
     <select title="Jump to another view in this light" aria-label="City viewpoints"></select>
     <button id="next" aria-label="Next viewpoint">→</button>
     <button id="hide" title="Hide viewpoints" aria-label="Hide viewpoints">−</button>
    </nav>`;
  const $=s=>root.querySelector(s);
  const select=$('select'), groups=new Map();
  const menu=document.createElement('option');
  menu.textContent='Jump to a view';menu.value='';menu.disabled=true;select.add(menu);
  for (const v of views) {
    if (!groups.has(v.group)) {
      const group=document.createElement('optgroup');
      group.label=v.group;select.append(group);groups.set(v.group,group);
    }
    groups.get(v.group).append(new Option(v.title,v.key));
  }
  const ordered=Array.from(select.options).slice(1).map(o=>views.find(v=>v.key===o.value));
  let i=ordered.findIndex(v=>v.key===key);
  select.value=i<0?'':key;
  const jump=n=>{
    i=(n+ordered.length)%ordered.length;
    const {key,pose}=ordered[i];select.value=key;
    const [x,z,y,distance,polarDeg,azimuthDeg]=pose;
    move({target:[x,y,z],distance,polarDeg,azimuthDeg});
    const url=new URL(location.href);url.searchParams.set('view',pose.join(','));
    url.searchParams.set('views',key);
    history.replaceState(null,'',url);
  };
  select.onchange=()=>jump(select.selectedIndex-1);
  $('#next').onclick=()=>jump(i+1);
  $('#back').onclick=()=>jump(i<0?ordered.length-1:i-1);
  $('#hide').onclick=e=>{
    const small=$('nav').classList.toggle('small');
    e.target.textContent=small?'Views':'−';
    e.target.title=small?'Show viewpoints':'Hide viewpoints';
    e.target.setAttribute('aria-label',e.target.title);
  };
  for(const type of ['keydown','pointerdown','wheel','click'])deck.addEventListener(type,e=>e.stopPropagation());
  document.body.append(deck);
}
