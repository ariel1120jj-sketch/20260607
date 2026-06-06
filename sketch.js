// === 遊戲狀態與系統變數 ===
let video;
let handpose;
let predictions = [];
let modelLoaded = false;

let score = 0;
let lives = 3;
let gameState = "START"; // START, PLAY, GAMEOVER

// === 互動與特效陣列 ===
let swordTrail = [];      // 光劍軌跡
let maxTrailLength = 12;  // 稍微加長軌跡，讓手掌揮動更具動感
let fruits = [];          // 幾何水果/炸彈
let particles = [];       // 爆炸霓虹粒子
let spawnTimer = 0;       // 生成時間控制

function setup() {
  createCanvas(windowWidth, windowHeight);
  
  // 初始化 Webcam 影像
  video = createCapture(VIDEO);
  video.size(640, 480); 
  video.hide();

  // 安全檢查彈性等待機制：確保 ml5 函式庫完全加載
  if (typeof ml5 !== 'undefined') {
    initHandpose();
  } else {
    console.log("正在等待 ml5 加載...");
    let checkMl5 = setInterval(() => {
      if (typeof ml5 !== 'undefined') {
        initHandpose();
        clearInterval(checkMl5);
      }
    }, 500);
  }
}

function initHandpose() {
  // 載入高效能手勢偵測
  handpose = ml5.handDetection(video, { maxHands: 1 }, () => {
    console.log("手掌感應核心載入成功！");
    modelLoaded = true;
  });

  handpose.on("predict", (results) => {
    predictions = results;
  });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function draw() {
  background(10);

  // 鏡像視訊背景
  push();
  translate(width, 0);
  scale(-1, 1);
  tint(255, 45); 
  image(video, 0, 0, width, height);
  pop();

  // 獲取手勢數據並更新光劍軌跡
  updateSwordTrail();

  // 根據遊戲狀態渲染畫面
  if (gameState === "START") {
    drawStartScreen();
  } else if (gameState === "PLAY") {
    playGame();
  } else if (gameState === "GAMEOVER") {
    drawGameOverScreen();
  }

  // 渲染光劍尾跡
  drawSwordTrail();
}

// === 核心修改：改為偵測整個手掌中心 ===
function updateSwordTrail() {
  let pointerX = mouseX;
  let pointerY = mouseY;
  let handDetected = false;

  if (modelLoaded && predictions && predictions.length > 0) {
    let hand = predictions[0];
    
    // 【關鍵改動】利用新版 ml5 的手部邊界框 (bounding box) 計算出真正的「手掌中心點」
    if (hand.box) {
      let centerX = hand.box.x + hand.box.width / 2;
      let centerY = hand.box.y + hand.box.height / 2;
      
      // 鏡像轉換與全螢幕等比例映射
      pointerX = width - map(centerX, 0, video.width, 0, width);
      pointerY = map(centerY, 0, video.height, 0, height);
      handDetected = true;
    }
  }

  // 當有偵測到手掌，或滑鼠點擊時，記錄軌跡
  if (handDetected || mouseIsPressed || gameState === "PLAY") {
    swordTrail.push(createVector(pointerX, pointerY));
  }

  if (swordTrail.length > maxTrailLength) {
    swordTrail.splice(0, 1);
  } else if (!handDetected && swordTrail.length > 0 && gameState !== "PLAY") {
    swordTrail.splice(0, 1);
  }
}

// === 繪製發光光劍尾跡 ===
function drawSwordTrail() {
  if (swordTrail.length < 2) return;

  push();
  blendMode(ADD); 
  for (let i = 1; i < swordTrail.length; i++) {
    let pt1 = swordTrail[i - 1];
    let pt2 = swordTrail[i];
    
    let alpha = map(i, 0, swordTrail.length, 0, 220);
    let weight = map(i, 0, swordTrail.length, 4, 20); // 稍微加粗，符合手掌揮動的氣勢
    
    // 底層霓虹光暈
    stroke(0, 255, 255, alpha * 0.3);
    strokeWeight(weight * 2.5);
    line(pt1.x, pt1.y, pt2.x, pt2.y);
    
    // 中層雷射線
    stroke(0, 255, 255, alpha);
    strokeWeight(weight);
    line(pt1.x, pt1.y, pt2.x, pt2.y);
    
    // 內層核心白光
    stroke(255, 255, 255, alpha);
    strokeWeight(weight * 0.25);
    line(pt1.x, pt1.y, pt2.x, pt2.y);
  }
  pop();
}

// === 遊戲主循環 ===
function playGame() {
  spawnTimer++;
  if (spawnTimer % 45 === 0) { // 水果生成速度稍微調快，全手掌切起來更爽快
    fruits.push(new Fruit());
  }

  for (let i = fruits.length - 1; i >= 0; i--) {
    fruits[i].update();
    fruits[i].display();

    if (swordTrail.length > 1) {
      let lastPt = swordTrail[swordTrail.length - 1];
      let prevPt = swordTrail[swordTrail.length - 2];
      
      if (fruits[i].checkCollision(prevPt, lastPt)) {
        if (fruits[i].isBomb) {
          lives--;
          createExplosion(fruits[i].x, fruits[i].y, color(255, 0, 0));
          if (lives <= 0) gameState = "GAMEOVER";
        } else {
          score += 10;
          createExplosion(fruits[i].x, fruits[i].y, fruits[i].color);
        }
        fruits.splice(i, 1);
        continue;
      }
    }

    if (fruits[i].isOffScreen()) {
      if (!fruits[i].isBomb) {
        lives--;
        if (lives <= 0) gameState = "GAMEOVER";
      }
      fruits.splice(i, 1);
    }
  }

  // 更新並繪製爆炸粒子
  push();
  blendMode(ADD);
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    particles[i].display();
    if (particles[i].isDead()) {
      particles.splice(i, 1);
    }
  }
  pop();

  drawUI();
}

