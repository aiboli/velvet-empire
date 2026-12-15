import type { Rng } from '../../sim/rng';

// The last three cells next to the blade signs in the shared sign atlas.
export const MURAL_W = 208;
export const MURAL_H = 240;
export const muralLeft = (index: number) => 384 + index * MURAL_W;
export const MURAL_TOP = 904;

const TRADES = [
  { name: 'COAST LINE', trade: 'FREIGHT', ground: '#75483e', dark: '#293b40' },
  { name: 'UNION', trade: 'ICE & COAL', ground: '#53645d', dark: '#2e464b' },
  { name: 'MILLER', trade: 'TEXTILE MILLS', ground: '#866b43', dark: '#51433a' },
];

/** Each advertisement has a two-ink trade mark that stays legible when the type gets small. */
export function paintTradeMurals(g: CanvasRenderingContext2D, rng: Rng) {
  const paper = '#dac9a1';
  TRADES.forEach((trade, i) => {
    g.save();
    g.translate(muralLeft(i), MURAL_TOP);
    g.beginPath();
    g.rect(0, 0, MURAL_W, MURAL_H);
    g.clip();
    g.fillStyle = trade.ground;
    g.fillRect(4, 4, 200, 232);
    g.strokeStyle = paper;
    g.lineWidth = 3;
    g.strokeRect(10, 10, 188, 220);
    g.fillStyle = paper;
    g.beginPath();
    g.arc(104, 102, 52, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = trade.dark;
    const shape = (points: number[][]) => {
      g.beginPath();
      for (const [j, point] of points.entries()) {
        if (j === 0) g.moveTo(point[0], point[1]);
        else g.lineTo(point[0], point[1]);
      }
      g.closePath();
      g.fill();
    };
    if (i === 0) {
      // A freighter under steam, its bow cutting the horizon line.
      shape([[29, 113], [167, 104], [147, 131], [53, 131]]);
      g.fillRect(73, 97, 61, 13);
      g.fillRect(87, 84, 26, 15);
      g.fillRect(98, 71, 10, 15);
      g.fillRect(54, 84, 3, 27);
      g.fillRect(141, 80, 3, 30);
      g.fillRect(35, 137, 135, 3);
    } else if (i === 1) {
      // A scored block of ice with contrasting facets.
      shape([[58, 86], [104, 66], [150, 84], [150, 123], [104, 143], [58, 122]]);
      g.fillStyle = '#899f93';
      shape([[62, 86], [104, 70], [145, 85], [104, 102]]);
      g.fillStyle = '#a8b7a3';
      shape([[106, 106], [146, 89], [146, 120], [106, 137]]);
    } else {
      // A spool of yarn with a loose thread.
      g.fillRect(72, 69, 62, 9);
      g.fillRect(79, 77, 48, 47);
      g.fillRect(72, 124, 62, 9);
      g.strokeStyle = trade.dark;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(82, 117);
      g.bezierCurveTo(49, 127, 71, 153, 45, 139);
      g.stroke();
      g.strokeStyle = paper;
      g.lineWidth = 2;
      for (let y = 85; y < 125; y += 8) {
        g.beginPath();
        g.moveTo(80, y);
        g.lineTo(126, y - 6);
        g.stroke();
      }
    }
    g.fillStyle = paper;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 15px Georgia, serif';
    g.fillText('R U S T P O R T', 104, 31);
    g.font = 'bold 36px Georgia, serif';
    g.fillText(trade.name, 104, 175, 172);
    g.fillRect(32, 197, 144, 2);
    g.font = 'bold 16px Arial, sans-serif';
    g.fillText(trade.trade, 104, 213);

    // Chip through to the actual masonry. Bigger flakes break the silhouette at map scale.
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (let k = 0; k < 500; k++) {
      g.fillRect(rng.range(0, MURAL_W), rng.range(0, MURAL_H), rng.range(1, 8), rng.range(1, 3));
    }
    for (let y = 10; y < MURAL_H; y += 12) g.fillRect(rng.range(0, 110), y, rng.range(25, 100), 1);
    g.restore();
  });
}
