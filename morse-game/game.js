// ===== WWII Morse Radio Game Engine =====
// Master game controller for exhibition and web use

// ===== GLOBAL STATE =====
const GameState = {
    HIDDEN: 'HIDDEN',
    READY: 'READY',
    PLAYING: 'PLAYING',
    PAUSED_SHORT: 'PAUSED_SHORT',
    SESSION_COMPLETE: 'SESSION_COMPLETE',
    HARD_LOCKOUT: 'HARD_LOCKOUT',
    FREEPLAY: 'FREEPLAY'
};

let currentState = GameState.HIDDEN;
let currentLanguage = 'no';
let uiTexts = {};
let installationProfile = {};
let availableMissions = [];
let currentMission = null;
let currentMissionData = null;
let currentStepIndex = 0;
let riskScore = 0;
let sessionId = generateSessionId();
let lockoutUntil = null;

// Session calibration data
let calibrationData = {
    shortPressMeanMs: 150,
    shortPressStdMs: 50,
    longPressMeanMs: 400,
    longPressStdMs: 100,
    dotDashThresholdMs: 250,
    calibrated: false,
    pressSamples: []
};

// Morse input state
let morseKeyDown = false;
let morseKeyDownTime = 0;
let lastMorseUpTime = 0;
let currentMorseSequence = [];
let morseInputEventCount = 0;
let morseInputEventWindow = [];

// Anti-griefing
const ANTI_GRIEF_WINDOW_MS = 10000;
const ANTI_GRIEF_THRESHOLD = 100;
const LOCKOUT_DURATION_MS = 300000; // 5 minutes

// Web Audio
let audioContext = null;
let oscillator = null;
let noiseGainNode = null;
let whiteNoiseBuffer = null;
let brownNoiseBuffer = null;

// ===== UTILITY FUNCTIONS =====
function generateSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function t(key, replacements = {}) {
    const entry = uiTexts.strings?.[key];
    if (!entry) return key;

    let text = entry[currentLanguage] ||
               entry[uiTexts.fallbackLanguage] ||
               key;

    // Handle replacements like {min}, {max}, {seconds}
    Object.keys(replacements).forEach(k => {
        text = text.replace(`{${k}}`, replacements[k]);
    });

    return text;
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(screenId);
    if (screen) screen.classList.add('active');
}

function showOverlay(overlayId) {
    const overlay = document.getElementById(overlayId);
    if (overlay) overlay.classList.add('active');
}

function hideOverlay(overlayId) {
    const overlay = document.getElementById(overlayId);
    if (overlay) overlay.classList.remove('active');
}

// ===== HEALTH CHECK & INITIALIZATION =====
async function performHealthCheck() {
    const healthStatus = document.getElementById('health-status');
    const errors = [];

    healthStatus.textContent = t('health.checking');

    try {
        // Load UI texts
        const textsResp = await fetch('config/ui_texts.json');
        if (!textsResp.ok) throw new Error('ui_texts.json not found');
        uiTexts = await textsResp.json();
        healthStatus.textContent += '\n✓ UI texts loaded';

        // Load installation profile
        const profileResp = await fetch('config/installation-profile.json');
        if (!profileResp.ok) throw new Error('installation-profile.json not found');
        installationProfile = await profileResp.json();
        healthStatus.textContent += '\n✓ Installation profile loaded';

        // Check for URL overrides
        const params = new URLSearchParams(window.location.search);
        if (params.has('lang') && !installationProfile.kioskMode) {
            currentLanguage = params.get('lang');
        } else {
            currentLanguage = installationProfile.defaultLanguage || 'no';
        }

        if (installationProfile.kioskMode) {
            currentLanguage = 'no'; // Force Norwegian in kiosk
        }

        // Load missions
        const missionIds = installationProfile.missionIds === 'ALL'
            ? ['tutorial', 'skyggearkivet_1944', 'slepebataksjonen_1945']
            : installationProfile.missionIds;

        for (const missionId of missionIds) {
            try {
                const missionResp = await fetch(`missions/${missionId}.json`);
                if (!missionResp.ok) {
                    errors.push({ type: 'missing_file', path: `missions/${missionId}.json` });
                    continue;
                }
                const mission = await missionResp.json();
                availableMissions.push(mission);
                healthStatus.textContent += `\n✓ Mission loaded: ${missionId}`;
            } catch (err) {
                errors.push({ type: 'mission_load_error', path: `missions/${missionId}.json`, error: err.message });
            }
        }

        // Check Web Audio support
        if (!window.AudioContext && !window.webkitAudioContext) {
            errors.push({ type: 'audio_not_supported' });
            healthStatus.textContent += '\n⚠ Web Audio not supported';
        }

    } catch (err) {
        errors.push({ type: 'critical_error', error: err.message });
        healthStatus.textContent = t('health.error');
        await reportHealthErrors(errors);
        return false;
    }

    if (errors.length > 0) {
        await reportHealthErrors(errors);
        healthStatus.textContent += '\n\n⚠ Some errors occurred. Check logs.';
        // Continue anyway if not critical
        if (errors.some(e => e.type === 'critical_error')) {
            return false;
        }
    }

    healthStatus.textContent += '\n\n✓ System ready';
    return true;
}

