const result = document.getElementById('result');
const currentPlayerSpan = document.getElementById('currentPlayer');
const restartBtn = document.getElementById('restartBtn');
const redScoreSpan = document.getElementById('redScore');
const blueScoreSpan = document.getElementById('blueScore');

const WIN = [
    [0,1,2], [3,4,5], [6,7,8],
    [0,3,6], [1,4,7], [2,5,8],
    [0,4,8], [2,4,6]
];

let state = new Array(9).fill('');
let player = 'X';
let active = true;
let scores = [0, 0];
let gameStarted = false;
let aiPending = false;

function setModeEnabled(enabled) {
    document.querySelectorAll('input[name="mode"]').forEach(r => r.disabled = !enabled);
}

function getMode() {
    const checked = document.querySelector('input[name="mode"]:checked');
    return checked ? checked.value : 'pvp';
}

function updateUI() {
    const [r, b] = scores;
    redScoreSpan.textContent = r;
    blueScoreSpan.textContent = b;
    currentPlayerSpan.textContent = player === 'X' ? '红叉' : '蓝圈';
    currentPlayerSpan.className = player === 'X' ? 'red' : 'blue';
}

function checkWinner(s = state) {
    for (const [a, b, c] of WIN) {
        if (s[a] && s[a] === s[b] && s[a] === s[c]) {
            return { winner: s[a], line: [a, b, c] };
        }
    }
    return null;
}

function minimax(s, depth, isMax, alpha, beta) {
    const w = checkWinner(s);
    if (w) return w.winner === 'O' ? 10 - depth : depth - 10;
    if (s.every(Boolean)) return 0;

    if (isMax) {
        let maxEval = -Infinity;
        for (let i = 0; i < 9; i++) {
            if (!s[i]) {
                s[i] = 'O';
                const eval_ = minimax(s, depth + 1, false, alpha, beta);
                s[i] = '';
                maxEval = Math.max(maxEval, eval_);
                alpha = Math.max(alpha, eval_);
                if (beta <= alpha) break;
            }
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (let i = 0; i < 9; i++) {
            if (!s[i]) {
                s[i] = 'X';
                const eval_ = minimax(s, depth + 1, true, alpha, beta);
                s[i] = '';
                minEval = Math.min(minEval, eval_);
                beta = Math.min(beta, eval_);
                if (beta <= alpha) break;
            }
        }
        return minEval;
    }
}

function aiMove() {
    aiPending = false;
    if (!active || getMode() !== 'pve' || player !== 'O') return;

    let bestScore = -Infinity;
    let move = -1;
    for (let i = 0; i < 9; i++) {
        if (!state[i]) {
            state[i] = 'O';
            const score = minimax(state, 0, false, -Infinity, Infinity);
            state[i] = '';
            if (score > bestScore) {
                bestScore = score;
                move = i;
            }
        }
    }
    if (move !== -1) {
        state[move] = player;
        const cell = document.querySelector(`[data-index="${move}"]`);
        cell.textContent = player === 'X' ? '✕' : '○';
        cell.classList.add('taken', player === 'X' ? 'x' : 'o');
        const w = checkWinner();
        if (w) {
            active = false;
            w.line.forEach(i =>
                document.querySelector(`[data-index="${i}"]`).classList.add('winner')
            );
            scores[w.winner === 'X' ? 0 : 1]++;
            updateUI();
            return;
        }
        if (state.every(Boolean)) {
            active = false;
            result.textContent = '平局';
            return;
        }
        player = player === 'X' ? 'O' : 'X';
        updateUI();
    }
}

function handleClick({ target }) {
    if (!active || aiPending) return;
    const idx = Number(target.dataset.index);
    if (state[idx]) return;

    if (!gameStarted) { gameStarted = true; setModeEnabled(false); }

    state[idx] = player;
    target.textContent = player === 'X' ? '✕' : '○';
    target.classList.add('taken', player === 'X' ? 'x' : 'o');

    const w = checkWinner();
    if (w) {
        active = false;
        w.line.forEach(i =>
            document.querySelector(`[data-index="${i}"]`).classList.add('winner')
        );
        scores[w.winner === 'X' ? 0 : 1]++;
        updateUI();
        return;
    }

    if (state.every(Boolean)) {
        active = false;
        result.textContent = '平局';
        return;
    }

    player = player === 'X' ? 'O' : 'X';
    updateUI();

    if (getMode() === 'pve' && player === 'O' && active) {
        aiPending = true;
        setTimeout(aiMove, 180);
    }
}

function restart() {
    state.fill('');
    player = 'X';
    active = true;
    aiPending = false;
    gameStarted = false;
    setModeEnabled(true);
    result.textContent = '';
    document.querySelectorAll('.cell').forEach(c => {
        c.textContent = '';
        c.className = 'cell';
    });
    updateUI();
}

document.querySelectorAll('.cell').forEach(c => c.addEventListener('click', handleClick));
restartBtn.addEventListener('click', restart);
