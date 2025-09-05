// main.js — Everlyn Catcher (clean, responsive, touch + cursor control)
// Save as main.js in same folder as index.html and style.css

// -----------------------------
// ASSET URLs (you provided direct i.imgur links)
const ASSETS = {
    everlyn: "https://i.imgur.com/Uy8BBvk.png",   // good
    chatgpt: "https://i.imgur.com/wKQEN4J.png",   // bad
    claude:  "https://i.imgur.com/HFS7A1G.png",   // bad
    catcher: "https://i.imgur.com/NcUeCTW.png"    // catcher
  };
  
  // -----------------------------
  // Config
  const CONFIG = {
    baseSpawnMs: 800,
    minSpawnMs: 200,
    spawnDecay: 0.992,        // spawn interval multiplier over time
    maxItems: 9,
    baseItemSize: 42,
    fallSpeedBase: 1.2,
    fallSpeedBonusPerPoint: 0.025,
    livesStart: 3,
    obstacleChance: 0, // Disabled obstacles
    badChance: 0.5,           // of non-obstacle spawns, chance to be bad
    pixelRatio: Math.max(1, window.devicePixelRatio || 1)
  };
  
  // -----------------------------
  // Canvas & DOM
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const livesEl = document.getElementById("lives");
  const panel = document.getElementById("panel");
  const panelTitle = document.getElementById("panel-title");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  
  let WIDTH = 800, HEIGHT = 600;
  function resizeCanvas(){
    const rect = canvas.getBoundingClientRect();
    WIDTH = Math.max(320, rect.width);
    HEIGHT = Math.max(320, rect.height);
    canvas.width = Math.floor(WIDTH * CONFIG.pixelRatio);
    canvas.height = Math.floor(HEIGHT * CONFIG.pixelRatio);
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";
    ctx.setTransform(CONFIG.pixelRatio,0,0,CONFIG.pixelRatio,0,0);
  }
  window.addEventListener("resize", resizeCanvas, {passive:true});
  
  // -----------------------------
  // Game state
  let images = {};
  let assetsToLoad = 4;
  let assetsLoaded = 0;
  let running = false;
  let pointerX = null;
  let items = [];
  let lastSpawnAt = 0;
  let spawnInterval = CONFIG.baseSpawnMs;
  let score = 0;
  let lives = CONFIG.livesStart;
  let lastTime = 0;
  let catcherBounds = {x:0,y:0,w:120,h:70};
  
  // -----------------------------
  // Preload images
  function loadImage(url, cb){
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      console.log(`✅ Image loaded: ${url}`);
      cb(null, img);
    };
    img.onerror = (e) => {
      console.log(`❌ Image failed to load: ${url}`, e);
      cb(e, null);
    };
    img.src = url;
  }
  function startPreload(){
    loadImage(ASSETS.everlyn, (err, img) => { images.everlyn = img; check(); });
    loadImage(ASSETS.chatgpt, (err, img) => { images.chatgpt = img; check(); });
    loadImage(ASSETS.claude,  (err, img) => { images.claude  = img; check(); });
    loadImage(ASSETS.catcher, (err, img) => { images.catcher = img; check(); });
  }
  function check(){
    assetsLoaded++;
    if (assetsLoaded >= assetsToLoad) {
      // ready: show play panel
      panelTitle.textContent = "Ready to play?";
    }
  }
  
  // -----------------------------
  // Input (pointer unified)
  function onPointerMove(e){
    const rect = canvas.getBoundingClientRect();
    pointerX = (e.clientX - rect.left);
  }
  function onTouchMove(e){
    if (!e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    pointerX = (t.clientX - rect.left);
  }
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); }); // prevent touch scroll
  document.addEventListener("touchmove", onTouchMove, {passive:false});
  
  // -----------------------------
  // Item class
  class Item {
    constructor(kind, x, size, speed){
      this.kind = kind; // 'good' | 'bad' | 'obstacle'
      this.x = x;
      this.y = -size - Math.random()*40;
      this.size = size;
      this.speed = speed;
      this.rotation = Math.random()*Math.PI*2;
      this.spin = (Math.random()-0.5) * 0.04;
      this.alpha = 1;
      this.id = Math.random().toString(36).slice(2,9);
    }
    update(dt){
      this.y += this.speed * dt;
      this.rotation += this.spin * dt;
    }
    draw(ctx){
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      
      if (this.kind === 'good'){
        if (images.everlyn && images.everlyn.complete){
          ctx.drawImage(images.everlyn, -this.size/2, -this.size/2, this.size, this.size);
        } else {
          // Fallback: green circle with E
          ctx.fillStyle = "rgba(34,197,94,0.9)";
          ctx.beginPath();
          ctx.arc(0, 0, this.size/2, 0, Math.PI*2);
          ctx.fill();
          ctx.fillStyle = "white";
          ctx.font = `bold ${this.size/2}px Arial`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("E", 0, 0);
        }
      } else if (this.kind === 'bad'){
        if (images.chatgpt && images.chatgpt.complete && images.claude && images.claude.complete){
          // choose between chatgpt / claude across instantiation to mix visuals
          const badImg = Math.random() < 0.5 ? images.chatgpt : images.claude;
          ctx.drawImage(badImg, -this.size/2, -this.size/2, this.size, this.size);
        } else {
          // Fallback: red circle with X
          ctx.fillStyle = "rgba(239,68,68,0.9)";
          ctx.beginPath();
          ctx.arc(0, 0, this.size/2, 0, Math.PI*2);
          ctx.fill();
          ctx.strokeStyle = "white";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-this.size/4, -this.size/4);
          ctx.lineTo(this.size/4, this.size/4);
          ctx.moveTo(this.size/4, -this.size/4);
          ctx.lineTo(-this.size/4, this.size/4);
          ctx.stroke();
        }
      } else if (this.kind === 'obstacle'){
        // stylized spike
        ctx.fillStyle = "rgba(239,68,68,0.98)";
        ctx.beginPath();
        ctx.moveTo(-this.size/2, this.size/2);
        ctx.lineTo(0, -this.size/2);
        ctx.lineTo(this.size/2, this.size/2);
        ctx.closePath();
        ctx.fill();
        // small inner highlight
        ctx.fillStyle = "rgba(255,180,180,0.08)";
        ctx.beginPath();
        ctx.moveTo(-this.size/4, this.size/4);
        ctx.lineTo(0, -this.size/6);
        ctx.lineTo(this.size/4, this.size/4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    isOffscreen(h){
      return this.y - this.size > h + 60;
    }
  }
  
  // -----------------------------
  // Utils
  function randRange(a,b){ return a + Math.random()*(b-a); }
  function rectIntersect(x1,y1,w1,h1,x2,y2,w2,h2){
    return !(x2 > x1 + w1 || x2 + w2 < x1 || y2 > y1 + h1 || y2 + h2 < y1);
  }
  
  // -----------------------------
  // Spawning
  function spawnOne(){
    if (items.length >= CONFIG.maxItems) return;
    const isObstacle = Math.random() < CONFIG.obstacleChance;
    let kind = isObstacle ? 'obstacle' : (Math.random() < CONFIG.badChance ? 'bad' : 'good');
    // Adjust size based on type - make bad icons smaller
    let sizeMultiplier = kind === 'bad' ? 0.6 : 0.8;
    const randomRange = kind === 'bad' ? 0.6 : 0.8; // Smaller range for bad icons
    const size = CONFIG.baseItemSize * (sizeMultiplier + Math.random()*randomRange);
    const x = randRange(size/2 + 8, WIDTH - size/2 - 8);
    const speed = (CONFIG.fallSpeedBase + Math.random()*1.8 + score*CONFIG.fallSpeedBonusPerPoint) * (0.6 + Math.random()*1.2);
    items.push(new Item(kind, x, size, speed));
  }
  
  // -----------------------------
  // Catcher drawing & collision
  function drawCatcher(ctx){
    const catcherW = Math.min(140, WIDTH * 0.15);
    const catcherH = catcherW * 0.66;
    const cx = pointerX ? Math.max(catcherW/2 + 8, Math.min(WIDTH - catcherW/2 - 8, pointerX)) : WIDTH/2;
    const cy = HEIGHT - catcherH/2 - 18;
  
    // soft shadow
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy + catcherH/2 + 8, catcherW/2.6, catcherH/6, 0, 0, Math.PI*2);
    ctx.fillStyle = "rgba(0,0,0,0.36)";
    ctx.fill();
    ctx.restore();
  
    // catcher image
    if (images.catcher && images.catcher.complete){
      ctx.save();
      // subtle bob
      const bob = Math.sin(Date.now()/350) * 1.6;
      ctx.drawImage(images.catcher, cx - catcherW/2, cy - catcherH/2 + bob, catcherW, catcherH);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(96,165,250,0.95)";
      ctx.fillRect(cx - catcherW/2, cy - catcherH/2, catcherW, catcherH);
      ctx.restore();
    }
  
    catcherBounds = { x: cx - catcherW/2, y: cy - catcherH/2, w: catcherW, h: catcherH };
  }
  
  // -----------------------------
  // Effects
  let particles = [];
  function spawnParticles(x,y,color,count=12){
    for (let i=0;i<count;i++){
      particles.push({
        x, y,
        vx: (Math.random()-0.5)*3,
        vy: (Math.random()-1.5)*2,
        life: 28 + Math.random()*12,
        r: 2 + Math.random()*4,
        col: color
      });
    }
  }
  function updateParticles(ctx){
    for (let i = particles.length-1; i>=0; i--){
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.life -= 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life/40);
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
      if (p.life <= 0) particles.splice(i,1);
    }
  }
  
  // screen flash
  let flash = { t:0, strong:false };
  function doFlash(strong=false){ flash.t = 12; flash.strong = strong; }
  
  // -----------------------------
  // Game loop
  function gameLoop(ts){
    if (!running) return;
    if (!lastTime) lastTime = ts;
    const dtMs = Math.min(60, ts - lastTime);
    const dt = dtMs / (1000/60);
    lastTime = ts;
  
    // spawn logic
    if (performance.now() - lastSpawnAt > spawnInterval){
      spawnOne();
      lastSpawnAt = performance.now();
      spawnInterval = Math.max(CONFIG.minSpawnMs, spawnInterval * CONFIG.spawnDecay);
    }
  
    // clear
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // subtle backdrop gradient
    const g = ctx.createLinearGradient(0,0,0,HEIGHT);
    g.addColorStop(0, "rgba(255,255,255,0.012)");
    g.addColorStop(1, "rgba(0,0,0,0.02)");
    ctx.fillStyle = g;
    ctx.fillRect(0,0,WIDTH,HEIGHT);
  
    // update + draw items
    for (let i = items.length-1; i >= 0; i--){
      const it = items[i];
      it.update(dt);
      it.draw(ctx);
  
      // collision vs catcher
      const ix = it.x - it.size/2;
      const iy = it.y - it.size/2;
      if (rectIntersect(ix, iy, it.size, it.size, catcherBounds.x, catcherBounds.y, catcherBounds.w, catcherBounds.h)){
        // caught
        if (it.kind === 'good'){
          score += 1;
          spawnParticles(it.x, it.y, "#b794f4", 18);
        } else if (it.kind === 'bad'){
          lives = Math.max(0, lives - 1);
          spawnParticles(it.x, it.y, "#fb7185", 20);
          doFlash(false);
        } else if (it.kind === 'obstacle'){
          lives = Math.max(0, lives - 2);
          spawnParticles(it.x, it.y, "#ef4444", 28);
          doFlash(true);
        }
        // remove item
        items.splice(i,1);
        // slightly speed up spawns on catch
        spawnInterval = Math.max(CONFIG.minSpawnMs, spawnInterval * 0.985);
        continue;
      }
  
      // remove offscreen
      if (it.isOffscreen(HEIGHT)) items.splice(i,1);
    }
  
    // draw catcher last (on top)
    drawCatcher(ctx);
  
    // particles on top
    updateParticles(ctx);
  
    // flash overlay
    if (flash.t > 0){
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, flash.t / (flash.strong ? 8 : 18));
      ctx.fillStyle = flash.strong ? "rgba(255,80,80,0.12)" : "rgba(255,255,255,0.04)";
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.restore();
      flash.t -= 1;
    }
  
    // update DOM HUD
    scoreEl.textContent = score;
    livesEl.textContent = lives;
  
    // check game over
    if (lives <= 0){
      stopGame();
      return;
    }
  
    requestAnimationFrame(gameLoop);
  }
  
  // -----------------------------
  // Controls (start / stop)
  function startGame(){
    // reset state
    items = [];
    particles = [];
    pointerX = WIDTH/2;
    lastSpawnAt = performance.now();
    spawnInterval = CONFIG.baseSpawnMs;
        score = 0;
    lives = CONFIG.livesStart;
    running = true;
    lastTime = 0;
    panel.style.display = "none";
    restartBtn.style.display = "none";
    startBtn.style.display = "none";
    requestAnimationFrame(gameLoop);
  }
  function stopGame(){
    running = false;
    panel.style.display = "block";
    panelTitle.textContent = `Game Over — Score ${score}`;
    restartBtn.style.display = "inline-block";
    startBtn.style.display = "none";
  }
  
  // -----------------------------
  // Init
  function init(){
    resizeCanvas();
    startPreload();
    // show controls
    panel.style.display = "block";
    panelTitle.textContent = "Loading assets...";
    startBtn.style.display = "inline-block";
    restartBtn.style.display = "none";
  
    // when assets done (we don't strictly need to wait for them to start)
    const readyCheck = setInterval(()=>{
      if (assetsLoaded >= assetsToLoad){
        panelTitle.textContent = "Ready to play?";
        clearInterval(readyCheck);
      }
    }, 120);
  
    // button events
    startBtn.addEventListener("click", () => {
      // ensure canvas sized
      resizeCanvas();
      startGame();
    });
    restartBtn.addEventListener("click", () => {
      resizeCanvas();
      startGame();
    });
  
    // keep pointer centered initially
    canvas.addEventListener("mouseenter", (e) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = (e.clientX - rect.left);
    });
    // for laptops/touch, prevent page scroll while interacting with canvas
    canvas.addEventListener("touchstart", (e) => { e.preventDefault(); }, {passive:false});
  }
  
  // kick off
  init();