async function reportHealthErrors(errors) {
    const report = {
        timestamp: new Date().toISOString(),
        installationId: installationProfile.installationId || 'unknown',
        errors: errors,
        userAgent: navigator.userAgent
    };

    try {
        await fetch('health_report.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(report)
        });
    } catch (err) {
        console.error('Failed to report health errors:', err);
    }
}

// ===== WEB AUDIO SYSTEM =====
function initAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();

        // Create noise buffers
        createNoiseBuffers();

        // Create noise gain node
        noiseGainNode = audioContext.createGain();
        noiseGainNode.gain.value = 0;
        noiseGainNode.connect(audioContext.destination);
    }

    // Resume context if suspended (browser autoplay policy)
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

function createNoiseBuffers() {
    const bufferSize = audioContext.sampleRate * 2;

    // White noise
    whiteNoiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const whiteData = whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        whiteData[i] = Math.random() * 2 - 1;
    }

    // Brown noise (random walk)
    brownNoiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const brownData = brownNoiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        brownData[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = brownData[i];
        brownData[i] *= 3.5; // Compensate for gain
    }
}

function updateBackgroundNoise() {
    if (!audioContext || !noiseGainNode) return;

    // Map risk score to noise parameters
    const riskNormalized = Math.max(0, Math.min(100, riskScore)) / 100;

    // Base noise level increases with risk
    const baseGain = 0.02 + (riskNormalized * 0.08);
    noiseGainNode.gain.setTargetAtTime(baseGain, audioContext.currentTime, 0.3);
}

function startMorseTone() {
    if (!audioContext) initAudioContext();

    if (oscillator) oscillator.stop();

    oscillator = audioContext.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = 800; // Classic morse tone

    const gainNode = audioContext.createGain();
    gainNode.gain.setValueAtTime(0, audioContext.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.3, audioContext.currentTime + 0.01);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.start();
}

function stopMorseTone() {
    if (oscillator) {
        oscillator.stop();
        oscillator = null;
    }
}

// ===== MORSE INPUT HANDLER =====
function handleMorseKeyDown() {
    if (morseKeyDown) return; // Already down
    if (currentState === GameState.HARD_LOCKOUT) return;
    if (lockoutUntil && Date.now() < lockoutUntil) return;

    morseKeyDown = true;
    morseKeyDownTime = Date.now();

    // Visual feedback
    setLampState('tx', true);

    // Audio feedback
    startMorseTone();

    // Anti-griefing tracking
    trackMorseInput();
}

function handleMorseKeyUp() {
    if (!morseKeyDown) return;

    morseKeyDown = false;
    const upTime = Date.now();
    const pressDuration = upTime - morseKeyDownTime;
    const gapSinceLast = morseKeyDownTime - lastMorseUpTime;

    // Visual feedback
    setLampState('tx', false);

    // Audio feedback
    stopMorseTone();

    // Safety: max press duration
    const duration = Math.min(pressDuration, 1000);

    // Classify as dot or dash
    const isDash = duration >= calibrationData.dotDashThresholdMs;
    const morseChar = isDash ? '-' : '.';
    currentMorseSequence.push(morseChar);

    // Flash appropriate lamp
    flashLamp(isDash ? 'dash' : 'dot');

    // Store for calibration if in tutorial
    if (currentMission?.missionId === 'tutorial' && !calibrationData.calibrated) {
        calibrationData.pressSamples.push({
            duration: duration,
            gap: gapSinceLast,
            char: morseChar
        });
    }

    lastMorseUpTime = upTime;

    // In free play mode, decode after a pause
    if (currentState === GameState.FREEPLAY) {
        clearTimeout(window.freeplayDecodeTimeout);
        window.freeplayDecodeTimeout = setTimeout(() => {
            decodeFreePlayMorse();
        }, 1000);
    }

    // In mission mode, check for completion after short delay
    if (currentState === GameState.PLAYING) {
        clearTimeout(window.missionMorseTimeout);
        window.missionMorseTimeout = setTimeout(() => {
            checkMorseTaskCompletion();
        }, 800);
    }
}

