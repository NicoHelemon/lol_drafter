// Offline guide clips. Run in a scratch directory as described in docs/ux7b/README.md.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas'),
  fs = require('fs');
const w = 1280,
  h = 720,
  canvas = createCanvas(w, h),
  c = canvas.getContext('2d');
const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
function mix(t, a, b, start, end) {
  const u = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return lerp(a, b, u * u * (3 - 2 * u));
}
const wide = [0, 0, 1366],
  seats = [369, 155, 553],
  consent = [301, 189, 764],
  top = [611, 12, 755],
  metrics = [528, 337, 838],
  side = [0, 52, 782];
// Seconds, frame, crop (x, y, width), pointer from/to, gesture, caption and optional final crop.
// Duration, cover shot index, shots.
const films = {
  moves: [
    18,
    0,
    [
      [
        0,
        'moves',
        [160, 84, 877],
        [458, 296],
        [603, 243],
        'hold',
        'Drag Renekton’s portrait to Jungle.',
        seats,
      ],
      [2, 'portraitdrag', seats, [603, 243], [603, 350], 'drag'],
      [3.5, 'portraitaccept', consent, [675, 419], [842, 514], 'click', 'Lynx accepts the champion swap.'],
      [6, 'portraitdone', seats, [757, 401], [748, 405], '', 'Milo stays Top. Lynx stays Jungle.'],
      [9, 'portraitdone', seats, [748, 405], [683, 243], 'hold', 'Now drag Milo’s role handle to Jungle.'],
      [10.5, 'roledrag', seats, [683, 243], [683, 350], 'drag'],
      [12, 'roleaccept', consent, [671, 420], [842, 480], 'click', 'Lynx accepts the role swap.'],
      [
        14.5,
        'roledone',
        seats,
        [748, 405],
        [815, 406],
        '',
        'Milo moves to Jungle with Lee Sin.',
        [243, 110, 805],
      ],
    ],
  ],
  swaps: [
    13,
    1,
    [
      [
        0,
        'swaps',
        [108, 57, 1130],
        [432, 332],
        [582, 222],
        '',
        'Hover over the green arrows.',
        [267, 52, 908],
      ],
      [3, 'green', [403, 44, 536], [582, 222], [582, 222], '', 'Check the new roles and the change in draft advantage.'],
      [6, 'green', [403, 44, 536], [582, 222], [582, 222], 'click', 'Click to swap Jayce and Akali.'],
      [
        8,
        'swapped',
        [267, 52, 908],
        [582, 222],
        [446, 347],
        '',
        'Akali is now Top. Jayce is Mid.',
        [139, 63, 1090],
      ],
    ],
  ],
  compare: [
    21,
    5,
    [
      [0, 'base', wide, [741, 301], [1068, 75], 'click', 'Analyze the starting pools.', top],
      [
        3,
        'analyze',
        wide,
        [1068, 75],
        [1260, 431],
        'click',
        'Save this result with Set as reference.',
        metrics,
      ],
      [6.5, 'ref', metrics, [1260, 431], [815, 532], 'click', 'Open Suggested bans.'],
      [9, 'suggest', metrics, [815, 532], [1298, 595], 'click', 'Test a ban on Yunara.'],
      [12, 'ban', wide, [1298, 595], [1247, 482], 'click', 'Once the results update, open Compare.', metrics],
      [15.5, 'compare', [220, 147, 926], [964, 493], [920, 296], '', 'Expected advantage rises by 0.043.'],
    ],
  ],
  find: [
    19,
    1,
    [
      [0, 'base', side, [340, 172], [1233, 75], 'click', 'Run Find best compositions.', wide],
      [
        3.5,
        'rank',
        [0, 68, 1366],
        [1194, 408],
        [1155, 482],
        'click',
        'Open View details for the top lineup.',
        [599, 331, 767],
      ],
      [
        7.5,
        'details',
        [0, 68, 1366],
        [1155, 482],
        [882, 580],
        '',
        'Check the lineup against the enemy pools.',
      ],
      [
        11,
        'details',
        [0, 68, 1366],
        [882, 580],
        [1260, 402],
        'click',
        'Choose Select composition.',
        [689, 251, 677],
      ],
      [14.5, 'fixed', wide, [1260, 402], [412, 308], '', 'All five allied picks are now fixed.', side],
    ],
  ],
  screenshot: [
    14,
    1,
    [
      [
        0,
        'empty',
        wide,
        [692, 318],
        [962, 74],
        'click',
        'Open Import screenshot in Open draft.',
        [402, 8, 761],
      ],
      [
        3,
        'choose',
        [420, 22, 685],
        [962, 74],
        [946, 186],
        'click',
        'Choose a cropped champion-select image.',
      ],
      [6, 'recognize', [420, 22, 685], [946, 186], [1007, 269], '', 'Wait for recognition on your device.'],
      [8, 'ocr', [420, 22, 685], [1007, 269], [1030, 309], '', 'Check the import message.'],
      [
        10.5,
        'imported',
        [188, 50, 990],
        [990, 320],
        [850, 413],
        '',
        'Review picks and bans on both sides.',
        [85, 53, 1196],
      ],
    ],
  ],
};
const id = process.argv[2],
  [duration, poster, shots] = films[id];
