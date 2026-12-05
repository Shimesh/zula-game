// An outdoor reflection environment: sky with sun, a horizon of Petah Tikva blocks and trees, warm ground.
// Used for reflections on cars, glass, windows and wet roads (much more real than a studio environment).
import * as THREE from 'three';
export function outdoorEnv(renderer, night = false) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, H / 2);
  if (night) { sky.addColorStop(0, '#05070f'); sky.addColorStop(1, '#1c1a2c'); } else { sky.addColorStop(0, '#2f63b8'); sky.addColorStop(0.7, '#9cc0ea'); sky.addColorStop(1, '#eef3f8'); }
  x.fillStyle = sky; x.fillRect(0, 0, W, H / 2);
  if (!night) { const g = x.createRadialGradient(W * 0.3, H * 0.18, 0, W * 0.3, H * 0.18, 90); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.15, 'rgba(255,250,220,.9)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H / 2);
    for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(Math.random() * W, 40 + Math.random() * 120, 40 + Math.random() * 70, 10 + Math.random() * 14, 0, 0, 7); x.fill(); } }
  // horizon: blocks of flats and trees
  let px = 0; while (px < W) { const bw = 30 + Math.random() * 70, bh = 18 + Math.random() * 46; x.fillStyle = night ? '#121018' : `hsl(${35 + Math.random() * 10},${12 + Math.random() * 10}%,${62 + Math.random() * 18}%)`; x.fillRect(px, H / 2 - bh, bw, bh);
    if (night) { x.fillStyle = '#ffcf86'; for (let k = 0; k < 6; k++) if (Math.random() < 0.5) x.fillRect(px + 4 + Math.random() * (bw - 8), H / 2 - bh + 4 + Math.random() * (bh - 8), 3, 3); }
    else { x.fillStyle = 'rgba(60,70,80,.35)'; for (let k = 0; k < 8; k++) x.fillRect(px + 4 + Math.random() * (bw - 8), H / 2 - bh + 5 + Math.random() * (bh - 10), 4, 4); }
    px += bw + Math.random() * 12; if (Math.random() < 0.5) { x.fillStyle = night ? '#0b0d0a' : '#4e6a3a'; x.beginPath(); x.arc(px, H / 2 - 10, 10 + Math.random() * 10, 0, 7); x.fill(); } }
  // ground: asphalt and sidewalks, a little lighter towards the horizon
  const gr = x.createLinearGradient(0, H / 2, 0, H); if (night) { gr.addColorStop(0, '#1a1820'); gr.addColorStop(1, '#0a0a0c'); } else { gr.addColorStop(0, '#9a958c'); gr.addColorStop(1, '#4a4a4c'); }
  x.fillStyle = gr; x.fillRect(0, H / 2, W, H / 2);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose(); return rt.texture;
}