function trackMorseInput() {
    const now = Date.now();

    // Add event to window
    morseInputEventWindow.push(now);

    // Remove events outside the window
    morseInputEventWindow = morseInputEventWindow.filter(
        time => now - time < ANTI_GRIEF_WINDOW_MS
    );

    // Check threshold
    if (morseInputEventWindow.length > ANTI_GRIEF_THRESHOLD) {
        triggerHardLockout();
    }
}

function triggerHardLockout() {
    console.warn('Anti-griefing: Hard lockout triggered');

    currentState = GameState.HARD_LOCKOUT;
    lockoutUntil = Date.now() + LOCKOUT_DURATION_MS;

    // Stop mission
    if (currentMission) {
        abortMission();
    }

    // Show lockout screen
    showScreen('lockout-screen');
    document.getElementById('lockout-title').textContent = t('lockout.active');

    // Start countdown
    updateLockoutTimer();

    Telemetry.logEvent('lockout_triggered', {
        missionId: currentMission?.missionId,
        eventCount: morseInputEventWindow.length
    });
}

function updateLockoutTimer() {
    if (currentState !== GameState.HARD_LOCKOUT) return;

    const remaining = Math.max(0, lockoutUntil - Date.now());

    if (remaining === 0) {
        // Lockout over
        currentState = GameState.READY;
        showScreen('mission-board');
        return;
    }

    const seconds = Math.ceil(remaining / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    const timerEl = document.getElementById('lockout-timer');
    if (timerEl) {
        timerEl.textContent = `${minutes}:${secs.toString().padStart(2, '0')}`;
    }

    setTimeout(updateLockoutTimer, 1000);
}

function setLampState(lampType, active) {
    const lampMap = {
        'tx': currentState === GameState.FREEPLAY ? 'freeplay-tx-lamp' : 'tx-lamp',
        'dot': currentState === GameState.FREEPLAY ? 'freeplay-dot-lamp' : 'dot-lamp',
        'dash': currentState === GameState.FREEPLAY ? 'freeplay-dash-lamp' : 'dash-lamp'
    };

    const lampId = lampMap[lampType];
    const lamp = document.getElementById(lampId);

    if (lamp) {
        if (active) {
            lamp.classList.add('active');
        } else {
            lamp.classList.remove('active');
        }
    }
}

function flashLamp(lampType) {
    setLampState(lampType, true);
    setTimeout(() => setLampState(lampType, false), 200);
}

// ===== CALIBRATION =====
function performCalibration() {
    if (calibrationData.pressSamples.length < 5) return;

    const dots = calibrationData.pressSamples.filter(s => s.char === '.');
    const dashes = calibrationData.pressSamples.filter(s => s.char === '-');

    if (dots.length > 0) {
        const dotDurations = dots.map(d => d.duration);
        calibrationData.shortPressMeanMs = mean(dotDurations);
        calibrationData.shortPressStdMs = std(dotDurations);
    }

    if (dashes.length > 0) {
        const dashDurations = dashes.map(d => d.duration);
        calibrationData.longPressMeanMs = mean(dashDurations);
        calibrationData.longPressStdMs = std(dashDurations);
    }

    // Set threshold between them
    calibrationData.dotDashThresholdMs =
        (calibrationData.shortPressMeanMs + calibrationData.longPressMeanMs) / 2;

    calibrationData.calibrated = true;

    console.log('Calibration complete:', calibrationData);

    Telemetry.logEvent('calibration_summary', {
        shortPressMeanMs: calibrationData.shortPressMeanMs,
        longPressMeanMs: calibrationData.longPressMeanMs,
        dotDashThresholdMs: calibrationData.dotDashThresholdMs,
        sampleCount: calibrationData.pressSamples.length
    });
}

function mean(arr) {
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr) {
    const m = mean(arr);
    const variance = arr.reduce((sum, val) => sum + Math.pow(val - m, 2), 0) / arr.length;
    return Math.sqrt(variance);
}

// ===== MISSION SYSTEM =====
async function loadMission(missionId) {
    const mission = availableMissions.find(m => m.missionId === missionId);

    if (!mission) {
        console.error('Mission not found:', missionId);
        return;
    }

    currentMission = mission;
    currentMissionData = mission;
    currentStepIndex = 0;
    riskScore = 0;
    currentMorseSequence = [];

    // Initialize audio
    initAudioContext();

    // Set state
    currentState = GameState.PLAYING;

    // Show radio interface
    showScreen('radio-interface');

    // Update UI
    document.getElementById('mission-title').textContent = mission.title[currentLanguage];
    document.getElementById('vu-label').textContent = t('ui.vuMeter');
    document.getElementById('tx-label').textContent = t('ui.txLamp');
    document.getElementById('dot-label').textContent = t('ui.dotLamp');
    document.getElementById('dash-label').textContent = t('ui.dashLamp');

    // Start mission
    Telemetry.logEvent('mission_start', {
        missionId: mission.missionId,
        sessionId: sessionId
    });

    // Process first step
    processCurrentStep();
}

function processCurrentStep() {
    if (!currentMission || currentStepIndex >= currentMission.transmissionSequence.length) {
        completeMission();
        return;
    }

    const step = currentMission.transmissionSequence[currentStepIndex];

    switch (step.type) {
        case 'audio_and_text':
            handleAudioAndTextStep(step);
            break;
        case 'morse_task':
            handleMorseTaskStep(step);
            break;
        case 'mission_complete':
            handleMissionCompleteStep(step);
            break;
    }
}

function handleAudioAndTextStep(step) {
    const narrativeEl = document.getElementById('narrative-text');
    const instructionEl = document.getElementById('instruction-text');

    narrativeEl.textContent = step.text[currentLanguage] || step.text['no'];
    instructionEl.textContent = '';

    // Play audio if available
    const audioFile = step[`audio_${currentLanguage}`];
    if (audioFile) {
        playAudio(`assets/audio/voices/${audioFile}`);
    }

    // Auto-advance after duration
    setTimeout(() => {
        currentStepIndex++;
        processCurrentStep();
    }, step.durationSeconds * 1000);
}

function handleMorseTaskStep(step) {
    const narrativeEl = document.getElementById('narrative-text');
    const instructionEl = document.getElementById('instruction-text');

    narrativeEl.textContent = '';
    instructionEl.textContent = step.instructionText[currentLanguage];

    // Reset morse input
    currentMorseSequence = [];

    // Store current task
    currentMission.currentTask = step;
    currentMission.taskAttempts = 0;
}

function checkMorseTaskCompletion() {
    const task = currentMission.currentTask;
    if (!task) return;

    const userInput = currentMorseSequence.join(' ');
    const targetCode = task.targetCode;

    // Normalize spaces
    const userNormalized = userInput.replace(/\s+/g, ' ').trim();
    const targetNormalized = targetCode.replace(/\s+/g, ' ').trim();

    console.log('Checking:', userNormalized, 'vs', targetNormalized);

    if (userNormalized === targetNormalized) {
        // Success!
        handleTaskSuccess();
    } else if (currentMorseSequence.length >= targetCode.replace(/\s/g, '').length + 3) {
        // User has entered enough characters but it's wrong
        handleTaskError(task);
    }
}

function handleTaskSuccess() {
    const task = currentMission.currentTask;

    // Show positive feedback
    document.getElementById('mission-status').textContent = t('morse.excellent');

    // Increment risk slightly
    riskScore += task.riskIncrement || 0;
    updateVUMeter();
    updateBackgroundNoise();

    // Clear task
    currentMission.currentTask = null;

    // Advance
    setTimeout(() => {
        currentStepIndex++;
        processCurrentStep();
    }, 1500);
}

function handleTaskError(task) {
    currentMission.taskAttempts = (currentMission.taskAttempts || 0) + 1;

    // Show error feedback
    const feedback = task.errorFeedback[currentLanguage];
    const errorMsg = feedback[currentMission.taskAttempts % feedback.length];
    document.getElementById('mission-status').textContent = errorMsg;

    // Reset morse sequence
    currentMorseSequence = [];

    // Check max attempts
    if (currentMission.taskAttempts >= task.maxAttempts) {
        // Too many errors - trigger cooldown if configured
        const settings = currentMission.timingSettings;
        if (settings.maxTaskErrorsBeforeCooldown &&
            currentMission.taskAttempts >= settings.maxTaskErrorsBeforeCooldown) {
            triggerCooldown();
        }
    }

    Telemetry.logEvent('step_error', {
        missionId: currentMission.missionId,
        stepId: task.stepId,
        attempt: currentMission.taskAttempts
    });
}

function triggerCooldown() {
    const settings = currentMission.timingSettings;
    const duration = settings.cooldownDurationSeconds || 15;

    // Show failure feedback
    const feedback = currentMission.feedback?.failure;
    if (feedback) {
        document.getElementById('narrative-text').textContent =
            feedback.text[currentLanguage];
    }

    // Spike risk
    riskScore = 90;
    updateVUMeter();
    updateBackgroundNoise();

    // Disable input
    currentMission.inCooldown = true;

    // Start countdown
    let remaining = duration;
    const timer = document.getElementById('cooldown-timer');

    const countdown = setInterval(() => {
        remaining--;
        timer.textContent = t('cooldown.remaining', { seconds: remaining });

        if (remaining <= 0) {
            clearInterval(countdown);
            exitCooldown();
        }
    }, 1000);
}

function exitCooldown() {
    currentMission.inCooldown = false;
    document.getElementById('cooldown-timer').textContent = '';

    // Recovery feedback
    const feedback = currentMission.feedback?.recovery;
    if (feedback) {
        document.getElementById('narrative-text').textContent =
            feedback.text[currentLanguage];
    }

    // Lower risk
    riskScore = Math.max(30, riskScore - 40);
    updateVUMeter();
    updateBackgroundNoise();

    // Reset task
    currentMission.currentTask = null;
    currentMission.taskAttempts = 0;
    currentMorseSequence = [];

    // Continue mission
    currentStepIndex++;
    setTimeout(() => processCurrentStep(), 2000);
}

function handleMissionCompleteStep(step) {
    const narrativeEl = document.getElementById('narrative-text');
    narrativeEl.textContent = step.text[currentLanguage];

    setTimeout(() => {
        completeMission();
    }, step.durationSeconds * 1000);
}

function completeMission() {
    Telemetry.logEvent('mission_complete', {
        missionId: currentMission.missionId,
        sessionId: sessionId,
        finalRisk: riskScore
    });

    // Calibration after tutorial
    if (currentMission.missionId === 'tutorial') {
        performCalibration();
    }

    // Show completion overlay
    showOverlay('mission-complete-overlay');
    document.getElementById('complete-title').textContent = t('mission.completed');
    document.getElementById('complete-message').textContent =
        currentMission.transmissionSequence[currentMission.transmissionSequence.length - 1].text[currentLanguage];

    currentState = GameState.SESSION_COMPLETE;
}

function abortMission() {
    if (!currentMission) return;

    Telemetry.logEvent('mission_abort', {
        missionId: currentMission.missionId,
        stepIndex: currentStepIndex
    });

    currentMission = null;
    currentMissionData = null;
    currentStepIndex = 0;
    riskScore = 0;

    currentState = GameState.READY;
    showScreen('mission-board');
}

function playAudio(path) {
    // Placeholder - in production would use Web Audio API to load and play
    console.log('Play audio:', path);
}

// ===== VU METER =====
function updateVUMeter() {
    const needle = document.getElementById('vu-needle');
    if (!needle) return;

    // Map risk 0-100 to angle -90 to +90 degrees
    const angle = -90 + (riskScore / 100) * 180;
    needle.style.transform = `translateX(-50%) rotate(${angle}deg)`;
}

function drawVUMeterFace() {
    const canvas = document.getElementById('vu-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height;
    const radius = height - 20;

    ctx.clearRect(0, 0, width, height);

    // Draw arc zones
    const startAngle = Math.PI;
    const endAngle = 0;

    // Safe zone (green)
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, startAngle, startAngle + (Math.PI * 0.4), false);
    ctx.strokeStyle = '#4a7c59';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Warning zone (yellow)
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, startAngle + (Math.PI * 0.4), startAngle + (Math.PI * 0.7), false);
    ctx.strokeStyle = '#d4a574';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Danger zone (red)
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, startAngle + (Math.PI * 0.7), endAngle, false);
    ctx.strokeStyle = '#8b3a3a';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Tick marks
    ctx.strokeStyle = '#f4ebd0';
    ctx.lineWidth = 1;

    for (let i = 0; i <= 10; i++) {
        const angle = startAngle + (i / 10) * Math.PI;
        const x1 = centerX + Math.cos(angle) * (radius - 15);
        const y1 = centerY + Math.sin(angle) * (radius - 15);
        const x2 = centerX + Math.cos(angle) * (radius - 5);
        const y2 = centerY + Math.sin(angle) * (radius - 5);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
}

