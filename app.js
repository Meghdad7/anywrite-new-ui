/**
 * AnyWrite - Live Polish UI
 * Real-time text polishing with word-by-word reveal animation
 */

const API_BASE = window.location.origin;

// DOM
const rawInput = document.getElementById('raw-input');
const polishedOutput = document.getElementById('polished-output');
const charCount = document.getElementById('char-count');
const btnClear = document.getElementById('btn-clear');
const btnCopy = document.getElementById('btn-copy');
const polishBtn = document.getElementById('polish-btn');
const polishBtnText = polishBtn.querySelector('.polish-btn__text');
const dividerIcon = document.getElementById('divider-icon');
const polishStatus = document.getElementById('polish-status');
const toneOptions = document.getElementById('tone-options');
const langOptions = document.getElementById('lang-options');
const toast = document.getElementById('toast');
const toastMsg = document.getElementById('toast-msg');

// Showcase
const showcaseBefore = document.getElementById('showcase-before');
const showcaseAfter = document.getElementById('showcase-after');
const showcaseCaption = document.getElementById('showcase-caption');

// Voice DOM
const btnVoice = document.getElementById('btn-voice');
const voiceLangSelect = document.getElementById('voice-lang');

// State
let currentFeature = 'magic-fix';
let currentOutput = '';
let isProcessing = false;
let isRecording = false;
let recognition = null;

// Audio visualization state
let audioContext = null;
let analyser = null;
let microphone = null;
let animationId = null;
let mediaStream = null;
let selectedTone = 'professional';
let selectedLang = 'es-ES';

// ---- Toast ----
function showToast(msg, ms = 2500) {
    toastMsg.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), ms);
}

// ---- Char Count ----
function updateCharCount() {
    const n = rawInput.value.length;
    charCount.textContent = `${n.toLocaleString()} char${n !== 1 ? 's' : ''}`;
}
rawInput.addEventListener('input', updateCharCount);

// ---- Clear ----
btnClear.addEventListener('click', () => {
    rawInput.value = '';
    currentOutput = '';
    polishedOutput.innerHTML = '<span class="output-placeholder">Your polished text will appear here<span class="placeholder-caret"></span></span>';
    btnCopy.disabled = true;
    polishStatus.textContent = '';
    updateCharCount();
    rawInput.focus();
    showToast('Cleared');
});

// ---- Copy ----
btnCopy.addEventListener('click', async () => {
    if (!currentOutput) return;
    let ok = false;
    if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(currentOutput); ok = true; } catch {}
    }
    if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = currentOutput;
        ta.style.cssText = 'position:fixed;left:-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
    }
    if (ok) {
        btnCopy.classList.add('copied');
        showToast('Copied to clipboard');
        setTimeout(() => btnCopy.classList.remove('copied'), 2000);
    }
});

// ---- Word-by-word Reveal ----
function revealWords(text) {
    polishedOutput.innerHTML = '';
    currentOutput = text;
    btnCopy.disabled = false;

    const words = text.split(/(\s+)/); // preserve whitespace
    let delay = 0;
    const baseDelay = 35; // ms per word

    words.forEach((chunk) => {
        if (/^\s+$/.test(chunk)) {
            // Whitespace - insert directly
            const ws = document.createTextNode(chunk);
            polishedOutput.appendChild(ws);
        } else {
            const span = document.createElement('span');
            span.className = 'polished-word';
            span.textContent = chunk;
            span.style.animationDelay = `${delay}ms`;
            polishedOutput.appendChild(span);
            delay += baseDelay;
        }
    });

    // Add typing caret at end
    const caret = document.createElement('span');
    caret.className = 'typing-caret';
    polishedOutput.appendChild(caret);

    // Remove caret after animation completes
    setTimeout(() => {
        caret.remove();
        polishStatus.textContent = 'Done';
    }, delay + 500);
}

// ---- API Call ----
async function callAPI(feature, text, options = {}) {
    const body = { feature, text };
    if (options.targetLang) body.targetLang = options.targetLang;
    if (options.tone) body.tone = options.tone;

    const res = await fetch(`${API_BASE}/api/feature`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'API error');
    return data.resultText;
}

