/**
 * CivicLens AI - Conversational Citizen & Admin Assistant Widget (Phase 7)
 * Supports multilingual text, clickable suggestions, and optional browser voice I/O.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'civiclens_assistant_history';

  function initAssistantWidget() {
    if (!window.CivicAPI) return;

    const isAdminMode = document.body.getAttribute('data-page-role') === 'admin';
    const roleLabel = isAdminMode ? 'Admin Assistant' : 'Citizen Assistant';

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'assistant-fab';
    fab.setAttribute('aria-label', 'Open CivicLens AI Assistant');
    fab.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
      <span>AI Assistant</span>
    `;

    const drawer = document.createElement('aside');
    drawer.className = 'assistant-drawer';
    drawer.setAttribute('aria-label', 'CivicLens AI Assistant');
    drawer.innerHTML = `
      <div class="assistant-header">
        <div>
          <strong style="font-size:0.95rem;">CivicLens AI Assistant</strong>
          <span class="badge ${isAdminMode ? 'badge-high' : 'badge-progress'}" style="margin-left:6px;">${roleLabel}</span>
        </div>
        <button type="button" class="modal-close" id="closeAssistantBtn" aria-label="Close assistant">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="assistant-controls">
        <select id="assistantLangSelect" class="form-control" style="width:auto;padding:4px 8px;font-size:0.8rem;" aria-label="Select assistant language">
          <option value="en">English</option>
          <option value="hi">हिन्दी (Hindi)</option>
          <option value="mr">मराठी (Marathi)</option>
        </select>
        <button type="button" class="btn btn-outline btn-sm" id="newChatBtn" style="padding:4px 10px;font-size:0.78rem;">New Chat</button>
      </div>
      <div class="assistant-messages" id="assistantMessages"></div>
      <div class="assistant-suggestions" id="assistantSuggestions"></div>
      <form class="assistant-input-bar" id="assistantForm">
        <button type="button" class="btn btn-outline btn-sm voice-btn" id="assistantVoiceBtn" title="Voice input" aria-label="Voice input">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>
        </button>
        <input type="text" id="assistantInput" class="form-control" style="flex:1;padding:8px 10px;font-size:0.86rem;" placeholder="Ask about complaints, statuses, or stats..." autocomplete="off" />
        <button type="submit" class="btn btn-primary btn-sm" id="assistantSendBtn">Send</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    const closeBtn = document.getElementById('closeAssistantBtn');
    const langSelect = document.getElementById('assistantLangSelect');
    const newChatBtn = document.getElementById('newChatBtn');
    const messagesEl = document.getElementById('assistantMessages');
    const suggestionsEl = document.getElementById('assistantSuggestions');
    const form = document.getElementById('assistantForm');
    const input = document.getElementById('assistantInput');
    const sendBtn = document.getElementById('assistantSendBtn');
    const voiceBtn = document.getElementById('assistantVoiceBtn');

    let history = [];
    try {
      const saved = sessionStorage.getItem(`${STORAGE_KEY}_${isAdminMode ? 'admin' : 'citizen'}`);
      if (saved) history = JSON.parse(saved);
    } catch (_) {
      history = [];
    }

    function saveHistory() {
      try {
        sessionStorage.setItem(
          `${STORAGE_KEY}_${isAdminMode ? 'admin' : 'citizen'}`,
          JSON.stringify(history.slice(-20))
        );
      } catch (_) {}
    }

    function speakText(text, lang) {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
      window.speechSynthesis.speak(utter);
    }

    function renderMessages() {
      messagesEl.innerHTML = '';
      if (!history.length) {
        const welcome = isAdminMode
          ? 'Hello Administrator! Ask me about pending critical complaints, hotspots, or monthly trends.'
          : 'Hello! Ask me how to report an issue, track your complaints, or view public statistics.';
        history.push({ sender: 'bot', text: welcome, lang: langSelect.value });
      }

      history.forEach((msg) => {
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble ${msg.sender === 'user' ? 'chat-bubble--user' : 'chat-bubble--bot'}`;
        bubble.textContent = msg.text;

        if (msg.sender === 'bot' && 'speechSynthesis' in window) {
          const ttsBtn = document.createElement('button');
          ttsBtn.type = 'button';
          ttsBtn.textContent = 'Listen';
          ttsBtn.style.cssText =
            'display:block;margin-top:6px;font-size:0.72rem;color:#818CF8;background:none;border:none;cursor:pointer;padding:0;';
          ttsBtn.addEventListener('click', () => speakText(msg.text, msg.lang || 'en'));
          bubble.appendChild(ttsBtn);
        }

        messagesEl.appendChild(bubble);
      });
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    async function loadSuggestions() {
      try {
        const res = await window.CivicAPI.getAssistantSuggestions(
          langSelect.value,
          isAdminMode ? 'admin' : 'citizen'
        );
        const list = (res.data && res.data.suggestions) || [];
        suggestionsEl.innerHTML = '';
        list.forEach((q) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'suggestion-pill';
          pill.textContent = q;
          pill.addEventListener('click', () => sendMessage(q));
          suggestionsEl.appendChild(pill);
        });
      } catch (_) {}
    }

    async function sendMessage(text) {
      const clean = String(text || '').trim();
      if (!clean) return;

      history.push({ sender: 'user', text: clean });
      saveHistory();
      renderMessages();

      const typing = document.createElement('div');
      typing.className = 'chat-bubble chat-bubble--bot';
      typing.textContent = 'Thinking...';
      messagesEl.appendChild(typing);
      messagesEl.scrollTop = messagesEl.scrollHeight;

      input.value = '';
      sendBtn.disabled = true;

      try {
        const res = await window.CivicAPI.sendAssistantMessage(
          clean,
          langSelect.value,
          isAdminMode
        );
        typing.remove();
        const data = res.data || {};
        history.push({
          sender: 'bot',
          text: data.reply || 'No response available.',
          lang: data.language || langSelect.value,
        });
        saveHistory();
        renderMessages();
      } catch (err) {
        typing.remove();
        history.push({
          sender: 'bot',
          text: err.message || 'Assistant is currently unavailable. Please try again.',
          lang: 'en',
        });
        renderMessages();
      } finally {
        sendBtn.disabled = false;
      }
    }

    // Voice Input (Web Speech API with graceful fallback)
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;
    if (SpeechRec) {
      recognition = new SpeechRec();
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        voiceBtn.classList.add('listening');
        input.placeholder = 'Listening... speak now';
      };
      recognition.onend = () => {
        voiceBtn.classList.remove('listening');
        input.placeholder = 'Ask about complaints, statuses, or stats...';
      };
      recognition.onresult = (event) => {
        const transcript = event.results[0] && event.results[0][0] ? event.results[0][0].transcript : '';
        if (transcript) {
          input.value = transcript;
          sendMessage(transcript);
        }
      };
      recognition.onerror = () => {
        voiceBtn.classList.remove('listening');
        if (window.CivicUI) {
          window.CivicUI.showToast('Voice input could not capture audio. Please type your question.', 'warning');
        }
      };

      voiceBtn.addEventListener('click', () => {
        recognition.lang =
          langSelect.value === 'hi' ? 'hi-IN' : langSelect.value === 'mr' ? 'mr-IN' : 'en-IN';
        try {
          recognition.start();
        } catch (_) {}
      });
    } else {
      voiceBtn.addEventListener('click', () => {
        if (window.CivicUI) {
          window.CivicUI.showToast('Voice input is not supported in this browser. Please type your message.', 'warning');
        }
      });
    }

    fab.addEventListener('click', () => {
      drawer.classList.toggle('open');
      if (drawer.classList.contains('open')) {
        renderMessages();
        loadSuggestions();
        input.focus();
      }
    });

    closeBtn.addEventListener('click', () => drawer.classList.remove('open'));

    langSelect.addEventListener('change', () => {
      loadSuggestions();
    });

    newChatBtn.addEventListener('click', () => {
      history = [];
      saveHistory();
      renderMessages();
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage(input.value);
    });
  }

  document.addEventListener('DOMContentLoaded', initAssistantWidget);
})();