// ===== FREE PLAY MODE =====
function startFreePlay() {
    currentState = GameState.FREEPLAY;
    currentMorseSequence = [];

    showScreen('freeplay-interface');

    document.getElementById('freeplay-title').textContent = t('freeplay.title');
    document.getElementById('freeplay-instructions').textContent = t('freeplay.instructions');
    document.getElementById('output-label').textContent = t('freeplay.youSent');
    document.getElementById('suggestion-label').textContent = t('freeplay.trySending');

    // Populate suggestions
    const suggestionsEl = document.getElementById('suggestions');
    suggestionsEl.innerHTML = '';
    const suggestions = t('freeplay.suggestions');
    suggestions.forEach(word => {
        const span = document.createElement('span');
        span.className = 'suggestion-word';
        span.textContent = word;
        suggestionsEl.appendChild(span);
    });

    initAudioContext();
}

function decodeFreePlayMorse() {
    const morseOutput = document.getElementById('morse-output');
    const decodedOutput = document.getElementById('decoded-output');

    morseOutput.textContent = currentMorseSequence.join(' ');

    // Simple morse-to-text decoding (basic implementation)
    const decoded = decodeMorseSequence(currentMorseSequence.join(''));
    decodedOutput.textContent = decoded;
}

function decodeMorseSequence(morseString) {
    const morseToChar = {
        '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E',
        '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
        '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O',
        '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
        '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y',
        '--..': 'Z',
        '-----': '0', '.----': '1', '..---': '2', '...--': '3',
        '....-': '4', '.....': '5', '-....': '6', '--...': '7',
        '---..': '8', '----.': '9'
    };

    // Split by spaces and decode each letter
    const letters = morseString.split(' ').filter(s => s.length > 0);
    return letters.map(l => morseToChar[l] || '?').join('');
}