// ---- Polish Handler ----
async function doPolish() {
    const text = rawInput.value.trim();
    const allowEmpty = ['magic-write', 'email-writer'];
    if (!text && !allowEmpty.includes(currentFeature)) {
        showToast('Type or paste some text first');
        rawInput.focus();
        return;
    }
    if (isProcessing) return;

    isProcessing = true;
    polishBtn.classList.add('processing');
    polishBtnText.textContent = 'Polishing...';
    dividerIcon.classList.add('active');
    polishStatus.textContent = 'Processing...';
    polishedOutput.innerHTML = '<span class="output-placeholder">Polishing your text<span class="placeholder-caret"></span></span>';

    try {
        const options = {};
        if (currentFeature === 'change-tone') options.tone = selectedTone;
        if (currentFeature === 'translate') options.targetLang = selectedLang;

        const result = await callAPI(currentFeature, text, options);
        revealWords(result);

        const featureNames = {
            'magic-fix': 'Magic Fix applied',
            'magic-write': 'Magic Write done',
            'rewrite': 'Rewritten',
            'concise': 'Made concise',
            'expand': 'Expanded',
            'check-grammar': 'Grammar checked',
            'change-tone': `Tone: ${selectedTone}`,
            'translate': 'Translated',
            'summarize': 'Summarized',
            'emojify': 'Emojified',
            'versify': 'Versified',
            'continue': 'Continued',
            'ask-ai': 'AI answered',
            'smart-reply': 'Reply generated',
            'email-writer': 'Email written'
        };
        showToast(featureNames[currentFeature] || 'Done');
    } catch (err) {
        polishedOutput.innerHTML = `<span style="color: #f87171;">Error: ${err.message}</span>`;
        polishStatus.textContent = 'Error';
        showToast('Processing failed');
    } finally {
        isProcessing = false;
        polishBtn.classList.remove('processing');
        polishBtnText.textContent = 'Polish It';
        dividerIcon.classList.remove('active');
    }
}

polishBtn.addEventListener('click', doPolish);

// Ctrl/Cmd + Enter shortcut
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        doPolish();
    }
});

// ---- Feature Selection ----
document.querySelectorAll('.feature-chip').forEach(chip => {
    chip.addEventListener('click', () => {
        // Remove active
        document.querySelectorAll('.feature-chip').forEach(c => c.classList.remove('feature-chip--active'));
        chip.classList.add('feature-chip--active');

        currentFeature = chip.dataset.feature;

        // Toggle sub-options
        toneOptions.hidden = currentFeature !== 'change-tone';
        langOptions.hidden = currentFeature !== 'translate';

        // Update button text based on feature
        const labels = {
            'magic-fix': '\u2728 Polish It',
            'magic-write': '\uD83E\uDE84 Magic Write',
            'rewrite': '\uD83D\uDD04 Rewrite It',
            'concise': '\u2702\uFE0F Make Concise',
            'expand': '\uD83D\uDCD6 Expand It',
            'check-grammar': '\uD83D\uDCDD Check Grammar',
            'change-tone': '\uD83C\uDFAD Change Tone',
            'translate': '\uD83C\uDF0D Translate',
            'summarize': '\uD83D\uDCCB Summarize',
            'emojify': '\uD83D\uDE0A Emojify',
            'versify': '\uD83D\uDCDC Versify',
            'continue': '\u27A1\uFE0F Continue It',
            'ask-ai': '\uD83E\uDD16 Ask AI',
            'smart-reply': '\uD83D\uDCAC Smart Reply',
            'email-writer': '\uD83D\uDCE7 Email Writer'
        };
        polishBtnText.textContent = labels[currentFeature] || '\u2728 Polish It';
    });
});

// ---- Sub-option: Tone ----
document.querySelectorAll('[data-tone]').forEach(chip => {
    chip.addEventListener('click', () => {
        document.querySelectorAll('[data-tone]').forEach(c => c.classList.remove('sub-chip--active'));
        chip.classList.add('sub-chip--active');
        selectedTone = chip.dataset.tone;
    });
});