function createExplosion(x, y, col) {
  let amount = col.toString() === color(255, 0, 0).toString() ? 25 : 12;
  for (let i = 0; i < amount; i++) {
    particles.push(new Particle(x, y, col));
  }
}

function drawUI() {
  textAlign(LEFT, TOP);
  textSize(width * 0.02 + 12); 
  noStroke();
  fill(255);
  text(`SCORE: ${score}`, 30, 30);

  textAlign(RIGHT, TOP);
  let heartStr = "";
  for (let i = 0; i < lives; i++) heartStr += "❤️ ";
  text(heartStr, width - 30, 30);
  
  if (!modelLoaded) {
    textAlign(CENTER, CENTER);
    textSize(16);
    fill(255, 150, 0);
    text("⚡ 手掌感應核心載入中...", width / 2, 40);
  }
}

function drawStartScreen() {
  textAlign(CENTER, CENTER);
  noStroke();
  
  fill(0, 255, 255);
  textSize(width * 0.04 + 16);
  text("NEON BLADE", width / 2, height / 2 - 60);
  
  fill(200);
  textSize(width * 0.012 + 10);
  text("請舉起手掌在鏡頭前揮動，啟動霓虹光劍！", width / 2, height / 2 + 15);
  fill(255, 100, 100);
  text("⚠️ 警告：切勿斬擊紅色閃爍炸彈", width / 2, height / 2 + 50);
  
  fill(255, 255, 0);
  textSize(width * 0.01 + 10);
  text("[ 點擊滑鼠 或 揮動手掌 進入全螢幕並開始 ]", width / 2, height / 2 + 120);
  
  if (swordTrail.length > 5) startGame();
}

function drawGameOverScreen() {
  textAlign(CENTER, CENTER);
  noStroke();
  
  fill(255, 0, 0);
  textSize(width * 0.04 + 16);
  text("GAME OVER", width / 2, height / 2 - 40);
  
  fill(255);
  textSize(width * 0.015 + 12);
  text(`最終得分: ${score}`, width / 2, height / 2 + 30);
  
  fill(0, 255, 255);
  textSize(width * 0.01 + 10);
  text("[ 點擊滑鼠重新挑戰 ]", width / 2, height / 2 + 100);
}

function mousePressed() {
  if (gameState === "START") {
    let fs = fullscreen();
    fullscreen(!fs);
    startGame();
  } else if (gameState === "GAMEOVER") {
    resetGame();
  }
}

function startGame() { gameState = "PLAY"; }
function resetGame() {
  score = 0;
  lives = 3;
  fruits = [];
  particles = [];
  gameState = "PLAY";
}

// === 類別：幾何水果 ===
class Fruit {
  constructor() {
    this.x = random(width * 0.1, width * 0.9);
    this.y = height + 20;
    this.vx = random(-2, 2);
    this.vy = random(height * -0.02 - 2, height * -0.015 - 2);
    this.gravity = height * 0.0004; 
    this.radius = random(width * 0.015 + 12, width * 0.025 + 18); // 稍微放大 Hitbox 增加爽快感
    
    this.isBomb = random(1) < 0.15;
    
    if (this.isBomb) {
      this.color = color(255, 0, 0);
    } else {
      let colors = [
        color(255, 0, 128), 
        color(0, 255, 0),   
        color(255, 165, 0), 
        color(255, 255, 0)  
      ];
      this.color = random(colors);
    }
    this.shapeType = floor(random(3));
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += this.gravity;
  }

  display() {
    push();
    noStroke();
    if (this.isBomb && frameCount % 14 < 7) {
      fill(255, 150, 150);
    } else {
      fill(this.color);
    }

    translate(this.x, this.y);
    if (this.shapeType === 0 || this.isBomb) {
      circle(0, 0, this.radius * 2);
      if (this.isBomb) {
        fill(0);
        circle(0, 0, this.radius * 0.5);
      }
    } else if (this.shapeType === 1) {
      rectMode(CENTER);
      rect(0, 0, this.radius * 1.8, this.radius * 1.8, 8);
    } else {
      triangle(0, -this.radius, -this.radius, this.radius, this.radius, this.radius);
    }
    pop();
  }

  isOffScreen() {
    return (this.y > height + 50 && this.vy > 0);
  }

  checkCollision(p1, p2) {
    let v = p5.Vector.sub(p2, p1);
    let w = p5.Vector.sub(createVector(this.x, this.y), p1);
    let t = w.dot(v) / v.magSq();
    t = constrain(t, 0, 1);
    let projection = p5.Vector.add(p1, p5.Vector.mult(v, t));
    let d = dist(this.x, this.y, projection.x, projection.y);
    return d < this.radius;
  }
}

// === 類別：爆炸粒子 ===
class Particle {
  constructor(x, y, col) {
    this.x = x;
    this.y = y;
    this.color = col;
    let angle = random(TWO_PI);
    let speed = random(1, 4);
    this.vx = cos(angle) * speed;
    this.vy = sin(angle) * speed;
    this.alpha = 255;
    this.fade = random(8, 16);
    this.size = random(3, 6);
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.alpha -= this.fade;
  }

  display() {
    noStroke();
    let c = color(red(this.color), green(this.color), blue(this.color), this.alpha);
    fill(c);
    circle(this.x, this.y, this.size);
  }

  isDead() {
    return this.alpha <= 0;
  }
}