// ===== MISSION BOARD UI =====
function renderMissionBoard() {
    const grid = document.getElementById('mission-grid');
    grid.innerHTML = '';

    // Filter missions by mode if needed
    const currentMode = installationProfile.defaultMode || 'standard';
    const filteredMissions = availableMissions.filter(m => {
        if (!m.modes || m.modes.length === 0) return true;
        return m.modes.includes(currentMode);
    });

    // Add free play card
    const freePlayCard = createMissionCard({
        missionId: 'freeplay',
        title: { [currentLanguage]: t('freePlay.title') },
        description: { [currentLanguage]: t('freePlay.instructions') },
        estimatedBaseDurationSeconds: 0
    }, true);
    grid.appendChild(freePlayCard);

    // Add mission cards
    filteredMissions.forEach(mission => {
        const card = createMissionCard(mission);
        grid.appendChild(card);
    });
}

function createMissionCard(mission, isFreePlay = false) {
    const card = document.createElement('div');
    card.className = 'mission-card';

    const img = document.createElement('img');
    img.src = isFreePlay
        ? 'assets/images/missions/freeplay_thumb.jpg'
        : `assets/images/missions/${mission.missionId}_thumb.jpg`;
    img.onerror = () => { img.style.display = 'none'; };
    card.appendChild(img);

    const title = document.createElement('h3');
    title.textContent = mission.title[currentLanguage] || mission.title['no'];
    card.appendChild(title);

    const desc = document.createElement('p');
    desc.textContent = mission.description[currentLanguage] || mission.description['no'];
    card.appendChild(desc);

    const meta = document.createElement('div');
    meta.className = 'mission-meta';

    const duration = document.createElement('span');
    if (!isFreePlay && mission.estimatedBaseDurationSeconds) {
        const minutes = Math.ceil(mission.estimatedBaseDurationSeconds / 60);
        duration.textContent = t('mission.approxTime', { min: minutes });
    }
    meta.appendChild(duration);

    card.appendChild(meta);

    // Click handler
    card.addEventListener('click', () => {
        if (isFreePlay) {
            startFreePlay();
        } else {
            loadMission(mission.missionId);
        }
    });

    return card;
}

