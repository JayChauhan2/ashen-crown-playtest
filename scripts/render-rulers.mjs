import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5180/@vite/client');
  for (const id of ['veyra', 'redreach', 'elderfen', 'glasscourt', 'saltmere', 'highmere']) {
    const asset = await page.evaluate(async (id) => {
      const { royalPortrait } = await import('/src/view/rulers.ts');
      const canvas = document.createElement('canvas');
      canvas.width = 280;
      canvas.height = 300;
      const scene = await royalPortrait(id, canvas);
      const image = canvas.toDataURL('image/webp', 0.91).split(',')[1];
      scene.dispose();
      return image;
    }, id);
    await writeFile('public/rulers/' + id + '.webp', Buffer.from(asset, 'base64'));
  }
} finally {
  await browser.close();
}
