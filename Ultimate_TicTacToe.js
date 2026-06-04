const WIN = [
    [0,1,2], [3,4,5], [6,7,8],
    [0,3,6], [1,4,7], [2,5,8],
    [0,4,8], [2,4,6]
];

const POS = ['左上','中上','右上','左中','中','右中','左下','中下','右下'];

const el = id => document.getElementById(id);
const boardEl = el('ultimateBoard');
const resultEl = el('result');
const playerEl = el('currentPlayer');
const nextEl = el('nextBoard');
const redEl = el('redScore');
const blueEl = el('blueScore');

let boards, player, active, nextBoard, scores = [0, 0];
let gameStarted = false, aiRunning = false, aiTimer = null, aiCountdown = null;

function setModeEnabled(enabled) {
    document.querySelectorAll('input[name="mode"]').forEach(r => r.disabled = !enabled);
}

function cancelAI() {
    aiRunning = false;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    if (aiCountdown) { clearInterval(aiCountdown); aiCountdown = null; }
}

function initState() {
    boards = Array.from({ length: 9 }, () => ({
        cells: new Array(9).fill(''),
        winner: '',
        full: false
    }));
    player = 'X';
    active = true;
    nextBoard = null;
}

function getMode() {
    const checked = document.querySelector('input[name="mode"]:checked');
    return checked ? checked.value : 'pvp';
}

function cloneBoards(src) {
    return src.map(b => ({
        cells: [...b.cells],
        winner: b.winner,
        full: b.full
    }));
}

function checkSmall(b) {
    for (const [a, c, d] of WIN) {
        if (b.cells[a] && b.cells[a] === b.cells[c] && b.cells[a] === b.cells[d]) {
            b.winner = b.cells[a];
            return;
        }
    }
    b.full = b.cells.every(Boolean);
}

function checkBig(bs) {
    const top = bs.map(b => b.winner);
    for (const [a, c, d] of WIN) {
        if (top[a] && top[a] === top[c] && top[a] === top[d]) {
            return top[a];
        }
    }
    if (bs.every(b => b.winner || b.full)) return 'draw';
    return null;
}

function getLegalMoves(bs, nb) {
    const moves = [];
    if (nb !== null && !bs[nb].winner && !bs[nb].full) {
        for (let si = 0; si < 9; si++) {
            if (!bs[nb].cells[si]) moves.push([nb, si]);
        }
    } else {
        for (let bi = 0; bi < 9; bi++) {
            if (bs[bi].winner || bs[bi].full) continue;
            for (let si = 0; si < 9; si++) {
                if (!bs[bi].cells[si]) moves.push([bi, si]);
            }
        }
    }
    return moves;
}

function simulate(bs, nb, p) {
    let boards_ = cloneBoards(bs);
    let next = nb;
    let cur = p;
    while (true) {
        const moves = getLegalMoves(boards_, next);
        if (!moves.length) return 'draw';
        const [bi, si] = moves[Math.floor(Math.random() * moves.length)];
        boards_[bi].cells[si] = cur;
        checkSmall(boards_[bi]);
        const big = checkBig(boards_);
        if (big) return big;
        next = (boards_[si].winner || boards_[si].full) ? null : si;
        cur = cur === 'X' ? 'O' : 'X';
    }
}

// 共享的落子+结局判定，返回 true=游戏继续 false=游戏结束
function applyMove(bi, si) {
    boards[bi].cells[si] = player;
    checkSmall(boards[bi]);

    const big = checkBig(boards);
    if (big === 'X') {
        active = false;
        resultEl.textContent = '红叉获胜';
        scores[0]++;
        return false;
    } else if (big === 'O') {
        active = false;
        resultEl.textContent = '蓝圈获胜';
        scores[1]++;
        return false;
    } else if (big === 'draw') {
        active = false;
        resultEl.textContent = '平局';
        return false;
    }
    nextBoard = (boards[si].winner || boards[si].full) ? null : si;
    player = player === 'X' ? 'O' : 'X';
    return true;
}