// ---- Sub-option: Language ----
document.querySelectorAll('[data-lang]').forEach(chip => {
    chip.addEventListener('click', () => {
        document.querySelectorAll('[data-lang]').forEach(c => {
            c.classList.remove('sub-chip--active');
            c.classList.remove('lang-chip--active');
        });
        chip.classList.add('sub-chip--active');
        chip.classList.add('lang-chip--active');
        selectedLang = chip.dataset.lang;
        showToast(`Language: ${chip.getAttribute('title') || chip.dataset.lang}`);
    });
});

// ---- Communication Tools ----
document.querySelectorAll('.comm-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        // Deselect feature chips
        document.querySelectorAll('.feature-chip').forEach(c => c.classList.remove('feature-chip--active'));
        // Hide sub-options
        toneOptions.hidden = true;
        langOptions.hidden = true;

        currentFeature = btn.dataset.feature;

        const labels = {
            'ask-ai': '\uD83E\uDD16 Ask AI',
            'smart-reply': '\uD83D\uDCAC Smart Reply',
            'email-writer': '\uD83D\uDCE7 Write Email'
        };
        polishBtnText.textContent = labels[currentFeature] || '\u2728 Polish It';

        // Update placeholder based on feature
        const placeholders = {
            'ask-ai': 'Ask me anything...',
            'smart-reply': 'Paste the message you want to reply to...',
            'email-writer': 'Describe the email you want to write...'
        };
        rawInput.placeholder = placeholders[currentFeature] || 'Type or paste rough text here...';
        rawInput.focus();
    });
});

// Reset placeholder when selecting a feature chip
document.querySelectorAll('.feature-chip').forEach(chip => {
    chip.addEventListener('click', () => {
        rawInput.placeholder = 'Type or paste rough text here...';
    });
});

// ---- Showcase Auto-Demo ----
const showcaseExamples = [
    {
        before: 'i think we shoud meet tommorow to discus the new project their are many things to talk about',
        after: 'I think we should meet tomorrow to discuss the new project. There are many things to talk about.',
        caption: 'Magic Fix — grammar, spelling & clarity'
    },
    {
        before: 'the report was done by the team and it was sent to the client yesterday afternoon',
        after: 'The team completed the report and sent it to the client yesterday afternoon.',
        caption: 'Rewrite — clearer, more active voice'
    },
    {
        before: 'In the current rapidly evolving digital landscape, organizations must adapt their comprehensive strategies and methodologies.',
        after: 'Organizations must adapt their strategies to the evolving digital landscape.',
        caption: 'Concise — same meaning, fewer words'
    },
    {
        before: 'Can we meet next week?',
        after: 'Would it be possible to schedule a meeting next week to discuss the project updates? I have a few key points I\'d like to go over with the team.',
        caption: 'Expand — more detail, same intent'
    }
];

let showcaseIdx = 0;
let showcaseTimer = null;

function typeText(el, text, cb) {
    el.textContent = '';
    let i = 0;
    const speed = 20;
    function tick() {
        if (i < text.length) {
            el.textContent += text[i];
            i++;
            setTimeout(tick, speed);
        } else if (cb) {
            cb();
        }
    }
    tick();
}

function runShowcase() {
    const ex = showcaseExamples[showcaseIdx];
    showcaseBefore.textContent = '';
    showcaseBefore.classList.remove('struck');
    showcaseAfter.textContent = '';
    showcaseCaption.textContent = '';

    typeText(showcaseBefore, ex.before, () => {
        // Add red strikethrough after sentence is fully typed
        showcaseBefore.classList.add('struck');
        setTimeout(() => {
            typeText(showcaseAfter, ex.after, () => {
                showcaseCaption.textContent = ex.caption;
            });
        }, 600);
    });

    showcaseIdx = (showcaseIdx + 1) % showcaseExamples.length;
    showcaseTimer = setTimeout(runShowcase, 8000);
}

