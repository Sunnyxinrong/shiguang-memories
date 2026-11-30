const messages = {
  idle: '实时转写已就绪', starting: '正在连接语音识别…', listening: '正在听，文字会实时出现',
  reconnecting: '正在恢复转写，原声录音继续保留', stopping: '正在收好最后一句…',
  stopped: '转写已暂停，文字可以校对', unsupported: '此浏览器不支持实时转写，请用 Chrome 或 Edge 打开',
};
const errors = {
  'not-allowed': '语音识别权限未打开，请在浏览器中允许麦克风；原声仍可保留。',
  'service-not-allowed': '浏览器的语音识别服务不可用，请用 Chrome 或 Edge 打开；原声仍可保留。',
  'audio-capture': '语音识别无法获取麦克风，请检查设备；已录下的原声仍会保留。',
  'language-not-supported': '语音服务暂不支持普通话，请切换支持中文的浏览器。',
  network: '语音识别网络连接失败，原声录音仍在。可以稍后重试转写，或先保存原声。',
  timeout: '语音识别服务没有响应，原声录音仍在。可以重试转写，或先保存原声。',
  ended: '转写服务连续中断，已暂停重连。原声录音仍在，可以手动重试。',
  limit: '这段文字已达 8000 字，转写已暂停。请先保存，再继续下一段。',
};
function concatText(a,b) {
  if (!a) return b;
  if (!b) return a;
  return a + (/[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? ' ' : '') + b;
}

// Browser recognition and audio evidence have separate lifecycles. Never stop the recording on an ASR failure.
export class RealtimeSpeech {
  constructor({ createRecognition, onText = () => {}, onStatus = () => {}, schedule = setTimeout, cancel = clearTimeout, maxLength = 8000 } = {}) {
    this.createRecognition = createRecognition;
    this.onText = onText; this.onStatus = onStatus; this.schedule = schedule; this.cancel = cancel;
    this.maxLength = maxLength; this.running = false; this.disposed = false; this.generation = 0;
    this.text = ''; this.finalText = ''; this.interimText = ''; this.retries = 0;
  }
  status(phase,code) { this.phase = phase; this.onStatus({phase,message:code ? errors[code] || '转写暂不可用，原声录音仍会保留。' : messages[phase]}); }
  start(text = '') {
    if (this.disposed || this.running || this.stopping) return;
    if (!this.createRecognition) { this.status('unsupported'); return; }
    this.text = text.slice(0,this.maxLength); this.finalText = this.text; this.interimText = '';
    this.running = true; this.retries = 0; this.fatal = false; this.limitReached = false; this.lastError = null; this.startEngine();
  }
  startEngine() {
    if (!this.running || this.disposed) return;
    const token = ++this.generation; const prefix = this.text;
    let recognition;
    try { recognition = this.createRecognition(); } catch { this.running = false; this.status('unsupported'); return; }
    this.recognition = recognition;
    recognition.lang = 'zh-CN'; recognition.continuous = true; recognition.interimResults = true; recognition.maxAlternatives = 1;
    const valid = () => !this.disposed && this.generation === token;
    this.status(this.retries ? 'reconnecting' : 'starting');
    recognition.onstart = () => { if (valid() && this.running) { this.clearWatchdog(); this.status('listening'); } };
    recognition.onresult = event => {
      if (!valid()) return;
      this.clearWatchdog(); this.retries = 0;
      let final = '', interim = '';
      for (const result of Array.from(event.results)) {
        if (result.isFinal) final = concatText(final,result[0].transcript);
        else interim = concatText(interim,result[0].transcript);
      }
      this.finalText = concatText(prefix,final).slice(0,this.maxLength);
      this.text = concatText(this.finalText,interim).slice(0,this.maxLength);
      this.interimText = this.text.slice(this.finalText.length);
      this.onText({text:this.text,finalText:this.finalText,interimText:this.interimText});
      if (this.text.length >= this.maxLength) { this.limitReached = true; this.stop(); }
    };
    recognition.onerror = event => {
      if (!valid() || this.stopping || !this.running) return;
      this.lastError = event.error;
      if (!['no-speech','aborted','network'].includes(event.error)) {
        this.fatal = true; this.running = false; this.status('error',event.error);
        try { recognition.abort(); } catch { /* Engine has already ended. */ }
      }
    };
    recognition.onend = () => {
      if (!valid()) return;
      this.clearWatchdog(); this.recognition = null;
      if (this.stopping) { this.finishStop(); return; }
      if (!this.running) return;
      // Carry forward the last visible words, including a service's unfinished final phrase.
      this.finalText = this.text; this.interimText = '';
      this.retries++;
      if (this.retries > 3) { this.running = false; this.status('error',this.lastError === 'network' ? 'network' : 'ended'); return; }
      this.status('reconnecting');
      this.restartTimer = this.schedule(() => this.startEngine(),Math.min(350 * 2 ** (this.retries-1),2000));
    };
    try {
      recognition.start();
      this.watchdog = this.schedule(() => {
        if (!valid() || !this.running) return;
        this.running = false; this.status('error','timeout');
        try { recognition.abort(); } catch { /* Engine did not start. */ }
      },10_000);
    } catch { this.running = false; this.status('error','service-not-allowed'); this.recognition = null; }
  }
  clearWatchdog() { if (this.watchdog) this.cancel(this.watchdog); this.watchdog = null; }
  stop() {
    if (this.stopping) return this.stopPromise;
    this.running = false; this.cancel(this.restartTimer); this.clearWatchdog();
    if (!this.recognition) { if (!this.disposed) this.status('stopped'); return Promise.resolve(this.text); }
    this.stopping = true; this.status('stopping');
    this.stopPromise = new Promise(resolve => { this.resolveStop = resolve; });
    const result = this.stopPromise;
    this.stopTimer = this.schedule(() => { try { this.recognition?.abort(); } catch { /* Ignore ended engine. */ } this.finishStop(); },1200);
    try { this.recognition.stop(); } catch { this.finishStop(); }
    return result;
  }
  finishStop() {
    if (!this.stopping) return;
    this.cancel(this.stopTimer); this.stopping = false; this.recognition = null; this.generation++;
    this.finalText = this.text; this.interimText = '';
    if (!this.disposed) { this.onText({text:this.text,finalText:this.finalText,interimText:''}); this.limitReached ? this.status('error','limit') : this.status('stopped'); }
    this.resolveStop?.(this.text); this.resolveStop = null;
  }
  dispose() {
    this.disposed = true; this.running = false; this.generation++;
    this.cancel(this.restartTimer); this.cancel(this.stopTimer); this.clearWatchdog();
    try { this.recognition?.abort(); } catch { /* Already stopped. */ }
    if (this.stopping) this.finishStop();
    this.recognition = null;
  }
}