(async () => {
  const imgs = {};
  for (let k of new Set(shots.map((s) => s[1]))) imgs[k] = await loadImage('frames/' + k + '.png');
  const captions = shots.filter((row) => row[6]);
  for (let i = 0; i < duration * 24; i++) {
    let t = i / 24,
      j = shots.findLastIndex((v) => v[0] <= t),
      s = captions.findLastIndex((v) => v[0] <= t);
    const [start, fn, view, from, to, gesture, , endView] = shots[j],
      end = shots[j + 1]?.[0] ?? duration;
    const [l, u, width] = mix(t, view, endView || view, start + 0.21, end - 0.73);
    c.imageSmoothingQuality = 'high';
    c.drawImage(imgs[fn], l * 2, u * 2, width * 2, width * 0.51 * 2, 0, 0, 1280, 653);
    let [x, y] = mix(
      t,
      from,
      to,
      start + (gesture === 'drag' ? 0 : 0.25),
      end - (gesture === 'drag' ? 0.25 : 0.63),
    );
    x = ((x - l) * w) / width;
    y = ((y - u) * w) / width;
    c.save();
    c.translate(x, y);
    c.shadowBlur = 4;
    c.shadowColor = '#000';
    c.shadowOffsetY = 2;
    let f = t - end + 0.48;
    if (gesture === 'drag' || (gesture && f > 0)) {
      if (gesture === 'drag') f = 0.22;
      c.beginPath();
      c.arc(0, 0, 9 + f * 55, 0, 2 * Math.PI);
      c.strokeStyle = 'rgba(255,214,142,' + (1 - f * 1.8) + ')';
      c.lineWidth = 4;
      c.stroke();
    }
    const cursor = new Path2D('M0 0 L2 33 L10 25 L16 37 L23 34 L17 22 L29 21 Z');
    c.fillStyle = 'white';
    c.strokeStyle = '#091321';
    c.lineWidth = 2.4;
    c.stroke(cursor);
    c.fill(cursor);
    c.restore();
    c.fillStyle = '#111e30';
    c.fillRect(0, 653, w, 67);
    c.fillStyle = '#35465b';
    c.fillRect(0, 653, w, 1);
    c.beginPath();
    c.arc(54, 686, 22, 0, 2 * Math.PI);
    c.fillStyle = '#f7d28a';
    c.fill();
    c.font = 'bold 26px "DejaVu Sans"';
    c.textAlign = 'center';
    c.fillStyle = '#0b1522';
    c.fillText(s === captions.length - 1 ? '✓' : String(s + 1), 54, 695);
    c.fillStyle = '#edf3fa';
    c.textAlign = 'left';
    c.fillText(captions[s][6], 94, 695);
    for (let k = 0; k < captions.length; k++) {
      c.fillStyle = k <= s ? '#f1ce8b' : '#35465b';
      c.fillRect(1250 + (k - captions.length) * 31, 685, 24, 5);
    }
    if (j === poster && Math.abs(t - start) < 0.02)
      fs.writeFileSync(id + '.webp', canvas.toBuffer('image/webp', 88));
    if (!process.stdout.write(canvas.data())) await new Promise((res) => process.stdout.once('drain', res));
  }
})();