// 限时5秒蒙特卡洛 AI
function aiMove() {
    if (!active || getMode() !== 'pve' || player !== 'O') return;

    const moves = getLegalMoves(boards, nextBoard);
    if (!moves.length) return;

    aiRunning = true;
    render();

    const scores_ = moves.map(() => ({ wins: 0, total: 0 }));
    const deadline = performance.now() + 5000;

    function tick() {
        const rem = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        nextEl.textContent = `AI思考... ${rem}s`;
        if (rem <= 0) clearInterval(aiCountdown);
    }
    tick();
    aiCountdown = setInterval(tick, 200);

    function batch() {
        if (!aiRunning) return;

        const now = performance.now();
        if (now >= deadline) {
            clearInterval(aiCountdown);
            finishAI(moves, scores_);
            return;
        }

        // 每批运行约 20ms，让出主线程保证计时器更新
        const batchEnd = now + 20;
        while (performance.now() < batchEnd) {
            for (let m = 0; m < moves.length; m++) {
                if (performance.now() >= batchEnd) break;
                const [bi, si] = moves[m];
                const bs = cloneBoards(boards);
                bs[bi].cells[si] = 'O';
                checkSmall(bs[bi]);
                const big = checkBig(bs);
                if (big === 'O') { scores_[m].wins += 1; }
                else if (big === 'draw') { scores_[m].wins += 0.5; }
                else {
                    const next = (bs[si].winner || bs[si].full) ? null : si;
                    const res = simulate(bs, next, 'X');
                    if (res === 'O') scores_[m].wins += 1;
                    else if (res === 'draw') scores_[m].wins += 0.5;
                }
                scores_[m].total += 1;
            }
        }

        aiTimer = setTimeout(batch, 0);
    }

    aiTimer = setTimeout(batch, 0);
}

function finishAI(moves, scores_) {
    let best = moves[0];
    let bestScore = -1;
    for (let m = 0; m < moves.length; m++) {
        const s = scores_[m].total > 0 ? scores_[m].wins / scores_[m].total : 0;
        if (s > bestScore) { bestScore = s; best = moves[m]; }
    }

    const [bi, si] = best;
    applyMove(bi, si);

    aiRunning = false;
    aiTimer = null;
    aiCountdown = null;
    render();
    updateUI();
}

function updateUI() {
    const [r, b] = scores;
    redEl.textContent = r;
    blueEl.textContent = b;
    playerEl.textContent = player === 'X' ? '红叉' : '蓝圈';
    playerEl.className = player === 'X' ? 'red' : 'blue';
    if (!aiRunning) {
        nextEl.textContent = nextBoard === null ? '任意' : POS[nextBoard];
    }
}

function render() {
    boardEl.innerHTML = '';
    for (let bi = 0; bi < 9; bi++) {
        const b = boards[bi];
        const big = document.createElement('div');
        const activeCls = nextBoard === bi ? (player === 'X' ? ' active-red' : ' active-blue') : '';
        const winnerCls = b.winner === 'X' ? ' winner-x' : (b.winner === 'O' ? ' winner-o' : '');
        big.className = 'big-cell' + activeCls + winnerCls;

        const grid = document.createElement('div');
        grid.className = 'small-board';

        for (let si = 0; si < 9; si++) {
            const cell = document.createElement('button');
            cell.className = 'small-cell';
            const v = b.cells[si];
            if (v) {
                cell.textContent = v === 'X' ? '✕' : '○';
                cell.classList.add(v === 'X' ? 'x' : 'o', 'taken');
            }
            if (b.winner || b.full) cell.classList.add('disabled');
            if (nextBoard !== null && nextBoard !== bi) cell.classList.add('disabled');
            cell.dataset.bi = bi;
            cell.dataset.si = si;
            grid.appendChild(cell);
        }
        big.appendChild(grid);
        boardEl.appendChild(big);
    }
}

function handleClick(e) {
    if (aiRunning) return;
    const cell = e.target.closest('.small-cell');
    if (!cell || !active) return;
    if (cell.classList.contains('taken') || cell.classList.contains('disabled')) return;

    const bi = +cell.dataset.bi;
    const si = +cell.dataset.si;
    if (boards[bi].cells[si]) return;

    // 首步锁定模式
    if (!gameStarted) { gameStarted = true; setModeEnabled(false); }

    const cont = applyMove(bi, si);
    render();
    updateUI();

    if (cont && getMode() === 'pve' && player === 'O') {
        setTimeout(aiMove, 80);
    }
}

function restart() {
    cancelAI();
    initState();
    gameStarted = false;
    setModeEnabled(true);
    resultEl.textContent = '';
    render();
    updateUI();
}

// Modal
const rulesBtn = el('rulesBtn');
const rulesModal = el('rulesModal');
const closeRulesBtn = el('closeRulesBtn');
rulesBtn.addEventListener('click', () => rulesModal.classList.add('show'));
closeRulesBtn.addEventListener('click', () => rulesModal.classList.remove('show'));
rulesModal.addEventListener('click', e => { if (e.target === rulesModal) rulesModal.classList.remove('show'); });

boardEl.addEventListener('click', handleClick);
el('restartBtn').addEventListener('click', restart);

initState();
render();
updateUI();
