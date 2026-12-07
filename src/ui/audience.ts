import { rulers, type Ruler } from '../sim/courts';
import type { royalPortrait } from '../view/rulers';

// Load studio geometry only when a player opens a ruler's portrait.
export function portraitGallery(host: HTMLElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'portrait-gallery';
  dialog.innerHTML =
    '<header><b></b><button aria-label="Close portrait" autofocus>×</button></header><div class="portrait-stage"></div><label>Turn portrait <input type="range" min="-65" max="65" value="10" /></label>';
  dialog.setAttribute('aria-label', 'Royal portrait');
  host.append(dialog);
  const stage = dialog.querySelector<HTMLElement>('.portrait-stage')!;
  const slider = dialog.querySelector('input')!;
  let model: Awaited<ReturnType<typeof royalPortrait>> | undefined,
    load = 0;
  function clear() {
    load++;
    model?.dispose();
    model = undefined;
    stage.replaceChildren();
  }
  dialog.querySelector('button')!.onclick = () => dialog.close();
  dialog.addEventListener('close', clear);
  slider.oninput = () => model?.draw((Number(slider.value) * Math.PI) / 180);
  return {
    async open(id: Ruler) {
      clear();
      const version = load;
      dialog.querySelector('b')!.textContent = rulers[id].name + ' · ' + rulers[id].realm;
      stage.style.backgroundImage = 'url(/rulers/' + id + '.webp)';
      slider.value = '10';
      slider.disabled = true;
      dialog.showModal();
      const canvas = document.createElement('canvas');
      canvas.width = 410;
      canvas.height = 435;
      try {
        const { royalPortrait } = await import('../view/rulers');
        if (load !== version) return;
        const portrait = await royalPortrait(id, canvas);
        if (load !== version) {
          portrait.dispose();
          return;
        }
        model = portrait;
        stage.style.backgroundImage = '';
        stage.append(canvas);
        slider.disabled = false;
      } catch {
        /* The baked portrait remains available on low-memory devices. */
      }
    },
    dispose() {
      clear();
      dialog.remove();
    },
  };
}
