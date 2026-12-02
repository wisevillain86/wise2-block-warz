export const W = 10, H = 20;
export const shapes = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], // 0: I (cyan)
  [[0, 0], [1, 0], [0, 1], [1, 1]], // 1: O (gold)
  [[0, 0], [1, 0], [2, 0], [1, 1]], // 2: T (violet)
  [[0, 0], [1, 0], [2, 0], [0, 1]], // 3: J (blue)
  [[0, 0], [1, 0], [2, 0], [2, 1]], // 4: L (ivory/orange)
  [[0, 0], [1, 0], [1, 1], [2, 1]], // 5: S (green)
  [[1, 0], [2, 0], [0, 1], [1, 1]], // 6: Z (crimson)
];

export class Board {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this.grid = Array.from({ length: H }, () => Array(W).fill(0));
    this.bag = [];
    this.score = 0;
    this.lines = 0;
    this.combo = 0;
    this.lastClearedRows = [];
    this.alive = true;
    this.held = null;
    this.used = false;
    this.spawn();
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  next() {
    if (!this.bag.length) {
      this.bag = [0, 1, 2, 3, 4, 5, 6];
      for (let i = 6; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  spawn(id = this.next()) {
    this.id = id;
    this.cells = shapes[id].map((p) => [...p]);
    this.x = 3;
    this.y = 0;
    if (!this.fits(this.x, this.y, this.cells)) this.alive = false;
  }

  fits(x, y, c) {
    return c.every(
      ([a, b]) =>
        x + a >= 0 &&
        x + a < W &&
        y + b >= 0 &&
        y + b < H &&
        !this.grid[y + b][x + a]
    );
  }

  ghostY() {
    let gy = this.y;
    while (this.fits(this.x, gy + 1, this.cells)) gy++;
    return gy;
  }

  act(a) {
    if (!this.alive) return 0;
    if (a === 'hold' && !this.used) {
      const old = this.held;
      this.held = this.id;
      this.spawn(old === null ? this.next() : old);
      this.used = true;
      return 0;
    }
    if (a === 'rotate' || a === 'rotate_ccw') {
      let c = a === 'rotate_ccw'
        ? this.cells.map(([x, y]) => [y, -x])
        : this.cells.map(([x, y]) => [-y, x]);
      const mx = Math.min(...c.map((p) => p[0]));
      const my = Math.min(...c.map((p) => p[1]));
      c = c.map(([x, y]) => [x - mx, y - my]);
      for (const k of [0, -1, 1, -2, 2]) {
        if (this.fits(this.x + k, this.y, c)) {
          this.x += k;
          this.cells = c;
          break;
        }
      }
      return 0;
    }
    if (a === 'left' || a === 'right') {
      const x = this.x + (a === 'left' ? -1 : 1);
      if (this.fits(x, this.y, this.cells)) this.x = x;
      return 0;
    }
    if (a === 'drop') {
      while (this.fits(this.x, this.y + 1, this.cells)) this.y++;
    } else if (a === 'down') {
      if (this.fits(this.x, this.y + 1, this.cells)) {
        this.y++;
        return 0;
      }
    } else {
      return 0;
    }

    for (const [x, y] of this.cells) this.grid[this.y + y][this.x + x] = this.id + 1;
    const clearedIndices = [];
    const rows = [];
    for (let ry = 0; ry < H; ry++) {
      if (this.grid[ry].every(Boolean)) clearedIndices.push(ry);
      else rows.push(this.grid[ry]);
    }
    const n = clearedIndices.length;
    while (rows.length < H) rows.unshift(Array(W).fill(0));
    this.grid = rows;
    this.lastClearedRows = clearedIndices;
    this.lines += n;
    this.combo = n > 0 ? this.combo + 1 : 0;
    this.score += [0, 100, 300, 500, 800][n] || 800;
    this.used = false;
    this.spawn();
    return n;
  }

  garbage(n) {
    for (let i = 0; i < n; i++) {
      if (this.grid[0].some(Boolean)) this.alive = false;
      this.grid.shift();
      const r = Array(W).fill(8);
      r[Math.floor(this.random() * W)] = 0;
      this.grid.push(r);
    }
    if (!this.fits(this.x, this.y, this.cells)) this.alive = false;
  }
}
