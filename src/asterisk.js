// The site's asterisk: six arms with the right-hand one left out.
// Outline as one polygon. Between two neighbouring arms the outline dips to
// where their edges meet: halfW / sin(gap / 2) from the centre.
// Angles run clockwise from the right on screen (y points down).
export function asteriskPoints(armLen = 1, halfW = 0.2, missing = 0) {
  const arms = [0, 1, 2, 3, 4, 5].filter((k) => k !== missing);
  const pts = [];
  arms.forEach((k, i) => {
    const t = (k * Math.PI) / 3;
    const dx = Math.cos(t);
    const dy = Math.sin(t);
    // perpendicular, turning towards the next arm
    const px = -dy;
    const py = dx;
    pts.push([dx * armLen - px * halfW, dy * armLen - py * halfW]);
    pts.push([dx * armLen + px * halfW, dy * armLen + py * halfW]);
    const next = arms[(i + 1) % arms.length];
    const gap = (((next - k + 6) % 6) * Math.PI) / 3;
    const ti = t + gap / 2;
    const r = halfW / Math.sin(gap / 2);
    pts.push([Math.cos(ti) * r, Math.sin(ti) * r]);
  });
  return pts;
}

export function asteriskSvgPath(armLen = 1, halfW = 0.2) {
  return (
    asteriskPoints(armLen, halfW)
      .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(4)} ${y.toFixed(4)}`)
      .join(' ') + ' Z'
  );
}