// ===== TELEMETRY SYSTEM =====
const Telemetry = {
    events: [],

    logEvent(type, data = {}) {
        const event = {
            type,
            timestamp: new Date().toISOString(),
            sessionId,
            installationId: installationProfile.installationId,
            ...data
        };

        this.events.push(event);
        console.log('[Telemetry]', event);

        // In production, would send to backend
        // this.sendToBackend(event);
    },

    async sendToBackend(event) {
        // Placeholder for backend integration
        try {
            await fetch('/api/telemetry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(event)
            });
        } catch (err) {
            console.error('Failed to send telemetry:', err);
        }
    }
};

// ===== EVENT HANDLERS =====
function setupEventListeners() {
    // Keyboard events for morse key
    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space') {
            e.preventDefault();
            handleMorseKeyDown();
        } else if (e.code === 'KeyE') {
            // Picture opened
            handlePictureOpened();
        } else if (e.code === 'KeyR') {
            // Picture closed
            handlePictureClosed();
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
            e.preventDefault();
            handleMorseKeyUp();
        }
    });

    // Mouse events for morse key button
    const morseKey = document.getElementById('morse-key');
    if (morseKey) {
        morseKey.addEventListener('mousedown', (e) => {
            e.preventDefault();
            handleMorseKeyDown();
        });
        morseKey.addEventListener('mouseup', (e) => {
            e.preventDefault();
            handleMorseKeyUp();
        });
        morseKey.addEventListener('mouseleave', (e) => {
            if (morseKeyDown) handleMorseKeyUp();
        });

        // Touch events
        morseKey.addEventListener('touchstart', (e) => {
            e.preventDefault();
            handleMorseKeyDown();
        });
        morseKey.addEventListener('touchend', (e) => {
            e.preventDefault();
            handleMorseKeyUp();
        });
    }

    // Free play morse key
    const freeplayKey = document.getElementById('freeplay-morse-key');
    if (freeplayKey) {
        freeplayKey.addEventListener('mousedown', (e) => {
            e.preventDefault();
            handleMorseKeyDown();
        });
        freeplayKey.addEventListener('mouseup', (e) => {
            e.preventDefault();
            handleMorseKeyUp();
        });
        freeplayKey.addEventListener('mouseleave', (e) => {
            if (morseKeyDown) handleMorseKeyUp();
        });

        freeplayKey.addEventListener('touchstart', (e) => {
            e.preventDefault();
            handleMorseKeyDown();
        });
        freeplayKey.addEventListener('touchend', (e) => {
            e.preventDefault();
            handleMorseKeyUp();
        });
    }

    // Language toggle
    const langToggle = document.getElementById('lang-toggle');
    if (langToggle && !installationProfile.kioskMode) {
        langToggle.addEventListener('click', () => {
            currentLanguage = currentLanguage === 'no' ? 'en' : 'no';
            langToggle.textContent = currentLanguage === 'no' ? 'English' : 'Norsk';
            renderMissionBoard();
        });
    } else if (installationProfile.kioskMode && langToggle) {
        langToggle.style.display = 'none';
    }

    // Abort mission button
    const abortBtn = document.getElementById('abort-mission');
    if (abortBtn) {
        abortBtn.addEventListener('click', () => {
            if (confirm(t('mission.aborted'))) {
                abortMission();
            }
        });
    }

    // Free play exit
    const freeplayExit = document.getElementById('freeplay-exit');
    if (freeplayExit) {
        freeplayExit.addEventListener('click', () => {
            currentState = GameState.READY;
            showScreen('mission-board');
        });
    }

    // Free play clear
    const clearBtn = document.getElementById('freeplay-clear');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            currentMorseSequence = [];
            document.getElementById('morse-output').textContent = '';
            document.getElementById('decoded-output').textContent = '';
        });
    }

    // Mission complete continue
    const continueBtn = document.getElementById('complete-continue');
    if (continueBtn) {
        continueBtn.addEventListener('click', () => {
            hideOverlay('mission-complete-overlay');
            currentState = GameState.READY;
            showScreen('mission-board');
        });
    }

    // Power button (web mode)
    const powerBtn = document.getElementById('power-button');
    if (powerBtn && !installationProfile.kioskMode) {
        powerBtn.addEventListener('click', () => {
            const state = powerBtn.dataset.state;
            if (state === 'off') {
                handlePictureOpened();
                powerBtn.dataset.state = 'on';
                powerBtn.querySelector('#power-label').textContent = t('power.close');
            } else {
                handlePictureClosed();
                powerBtn.dataset.state = 'off';
                powerBtn.querySelector('#power-label').textContent = t('power.open');
            }
        });
    } else if (installationProfile.kioskMode && powerBtn) {
        powerBtn.style.display = 'none';
    }
}