// ---- Wordmark Typing Animation ----
// "write" types in, blinks, erases, re-types — endless loop
function wordmarkAnimation() {
    const writeEl = document.getElementById('wordmark-write');
    const caretEl = document.querySelector('.wordmark__caret');
    const word = 'write';
    const typeSpeed = 120;
    const eraseSpeed = 80;
    const pauseAfterType = 2200;
    const pauseAfterErase = 600;

    function setCaret(mode) {
        caretEl.classList.remove('wordmark__caret--blink', 'wordmark__caret--solid');
        if (mode) caretEl.classList.add(`wordmark__caret--${mode}`);
    }

    function typeIn(cb) {
        let i = 0;
        setCaret('solid');
        function tick() {
            if (i <= word.length) {
                writeEl.textContent = word.slice(0, i);
                i++;
                setTimeout(tick, typeSpeed);
            } else {
                setCaret('blink');
                setTimeout(cb, pauseAfterType);
            }
        }
        tick();
    }

    function eraseOut(cb) {
        let i = word.length;
        setCaret('solid');
        function tick() {
            if (i >= 0) {
                writeEl.textContent = word.slice(0, i);
                i--;
                setTimeout(tick, eraseSpeed);
            } else {
                setCaret('blink');
                setTimeout(cb, pauseAfterErase);
            }
        }
        tick();
    }

    function loop() {
        typeIn(() => {
            eraseOut(() => {
                loop();
            });
        });
    }

    loop();
}

// =============================================
// VOICE INPUT (Speech Recognition + Audio Visualization)
// =============================================

async function startAudioVisualization() {
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        microphone = audioContext.createMediaStreamSource(mediaStream);
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.8;
        microphone.connect(analyser);
        visualize();
    } catch (err) {
        console.error('Audio visualization error:', err);
    }
}

function stopAudioVisualization() {
    if (animationId) { cancelAnimationFrame(animationId); animationId = null; }
    if (microphone) { microphone.disconnect(); microphone = null; }
    if (audioContext) { audioContext.close(); audioContext = null; }
    if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); mediaStream = null; }
    const bars = btnVoice.querySelectorAll('.btn-voice__bars .bar');
    bars.forEach(bar => bar.style.height = '4px');
    btnVoice.classList.remove('speaking');
}

function visualize() {
    if (!analyser || !isRecording) return;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);
    const bars = btnVoice.querySelectorAll('.btn-voice__bars .bar');
    const barCount = bars.length;
    let sum = 0;
    for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
    const avgVolume = sum / bufferLength;
    if (avgVolume > 20) { btnVoice.classList.add('speaking'); } else { btnVoice.classList.remove('speaking'); }
    for (let i = 0; i < barCount; i++) {
        const index = Math.floor((i / barCount) * (bufferLength / 2));
        const value = dataArray[index];
        const height = Math.max(4, Math.min(16, (value / 255) * 16));
        bars[i].style.height = `${height}px`;
    }
    animationId = requestAnimationFrame(visualize);
}

function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        if (btnVoice) { btnVoice.disabled = true; btnVoice.title = 'Speech recognition not supported in this browser'; }
        return null;
    }
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = voiceLangSelect ? voiceLangSelect.value : 'en-US';
    let finalTranscript = '';

    rec.onstart = () => {
        isRecording = true;
        btnVoice.classList.add('recording');
        btnVoice.querySelector('.btn-voice__text').textContent = 'Stop';
        showToast('Listening... Speak now');
        startAudioVisualization();
    };
    rec.onend = () => {
        isRecording = false;
        btnVoice.classList.remove('recording');
        btnVoice.classList.remove('speaking');
        btnVoice.querySelector('.btn-voice__text').textContent = 'Mic';
        stopAudioVisualization();
        if (finalTranscript.trim()) {
            const currentText = rawInput.value;
            const separator = currentText && !currentText.endsWith(' ') && !currentText.endsWith('\n') ? ' ' : '';
            rawInput.value = currentText + separator + finalTranscript.trim();
            updateCharCount();
            showToast('Voice input added');
        }
        finalTranscript = '';
    };
    rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalTranscript += transcript;
        }
    };
    rec.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        isRecording = false;
        btnVoice.classList.remove('recording');
        btnVoice.classList.remove('speaking');
        btnVoice.querySelector('.btn-voice__text').textContent = 'Mic';
        stopAudioVisualization();
        let errorMsg = 'Voice input error';
        switch (event.error) {
            case 'no-speech': errorMsg = 'No speech detected'; break;
            case 'audio-capture': errorMsg = 'Microphone not available'; break;
            case 'not-allowed': errorMsg = 'Microphone permission denied'; break;
            case 'network': errorMsg = 'Network error for speech recognition'; break;
        }
        showToast(errorMsg);
    };
    return rec;
}

