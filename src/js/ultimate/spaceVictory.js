/**
 * The SPECIAL VICTORY presentation of INFERNO SLAM (design/ultimates.md): after the planet is gone there is
 * no arena to return to. The space scene stays on screen - its last light fading, the remains drifting away -
 * and over it, in the centre, "<NAME> WINS" in metallic gold with a fiery glow, a short entrance, then the
 * mode's own navigation (rematch / restart, character selection, main menu) adapted to this screen. No
 * victory animation, no combat HUD. Exclusive to the ultimates whose outcome names it.
 */

/**
 * @param {import('./ultimateSystem.js').UltimateSystem} sys
 * @param {{doc?:Document, sound?:(name:string)=>void, nameOf:(f:object)=>string}} o
 */
export function registerSpaceVictory(sys, { doc = document, sound = () => {}, nameOf }) {
  sys.registerPresentation('spaceVictory', (cine, result) => {
    const root = doc.querySelector('#ult-victory');
    const title = root.querySelector('.uv-title'), sub = root.querySelector('.uv-sub'), detail = root.querySelector('.uv-detail'), nav = root.querySelector('.uv-nav');
    const name = `${nameOf(result.winner)} WINS`;
    title.textContent = name;
    title.dataset.text = name;
    sub.textContent = cine.def.victorySub || '';
    detail.textContent = '';
    nav.innerHTML = '';
    root.classList.remove('go', 'nav-on');
    let t = 0, shown = false, navOn = false, opts = [];
    const pres = {
      /** The mode's navigation (shown after the title's entrance): [{label, fn, primary?}], a detail line. */
      show({ options = [], detailText = '' } = {}) {
        opts = options;
        detail.textContent = detailText;
        nav.innerHTML = '';
        for (const o of options) {
          const b = doc.createElement('button');
          b.className = o.primary ? 'cta small' : 'chip-btn';
          b.innerHTML = o.primary ? `<span class="cta-text">${o.label}</span>` : o.label;
          b.addEventListener('click', (e) => { e.preventDefault(); if (navOn) o.fn(); });
          nav.appendChild(b);
        }
      },
      update(dt) {
        t += dt;
        // the space scene's remains drift off and fade while the title holds
        if (cine.view && cine.view.fadeOut) cine.view.fadeOut(dt, 10);
        if (!shown && t >= (cine.def.victoryDelay ?? 0.6)) { shown = true; root.classList.add('go'); sound('victory'); }
        if (!navOn && t >= (cine.def.victoryDelay ?? 0.6) + 1.3) { navOn = true; root.classList.add('nav-on'); }
      },
      get options() { return opts; },
      get navReady() { return navOn; },
      dispose() { root.classList.remove('go', 'nav-on'); nav.innerHTML = ''; },
    };
    return pres;
  });
}
