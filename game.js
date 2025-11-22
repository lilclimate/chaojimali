const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game Constants
const GRAVITY = 0.5;
const FRICTION = 0.8;
const JUMP_FORCE = -12;
const SPEED = 4;
const TILE_SIZE = 32;

// Game State
let gameRunning = false;
let score = 0;
let lives = 3;
let keys = {};

// Assets
const spriteSheet = new Image();
let displaySpriteSheet = spriteSheet; // Wrapper to switch to processed image

spriteSheet.onload = function () {
    // Process transparency dynamically
    const canvas = document.createElement('canvas');
    canvas.width = spriteSheet.width;
    canvas.height = spriteSheet.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(spriteSheet, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Assume top-left pixel is background color
    const r = data[0];
    const g = data[1];
    const b = data[2];
    const threshold = 30;

    for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - r) < threshold &&
            Math.abs(data[i + 1] - g) < threshold &&
            Math.abs(data[i + 2] - b) < threshold) {
            data[i + 3] = 0; // Set alpha to 0
        }
    }

    ctx.putImageData(imageData, 0, 0);

    const processedImg = new Image();
    processedImg.src = canvas.toDataURL();
    displaySpriteSheet = processedImg;
};

// spriteSheet.src = 'sprites.png'; // Fallback
if (typeof window.spriteData !== 'undefined') {
    spriteSheet.src = window.spriteData;
} else if (typeof spriteData !== 'undefined') {
    spriteSheet.src = spriteData;
} else {
    spriteSheet.src = 'sprites.png';
}

// Audio
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();

const sounds = {
    jump: { type: 'square', freq: 400, duration: 0.1, slide: 100 },
    powerup: { type: 'sine', freq: 600, duration: 0.3, slide: 200 },
    stomp: { type: 'sawtooth', freq: 200, duration: 0.1, slide: -50 },
    die: { type: 'triangle', freq: 300, duration: 0.5, slide: -100 },
    win: { type: 'square', freq: 500, duration: 0.5, slide: 50 } // Simple win sound
};

function playSound(name) {
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const s = sounds[name];
    if (!s) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = s.type;
    osc.frequency.setValueAtTime(s.freq, audioCtx.currentTime);
    if (s.slide) {
        osc.frequency.linearRampToValueAtTime(s.freq + s.slide, audioCtx.currentTime + s.duration);
    }

    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + s.duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + s.duration);
}

// Camera
const camera = {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height
};

// Inputs
window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') {
        if (!gameRunning && document.getElementById('game-over-screen').classList.contains('hidden') && !gameWon) {
            startGame();
        } else if (!gameRunning && (!document.getElementById('game-over-screen').classList.contains('hidden') || gameWon)) {
            resetGame();
        }
    }
});
window.addEventListener('keyup', e => keys[e.code] = false);

// Classes
class Entity {
    constructor(x, y, width, height, color) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.color = color;
        this.velX = 0;
        this.velY = 0;
        this.isGrounded = false;
        this.markedForDeletion = false;
    }

    update() {
        // Physics
        this.velY += GRAVITY;
        this.x += this.velX;
        this.y += this.velY;

        // Friction
        this.velX *= FRICTION;

        // Floor collision (simple)
        if (this.y + this.height > canvas.height) {
            this.y = canvas.height - this.height;
            this.velY = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
    }

    draw(ctx, camX) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - camX, this.y, this.width, this.height);
    }
}

class Player extends Entity {
    constructor(x, y) {
        super(x, y, 30, 30, 'red');
        this.speed = SPEED;
        this.jumpForce = JUMP_FORCE;
        this.isBig = false;
    }

    update(level) {
        // Input
        if (keys['ArrowLeft']) {
            this.velX = -this.speed;
        }
        if (keys['ArrowRight']) {
            this.velX = this.speed;
        }
        if (keys['Space'] && this.isGrounded) {
            this.velY = this.jumpForce;
            this.isGrounded = false;
            playSound('jump');
        }

        // Apply Physics
        this.velY += GRAVITY;

        // Horizontal Collision
        this.x += this.velX;
        this.checkCollisions(level, 'x');

        // Vertical Collision
        this.y += this.velY;
        this.isGrounded = false; // Assume falling until proven otherwise
        this.checkCollisions(level, 'y');

        // Screen bounds (left)
        if (this.x < 0) this.x = 0;

        // Fall off world
        if (this.y > canvas.height) {
            die();
        }
    }