function toggleVoiceInput() {
    if (isRecording) { if (recognition) recognition.stop(); return; }
    recognition = initSpeechRecognition();
    if (!recognition) { showToast('Voice input not supported in this browser'); return; }
    try { recognition.start(); } catch (e) { console.error('Speech recognition start error:', e); showToast('Could not start voice input'); }
}

// Voice button event
if (btnVoice) { btnVoice.addEventListener('click', toggleVoiceInput); }

// Voice language selector
if (voiceLangSelect) {
    voiceLangSelect.addEventListener('change', () => {
        const langNames = { 'en-US':'English (US)','en-GB':'English (UK)','fa-IR':'Persian','ar-SA':'Arabic','es-ES':'Spanish','fr-FR':'French','de-DE':'German','it-IT':'Italian','pt-BR':'Portuguese','ru-RU':'Russian','zh-CN':'Chinese','ja-JP':'Japanese','ko-KR':'Korean','tr-TR':'Turkish','hi-IN':'Hindi','nl-NL':'Dutch' };
        const selectedLang = langNames[voiceLangSelect.value] || voiceLangSelect.value;
        showToast(`Voice: ${selectedLang}`);
    });
}

// ---- Background Text Stream Animation ----
// Straight horizontal line: messy letters enter left → pass through AnyWrite → polished sentences exit right
function initBgStream() {
    const canvas = document.getElementById('bg-stream');
    const ctx = canvas.getContext('2d');
    const canvasFront = document.getElementById('bg-stream-front');
    const ctxFront = canvasFront.getContext('2d');
    let W, H, dpr;

    let lineY, iconX, wordEndX, brandLeft, brandRight, polishedW = 0;

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        [canvas, canvasFront].forEach(c => {
            c.width = W * dpr;
            c.height = H * dpr;
            c.style.width = W + 'px';
            c.style.height = H + 'px';
        });
        polishedW = 0; // re-measure
        updateLayout();
    }

    function updateLayout() {
        const brand = document.querySelector('.hero__brand');
        if (brand) {
            const r = brand.getBoundingClientRect();
            // Align ribbon baseline with the wordmark text baseline
            // Brand has 8px padding-bottom; approximate descender offset ~4px
            lineY = r.bottom - 12;
            // Text extends into the title area (title on z-index 1 covers it)
            const cx = r.left + r.width * 0.5;
            iconX = cx + r.width * 0.15;
            wordEndX = cx - r.width * 0.15;
            // Store actual brand edges for the clear mask
            brandLeft = r.left;
            brandRight = r.right;
        } else {
            lineY = H * 0.13;
            iconX = W * 0.52;
            wordEndX = W * 0.48;
            brandLeft = W * 0.42;
            brandRight = W * 0.58;
        }
    }

    resize();
    window.addEventListener('resize', resize);

    // ── Mouse tracking for hover interactions ──
    let mouseX = -9999, mouseY = -9999;
    const HOVER_RADIUS = 60;

    function onMouseMove(e) { mouseX = e.clientX; mouseY = e.clientY; }
    function onMouseLeave() { mouseX = -9999; mouseY = -9999; }
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseleave', onMouseLeave);

    // Per-character fall state for left side
    const fallState = {};

    // ── LEFT SIDE: messy garbled text (misspelled words + phrases + some scrambled letters) ──
    const messyFragments = [
        'teh', 'writting', 'becuase', 'definately', 'recieve',
        'occured', 'seperate', 'wierd', 'accomodate', 'untill',
        'alot of', 'irregardless', 'supposably', 'excercise',
        'goverment', 'noledge', 'languge', 'sentance', 'grammer',
        'speling eror', 'your not good at', 'thier wrong idea',
        'could of been', 'me and him went', 'more better then',
        'should of went', 'aint working rite', 'im so confuzed',
        'dont no why tho', 'realy wierd huh', 'most bestest',
        'kRm', 'pQf', 'nWj', 'tLb', 'vHs', 'zXq',
    ];
    const MESSY_FONT = 18;
    const MESSY_CHAR_W = MESSY_FONT * 0.6;
    let messyString = '';
    while (messyString.length < 700) {
        messyString += messyFragments[Math.floor(Math.random() * messyFragments.length)] + ' ';
    }
    const messyTotalW = messyString.length * MESSY_CHAR_W;

    // ── RIGHT SIDE: polished continuous sentence stream ──
    const sentences = [
        'You have the power to shape your story.',
        'Every word carries your unique voice.',
        'Believe in the beauty of your ideas.',
        'Your thoughts deserve to be heard.',
        'Confidence flows through clarity.',
        'Express yourself boldly and beautifully.',
        'The world needs your words.',
        'Write with courage, edit with grace.',
        'Your voice matters more than you know.',
        'Transform doubt into determination.',
        'You are capable of extraordinary things.',
        'Let your words light the way forward.',
    ];
    const SENT_FONT = 20;
    const fullText = sentences.join('  ') + '  '; // two-space separator, continuous loop

    let scroll = 0;

    function animate(time) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctxFront.clearRect(0, 0, canvasFront.width, canvasFront.height);
        ctx.save();
        ctx.scale(dpr, dpr);

        scroll += 0.7;

        // Measure polished text width once
        if (polishedW === 0) {
            ctx.font = `600 ${SENT_FONT}px "Georgia", "Times New Roman", serif`;
            polishedW = ctx.measureText(fullText).width || 1;
        }

        // ═══════════════════════════════════════════════
        // LEFT: Messy wavy text → entering AnyWrite icon
        // Character-by-character for wavy effect
        // Hover: letters near cursor fall downward
        // ═══════════════════════════════════════════════
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, iconX + 2, H);
        ctx.clip();

        ctx.font = `bold ${MESSY_FONT}px "Courier New", monospace`;
        const mOff = scroll % messyTotalW;

        for (let copy = -1; copy <= 1; copy++) {
            const baseX = mOff + copy * messyTotalW - messyTotalW;
            for (let i = 0; i < messyString.length; i++) {
                const cx = baseX + i * MESSY_CHAR_W;
                if (cx > iconX + 5) break;
                if (cx < -15) continue;

                // Wavy vertical offset
                const waveY = Math.sin(i * 0.22 + time * 0.002) * 5;
                const rot = Math.sin(i * 0.35 + time * 0.0015) * 0.06;

                // Fade only at left screen edge
                const fadeL = Math.min(1, (cx + 15) / 100);
                let alpha = 0.34 * fadeL;
                if (alpha < 0.02) continue;

                const gray = 175 + Math.sin(i * 0.6 + time * 0.0008) * 30;

                // ── Hover: fall effect ──
                const charKey = copy + '_' + i;
                const distToMouse = Math.sqrt((cx - mouseX) ** 2 + ((lineY + waveY) - mouseY) ** 2);
                const inHoverZone = distToMouse < HOVER_RADIUS && mouseX < W * 0.5;

                if (!fallState[charKey]) fallState[charKey] = { dropY: 0, dropRot: 0, vel: 0 };
                const fs = fallState[charKey];

                if (inHoverZone) {
                    // Trigger fall: accelerate downward
                    fs.vel += 0.8;
                    fs.dropY += fs.vel;
                    fs.dropRot += 0.04;
                } else {
                    // Recover slowly
                    fs.vel *= 0.9;
                    fs.dropY *= 0.92;
                    fs.dropRot *= 0.92;
                    if (Math.abs(fs.dropY) < 0.5) { fs.dropY = 0; fs.vel = 0; fs.dropRot = 0; }
                }

                // Fade out as it falls
                const fallFade = Math.max(0, 1 - fs.dropY / 300);
                alpha *= fallFade;
                if (alpha < 0.01) continue;

                ctx.save();
                ctx.translate(cx, lineY + waveY + fs.dropY);
                ctx.rotate(rot + fs.dropRot);
                ctx.fillStyle = `rgba(${gray | 0},${gray | 0},${gray | 0},${alpha})`;
                ctx.fillText(messyString[i], 0, 0);
                ctx.restore();
            }
        }
        ctx.restore();

        // ═══════════════════════════════════════════════
        // RIGHT: Polished sentences emerging from AnyWrite
        // Character-by-character for hover magnify effect
        // ═══════════════════════════════════════════════
        ctx.save();
        ctx.beginPath();
        ctx.rect(wordEndX - 2, lineY - 60, W - wordEndX + 10, 120);
        ctx.clip();

        const baseFontSize = SENT_FONT;
        const POLISHED_CHAR_W_BASE = baseFontSize * 0.52;

        // Gradient color
        const hue = time * 0.00025;
        const r = 168 + Math.sin(hue) * 38;
        const g = 110 + Math.sin(hue + 2.1) * 42;
        const b = 218 + Math.sin(hue + 4.2) * 22;

        const pOff = scroll % polishedW;

        // Pre-measure character widths at base font
        if (!this._charWidths) {
            ctx.font = `600 ${baseFontSize}px "Georgia", "Times New Roman", serif`;
            this._charWidths = [];
            for (let i = 0; i < fullText.length; i++) {
                this._charWidths[i] = ctx.measureText(fullText[i]).width;
            }
        }

        for (let copy = -1; copy <= 2; copy++) {
            let drawX = wordEndX + pOff + copy * polishedW - polishedW;
            if (drawX > W + 100) continue;
            if (drawX + polishedW < wordEndX - 100) continue;

            for (let i = 0; i < fullText.length; i++) {
                const charW = this._charWidths[i];
                const charCenterX = drawX + charW * 0.5;

                if (drawX > W + 20) break;
                if (drawX + charW < wordEndX - 20) { drawX += charW; continue; }

                // Distance from mouse
                const dx = charCenterX - mouseX;
                const dy = lineY - mouseY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const inRightHover = dist < HOVER_RADIUS * 1.2 && mouseX >= W * 0.5;

                // Magnify + glossy effect
                const proximity = inRightHover ? Math.max(0, 1 - dist / (HOVER_RADIUS * 1.2)) : 0;
                const scale = 1 + proximity * 0.8;
                const extraAlpha = proximity * 0.5;
                const baseAlpha = 0.45;

                // Fade at right edge
                const fadeR = drawX < W * 0.85 ? 1 : Math.max(0, 1 - (drawX - W * 0.85) / (W * 0.15));
                const alpha = (baseAlpha + extraAlpha) * fadeR;

                if (alpha < 0.01) { drawX += charW; continue; }

                ctx.save();
                ctx.translate(charCenterX, lineY);
                if (proximity > 0.01) {
                    ctx.scale(scale, scale);
                    // Glossy glow
                    ctx.shadowColor = `rgba(255,255,255,${0.6 * proximity})`;
                    ctx.shadowBlur = 15 * proximity;
                }

                ctx.font = `600 ${baseFontSize}px "Georgia", "Times New Roman", serif`;
                ctx.fillStyle = inRightHover
                    ? `rgba(${Math.min(255, (r | 0) + 60 * proximity)},${Math.min(255, (g | 0) + 60 * proximity)},${Math.min(255, (b | 0) + 40 * proximity)},${alpha})`
                    : `rgba(${r | 0},${g | 0},${b | 0},${alpha})`;

                // Default shadow for non-hovered
                if (proximity < 0.01) {
                    ctx.shadowColor = `rgba(${r | 0},${g | 0},${b | 0},0.6)`;
                    ctx.shadowBlur = 6;
                }

                ctx.fillText(fullText[i], -charW * 0.5, 0);
                ctx.restore();

                drawX += charW;
            }
        }

        ctx.restore();

        ctx.restore();
        requestAnimationFrame(animate);
    }

    requestAnimationFrame(animate);
}

// Start showcase after page load
document.addEventListener('DOMContentLoaded', () => {
    rawInput.focus();
    updateCharCount();

    // Initialize speech recognition
    recognition = initSpeechRecognition();

    // Start background stream
    initBgStream();

    // Start wordmark animation
    wordmarkAnimation();

    // Parse emoji flags with Twemoji for cross-platform support
    if (typeof twemoji !== 'undefined') {
        document.querySelectorAll('.lang-chip__flag').forEach(el => {
            twemoji.parse(el, {
                folder: 'svg',
                ext: '.svg',
                className: 'twemoji-flag'
            });
        });
    }

    // Start showcase with a small delay
    setTimeout(runShowcase, 1500);
});
