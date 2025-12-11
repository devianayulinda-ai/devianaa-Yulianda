// script.js - projectile with drag + target detection

let level = 1;
let points = 0;

const levelTxt = document.getElementById("levelTxt");
const pointsTxt = document.getElementById("pointsTxt");

function updateStats() {
    levelTxt.textContent = level;
    pointsTxt.textContent = points;
}

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

function fitCanvas(){
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width);
  canvas.height = Math.floor(rect.height);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// UI elements
const speedEl = document.getElementById('speed');
const angleEl = document.getElementById('angle');
const massEl = document.getElementById('mass');
const diamEl = document.getElementById('diam');
const dragEl = document.getElementById('drag');
const gravEl = document.getElementById('gravity');
const targetEl = document.getElementById('targetDist');
const targetTxt = document.getElementById('targetTxt'); 
const modeEl = document.getElementById('mode');

const speedTxt = document.getElementById('speedTxt');
const angleTxt = document.getElementById('angleTxt');
const massTxt = document.getElementById('massTxt');
const diamTxt = document.getElementById('diamTxt');
const dragTxt = document.getElementById('dragTxt');
const gravTxt = document.getElementById('gravTxt');

const shootBtn = document.getElementById('shoot');
const resetBtn = document.getElementById('reset');

const tOut = document.getElementById('tOut');
const rOut = document.getElementById('rOut');
const hOut = document.getElementById('hOut');
const wOut = document.getElementById('wOut');
const hitStatus = document.getElementById('hitStatus');

// Variable untuk melacak jumlah hit dalam satu level
let hitsInCurrentLevel = 0;
const hitsToLevelUp = 3; // Contoh: butuh 3 hit untuk naik level

function updateLabels(){
  speedTxt.textContent = Number(speedEl.value);
  angleTxt.textContent = Number(angleEl.value);
  massTxt.textContent = Number(massEl.value).toFixed(1);
  diamTxt.textContent = Number(diamEl.value).toFixed(2);
  dragTxt.textContent = Number(dragEl.value).toFixed(2);
  gravTxt.textContent = Number(gravEl.value).toFixed(2);
  targetTxt.textContent = Number(targetEl.value);
}
[speedEl, angleEl, massEl, diamEl, dragEl, gravEl, targetEl].forEach(e => e.addEventListener('input', updateLabels));
updateLabels();
updateStats(); // Panggil saat inisialisasi

let animHandle = null;
let path = [];
let projectile = null;
let target = null;
let isAnimating = false;

// scaling: px / meter, will adapt to fit range
let scale = 18; // initial px/m
function worldToCanvas(xMeters, yMeters){
  // origin left bottom with padding
  const leftPad = 60;
  const groundY = canvas.height - 80; // ground top
  const cx = leftPad + xMeters * scale;
  const cy = groundY - yMeters * scale;
  return {cx, cy};
}