function handlePictureOpened() {
    console.log('Picture opened');

    if (currentState === GameState.HARD_LOCKOUT) {
        // Still in lockout
        return;
    }

    if (currentState === GameState.HIDDEN) {
        // First time or returning
        const tutorialCompleted = localStorage.getItem('tutorialCompleted');

        if (!tutorialCompleted && !installationProfile.kioskMode) {
            // Auto-start tutorial
            setTimeout(() => {
                loadMission('tutorial');
            }, 2000);
        } else {
            currentState = GameState.READY;
            showScreen('mission-board');
        }
    } else if (currentState === GameState.PAUSED_SHORT) {
        // Resume mission
        currentState = GameState.PLAYING;
        showScreen('radio-interface');
    }
}

function handlePictureClosed() {
    console.log('Picture closed');

    if (currentState === GameState.PLAYING) {
        // Pause mission
        currentState = GameState.PAUSED_SHORT;

        // If not reopened within 90 seconds, abort
        setTimeout(() => {
            if (currentState === GameState.PAUSED_SHORT) {
                abortMission();
                currentState = GameState.HIDDEN;
                showScreen('health-screen');
                document.getElementById('health-title').textContent = t('idle.message');
            }
        }, 90000);
    } else {
        currentState = GameState.HIDDEN;
        showScreen('health-screen');
    }
}

