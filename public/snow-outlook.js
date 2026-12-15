/* Airport-area Open-Meteo snowfall forecast. Not a surface-accumulation forecast. */
(function (root) {
  'use strict';
  const HOUR = 3_600_000;
  function withSnowfall(url) {
    const request = new URL(url);
    request.searchParams.set('hourly', request.searchParams.get('hourly') + ',snowfall');
    return request.href;
  }
  function project(data, first) {
    const samples = new Map();
    const { time, snowfall } = data?.hourly || {};
    const unit = data?.hourly_units?.snowfall;
    if (Array.isArray(time) && Array.isArray(snowfall) && (unit === 'cm' || unit === 'inch')) {
      time.forEach((seconds, i) => {
        const amount = snowfall[i];
        if (Number.isFinite(seconds) && Number.isFinite(amount) && amount >= 0) {
          samples.set(seconds * 1000, unit === 'cm' ? amount / 2.54 : amount);
        }
      });
    }
    // Open-Meteo timestamps snowfall at the END of its accumulation hour.
    const hours = Array.from({ length:24 }, (_, i) => {
      const start = first + i * HOUR, end = start + HOUR;
      return { start, end, inches: samples.get(end) ?? null };
    });
    const windows = [];
    let count = 0, total = 0;
    for (const hour of hours) {
      if (hour.inches === null) continue;
      count++;
      total += hour.inches;
      if (hour.inches <= 0) continue;
      const last = windows.at(-1);
      if (last?.end === hour.start) last.end = hour.end;
      else windows.push({ start:hour.start, end:hour.end });
    }
    return { hours, windows, count, total,
      state: count === 0 ? 'unavailable' : count < hours.length ? 'partial' : windows.length ? 'snow' : 'dry' };
  }
  function amount(inches) {
    return inches === null ? '—' : inches === 0 ? '0 in' : inches < 0.05 ? 'Trace' : inches.toFixed(1) + ' in';
  }
  function render(card, data, first, zone, placeLabel) {
    const out = project(data, first);
    const get = id => card.querySelector('#' + id);
    const hour = new Intl.DateTimeFormat('en-US', { timeZone:zone, hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
    const day = new Intl.DateTimeFormat('en-US', { timeZone:zone, weekday:'short', month:'numeric', day:'numeric' });
    const full = new Intl.DateTimeFormat('en-US', { timeZone:zone, weekday:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZoneName:'short' });
    const clock = ts => hour.format(ts);
    const range = ({ start,end }) => {
      const a=day.format(start), b=day.format(end);
      return a + ' ' + clock(start) + '–' + (a === b ? '' : b + ' ') + clock(end);
    };
    const display = out.windows.length > 0;
    card.dataset.state = out.state;
    get('snowPlace').textContent = 'Forecast · ' + placeLabel + ' local time';
    get('snowStatus').textContent = {
      dry:'No snow expected in the next 24 hours.',
      partial:'Some forecast hours are missing (' + out.count + ' of 24 available).',
      unavailable:'Snow forecast unavailable.',
      snow:''
    }[out.state];
    get('snowStats').hidden = !display;
    get('snowHourly').hidden = !display && out.state !== 'partial';
    const list = get('snowHours');
    if (!display && out.state !== 'partial') { list.replaceChildren(); return; }
    get('snowWindowLabel').textContent = out.windows.length > 1 ? 'First snow window' : 'Snow window';
    get('snowWindow').textContent = display ? range(out.windows[0]) : '';
    const more = get('snowMore');
    more.textContent = out.windows.length > 1 ? '+' + (out.windows.length - 1) + ' later window' + (out.windows.length === 2 ? '' : 's') : '';
    get('snowAmountLabel').textContent = out.state === 'partial' ? 'Available hours' : 'Total snowfall';
    const val = amount(out.total);
    get('snowAmount').textContent = display && val !== 'Trace' ? '~' + val : val;
    const scrollLeft = list.scrollLeft;
    const doc = card.ownerDocument;
    list.replaceChildren(...out.hours.map(item => {
      const li = doc.createElement('li');
      const time = doc.createElement('time');
      const glyph = doc.createElement('span');
      const status = doc.createElement('strong');
      const inches = doc.createElement('small');
      const label = item.inches === null ? 'No data' : item.inches > 0 ? 'Snow' : 'No snow';
      li.dataset.snow = item.inches > 0 ? 'yes' : item.inches === null ? 'missing' : 'no';
      li.setAttribute('aria-label', full.format(item.start) + ' to ' + full.format(item.end) + ': ' + label + (item.inches > 0 ? ', ' + amount(item.inches) : ''));
      time.dateTime = new Date(item.start).toISOString();
      time.textContent = clock(item.start);
      glyph.setAttribute('aria-hidden','true');
      glyph.textContent = item.inches > 0 ? '❄︎' : '–';
      status.textContent = label;
      inches.textContent = amount(item.inches);
      li.append(time,glyph,status,inches);
      return li;
    }));
    list.scrollLeft = scrollLeft;
  }
  root.WCSnowOutlook = Object.freeze({ withSnowfall, project, amount, render });
})(globalThis);