    checkCollisions(level, axis) {
        for (let tile of level.tiles) {
            if (rectIntersect(this.x, this.y, this.width, this.height, tile.x, tile.y, tile.width, tile.height)) {
                if (axis === 'x') {
                    if (this.velX > 0) {
                        this.x = tile.x - this.width;
                    } else if (this.velX < 0) {
                        this.x = tile.x + tile.width;
                    }
                    this.velX = 0;
                } else {
                    if (this.velY > 0) { // Falling
                        this.y = tile.y - this.height;
                        this.isGrounded = true;
                        this.velY = 0;
                    } else if (this.velY < 0) { // Jumping up
                        this.y = tile.y + tile.height;
                        this.velY = 0;
                        if (tile.type === 'brick' && this.isBig) {
                            // Break brick logic could go here
                            // For now, maybe just spawn a mushroom from specific blocks?
                        }
                    }
                }
            }
        }
    }

    grow() {
        if (!this.isBig) {
            this.isBig = true;
            this.y -= 10;
            this.width = 32;
            this.height = 48; // Taller
            playSound('powerup');
        }
    }

    shrink() {
        if (this.isBig) {
            this.isBig = false;
            this.width = 30;
            this.height = 30;
            this.y += 18;
            playSound('stomp'); // Re-use sound for now
            return true; // Survived
        }
        return false; // Died
    }

    draw(ctx, camX) {
        let sx = 0;
        let sy = 0;

        if (this.isBig) {
            // Big Mario Logic (Just scale for now or use different sprite if available)
            // Since we don't have explicit Big Mario sprites, we'll just scale the small one
        }

        if (!this.isGrounded) sx = 3 * 32; // Jump (Row 1, Col 4)
        else if (Math.abs(this.velX) > 0.1) {
            sx = (Math.floor(Date.now() / 100) % 2 + 1) * 32; // Run anim (Row 1, Col 2 & 3)
        } else {
            sx = 0; // Idle (Row 1, Col 1)
        }

        if (displaySpriteSheet.complete && displaySpriteSheet.naturalWidth !== 0) {
            if (this.velX < 0) {
                ctx.save();
                ctx.translate(this.x - camX + this.width, this.y);
                ctx.scale(-1, 1);
                ctx.drawImage(displaySpriteSheet, sx, sy, 32, 32, 0, 0, this.width, this.height);
                ctx.restore();
            } else {
                ctx.drawImage(displaySpriteSheet, sx, sy, 32, 32, this.x - camX, this.y, this.width, this.height);
            }
        } else {
            ctx.fillStyle = this.isBig ? 'darkred' : 'red';
            ctx.fillRect(this.x - camX, this.y, this.width, this.height);
        }
    }
}

class Enemy extends Entity {
    constructor(x, y) {
        super(x, y, 30, 30, 'brown');
        this.speed = 2;
        this.velX = -this.speed;
    }

    update(level) {
        this.velY += GRAVITY;

        this.x += this.velX;
        this.checkCollisions(level, 'x');

        this.y += this.velY;
        this.checkCollisions(level, 'y');
    }

    checkCollisions(level, axis) {
        for (let tile of level.tiles) {
            if (rectIntersect(this.x, this.y, this.width, this.height, tile.x, tile.y, tile.width, tile.height)) {
                if (axis === 'x') {
                    if (this.velX > 0) {
                        this.x = tile.x - this.width;
                        this.velX = -this.speed;
                    } else if (this.velX < 0) {
                        this.x = tile.x + tile.width;
                        this.velX = this.speed;
                    }
                } else {
                    if (this.velY > 0) {
                        this.y = tile.y - this.height;
                        this.velY = 0;
                    }
                }
            }
        }
    }

    draw(ctx, camX) {
        let sx = 0;
        let sy = 64; // Row 3 for enemy

        // Simple animation
        sx = (Math.floor(Date.now() / 200) % 2) * 32;

        if (displaySpriteSheet.complete && displaySpriteSheet.naturalWidth !== 0) {
            ctx.drawImage(displaySpriteSheet, sx, sy, 32, 32, this.x - camX, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x - camX, this.y, this.width, this.height);
        }
    }
}

class PowerUp extends Entity {
    constructor(x, y) {
        super(x, y, 32, 32, 'orange');
        this.speed = 2;
        this.velX = this.speed;
        this.type = 'mushroom';
    }

