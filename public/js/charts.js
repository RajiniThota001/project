(function (global) {
  function donutChart(percentage, label = '', color = '#4f46e5', size = 132) {
    const pct = Math.max(0, Math.min(100, Number(percentage || 0)));
    const r = (size - 16) / 2;
    const c = 2 * Math.PI * r;
    const offset = c - (pct / 100) * c;
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${pct}% ${label}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="11" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="11"
          stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})" />
        <text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle"
          font-size="22" font-weight="800" fill="#0f172a">${pct.toFixed(pct % 1 === 0 ? 0 : 1)}%</text>
        <text x="50%" y="65%" dominant-baseline="middle" text-anchor="middle"
          font-size="11" font-weight="600" fill="#64748b">${label}</text>
      </svg>`;
  }

  function barChart(items, opts = {}) {
    const width = opts.width || 460;
    const height = opts.height || 200;
    const maxVal = opts.maxVal || Math.max(1, ...items.map((d) => d.value));
    const padX = 28;
    const padTop = 20;
    const padBottom = 30;
    const chartW = width - padX * 2;
    const chartH = height - padTop - padBottom;
    const step = items.length ? chartW / items.length : chartW;
    const barW = Math.min(40, step * 0.56);

    const bars = items.map((d, i) => {
      const h = (d.value / maxVal) * chartH;
      const x = padX + i * step + (step - barW) / 2;
      const y = padTop + (chartH - h);
      const color = d.color || '#4f46e5';
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, h)}" rx="5" fill="${color}" />
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">${d.value}</text>
          <text x="${x + barW / 2}" y="${height - 10}" text-anchor="middle" font-size="11" font-weight="600" fill="#64748b">${d.label}</text>
        </g>`;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;max-height:${height}px" role="img">
        <line x1="${padX}" y1="${padTop + chartH}" x2="${width - padX}" y2="${padTop + chartH}" stroke="#cbd5e1" stroke-width="1" />
        ${bars}
      </svg>`;
  }

  global.Charts = { donutChart, barChart };
})(window);
