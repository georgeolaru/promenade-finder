/* Small screen prints for the guide. All coordinates are local to the vignette. */
const Art = (() => {
  const pine = '#124937',
    jade = '#287055',
    leaf = '#7da657',
    butter = '#ffca64',
    paper = '#fff2cd',
    red = '#ea5732',
    roof = '#24625d',
    sea = '#489da5';
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
  const line = (d, stroke = pine, width = 1) =>
    `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
  const box = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const sun = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const at = (x, y, s, body) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
  const birds = line('M0 5q5-1 8 3 1-6 7-7m8 10q4-1 6 2 2-4 5-4M-13 15q3-1 6 2 0-3 4-4', pine, 1.4);
  const clouds = path('M0 0h59q-4-4-14-4c-4-10-19-11-23-3Q11-9 10-4Z', '#fffdf1');
  function tree(x, y, s, c = jade, slim = false) {
    return at(
      x,
      y,
      s,
      (slim
        ? path('M0-57C-5-51-9-24-7-15S5-6 6-16Q6-42 0-57', c)
        : path(
            'M-16-13C-25-13-26-26-20-29Q-22-38-14-39C-11-55 10-52 12-42Q24-40 20-30C27-24 23-10 15-12Q10-3-1-10Q-9-6-16-13',
            c
          )) +
        path('M-1.6 0 0-40 1.8 0Z', pine) +
        (slim ? '' : line('M0-14 10-29M0-20-9-31M1-26 5-35', pine, 1.1))
    );
  }
  function walker(x, y, s, color) {
    return at(
      x,
      y,
      s,
      line('M-5 0 0-10 4 0M-5-9 0-16 5-12', pine, 2) +
        path('M-3-17Q0-19 2-17L4-8H-4Z', color) +
        sun(0, -20, 2.4, pine)
    );
  }
  function palace() {
    const wing =
      box(0, -32, 150, 32, '#ffe5ab') +
      path('M0-32 6-43H145L150-32Z', roof) +
      box(0, -32, 150, 4, '#dc9f65') +
      times(21, (i) =>
        at(
          4 + 7 * i,
          0,
          1,
          path('M-1.8-14V-22L0-25 1.8-22V-14Zm0 10v-6l1.8-2 1.8 2v6', roof) +
            box(-3.1, -28, 0.9, 28, paper) +
            box(-1, -39, 2, 4, paper)
        )
      );
    const tower =
      box(-13, -49, 26, 49, paper) +
      path('M-13-48 0-73 13-48Z', roof) +
      path('M0-72 4-48H13Z', pine) +
      box(-12, -47, 24, 2, '#cd8958') +
      box(7, -45, 6, 45, '#e3ac71') +
      times(3, (i) => at(i * 6 - 6, 0, 1, path('M-2-20V-29L0-33 2-29V-20Z', roof))) +
      path('M-5 0V-10Q0-19 5-10V0Z', pine) +
      sun(0, -39, 5.1, roof) +
      sun(0, -39, 3.8, paper) +
      line('M0-42v3l2 1') +
      [-1, 1]
        .map((d) =>
          at(
            d * 11,
            0,
            1,
            box(-1.6, -51, 3.2, 51, '#f8d293') + path('M-2.5-51 0-61 2.5-51', pine) + box(-1, -43, 2, 8, roof)
          )
        )
        .join('') +
      line('M0-70v-11') +
      path('M0-81l8 3-8 2', red);
    return wing + at(11, 0, 0.8, tower) + at(139, 0, 0.8, tower) + at(75, 0, 1.13, tower);
  }
  function shore() {
    return (
      box(0, 0, 180, 60, sea) +
      box(0, 9, 180, 2, '#7dc4be') +
      times(4, (i) => box(3 + i * 8, i * 4 + 4, 18, 1, paper)) +
      path('M12 5h35l-5 5H17Z', pine) +
      path('M33 2H15L33-31Z', paper) +
      path('M36-24 46 2H36Z', red) +
      path('M45 13Q75 6 106-12L166-9V40H34Z', jade) +
      box(101, -43, 15, 37, paper) +
      box(101, -31, 15, 9, red) +
      box(99, -51, 19, 10, pine) +
      box(102, -49, 13, 6, butter) +
      path('M96-51 108-62 121-51Z', red) +
      box(123, -27, 22, 18, paper) +
      path('M120-27 134-38 148-27Z', red)
    );
  }
  const bench =
    box(-16, -11, 32, 6, '#a4532b') + box(-17, -5, 34, 2, '#703b28') + line('M-12 0v-12M12 0v-12', pine, 2);
  const fountain =
    path('M-6 0H6L3-18Q15-18 17-28H-17Q-14-18-3-18Z', roof) +
    path('M-35-5H35L31 2H-31Z', sea) +
    line('M0-25Q-15-57-25-8M0-25Q10-59 24-9M0-25V-47', '#f7f9dc', 2);
  function pavilion() {
    return (
      box(-26, -6, 52, 6, paper) +
      path('M-30-34Q-3-40 0-54Q6-39 30-34Z', red) +
      line('M0-54v-5M-26-33H26', pine, 2) +
      times(5, (i) => box(-24 + 12 * i, -32, 2.6, 28, paper)) +
      line('M-24-18H24M-24-30Q-18-21-12-30Q-6-21 0-30Q6-21 12-30Q18-21 24-30', paper, 1.4)
    );
  }
  function wrap(w, h, body) {
    return `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  }
  function banner(kind) {
    const coast = kind === 'sea';
    return wrap(
      450,
      154,
      box(0, 0, 450, 154, '#fff0c8') +
        sun(363, 63, 43, '#ff8350') +
        at(200, 63, 0.86, clouds) +
        at(372, 47, 1.1, clouds) +
        at(269, 30, 0.8, birds) +
        path('M125 131Q240 69 297 93T450 55V154H125Z', '#bbca86') +
        path('M115 137Q230 97 282 111T450 81V154H115Z', '#77a878') +
        times(13, (i) => tree(201 + i * 20, 122, 0.35 + 0.32 * (i % 3), i % 2 ? jade : leaf, true)) +
        (coast
          ? at(231, 100, 1.3, shore())
          : kind === 'iasi'
            ? at(222, 120, 1.14, palace())
            : at(299, 118, 1.35, pavilion()) + tree(355, 125, 1.55, jade) + tree(257, 118, 1.32, leaf)) +
        path('M0 147Q105 126 186 121T450 121V154H0Z', '#94b456') +
        path('M0 151Q95 124 237 146L295 154H0Z', jade) +
        path('M341 122C209 131 374 138 185 155H353C409 135 248 134 341 122', paper) +
        tree(217, 133, 1, jade, true) +
        tree(203, 133, 0.77, pine, true) +
        tree(407, 130, 1.62, jade, true) +
        tree(451, 132, 2.47, pine) +
        tree(425, 136, 1.1, leaf) +
        at(378, 138, 0.82, bench) +
        walker(293, 142, 1.06, red) +
        walker(306, 141, 0.75, butter) +
        path('M449 105Q408 101 403 132Q383 126 378 146Q359 136 329 154H451Z', pine) +
        path('M0 116Q22 116 25 133Q55 122 73 143Q120 129 156 154H0Z', pine) +
        times(18, (i) => sun(11 + i * 7, 141 + ((i * 7) % 11), 1.6, i % 2 ? butter : red))
    );
  }
  function thumb(kind) {
    const warm = kind === 'square' || kind === 'promenade';
    let body =
      box(0, 0, 110, 110, warm ? '#ffdb98' : '#a3d8d1') +
      sun(78, 29, 18, warm ? red : butter) +
      at(8, 33, 0.8, clouds) +
      at(38, 13, 0.44, birds) +
      path('M0 65Q30 38 60 59T110 40V110H0Z', leaf) +
      box(0, 74, 110, 36, '#9fb75b') +
      path('M20 110 57 70 68 70 90 110Z', '#ffe0a6');
    if (kind === 'gelato') {
      body =
        box(0, 0, 110, 110, '#ffdea9') +
        sun(55, 58, 43, '#ffb178') +
        times(
          9,
          (i) => box(13 * i, 0, 13, 11, i % 2 ? paper : red) + sun(13 * i + 6.5, 11, 6.5, i % 2 ? paper : red)
        ) +
        path('M33 53H77L55 103Z', '#c16c36') +
        path('M36 58H73L55 102Z', '#f8b549') +
        line('M39 64l20 24m-15-30 20 24m-10-24 14 15m-4-15-18 20m24-16-20 23m5-27-13 13', '#b06931', 1.5) +
        sun(42, 49, 15, jade) +
        sun(68, 49, 15, '#d94c43') +
        sun(56, 35, 16, paper) +
        sun(42, 46, 15, '#8ebc67') +
        sun(67, 46, 15, '#f57868') +
        path('M28 52Q29 31 45 34C49 35 50 42 46 46Q39 40 28 52', '#aed771') +
        path('M52 50Q54 28 68 31Q80 32 80 41Q63 35 52 50', '#ffaca1') +
        box(33, 58, 44, 5, '#b56331') +
        line('M43 40l-4 3m9 6-2 2m25-6 2 2m-13 4-2 2M54 23l-2 3m13 0-2 2', paper, 2) +
        sun(55, 22, 6, '#a62626') +
        line('M55 22q-1-8 7-11', pine, 1.8);
    } else if (kind === 'greenhouse') {
      body +=
        tree(17, 70, 1.2, jade) +
        tree(92, 75, 1.15, jade, true) +
        box(11, 54, 88, 24, roof) +
        times(8, (i) => box(13 + 11 * i, 56, 8, 19, '#9bccc0')) +
        path('M30 78V54Q30 29 55 27Q80 29 80 54V78Z', '#e7f2ce') +
        path('M33 78V54Q33 32 55 30Q77 32 77 54V78Z', '#6aaca8') +
        line(
          'M55 26V24M55 29C38 38 40 52 40 78M55 29C72 38 70 52 70 78M55 29V76M30 55H80M35 41H75',
          paper,
          2.1
        ) +
        path('M46 78V61Q55 48 64 61V78Z', pine) +
        path('M0 64Q14 61 19 75Q37 66 40 85H0ZM110 66Q92 59 90 77Q75 71 72 86H110Z', jade) +
        times(12, (i) => sun(i < 6 ? 6 + i * 5 : 49 + i * 5, 75 + ((i * 3) % 8), 2.3, i % 2 ? red : butter)) +
        walker(54, 91, 0.83, red) +
        walker(64, 92, 0.53, roof);
    } else if (kind === 'lake') {
      body +=
        path('M0 49Q32 37 63 50T110 44V80H0Z', jade) +
        times(14, (i) => tree(i * 9, 58, (i % 3) * 0.07 + 0.27, pine, true)) +
        box(0, 56, 110, 54, sea) +
        times(10, (i) => box((i * 47) % 88, 60 + i * 4, i % 2 ? 18 : 11, 1.4, i % 3 ? '#8ecfbe' : paper)) +
        path('M56 69h36l-7 6H63Z', red) +
        line('M56 69h36', paper, 2) +
        tree(8, 81, 1.6, pine) +
        tree(21, 80, 1.06, jade, true) +
        path('M0 79Q27 75 55 109H0Z', leaf) +
        path('M4 91 35 77H60L21 99Z', '#efa65b') +
        line('M12 88l17 6M22 84l17 6M32 80l15 5M53 88V73M25 86V74M8 98V86M33 99V85', pine, 2);
    } else if (kind === 'cafe' || kind === 'food') {
      body =
        box(0, 0, 110, 110, kind === 'food' ? '#f8c47e' : '#f6dfae') +
        box(10, 30, 90, 54, roof) +
        box(19, 36, 72, 48, pine) +
        times(
          9,
          (i) =>
            box(12 * i, 0, 12, 30, i % 2 ? paper : kind === 'food' ? red : jade) +
            sun(6 + 12 * i, 30, 6, i % 2 ? paper : kind === 'food' ? red : jade)
        ) +
        box(0, 82, 110, 28, '#c27843') +
        sun(56, 83, 27, red) +
        sun(56, 83, 21, paper) +
        sun(56, 83, 13, butter);
      if (kind === 'cafe')
        body +=
          sun(77, 68, 11, paper) +
          sun(77, 68, 6, pine) +
          path('M31 60H73Q73 89 53 89T31 60', paper) +
          line('M32 60H73', butter, 3) +
          line('M50 54q-6-4 0-10m8 8q-5-5 0-11', paper, 1.5);
    } else if (kind === 'sea') body += at(0, 73, 0.73, shore());
    else if (kind === 'palace')
      body +=
        at(-7, 80, 0.83, palace()) +
        tree(5, 90, 0.98, pine, true) +
        tree(102, 88, 1.33, jade, true) +
        walker(57, 92, 0.61, red);
    else if (kind === 'square')
      body +=
        times(
          6,
          (i) =>
            box(i * 19, 46 + (i % 2) * 6, 18, 31, i % 2 ? '#f68751' : paper) +
            path(`M${19 * i} 46l9-10 9 10`, roof) +
            box(i * 19 + 5, 57, 4, 9, roof)
        ) +
        box(0, 75, 110, 35, '#ebaa68') +
        tree(8, 84, 1.21, jade) +
        tree(99, 80, 0.8, pine) +
        at(55, 88, 0.95, fountain);
    else if (kind === 'garden')
      body += tree(17, 76, 1.38, jade) + tree(92, 75, 0.93, jade) + at(57, 80, 0.94, pavilion());
    else
      body +=
        [0, 1, 2]
          .map(
            (i) =>
              tree(37 - i * 18, 78 + i * 10, 0.8 + i * 0.56, [leaf, jade, pine][i]) +
              tree(79 + i * 14, 81 + i * 9, 0.8 + i * 0.56, [leaf, jade, pine][i])
          )
          .join('') +
        (kind === 'promenade'
          ? walker(54, 88, 0.85, red) + walker(65, 88, 0.58, butter)
          : at(43, 90, 0.92, bench));
    return wrap(
      110,
      110,
      body +
        path('M0 90Q15 84 21 99Q39 96 45 110H0ZM110 82Q98 82 96 98Q79 94 72 110H110Z', pine) +
        times(10, (i) => sun(2 + i * 3.2, 97 + ((i * 5) % 12), 1.9, i % 2 ? butter : red))
    );
  }
  return { banner, thumb };
})();