    update(level) {
        this.velY += GRAVITY;
        this.x += this.velX;
        this.checkCollisions(level, 'x');
        this.y += this.velY;
        this.checkCollisions(level, 'y');
    }

    checkCollisions(level, axis) {
        for (let tile of level.tiles) {
            if (rectIntersect(this.x, this.y, this.width, this.height, tile.x, tile.y, tile.width, tile.height)) {
                if (axis === 'x') {
                    this.velX = -this.velX; // Bounce
                } else {
                    if (this.velY > 0) {
                        this.y = tile.y - this.height;
                        this.velY = 0;
                    }
                }
            }
        }
    }

    draw(ctx, camX) {
        // Draw Mushroom (Row 3, Col 3 -> 64, 64)
        let sx = 64;
        let sy = 64;

        if (displaySpriteSheet.complete && displaySpriteSheet.naturalWidth !== 0) {
            ctx.drawImage(displaySpriteSheet, sx, sy, 32, 32, this.x - camX, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x - camX, this.y, this.width, this.height);
        }
    }
}

class Level {
    constructor() {
        this.tiles = [];
        this.enemies = [];
        this.powerups = [];
        this.generate();
    }

    generate() {
        // Use configuration from levels.js
        const config = LEVEL_CONFIG[1]; // Default to level 1

        // Floor
        for (let i = 0; i < config.length; i++) {
            let isGap = false;
            for (let gap of config.gaps) {
                if (i >= gap.start && i < gap.end) {
                    isGap = true;
                    break;
                }
            }

            if (!isGap) {
                this.tiles.push({ x: i * TILE_SIZE, y: canvas.height - TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'ground' });
                this.tiles.push({ x: i * TILE_SIZE, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE, height: TILE_SIZE, type: 'ground' });
            }
        }

        // Wall at start
        for (let j = 0; j < 20; j++) {
            this.tiles.push({ x: -TILE_SIZE, y: canvas.height - j * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: 'brick' });
        }

        // Platforms
        for (let plat of config.platforms) {
            this.addPlatform(plat.x, plat.y, plat.length);
        }

        // Flag Pole
        this.tiles.push({ x: config.flagpole * TILE_SIZE, y: canvas.height - TILE_SIZE * 3, width: TILE_SIZE, height: TILE_SIZE * 9, type: 'flagpole' });

        // Enemies
        for (let enemy of config.enemies) {
            this.enemies.push(new Enemy(enemy.x, enemy.y));
        }

        // Powerups
        for (let p of config.powerups) {
            this.powerups.push(new PowerUp(p.x, p.y));
        }
    }

    addPlatform(startX, heightInTiles, length) {
        for (let i = 0; i < length; i++) {
            this.tiles.push({
                x: (startX + i) * TILE_SIZE,
                y: canvas.height - (heightInTiles * TILE_SIZE),
                width: TILE_SIZE,
                height: TILE_SIZE,
                type: 'brick'
            });
        }
    }

    draw(ctx, camX) {
        for (let tile of this.tiles) {
            if (tile.x + tile.width > camX && tile.x < camX + canvas.width) {
                let sx = 0;
                let sy = 32; // Row 2 for tiles

                if (tile.type === 'ground') sx = 0; // Ground (Row 2, Col 1)
                else if (tile.type === 'brick') sx = 32; // Brick (Row 2, Col 2)
                else if (tile.type === 'flagpole') {
                    // Draw Flagpole
                    // Pole (Row 4, Col 2 -> 32, 96)
                    // Top (Row 4, Col 1 -> 0, 96)

                    if (displaySpriteSheet.complete && displaySpriteSheet.naturalWidth !== 0) {
                        // Draw pole
                        ctx.drawImage(displaySpriteSheet, 32, 96, 32, 32, tile.x - camX, tile.y, tile.width, tile.height);
                        // Let's just draw the pole for the body

                        // If it's the top of the pole (we can't easily tell here without more logic, 
                        // but we can just draw the green ball on top of the whole rect if we want, 
                        // or just draw the pole texture repeated).
                        // Let's just draw the pole texture.
                    } else {
                        ctx.fillStyle = 'green';
                        ctx.fillRect(tile.x - camX, tile.y, tile.width, tile.height);
                    }
                    continue;
                }

                if (displaySpriteSheet.complete && displaySpriteSheet.naturalWidth !== 0) {
                    ctx.drawImage(displaySpriteSheet, sx, sy, 32, 32, tile.x - camX, tile.y, tile.width, tile.height);
                } else {
                    if (tile.type === 'brick') ctx.fillStyle = '#B22222';
                    else ctx.fillStyle = '#8B4513';
                    ctx.fillRect(tile.x - camX, tile.y, tile.width, tile.height);
                    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
                }
            }
        }
    }
}

