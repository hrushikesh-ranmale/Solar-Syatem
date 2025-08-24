const $ = (q, p = document) => p.querySelector(q);
const $$ = (q, p = document) => [...p.querySelectorAll(q)];

$('#goJourney').onclick = () => $('#journey').scrollIntoView({ behavior: 'smooth' });
$('#focusStory').onclick = () => $('#story').scrollIntoView({ behavior: 'smooth' });
$('#focusMusic').onclick = () => $('#visualizer').scrollIntoView({ behavior: 'smooth' });

(() => {
  const wrap = $('#journey');
  const ship = $('#ship');
  const glow = $('#shipGlow');
  const bubble = $('#bubble');
  const bName = $('#bName');
  const bText = $('#bText');
  const nodes = $$('.planet-node', wrap);

  let stops = [];
  let i = 0;
  let running = false;
  let pause = false;
  let raf;

  function place(x, y) {
    ship.style.left = x + 'px';
    ship.style.top = y + 'px';
    glow.style.left = (x - 14) + 'px';
    glow.style.top = (y - 14) + 'px';
  }

  function computeStops() {
    stops = nodes.map(n => {
      const rect = n.getBoundingClientRect();
      const r2 = wrap.getBoundingClientRect();
      return {
        el: n,
        x: rect.left - r2.left + rect.width / 2,
        y: rect.top - r2.top + rect.height / 2,
        name: n.dataset.name,
        text: n.dataset.text
      };
    });
  }

  function showBubble(stop) {
    bubble.style.display = 'block';
    bubble.style.left = stop.x + 'px';
    bubble.style.top = stop.y + 'px';
    bName.textContent = stop.name;
    bText.textContent = stop.text;
  }

  function hideBubble() {
    bubble.style.display = 'none';
  }

  function flyTo(target, onDone) {
    const sx = parseFloat(ship.style.left) || stops[0].x;
    const sy = parseFloat(ship.style.top) || stops[0].y;
    const tx = target.x;
    const ty = target.y;
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    const dur = Math.max(800, Math.min(2200, dist * 4));
    let t0 = null;

    function step(t) {
      if (!t0) t0 = t;
      if (pause) {
        raf = requestAnimationFrame(step);
        return;
      }
      const k = Math.min(1, (t - t0) / dur);
      const x = sx + dx * k;
      const y = sy + dy * k;
      place(x, y);
      if (k < 1) {
        raf = requestAnimationFrame(step);
      } else {
        showBubble(target);
        setTimeout(() => { onDone && onDone(); }, 1200);
      }
    }

    raf = requestAnimationFrame(step);
  }

  function next() {
    if (!running) return;
    const stop = stops[i % stops.length];
    flyTo(stop, () => {
      hideBubble();
      i++;
      next();
    });
  }

  function start() {
    computeStops();
    i = 0;
    running = true;
    pause = false;
    hideBubble();
    place(stops[0].x, stops[0].y);
    next();
  }

  $('#startTrip').onclick = start;
  $('#pauseTrip').onclick = () => { pause = true; };
  $('#resumeTrip').onclick = () => { pause = false; };
  $('#resetTrip').onclick = () => {
    running = false;
    pause = false;
    cancelAnimationFrame(raf);
    computeStops();
    hideBubble();
    place(stops[0].x, stops[0].y);
  };

  window.addEventListener('load', () => {
    computeStops();
    place(stops[0].x, stops[0].y);
  });

  window.addEventListener('resize', () => {
    computeStops();
    if (!running) place(stops[0].x, stops[0].y);
  });
})();

(() => {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) e.target.classList.add('show');
    });
  }, { threshold: 0.2 });

  $$('.section').forEach(s => io.observe(s));
})();

(() => {
  const audio = $('#audio');
  const canvas = $('#vizCanvas');
  const ctx = canvas.getContext('2d');
  const dpr = Math.max(1, window.devicePixelRatio || 1);

  function fit() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  fit();
  window.addEventListener('resize', fit);

  let ac, src, analyser, data;

  function setup(node) {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    analyser = ac.createAnalyser();
    analyser.fftSize = 256;
    data = new Uint8Array(analyser.frequencyBinCount);
    node.connect(analyser);
    analyser.connect(ac.destination);
  }

  function avg(arr) {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    return sum / arr.length;
  }

  function draw() {
    requestAnimationFrame(draw);
    if (!analyser) return;
    analyser.getByteFrequencyData(data);

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    const bars = 64;
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const v = data[i] / 255;
      const bh = v * h * 0.8;
      ctx.fillStyle = `rgba(110,167,255,${0.25 + v * 0.6})`;
      ctx.fillRect(i * bw, h - bh, bw * 0.8, bh);
    }

    const s = (avg(data) / 255) * 0.6 + 1;
    ['vMercury','vVenus','vEarth','vMars','vJupiter','vSaturn','vUranus','vNeptune'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.transform = `scale(${s})`;
    });
  }

  draw();

  audio.onplay = async () => {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') await ac.resume();
      if (!src) {
        src = ac.createMediaElementSource(audio);
        setup(src);
      }
    } catch(e) {}
  };

  $('#micBtn').onclick = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const mic = ac.createMediaStreamSource(stream);
      setup(mic);
    } catch(e) {
      alert('Microphone blocked or not available');
    }
  };
})();
