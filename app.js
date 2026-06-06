document.addEventListener('DOMContentLoaded', () => {
    const gridEl = document.getElementById('grid');
    const toolBtns = document.querySelectorAll('.tool-btn');
    const btnClear = document.getElementById('btn-clear');
    const btnSolve = document.getElementById('btn-solve');
    const btnEdit = document.getElementById('btn-edit');
    const solverMessage = document.getElementById('solver-message');
    const solutionControls = document.getElementById('solution-controls');
    const stepCurrentEl = document.getElementById('current-step');
    const stepTotalEl = document.getElementById('total-steps');
    const pathDisplay = document.getElementById('path-display');
    const btnPrev = document.getElementById('btn-prev');
    const btnPlay = document.getElementById('btn-play');
    const timeLimitInput = document.getElementById('time-limit');
    const timeLimitValue = document.getElementById('time-limit-value');
    const stateBudgetInput = document.getElementById('state-budget');
    const stateBudgetValue = document.getElementById('state-budget-value');
    const btnResetSettings = document.getElementById('btn-reset-settings');
    let bgGrid = Array(8).fill().map(() => Array(8).fill('.'));
    let fgGrid = Array(8).fill().map(() => Array(8).fill('.'));
    let cells = []; 
    let currentTool = '.';
    const defaultSearchSettings = {
        timeSeconds: 9.5,
        stateMillions: 3
    };
    const defaultGrid = [
        "........",
        "........",
        "........",
        "........",
        "........",
        "........",
        "........",
        "........"
    ];
    function saveGrid() {
        localStorage.setItem('kestoBgGrid', JSON.stringify(bgGrid));
        localStorage.setItem('kestoFgGrid', JSON.stringify(fgGrid));
    }
    function loadGrid() {
        const savedBg = localStorage.getItem('kestoBgGrid');
        const savedFg = localStorage.getItem('kestoFgGrid');
        if (savedBg && savedFg) {
            try {
                bgGrid = JSON.parse(savedBg);
                fgGrid = JSON.parse(savedFg);
                return true;
            } catch(e) {
                console.error("Failed to load grid from localStorage", e);
            }
        }
        return false;
    }

    function formatSeconds(value) {
        const seconds = Number(value);
        return seconds.toFixed(seconds % 1 === 0 ? 0 : 1) + 's';
    }

    function formatMillions(value) {
        return Number(value).toFixed(1) + 'M';
    }

    function loadSearchSettings() {
        const saved = localStorage.getItem('kestoSearchSettings');
        if (!saved) return { ...defaultSearchSettings };

        try {
            const parsed = JSON.parse(saved);
            return {
                timeSeconds: Number.isFinite(parsed.timeSeconds) ? parsed.timeSeconds : defaultSearchSettings.timeSeconds,
                stateMillions: Number.isFinite(parsed.stateMillions) ? parsed.stateMillions : defaultSearchSettings.stateMillions
            };
        } catch (e) {
            console.error("Failed to load search settings", e);
            return { ...defaultSearchSettings };
        }
    }

    function updateSearchSettingLabels(save = true) {
        const timeSeconds = Number(timeLimitInput.value);
        const stateMillions = Number(stateBudgetInput.value);
        timeLimitValue.textContent = formatSeconds(timeSeconds);
        stateBudgetValue.textContent = formatMillions(stateMillions);

        if (save) {
            localStorage.setItem('kestoSearchSettings', JSON.stringify({ timeSeconds, stateMillions }));
        }
    }

    function getSearchSettings() {
        return {
            maxMillis: Math.round(Number(timeLimitInput.value) * 1000),
            maxNodes: Math.round(Number(stateBudgetInput.value) * 1000000)
        };
    }

    function initSearchSettings() {
        const settings = loadSearchSettings();
        timeLimitInput.value = settings.timeSeconds;
        stateBudgetInput.value = settings.stateMillions;
        updateSearchSettingLabels(false);

        timeLimitInput.addEventListener('input', () => updateSearchSettingLabels());
        stateBudgetInput.addEventListener('input', () => updateSearchSettingLabels());
        btnResetSettings.addEventListener('click', () => {
            timeLimitInput.value = defaultSearchSettings.timeSeconds;
            stateBudgetInput.value = defaultSearchSettings.stateMillions;
            updateSearchSettingLabels();
        });
    }

    let isDrawing = false;
    let blockEntities = []; 
    let playbackStates = [];
    let playbackPath = [];
    let playbackIdentities = [];
    let currentStep = 0;
    function initGrid() {
        gridEl.innerHTML = '';
        cells = [];
        const hasSaved = loadGrid();
        for (let r = 0; r < 8; r++) {
            cells[r] = [];
            for (let c = 0; c < 8; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.r = r;
                cell.dataset.c = c;
                if (!hasSaved) {
                    const char = defaultGrid[r][c];
                    if (char === '#' || char === 'T') {
                        bgGrid[r][c] = char;
                    } else if (char === 'Y') {
                        fgGrid[r][c] = 'Y';
                    }
                }
                updateCellClass(cell, r, c);
                cell.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    if (!solutionControls.classList.contains('hidden')) return;
                    isDrawing = true;
                    applyTool(r, c);
                });
                cell.addEventListener('mouseenter', (e) => {
                    if (isDrawing && solutionControls.classList.contains('hidden')) {
                        e.preventDefault();
                        applyTool(r, c);
                    }
                });

                gridEl.appendChild(cell);
                cells[r][c] = cell;
            }
        }
        clearBlockEntities();
    }
    function updateCellClass(cell, r, c) {
        cell.className = 'cell';
        if (bgGrid[r][c] === '#') cell.classList.add('wall');
        if (bgGrid[r][c] === 'T') cell.classList.add('target');
        if (fgGrid[r][c] === 'Y') cell.classList.add('block');
    }
    function restoreGridVisuals() {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                updateCellClass(cells[r][c], r, c);
            }
        }
    }
    function clearBlockEntities() {
        blockEntities.forEach(el => el.remove());
        blockEntities = [];
    }
    function applyTool(r, c) {
        solutionControls.classList.add('hidden');
        solverMessage.textContent = "Board modified.";
        solverMessage.style.color = "var(--text-secondary)";
        clearBlockEntities();
        restoreGridVisuals();
        if (currentTool === '.') {
            bgGrid[r][c] = '.';
            fgGrid[r][c] = '.';
        } else if (currentTool === '#' || currentTool === 'T') {
            bgGrid[r][c] = currentTool;
            if (currentTool === '#') fgGrid[r][c] = '.';
        } else if (currentTool === 'Y') {
            fgGrid[r][c] = 'Y';
            if (bgGrid[r][c] === '#') bgGrid[r][c] = '.';
        }
        updateCellClass(cells[r][c], r, c);
        saveGrid();
    }
    document.addEventListener('mouseup', () => {
        isDrawing = false;
    });
    toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            toolBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTool = btn.dataset.tool;
        });
    });
    btnEdit.addEventListener('click', () => {
        solutionControls.classList.add('hidden');
        btnEdit.classList.add('hidden');
        btnSolve.classList.remove('hidden');
        const currentBlocks = playbackIdentities[currentStep] || [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                fgGrid[r][c] = '.';
            }
        }
        currentBlocks.forEach(pos => {
            if (pos) {
                fgGrid[pos.r][pos.c] = 'Y';
            }
        });
        clearBlockEntities();
        restoreGridVisuals();
        saveGrid();
        solverMessage.textContent = "Edit mode.";
        solverMessage.style.color = "var(--text-secondary)";
    });
    btnClear.addEventListener('click', () => {
        solutionControls.classList.add('hidden');
        btnEdit.classList.add('hidden');
        btnSolve.classList.remove('hidden');
        clearBlockEntities();
        solverMessage.textContent = "Board cleared.";
        solverMessage.style.color = "var(--text-secondary)";
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                bgGrid[r][c] = '.';
                fgGrid[r][c] = '.';
                updateCellClass(cells[r][c], r, c);
            }
        }
        saveGrid();
    });
    btnSolve.addEventListener('click', () => {
        solverMessage.textContent = "Solving... Please wait.";
        solverMessage.style.color = "var(--text-primary)";
        solutionControls.classList.add('hidden');
        setTimeout(() => {
            try {
                const solver = new Solver(bgGrid, fgGrid);
                const searchSettings = getSearchSettings();
                const result = solver.solve(searchSettings.maxNodes, searchSettings.maxMillis);

                if (result.success) {
                    solverMessage.textContent = result.message;
                    solverMessage.style.color = "#00ff88";
                    
                    playbackStates = result.states;
                    playbackPath = result.path;
                    
                    if (result.path.length > 0) {
                        pathDisplay.textContent = result.path.join(' → ');
                        solutionControls.classList.remove('hidden');
                        btnSolve.classList.add('hidden');
                        btnEdit.classList.remove('hidden');
                        stepTotalEl.textContent = result.path.length;
                        currentStep = 0;
                        computeBlockIdentities();
                        renderStep(0);
                    } else {
                        solutionControls.classList.add('hidden');
                    }
                } else {
                    solverMessage.textContent = result.message || "No solution found.";
                    solverMessage.style.color = "#ff2a6d";
                    solutionControls.classList.add('hidden');
                    btnEdit.classList.add('hidden');
                    btnSolve.classList.remove('hidden');
                    clearBlockEntities();
                    restoreGridVisuals();
                }
            } catch (err) {
                console.error(err);
                solverMessage.textContent = "An error occurred during solving.";
                solverMessage.style.color = "#ff2a6d";
            }
        }, 50);
    });

    function getBlocksFromState(stateBigInt) {
        let blocks = [];
        let temp = stateBigInt;
        while (temp > 0n) {
            let idx = 0n;
            let temp2 = temp;
            if (temp2 === 0n) idx = 64n;
            else {
                let count = 0n;
                while ((temp2 & 1n) === 0n) {
                    count++;
                    temp2 >>= 1n;
                }
                idx = count;
            }
            
            blocks.push({
                r: Number(idx) / 8 | 0,
                c: Number(idx) % 8
            });
            temp &= (temp - 1n);
        }
        return blocks;
    }
    function computeBlockIdentities() {
        playbackIdentities = [];
        if (playbackStates.length === 0) return;
        let initialBlocks = getBlocksFromState(playbackStates[0]);
        initialBlocks.sort((a, b) => a.r !== b.r ? a.r - b.r : a.c - b.c);
        playbackIdentities.push(initialBlocks);

        for (let i = 1; i < playbackStates.length; i++) {
            let dir = playbackPath[i - 1];
            let prevBlocks = playbackIdentities[i - 1].map((pos, id) => ({ r: pos.r, c: pos.c, id: id }));
            
            let sortFn;
            if (dir === 'U' || dir === 'D') {
                sortFn = (a, b) => a.c !== b.c ? a.c - b.c : a.r - b.r;
            } else {
                sortFn = (a, b) => a.r !== b.r ? a.r - b.r : a.c - b.c;
            }

            prevBlocks.sort(sortFn);
            
            let currBlocks = getBlocksFromState(playbackStates[i]);
            currBlocks.sort(sortFn);
            
            let nextIdentities = new Array(initialBlocks.length);
            for (let j = 0; j < prevBlocks.length; j++) {
                nextIdentities[prevBlocks[j].id] = currBlocks[j];
            }
            playbackIdentities.push(nextIdentities);
        }
    }

    function renderStep(stepIndex) {
        currentStep = stepIndex;
        stepCurrentEl.textContent = stepIndex;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (fgGrid[r][c] === 'Y') {
                    cells[r][c].classList.remove('block');
                }
            }
        }

        const blocks = playbackIdentities[stepIndex] || [];
        while (blockEntities.length < blocks.length) {
            const el = document.createElement('div');
            el.className = 'block-entity';
            gridEl.appendChild(el);
            blockEntities.push(el);
        }
        while (blockEntities.length > blocks.length) {
            const el = blockEntities.pop();
            el.remove();
        }
        blocks.forEach((pos, i) => {
            const cell = cells[pos.r][pos.c];
            const el = blockEntities[i];
            const left = 12 + pos.c * 64; 
            const top = 12 + pos.r * 64;
            const gridRect = gridEl.getBoundingClientRect();
            const cellRect = cells[pos.r][pos.c].getBoundingClientRect();
            el.style.left = (cellRect.left - gridRect.left - 1) + 'px';
            el.style.top = (cellRect.top - gridRect.top - 1) + 'px';
            el.style.width = cellRect.width + 'px';
            el.style.height = cellRect.height + 'px';

            if (bgGrid[pos.r][pos.c] === 'T') {
                el.classList.add('on-target');
            } else {
                el.classList.remove('on-target');
            }
        });
    }
    window.addEventListener('resize', () => {
        if (solutionControls.classList.contains('hidden') === false) {
            renderStep(currentStep);
        }
    });

    function nextStep() {
        if (currentStep < playbackStates.length - 1) {
            renderStep(currentStep + 1);
        } else {
            renderStep(0);
        }
    }
    function prevStep() {
        if (currentStep > 0) {
            renderStep(currentStep - 1);
        }
    }
    btnPrev.addEventListener('click', () => { prevStep(); });
    btnPlay.addEventListener('click', () => { nextStep(); });
    initSearchSettings();
    initGrid();
});