// ===== INITIALIZATION =====
async function init() {
    console.log('Initializing WWII Morse Radio Game...');

    // Show health screen
    showScreen('health-screen');

    // Perform health check
    const healthy = await performHealthCheck();

    if (!healthy) {
        console.error('Health check failed. Cannot start game.');
        return;
    }

    // Draw VU meter face
    drawVUMeterFace();

    // Setup event listeners
    setupEventListeners();

    // Log session start
    Telemetry.logEvent('session_start', {
        kioskMode: installationProfile.kioskMode,
        language: currentLanguage
    });

    // Render mission board
    renderMissionBoard();

    // Set initial state
    if (installationProfile.kioskMode) {
        currentState = GameState.HIDDEN;
        showScreen('health-screen');
        document.getElementById('health-title').textContent = t('idle.message');
    } else {
        currentState = GameState.READY;
        showScreen('mission-board');

        // Check if should auto-start tutorial
        const tutorialCompleted = localStorage.getItem('tutorialCompleted');
        if (!tutorialCompleted) {
            if (confirm(t('session.firstTime'))) {
                loadMission('tutorial');
            }
        }
    }

    console.log('Game initialized successfully');
}

// Start when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Handle tutorial completion flag
window.addEventListener('beforeunload', () => {
    if (currentMission?.missionId === 'tutorial' && currentState === GameState.SESSION_COMPLETE) {
        localStorage.setItem('tutorialCompleted', 'true');
    }

    Telemetry.logEvent('session_end', {
        duration: Date.now() - parseInt(sessionId.split('_')[1])
    });
});