// draw background + ground + target + origin
function drawScene(){
  // clear
  ctx.clearRect(0,0,canvas.width,canvas.height);

  // ground
  const groundTop = canvas.height - 80;
  ctx.fillStyle = '#5b390da6'; // <--- WARNA TANAH: Diubah menjadi warna Pasir
  ctx.fillRect(0, groundTop, canvas.width, canvas.height - groundTop);

  // markers: x every 10 m
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '12px sans-serif';
  for(let m = 0; m < Math.floor((canvas.width-120)/scale); m+=10){
    const pos = worldToCanvas(m, 0);
    // ctx.fillRect(pos.cx, groundTop - 6, 1, 6); // <--- Dihapus agar tidak tumpang tindih
    ctx.fillText(m + ' m', pos.cx - 10, groundTop + 16);
  }

  // origin / cannon
  const origin = worldToCanvas(0,0);
  ctx.save();
  ctx.translate(origin.cx, origin.cy);
  // simple cannon
  ctx.fillStyle = '#333';
  ctx.fillRect(-10, 0, 40, 12);
  ctx.restore();

  // draw target
  if(target){
    const tpos = worldToCanvas(target.x, 0);
    // bullseye
    ctx.beginPath();
    ctx.arc(tpos.cx, tpos.cy - 10, target.radius, 0, Math.PI*2);
    ctx.fillStyle = '#e33';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.stroke();
    // inner circles
    ctx.beginPath();
    ctx.arc(tpos.cx, tpos.cy - 10, target.radius*0.6, 0, Math.PI*2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tpos.cx, tpos.cy - 10, target.radius*0.25, 0, Math.PI*2);
    ctx.fillStyle = '#e33';
    ctx.fill();
  }

  // draw trajectory path
  if(path.length>0){
    ctx.beginPath();
    for(let i=0;i<path.length;i++){
      const p = path[i];
      const c = worldToCanvas(p.x, p.y);
      if(i===0) ctx.moveTo(c.cx, c.cy);
      else ctx.lineTo(c.cx, c.cy);
    }
    ctx.strokeStyle = '#69f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // draw projectile
  if(projectile){
    const p = worldToCanvas(projectile.x, projectile.y);
    ctx.beginPath();
    const pxRadius = Math.max(3, (projectile.diameter*scale)/2);
    ctx.arc(p.cx, p.cy, pxRadius, 0, Math.PI*2);
    ctx.fillStyle = '#6bbcff82';
    ctx.fill();
    ctx.strokeStyle = '#db6b3f';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function resetTarget() {
    // Fungsi untuk merandom jarak target
    // Jarak minimum 50m, maksimum tergantung level (misalnya, 100 + level*50)
    const minRange = 50;
    const maxRange = 100 + level * 50;
    const newTarget = Math.round(Math.random() * (maxRange - minRange)) + minRange;
    
    // Set nilai di input range dan label
    targetEl.value = newTarget;
    targetTxt.textContent = newTarget;
}

function resetScene(){
  cancelAnimationFrame(animHandle);
  path = [];
  projectile = null;
  target = null;
  isAnimating = false;
  tOut.textContent = '-';
  rOut.textContent = '-';
  hOut.textContent = '-';
  wOut.textContent = '-';
  hitStatus.textContent = '-';
  drawScene();
}

// create target at chosen distance
function createTarget(distanceMeters){
  // radius scaled from diameter of target (visual)
  const radius = 20;
  target = { x: distanceMeters, radius };
}

// --- LOGIKA TOMBOL BARU DIMULAI DI SINI ---

function handleShoot() {
    // Matikan tombol saat animasi berjalan
    shootBtn.disabled = true;
    resetBtn.disabled = true;
    
    // reset results area
    tOut.textContent = '-';
    rOut.textContent = '-';
    hOut.textContent = '-';
    wOut.textContent = '-';
    hitStatus.textContent = '-';
    simulateAndAnimate();
}

function handleNextLevel() {
    resetScene(); // Bersihkan jalur/proyektil
    // Level, poin, dan target baru sudah dihitung di akhir simulasi HIT
    setButtonState('ready'); // Kembali ke Tembak
}

function handleRetry() {
    resetScene(); // Bersihkan jalur/proyektil, target tetap
    setButtonState('ready'); // Kembali ke Tembak
}

function handleFullReset() {
    // Reset seluruh status permainan
    level = 1;
    points = 0;
    hitsInCurrentLevel = 0;
    // Reset target distance ke nilai default di HTML (120)
    targetEl.value = 120; 
    updateLabels(); 
    updateStats();
    resetScene();
    setButtonState('ready');
}

function setButtonState(state) {
    // 1. Hapus event listener lama
    shootBtn.removeEventListener('click', handleShoot);
    shootBtn.removeEventListener('click', handleNextLevel);
    shootBtn.removeEventListener('click', handleRetry);
    resetBtn.removeEventListener('click', handleFullReset);
    
    // 2. Tentukan status baru
    shootBtn.disabled = false;
    resetBtn.disabled = false;
    
    switch(state) {
        case 'ready':
            shootBtn.textContent = 'Tembak';
            shootBtn.addEventListener('click', handleShoot);
            resetBtn.textContent = 'Reset';
            resetBtn.addEventListener('click', handleFullReset);
            break;
        case 'hit_resolved':
            shootBtn.textContent = 'Lanjut Level';
            shootBtn.addEventListener('click', handleNextLevel);
            resetBtn.textContent = 'Reset'; // Biarkan label Reset
            resetBtn.addEventListener('click', handleFullReset);
            break;
        case 'miss_resolved':
            shootBtn.textContent = 'Coba Lagi';
            shootBtn.addEventListener('click', handleRetry);
            resetBtn.textContent = 'Reset'; 
            resetBtn.addEventListener('click', handleFullReset);
            break;
    }
}

// --- LOGIKA TOMBOL BARU BERAKHIR DI SINI ---

// simulate with small dt and drag (linear for simplicity)
// dragCoeff is an approximate coefficient (b) where drag force = b * v
function simulateAndAnimate(){
  // read inputs
  const v0 = Number(speedEl.value);
  const angleDeg = Number(angleEl.value);
  const mass = Number(massEl.value);
  const diam = Number(diamEl.value);
  const dragCoeff = Number(dragEl.value); // user input
  const g = Number(gravEl.value);
  const modeScale = Number(modeEl.value);
  const targetDistance = Number(targetEl.value); // Ambil nilai target

  // compute a rough estimate of range to auto-scale canvas
  const theta = angleDeg * Math.PI/180;
  const vX = v0 * Math.cos(theta);
  const vY = v0 * Math.sin(theta);
  const T_ideal = (2 * vY) / g;
  let rangeEstimate = vX * T_ideal;
  // if drag > 0, reduce estimate
  rangeEstimate *= (dragCoeff>0? Math.max(0.4, 1 - dragCoeff*0.25) : 1);

  // setup scale to fit range in canvas width (leave padding)
  const leftPad = 60, rightPad = 80;
  const availPx = canvas.width - leftPad - rightPad;
  const desiredMeters = Math.max(rangeEstimate*1.2, targetDistance + 20, 40);
  scale = Math.max(6, Math.min(40, Math.floor(availPx / desiredMeters)));
  // make sure we redraw
  createTarget(targetDistance);
  path = [];

  // initial projectile state in meters
  projectile = {
    x: 0,
    y: 0,
    vx: vX,
    vy: vY,
    diameter: diam,
    mass: mass,
    t: 0,
    landed: false
  };

  // numeric integration parameters
  let dt = 0.015; // seconds per simulation step
  if(modeScale < 1) dt = dt * modeScale; // slow => smaller dt for smoothness

  // simulate & animate loop
  isAnimating = true;
  function step(){
    if(!isAnimating) return;
    // physics step (Euler)
    // compute speed
    const vx = projectile.vx;
    const vy = projectile.vy;
    const v = Math.sqrt(vx*vx + vy*vy);
    // drag force approximate: Fd = -b * v (linear) for simplicity; b = dragCoeff * area
    // area ~ pi*(d/2)^2, but we keep dragCoeff as tunable from UI already
    const area = Math.PI * (projectile.diameter/2)**2;
    const b = dragCoeff * area; // effective linear drag parameter
    // acceleration
    const ax = - (b / projectile.mass) * v * vx; // proportional to v * vx -> roughly quadratic-ish
    const ay = - g - (b / projectile.mass) * v * vy;

    // integrate
    projectile.vx += ax * dt;
    projectile.vy += ay * dt;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    projectile.t += dt;

    // store path
    if(projectile.y >= 0) path.push({x: projectile.x, y: projectile.y});
    else {
      // landed: set y=0 and finish
      projectile.y = 0;
    }

    // check collision with target: distance in world meters between centers
    // target sits at ground y=0, center slightly above ground (we used visual offset); we check when projectile is near ground
    // define hit threshold in meters based on target radius/screen scale
    const dx = projectile.x - target.x;
    const dy = projectile.y - 0;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const hitThresholdMeters = (target.radius / scale) + (projectile.diameter/2);
    let hit = false;
    if(dist <= hitThresholdMeters && projectile.y >= 0){
      hit = true;
    }

    // stop if landed (projectile.y <=0 and vy negative), or hit, or x out of canvas
    if((projectile.y <= 0 && projectile.t>0.02) || hit || projectile.x*scale + 60 > canvas.width + 200){
      isAnimating = false;
      // finalize results using simulation values
      const timeFlight = projectile.t;
      const range = projectile.x;
      const maxH = Math.max(...path.map(p=>p.y), 0);
      
      // LOGIKA POIN & LEVEL UP
      if (hit) {
        points += 10 * level; // Tambah poin, makin tinggi level makin banyak
        hitsInCurrentLevel++;
        if (hitsInCurrentLevel >= hitsToLevelUp) {
            level++;
            hitsInCurrentLevel = 0;
            resetTarget(); // Random jarak target baru
        }
      }
      updateStats(); // Update tampilan level dan poin

      // results display
      tOut.textContent = timeFlight.toFixed(2);
      rOut.textContent = range.toFixed(2);
      hOut.textContent = maxH.toFixed(2);
      wOut.textContent = (projectile.mass * g).toFixed(2);
      hitStatus.textContent = hit ? 'HIT!' : 'MISS';
      // draw final frame and exit
      drawScene();
      
      // SET BUTTON STATE BARU
      setButtonState(hit ? 'hit_resolved' : 'miss_resolved');
      return;
    }

    drawScene();
    animHandle = requestAnimationFrame(step);
  }
  // start animation
  animHandle = requestAnimationFrame(step);
}

// Event handler asli diganti dengan setButtonState
// Panggil setButtonState di akhir untuk inisialisasi
setButtonState('ready');