// Utils
function rectIntersect(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x2 < x1 + w1 && x2 + w2 > x1 && y2 < y1 + h1 && y2 + h2 > y1;
}

// Game Loop
let player;
let level;
let gameWon = false;

function init() {
    player = new Player(100, 100);
    level = new Level();

    document.getElementById('start-screen').classList.remove('hidden');
    document.getElementById('game-over-screen').classList.add('hidden');
    score = 0;
    lives = 3;
    gameWon = false;
    updateUI();
}

function startGame() {
    gameRunning = true;
    document.getElementById('start-screen').classList.add('hidden');
    loop();
}

function resetGame() {
    init();
    startGame();
}

function die() {
    lives--;
    playSound('die');
    updateUI();
    if (lives > 0) {
        player.x = 100;
        player.y = 100;
        player.velX = 0;
        player.velY = 0;
        player.isBig = false;
        player.width = 30;
        player.height = 30;
        camera.x = 0;
    } else {
        gameRunning = false;
        document.getElementById('game-over-screen').classList.remove('hidden');
    }
}

function win() {
    gameRunning = false;
    gameWon = true;
    playSound('win');
    // alert("You Win!"); // Removed alert for better UI
}

function updateUI() {
    document.getElementById('score').innerText = `Score: ${score} `;
    document.getElementById('lives').innerText = `Lives: ${lives} `;
}

function update() {
    if (!gameRunning) return;

    player.update(level);

    // Camera follow
    if (player.x > camera.x + canvas.width * 0.4) {
        camera.x = player.x - canvas.width * 0.4;
    }

    // Enemies
    for (let i = level.enemies.length - 1; i >= 0; i--) {
        let enemy = level.enemies[i];
        enemy.update(level);

        // Collision with player
        if (rectIntersect(player.x, player.y, player.width, player.height, enemy.x, enemy.y, enemy.width, enemy.height)) {
            // Check if stomped
            if (player.velY > 0 && player.y + player.height - player.velY < enemy.y + enemy.height * 0.5) {
                // Kill enemy
                level.enemies.splice(i, 1);
                player.velY = -8; // Bounce
                score += 100;
                playSound('stomp');
                updateUI();
            } else {
                // Kill player or shrink
                if (!player.shrink()) {
                    die();
                }
            }
        }

        if (enemy.y > canvas.height) {
            level.enemies.splice(i, 1);
        }
    }

    // Powerups
    for (let i = level.powerups.length - 1; i >= 0; i--) {
        let p = level.powerups[i];
        p.update(level);

        if (rectIntersect(player.x, player.y, player.width, player.height, p.x, p.y, p.width, p.height)) {
            player.grow();
            level.powerups.splice(i, 1);
            score += 1000;
            updateUI();
        }
    }

    // Win Condition (Flagpole)
    for (let tile of level.tiles) {
        if (tile.type === 'flagpole') {
            if (rectIntersect(player.x, player.y, player.width, player.height, tile.x, tile.y, tile.width, tile.height)) {
                win();
            }
        }
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (level) level.draw(ctx, camera.x);
    if (player) player.draw(ctx, camera.x);

    if (level) {
        for (let enemy of level.enemies) {
            enemy.draw(ctx, camera.x);
        }
        for (let p of level.powerups) {
            p.draw(ctx, camera.x);
        }
    }

    if (gameWon) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffce00';
        ctx.font = '40px "Press Start 2P"';
        ctx.textAlign = 'center';
        ctx.fillText("YOU WIN!", canvas.width / 2, canvas.height / 2);
        ctx.font = '20px "Press Start 2P"';
        ctx.fillText("Press SPACE to Restart", canvas.width / 2, canvas.height / 2 + 50);
    }
}

function loop() {
    if (gameRunning) {
        update();
        draw();
        requestAnimationFrame(loop);
    } else if (gameWon) {
        draw(); // Draw win screen
    }
}

// Start
init();
