/**
 * Bug Catcher Pro V2 - Frontend Application Core
 * Unified Architecture for Code Analysis, Project Review & Authentication
 */

// Application State
const state = {
  user: null,
  token: null,
  activeSessionId: null,
  sidebarUserToggled: false,
  currentAnalysis: null,
  currentOriginalCode: '',
  currentProjectReport: null,
  activeLanguage: 'auto',
  activeTab: 'issues',
  activeMode: 'single', // 'single' | 'project'
  diffViewMode: 'clean', // 'clean' | 'diff'
  rejectedIndices: new Set(),
  history: [],
  googleClientId: '',
  pendingOtpTarget: '',
  resendCountdownTimer: null
};

// Preset Code Samples for Quick Demonstration
const SAMPLES = {
  sqli: {
    language: 'javascript',
    name: '🚨 SQL Injection Vulnerability',
    code: `// Express API route with dangerous raw SQL concatenation
app.get('/api/user', async (req, res) => {
  const userId = req.query.id;
  
  // Vulnerability: Unsanitized user input concatenated directly into query
  const query = "SELECT * FROM accounts WHERE user_id = " + userId;
  const result = await db.query(query);
  
  // Potential bug: Missing error handling and undefined check
  res.json({ account: result.rows[0] });
});`
  },
  python_bug: {
    language: 'python',
    name: '💥 Python ZeroDivision & Mutation',
    code: `# Calculate department average bonuses
def calculate_bonuses(employees, total_budget):
    bonuses = {}
    
    # Bug 1: ZeroDivisionError if employees list is empty
    per_person = total_budget / len(employees)
    
    for emp in employees:
        # Bug 2: KeyError if 'performance_rating' is missing
        if emp['performance_rating'] > 4.5:
            bonuses[emp['name']] = per_person * 1.5
        else:
            bonuses[emp['name']] = per_person
            
    # Bug 3: Mutating the original parameter during calculation
    employees.clear()
    return bonuses`
  },
  async_race: {
    language: 'javascript',
    name: '⏳ Async Race Condition & Memory Leak',
    code: `class DataFetcher {
  constructor() {
    this.cache = {};
    this.inFlight = false;
  }

  fetchLatestData(endpoint) {
    // Bug 1: Unhandled race condition when multiple requests fire
    this.inFlight = true;
    
    fetch(endpoint)
      .then(res => res.json())
      .then(data => {
        // Bug 2: this.cache grows unbounded causing memory leak
        this.cache[Date.now()] = data;
        this.inFlight = false;
        this.updateUI(data);
      });
      // Bug 3: Missing .catch() allows unhandled promise rejection
  }
}`
  },
  buffer_leak: {
    language: 'cpp',
    name: '🛡️ C/C++ Buffer Overflow & Memory Leak',
    code: `#include <stdio.h>
#include <string.h>
#include <stdlib.h>

void process_input(char *user_str) {
    char buffer[16];
    
    // Bug 1: Unbounded copy leads to buffer overflow
    strcpy(buffer, user_str);
    
    char *temp = (char *)malloc(64);
    sprintf(temp, "Received: %s", buffer);
    printf("%s\\n", temp);
    
    // Bug 2: Memory leak - temp is never freed
}`
  }
};

// DOM References
const elements = {
  // Navigation & Modes
  modeTabSingle: document.getElementById('modeTabSingle'),
  modeTabProject: document.getElementById('modeTabProject'),
  btnJumpProject: document.getElementById('btnJumpProject'),
  singleFileView: document.getElementById('singleFileView'),
  projectReviewView: document.getElementById('projectReviewView'),
  detectedLangIndicator: document.getElementById('detectedLangIndicator'),
  fileUploadInput: document.getElementById('fileUploadInput'),
  
  // Editor
  codeInput: document.getElementById('codeInput'),
  lineNumbers: document.getElementById('lineNumbers'),
  langSelect: document.getElementById('langSelect'),
  sampleSelect: document.getElementById('sampleSelect'),
  btnScan: document.getElementById('btnScan'),
  btnFormat: document.getElementById('btnFormat'),
  btnClear: document.getElementById('btnClear'),
  btnCopyInput: document.getElementById('btnCopyInput'),
  lineCount: document.getElementById('lineCount'),
  charCount: document.getElementById('charCount'),

  // Dashboard Overview
  dashTotalAnalyses: document.getElementById('dashTotalAnalyses'),
  dashTotalIssues: document.getElementById('dashTotalIssues'),
  dashAvgScore: document.getElementById('dashAvgScore'),
  dashRecentLinks: document.getElementById('dashRecentLinks'),

  // Inspector
  emptyState: document.getElementById('emptyState'),
  scannerLoading: document.getElementById('scannerLoading'),
  scanProgressStep: document.getElementById('scanProgressStep'),
  resultsView: document.getElementById('resultsView'),
  scoreGauge: document.getElementById('scoreGauge'),
  scoreNum: document.getElementById('scoreNum'),
  scoreTitle: document.getElementById('scoreTitle'),
  scoreSummary: document.getElementById('scoreSummary'),
  pillCritical: document.getElementById('pillCritical'),
  pillHigh: document.getElementById('pillHigh'),
  pillMedium: document.getElementById('pillMedium'),
  pillLow: document.getElementById('pillLow'),
  tabBtns: document.querySelectorAll('.spring-tab-btn'),
  tabIssues: document.getElementById('tabIssues'),
  tabFixedCode: document.getElementById('tabFixedCode'),
  tabReport: document.getElementById('tabReport'),
  issuesList: document.getElementById('issuesList'),
  fixedCodeViewer: document.getElementById('fixedCodeViewer'),
  fixedDiffViewer: document.getElementById('fixedDiffViewer'),
  btnViewCleanCode: document.getElementById('btnViewCleanCode'),
  btnViewDiffCode: document.getElementById('btnViewDiffCode'),
  fixVerificationBadge: document.getElementById('fixVerificationBadge'),
  btnCopyFixed: document.getElementById('btnCopyFixed'),
  btnApplyFixed: document.getElementById('btnApplyFixed'),
  reportSecurity: document.getElementById('reportSecurity'),
  reportPerformance: document.getElementById('reportPerformance'),
  reportBestPractices: document.getElementById('reportBestPractices'),
  reportRemediation: document.getElementById('reportRemediation'),
  btnDownloadPdf: document.getElementById('btnDownloadPdf'),
  btnDownloadMd: document.getElementById('btnDownloadMd'),

  // Project Review (ZIP)
  zipDropzone: document.getElementById('zipDropzone'),
  projectZipInput: document.getElementById('projectZipInput'),
  projectReviewLoading: document.getElementById('projectReviewLoading'),
  projectReviewProgressStep: document.getElementById('projectReviewProgressStep'),
  projectReviewResult: document.getElementById('projectReviewResult'),
  btnResetProjectReview: document.getElementById('btnResetProjectReview'),
  projectScore: document.getElementById('projectScore'),
  projectScannedFiles: document.getElementById('projectScannedFiles'),
  projectCriticalIssues: document.getElementById('projectCriticalIssues'),
  projectLanguages: document.getElementById('projectLanguages'),
  projectAssessmentVerdict: document.getElementById('projectAssessmentVerdict'),
  projectScannedTable: document.getElementById('projectScannedTable'),
  projectIssuesList: document.getElementById('projectIssuesList'),
  projectSecurityObservations: document.getElementById('projectSecurityObservations'),
  projectQualityRecommendations: document.getElementById('projectQualityRecommendations'),

  // History Drawer & Sidebar
  btnToggleSidebar: document.getElementById('btnToggleSidebar'),
  btnCloseSidebar: document.getElementById('btnCloseSidebar'),
  sidebarBackdrop: document.getElementById('sidebarBackdrop'),
  historySidebar: document.getElementById('historySidebar'),
  btnSidebarNewAudit: document.getElementById('btnSidebarNewAudit'),
  sidebarSearchWrap: document.getElementById('sidebarSearchWrap'),
  sidebarHistorySearch: document.getElementById('sidebarHistorySearch'),
  sidebarSignedInView: document.getElementById('sidebarSignedInView'),
  sidebarGuestView: document.getElementById('sidebarGuestView'),
  sidebarUserAvatar: document.getElementById('sidebarUserAvatar'),
  sidebarUserName: document.getElementById('sidebarUserName'),
  sidebarHistoryList: document.getElementById('sidebarHistoryList'),
  btnSidebarSignIn: document.getElementById('btnSidebarSignIn'),
  sidebarFooter: document.getElementById('sidebarFooter'),
  sidebarTotalLabel: document.getElementById('sidebarTotalLabel'),
  btnSidebarClearHistory: document.getElementById('btnSidebarClearHistory'),
  historyDialog: document.getElementById('historyDialog'),
  btnOpenHistory: document.getElementById('btnOpenHistory'),
  btnCloseHistory: document.getElementById('btnCloseHistory'),
  historySearch: document.getElementById('historySearch'),
  historyItems: document.getElementById('historyItems'),
  historyCountBadge: document.getElementById('historyCountBadge'),
  btnClearHistory: document.getElementById('btnClearHistory'),

  // Authentication
  authDialog: document.getElementById('authDialog'),
  btnOpenAuth: document.getElementById('btnOpenAuth'),
  btnCloseAuth: document.getElementById('btnCloseAuth'),
  userBadge: document.getElementById('userBadge'),
  userAvatar: document.getElementById('userAvatar'),
  userNameDisplay: document.getElementById('userNameDisplay'),
  tabToggleOtp: document.getElementById('tabToggleOtp'),
  tabToggleGoogle: document.getElementById('tabToggleGoogle'),
  otpSection: document.getElementById('otpSection'),
  googleSection: document.getElementById('googleSection'),
  otpDeliveryCapabilityHint: document.getElementById('otpDeliveryCapabilityHint'),
  otpRequestForm: document.getElementById('otpRequestForm'),
  otpTargetInput: document.getElementById('otpTargetInput'),
  btnSendOtp: document.getElementById('btnSendOtp'),
  otpVerifyForm: document.getElementById('otpVerifyForm'),
  otpLiveSentBanner: document.getElementById('otpLiveSentBanner'),
  otpBanner: document.getElementById('otpBanner'),
  demoOtpDisplay: document.getElementById('demoOtpDisplay'),
  otpCodeInput: document.getElementById('otpCodeInput'),
  otpDigitInputs: Array.from(document.querySelectorAll('.otp-digit-cell')),
  btnResendOtp: document.getElementById('btnResendOtp'),
  loggedInUserActions: document.getElementById('loggedInUserActions'),
  authCurrentUserName: document.getElementById('authCurrentUserName'),
  btnDemoLogin: document.getElementById('btnDemoLogin'),
  btnLogout: document.getElementById('btnLogout'),
  googleSignInBtnContainer: document.getElementById('googleSignInBtnContainer')
};

function getAuthHeaders(extra = {}) {
  const headers = { ...extra };
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  return headers;
}

function saveAuthSession(user, token) {
  state.user = user;
  state.token = token || null;
  state.sidebarUserToggled = false;
  if (user) {
    localStorage.setItem('bugcatcher_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('bugcatcher_user');
  }
  if (token) {
    localStorage.setItem('bugcatcher_token', token);
  } else {
    localStorage.removeItem('bugcatcher_token');
  }
}

// ---------------- Initialization ----------------
document.addEventListener('DOMContentLoaded', async () => {
  initUserSession();
  await loadServerConfig();
  setupEditorGutter();
  setupEventListeners();
  setupSidebar();
  setupDialogs();
  setupOtpFlow();
  setupProjectReview();
  loadSample('sqli');
  await refreshHistory();
});

// ---------------- Sidebar Controls ----------------
function setSidebarOpen(isOpen) {
  document.body.classList.toggle('sidebar-open', Boolean(isOpen));
  if (elements.btnToggleSidebar) {
    elements.btnToggleSidebar.classList.toggle('is-active', Boolean(isOpen));
    elements.btnToggleSidebar.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
}

function setupSidebar() {
  if (elements.btnToggleSidebar) {
    elements.btnToggleSidebar.addEventListener('click', () => {
      state.sidebarUserToggled = true;
      const isOpen = document.body.classList.contains('sidebar-open');
      setSidebarOpen(!isOpen);
    });
  }

  if (elements.btnCloseSidebar) {
    elements.btnCloseSidebar.addEventListener('click', () => {
      state.sidebarUserToggled = true;
      setSidebarOpen(false);
    });
  }

  if (elements.sidebarBackdrop) {
    elements.sidebarBackdrop.addEventListener('click', () => {
      state.sidebarUserToggled = true;
      setSidebarOpen(false);
    });
  }

  if (elements.btnSidebarSignIn) {
    elements.btnSidebarSignIn.addEventListener('click', () => {
      elements.authDialog.showModal();
    });
  }

  if (elements.btnSidebarNewAudit) {
    elements.btnSidebarNewAudit.addEventListener('click', () => {
      state.activeSessionId = null;
      state.currentAnalysis = null;
      state.currentOriginalCode = '';
      elements.codeInput.value = '';
      elements.langSelect.value = 'auto';
      elements.codeInput.dispatchEvent(new Event('input'));
      elements.resultsView.style.display = 'none';
      elements.emptyState.style.display = 'flex';
      switchMode('single');
      renderSidebarHistory(elements.sidebarHistorySearch?.value?.toLowerCase() || '');
      if (window.innerWidth <= 1024) setSidebarOpen(false);
      elements.codeInput.focus();
    });
  }

  if (elements.sidebarHistorySearch) {
    elements.sidebarHistorySearch.addEventListener('input', (e) => {
      renderSidebarHistory(e.target.value.toLowerCase());
    });
  }

  if (elements.btnSidebarClearHistory) {
    elements.btnSidebarClearHistory.addEventListener('click', async () => {
      if (confirm('Clear all your saved analysis history?')) {
        const res = await fetch('/api/history', {
          method: 'DELETE',
          headers: getAuthHeaders()
        });
        if (res.ok) {
          state.activeSessionId = null;
          await refreshHistory();
          showToast('History cleared.');
        } else {
          alert('Failed to clear history.');
        }
      }
    });
  }
}

// ---------------- User & Authentication ----------------
function initUserSession() {
  const saved = localStorage.getItem('bugcatcher_user');
  const savedToken = localStorage.getItem('bugcatcher_token');
  if (saved && savedToken) {
    try {
      state.user = JSON.parse(saved);
      state.token = savedToken;
    } catch {
      saveAuthSession(null, null);
    }
  } else {
    saveAuthSession(null, null);
  }
  updateAuthUI();
}

function updateAuthUI() {
  if (state.user) {
    const displayName = state.user.name || state.user.phone || state.user.email;
    elements.userBadge.style.display = 'inline-flex';
    elements.btnOpenAuth.style.display = 'none';
    elements.userNameDisplay.textContent = displayName;
    if (state.user.picture) {
      elements.userAvatar.innerHTML = `<img src="${state.user.picture}" alt="Avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
      if (elements.sidebarUserAvatar) {
        elements.sidebarUserAvatar.innerHTML = `<img src="${state.user.picture}" alt="Avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
      }
    } else {
      const initial = (displayName || 'D').charAt(0).toUpperCase();
      elements.userAvatar.textContent = initial;
      if (elements.sidebarUserAvatar) elements.sidebarUserAvatar.textContent = initial;
    }
    if (elements.sidebarUserName) elements.sidebarUserName.textContent = displayName;

    elements.otpSection.style.display = 'none';
    elements.googleSection.style.display = 'none';
    elements.loggedInUserActions.style.display = 'flex';
    elements.authCurrentUserName.textContent = displayName;

    // Show per-user sidebar history immediately after login
    if (elements.sidebarSignedInView) elements.sidebarSignedInView.style.display = 'flex';
    if (elements.sidebarSearchWrap) elements.sidebarSearchWrap.style.display = 'block';
    if (elements.sidebarFooter) elements.sidebarFooter.style.display = 'flex';
    if (elements.sidebarGuestView) elements.sidebarGuestView.style.display = 'none';

    if (!state.sidebarUserToggled && window.innerWidth > 1024) {
      setSidebarOpen(true);
    }
  } else {
    elements.userBadge.style.display = 'none';
    elements.btnOpenAuth.style.display = 'inline-flex';
    elements.loggedInUserActions.style.display = 'none';
    elements.otpSection.style.display = 'block';

    // Hide personal history list when logged out
    if (elements.sidebarSignedInView) elements.sidebarSignedInView.style.display = 'none';
    if (elements.sidebarSearchWrap) elements.sidebarSearchWrap.style.display = 'none';
    if (elements.sidebarFooter) elements.sidebarFooter.style.display = 'none';
    if (elements.sidebarGuestView) elements.sidebarGuestView.style.display = 'flex';

    state.activeSessionId = null;
    if (!state.sidebarUserToggled) {
      setSidebarOpen(false);
    }
  }
}

async function loadServerConfig() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    state.googleClientId = data.googleClientId || '';
    state.hasRealEmailOtp = Boolean(data.hasRealEmailOtp);

    if (state.googleClientId) {
      scheduleGoogleButtonInit(state.googleClientId);
    } else if (elements.googleSignInBtnContainer) {
      elements.googleSignInBtnContainer.innerHTML = `
        <div class="otp-delivery-notice" style="text-align:left;width:100%;">
          <strong>Google Sign-In Not Configured:</strong> Add <code>GOOGLE_CLIENT_ID</code> in <code>.env</code> (from Google Cloud Console) to activate the live "Continue with Google" button.
        </div>`;
    }

    updateOtpCapabilityHint();
  } catch (err) {
    console.warn('[Config] Notice:', err);
  }
}

function updateOtpCapabilityHint() {
  const hintEl = elements.otpDeliveryCapabilityHint;
  if (!hintEl) return;

  if (state.hasRealEmailOtp) {
    hintEl.className = 'otp-live-notice';
    hintEl.style.display = 'block';
    hintEl.style.marginBottom = '0.85rem';
    hintEl.innerHTML = '<strong>📧 Real Email Verification Active:</strong> Enter your email address to receive a real 6-digit login code in your inbox.';
    return;
  }

  hintEl.className = 'otp-delivery-notice';
  hintEl.style.display = 'block';
  hintEl.style.marginBottom = '0.85rem';
  hintEl.innerHTML = '<strong>Delivery Status:</strong> Live Email (<code>SMTP_USER</code>/<code>SMTP_PASS</code> or <code>RESEND_API_KEY</code>) is not configured in <code>.env</code>. Running in local Test Mode preview.';
}

function scheduleGoogleButtonInit(clientId, attempt = 0) {
  if (window.google?.accounts?.id) {
    initGoogleIdentity(clientId);
    return;
  }
  if (attempt < 30) {
    setTimeout(() => scheduleGoogleButtonInit(clientId, attempt + 1), 200);
  }
}

function initGoogleIdentity(clientId) {
  try {
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: handleGoogleCredentialResponse
    });
    window.google.accounts.id.renderButton(elements.googleSignInBtnContainer, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'pill'
    });
  } catch (err) {
    console.warn('[Google Auth] Notice:', err);
  }
}

async function handleGoogleCredentialResponse(response) {
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Google login failed.');
    }
    if (data.success && data.user) {
      saveAuthSession(data.user, data.token);
      updateAuthUI();
      elements.authDialog.close();
      await refreshHistory();
      showToast('Signed in via Google successfully!');
    }
  } catch (err) {
    alert(err.message || 'Google login verification failed. You can use Phone/Email OTP.');
  }
}

function startResendCooldown(seconds = 45) {
  clearInterval(state.resendCountdownTimer);
  let remaining = seconds;
  elements.btnResendOtp.disabled = true;
  elements.btnResendOtp.textContent = `Resend (${remaining}s)`;

  state.resendCountdownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(state.resendCountdownTimer);
      elements.btnResendOtp.disabled = false;
      elements.btnResendOtp.textContent = 'Resend Code';
    } else {
      elements.btnResendOtp.textContent = `Resend (${remaining}s)`;
    }
  }, 1000);
}

function syncOtpDigits(valueStr = '') {
  const digits = elements.otpDigitInputs;
  if (!digits || digits.length === 0) return;

  if (valueStr !== undefined && valueStr !== null && typeof valueStr === 'string' && valueStr.length > 0) {
    const clean = valueStr.replace(/\D/g, '').slice(0, 6);
    digits.forEach((inp, idx) => {
      inp.value = clean[idx] || '';
    });
  }

  elements.otpCodeInput.value = digits.map(inp => inp.value).join('');
}

function clearOtpDigitBoxes() {
  (elements.otpDigitInputs || []).forEach(inp => { inp.value = ''; });
  if (elements.otpCodeInput) elements.otpCodeInput.value = '';
}

function setupOtpDigitBoxes() {
  const digits = elements.otpDigitInputs || [];
  digits.forEach((inp, idx) => {
    inp.addEventListener('input', (e) => {
      const cleaned = e.target.value.replace(/\D/g, '');
      if (cleaned.length > 1) {
        // User typed/auto-filled multiple digits
        syncOtpDigits(cleaned);
        const focusIdx = Math.min(cleaned.length - 1, digits.length - 1);
        digits[focusIdx]?.focus();
        return;
      }
      e.target.value = cleaned;
      syncOtpDigits();
      if (cleaned && idx < digits.length - 1) {
        digits[idx + 1].focus();
      }
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !inp.value && idx > 0) {
        digits[idx - 1].value = '';
        digits[idx - 1].focus();
        syncOtpDigits();
      }
    });

    inp.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (pasted) {
        syncOtpDigits(pasted);
        const focusIdx = Math.min(pasted.length - 1, digits.length - 1);
        digits[focusIdx]?.focus();
      }
    });
  });
}

// ---------------- 6-Digit OTP Flow ----------------
function setupOtpFlow() {
  setupOtpDigitBoxes();

  elements.tabToggleOtp.addEventListener('click', () => {
    elements.tabToggleOtp.classList.add('active');
    elements.tabToggleGoogle.classList.remove('active');
    elements.otpSection.style.display = 'block';
    elements.googleSection.style.display = 'none';
  });

  elements.tabToggleGoogle.addEventListener('click', () => {
    elements.tabToggleGoogle.classList.add('active');
    elements.tabToggleOtp.classList.remove('active');
    elements.otpSection.style.display = 'none';
    elements.googleSection.style.display = 'flex';
  });

  // Step 1: Send Email OTP
  elements.otpRequestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const target = elements.otpTargetInput.value.trim();
    if (!target || !target.includes('@')) {
      alert('Please enter a valid email address.');
      return;
    }

    elements.btnSendOtp.disabled = true;
    elements.btnSendOtp.textContent = 'Sending 6-Digit Email Code...';

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send Email OTP.');
      }

      state.pendingOtpTarget = target;
      elements.otpRequestForm.style.display = 'none';
      elements.otpVerifyForm.style.display = 'flex';

      if (data.deliveryMode === 'live_email') {
        elements.otpBanner.style.display = 'none';
        elements.otpLiveSentBanner.style.display = 'block';
        elements.otpLiveSentBanner.textContent = `📧 A 6-digit verification code has been emailed to ${target}. Check your inbox (or Spam).`;
        clearOtpDigitBoxes();
        elements.otpDigitInputs[0]?.focus();
        showToast(`Verification email sent to ${target}!`);
      } else {
        elements.otpLiveSentBanner.style.display = 'none';
        elements.otpBanner.style.display = 'flex';
        elements.demoOtpDisplay.textContent = data.demoOtp || '------';
        syncOtpDigits(data.demoOtp || '');
        elements.otpDigitInputs[0]?.focus();
        showToast(`Test Mode OTP generated: ${data.demoOtp}`);
      }

      startResendCooldown(data.cooldownSeconds || 45);
    } catch (err) {
      alert(err.message);
    } finally {
      elements.btnSendOtp.disabled = false;
      elements.btnSendOtp.textContent = '📨 Send 6-Digit Email OTP';
    }
  });

  // Step 2: Verify Email OTP
  elements.otpVerifyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    syncOtpDigits();
    const otp = elements.otpCodeInput.value.trim();
    if (otp.length !== 6) {
      alert('Please enter all 6 digits of your verification code.');
      return;
    }

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: state.pendingOtpTarget,
          otp
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Verification failed. Please re-check code.');
      }

      clearInterval(state.resendCountdownTimer);
      saveAuthSession(data.user, data.token);
      updateAuthUI();
      elements.authDialog.close();
      await refreshHistory();

      showToast(`Welcome ${data.user.name}! Successfully signed in.`);
    } catch (err) {
      alert(err.message);
    }
  });

  elements.btnResendOtp.addEventListener('click', () => {
    elements.otpVerifyForm.style.display = 'none';
    elements.otpRequestForm.style.display = 'flex';
    clearOtpDigitBoxes();
    elements.otpTargetInput.focus();
  });

  elements.btnDemoLogin.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Demo login failed.');
      }
      saveAuthSession(data.user, data.token);
      updateAuthUI();
      elements.authDialog.close();
      await refreshHistory();
      showToast('Signed in with Demo Developer Account!');
    } catch (err) {
      alert(err.message);
    }
  });

  elements.btnLogout.addEventListener('click', () => {
    clearInterval(state.resendCountdownTimer);
    saveAuthSession(null, null);
    updateAuthUI();
    elements.authDialog.close();
    elements.otpRequestForm.style.display = 'flex';
    elements.otpVerifyForm.style.display = 'none';
    clearOtpDigitBoxes();
    refreshHistory();
    showToast('Signed out successfully.');
  });
}

// ---------------- Editor & Line Number Gutter ----------------
function setupEditorGutter() {
  const updateGutter = () => {
    const lines = elements.codeInput.value.split('\n');
    const count = lines.length || 1;
    let html = '';
    for (let i = 1; i <= count; i++) {
      html += `<span class="gutter-line" id="ln-${i}">${i}</span>`;
    }
    elements.lineNumbers.innerHTML = html;
    elements.lineCount.textContent = `${count} lines`;
    elements.charCount.textContent = `${elements.codeInput.value.length} chars`;
  };

  elements.codeInput.addEventListener('input', () => {
    updateGutter();
    checkAutoLanguage();
  });
  
  elements.codeInput.addEventListener('scroll', () => {
    elements.lineNumbers.scrollTop = elements.codeInput.scrollTop;
  });

  elements.codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = elements.codeInput.selectionStart;
      const end = elements.codeInput.selectionEnd;
      elements.codeInput.value =
        elements.codeInput.value.substring(0, start) + '  ' + elements.codeInput.value.substring(end);
      elements.codeInput.selectionStart = elements.codeInput.selectionEnd = start + 2;
      updateGutter();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runAnalysis();
    }
  });

  updateGutter();
}

let autoDetectDebounce = null;
function checkAutoLanguage() {
  if (elements.langSelect.value !== 'auto') {
    elements.detectedLangIndicator.style.display = 'none';
    return;
  }
  clearTimeout(autoDetectDebounce);
  autoDetectDebounce = setTimeout(async () => {
    const code = elements.codeInput.value.slice(0, 3000);
    if (!code.trim()) return;
    try {
      const res = await fetch('/api/detect-language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const data = await res.json();
      if (data.success && data.language) {
        elements.detectedLangIndicator.style.display = 'inline-block';
        elements.detectedLangIndicator.textContent = `Auto: ${data.language.toUpperCase()} (${Math.round(data.confidence * 100)}%)`;
        state.activeLanguage = data.language;
      }
    } catch {}
  }, 400);
}

function highlightEditorLine(lineNum) {
  document.querySelectorAll('.gutter-line').forEach(el => el.classList.remove('active-target'));
  const target = document.getElementById(`ln-${lineNum}`);
  if (target) {
    target.classList.add('active-target');
    const lineHeight = 22.4;
    elements.codeInput.scrollTop = (lineNum - 3) * lineHeight;
  }
}

function markErrorLines(diagnostics) {
  document.querySelectorAll('.gutter-line').forEach(el => el.classList.remove('has-error'));
  diagnostics.forEach(diag => {
    if (diag.startLine) {
      const el = document.getElementById(`ln-${diag.startLine}`);
      if (el) el.classList.add('has-error');
    }
  });
}

// ---------------- Presets & File Uploads ----------------
function loadSample(key) {
  const sample = SAMPLES[key];
  if (!sample) return;
  elements.codeInput.value = sample.code;
  elements.langSelect.value = sample.language;
  state.activeLanguage = sample.language;
  elements.codeInput.dispatchEvent(new Event('input'));
}

// ---------------- Mode Switching (Single File vs Project Review) ----------------
function switchMode(mode) {
  state.activeMode = mode;
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href');
    if (mode === 'project' && href === '#project-review') link.classList.add('active');
    else if (mode === 'single' && href === '#workspace') link.classList.add('active');
    else if (href === '#workspace' || href === '#project-review') link.classList.remove('active');
  });

  if (mode === 'single') {
    elements.modeTabSingle.classList.add('active');
    elements.modeTabProject.classList.remove('active');
    elements.singleFileView.style.display = 'grid';
    elements.projectReviewView.style.display = 'none';
  } else {
    elements.modeTabProject.classList.add('active');
    elements.modeTabSingle.classList.remove('active');
    elements.singleFileView.style.display = 'none';
    elements.projectReviewView.style.display = 'block';
  }
}

// ---------------- Event Listeners ----------------
function setupEventListeners() {
  elements.modeTabSingle.addEventListener('click', () => switchMode('single'));
  elements.modeTabProject.addEventListener('click', () => switchMode('project'));

  // Wire top navbar links so clicking "Project Review" actually switches to Project Review mode
  document.querySelectorAll('.nav-link[href="#project-review"]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchMode('project');
      elements.projectReviewView.scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.querySelectorAll('.nav-link[href="#workspace"]').forEach(el => {
    el.addEventListener('click', () => {
      switchMode('single');
    });
  });

  elements.btnJumpProject.addEventListener('click', () => {
    switchMode('project');
    elements.projectReviewView.scrollIntoView({ behavior: 'smooth' });
  });

  elements.btnScan.addEventListener('click', runAnalysis);

  elements.sampleSelect.addEventListener('change', (e) => {
    if (e.target.value) loadSample(e.target.value);
  });

  elements.langSelect.addEventListener('change', (e) => {
    state.activeLanguage = e.target.value;
    if (e.target.value !== 'auto') {
      elements.detectedLangIndicator.style.display = 'none';
    } else {
      checkAutoLanguage();
    }
  });

  // File Upload (Single Source File)
  elements.fileUploadInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      elements.codeInput.value = event.target.result;
      elements.codeInput.dispatchEvent(new Event('input'));
      switchMode('single');
      showToast(`Loaded [${file.name}] into editor!`);
    };
    reader.readAsText(file);
  });

  elements.btnClear.addEventListener('click', () => {
    elements.codeInput.value = '';
    elements.codeInput.dispatchEvent(new Event('input'));
    elements.codeInput.focus();
  });

  elements.btnCopyInput.addEventListener('click', () => {
    navigator.clipboard.writeText(elements.codeInput.value);
    showToast('Source code copied to clipboard!');
  });

  elements.btnFormat.addEventListener('click', () => {
    const lines = elements.codeInput.value.split('\n');
    elements.codeInput.value = lines.map(l => l.trimEnd()).join('\n').trim();
    elements.codeInput.dispatchEvent(new Event('input'));
    showToast('Code cleaned and formatted.');
  });

  // Tab switching
  elements.tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      state.activeTab = tab;
      elements.tabIssues.style.display = tab === 'issues' ? 'block' : 'none';
      elements.tabFixedCode.style.display = tab === 'fixed' ? 'block' : 'none';
      elements.tabReport.style.display = tab === 'report' ? 'block' : 'none';
    });
  });

  // Diff / Clean Toggle
  if (elements.btnViewCleanCode && elements.btnViewDiffCode) {
    elements.btnViewCleanCode.addEventListener('click', () => {
      state.diffViewMode = 'clean';
      elements.btnViewCleanCode.classList.add('btn-primary');
      elements.btnViewDiffCode.classList.remove('btn-primary');
      elements.fixedCodeViewer.style.display = 'block';
      elements.fixedDiffViewer.style.display = 'none';
    });

    elements.btnViewDiffCode.addEventListener('click', () => {
      state.diffViewMode = 'diff';
      elements.btnViewDiffCode.classList.add('btn-primary');
      elements.btnViewCleanCode.classList.remove('btn-primary');
      elements.fixedCodeViewer.style.display = 'none';
      elements.fixedDiffViewer.style.display = 'block';
      renderDiffView(state.currentOriginalCode || elements.codeInput.value, getActiveFixedCode());
    });
  }

  // Copy & Apply Fixed Code
  elements.btnCopyFixed.addEventListener('click', () => {
    const activeFix = getActiveFixedCode();
    if (activeFix) {
      navigator.clipboard.writeText(activeFix);
      showToast('Fixed code copied to clipboard!');
    }
  });

  elements.btnApplyFixed.addEventListener('click', () => {
    const activeFix = getActiveFixedCode();
    if (activeFix) {
      elements.codeInput.value = activeFix;
      elements.codeInput.dispatchEvent(new Event('input'));
      showToast('Applied repaired code into editor!');
    }
  });

  // Report downloads
  elements.btnDownloadPdf.addEventListener('click', () => {
    window.print();
  });

  elements.btnDownloadMd.addEventListener('click', downloadMarkdownReport);

  // History search filter
  elements.historySearch.addEventListener('input', (e) => {
    renderHistoryList(e.target.value.toLowerCase());
  });

  elements.btnClearHistory.addEventListener('click', async () => {
    if (confirm('Clear all your saved analysis history?')) {
      const res = await fetch('/api/history', {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        await refreshHistory();
        showToast('History cleared.');
      } else {
        alert('Failed to clear history.');
      }
    }
  });
}

// ---------------- Project Review (ZIP Upload) Setup ----------------
function setupProjectReview() {
  const dropzone = elements.zipDropzone;
  const input = elements.projectZipInput;

  dropzone.addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON' && !e.target.closest('button')) {
      input.click();
    }
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    });
  });

  dropzone.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files.length) uploadProjectZip(files[0]);
  });

  input.addEventListener('change', (e) => {
    if (e.target.files.length) {
      uploadProjectZip(e.target.files[0]);
      e.target.value = '';
    }
  });

  if (elements.btnResetProjectReview) {
    elements.btnResetProjectReview.addEventListener('click', () => {
      elements.projectReviewResult.style.display = 'none';
      elements.zipDropzone.style.display = 'block';
      input.value = '';
    });
  }
}

async function uploadProjectZip(file) {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    alert('Please upload a valid .zip project archive.');
    return;
  }

  elements.zipDropzone.style.display = 'none';
  elements.projectReviewLoading.style.display = 'flex';
  elements.projectReviewResult.style.display = 'none';
  if (elements.projectReviewProgressStep) {
    elements.projectReviewProgressStep.textContent = 'Uploading & validating ZIP archive...';
  }

  const formData = new FormData();
  formData.append('projectZip', file);
  formData.append('projectName', file.name.replace(/\.zip$/i, ''));

  try {
    const startRes = await fetch('/api/project/review/async', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData
    });

    const startData = await startRes.json();
    if (!startRes.ok || !startData.success) {
      throw new Error(startData.error || 'Failed to upload project ZIP.');
    }

    const jobId = startData.jobId;
    let finalReport = null;

    while (true) {
      await new Promise(r => setTimeout(r, 900));
      const pollRes = await fetch(`/api/project/review/status/${encodeURIComponent(jobId)}`, {
        headers: getAuthHeaders()
      });
      const pollData = await pollRes.json();
      if (!pollRes.ok || !pollData.success) {
        throw new Error(pollData.error || 'Failed to check project review status.');
      }

      if (pollData.progress?.step && elements.projectReviewProgressStep) {
        const pct = pollData.progress.percent ?? 0;
        elements.projectReviewProgressStep.textContent = `${pollData.progress.step} (${pct}%)`;
      }

      if (pollData.status === 'completed') {
        finalReport = pollData.report;
        break;
      }
      if (pollData.status === 'failed') {
        throw new Error(pollData.error || 'Project review failed.');
      }
    }

    state.currentProjectReport = finalReport;
    renderProjectReviewResult(finalReport);
  } catch (err) {
    alert(`Project Review Failed: ${err.message}`);
    elements.zipDropzone.style.display = 'block';
  } finally {
    elements.projectReviewLoading.style.display = 'none';
  }
}

function renderProjectReviewResult(report) {
  elements.projectReviewResult.style.display = 'block';

  elements.projectScore.textContent = `${report.overallScore} / 100`;
  elements.projectScannedFiles.textContent = `${report.scannedFilesCount} / ${report.totalFiles}`;
  elements.projectCriticalIssues.textContent = report.counts?.critical ?? 0;
  elements.projectLanguages.textContent = report.languages?.join(', ').toUpperCase() || 'Standard';

  elements.projectAssessmentVerdict.textContent = `Verdict: ${report.assessmentVerdict} (${report.counts?.total} total findings across ${report.totalLines} lines of code, ${report.skippedFilesCount || 0} ignored files excluded)`;

  // Scanned files table
  const tableRows = (report.scannedFiles || []).map(f => `
    <tr style="border-bottom:1px solid var(--border-subtle);text-align:left;">
      <td style="padding:0.65rem 0.5rem;font-family:var(--font-mono);font-size:0.8rem;color:var(--text-main);word-break:break-word;">${escapeHtml(f.path)}</td>
      <td style="padding:0.65rem 0.5rem;font-size:0.8rem;color:var(--primary);font-weight:700;">${escapeHtml((f.language || 'text').toUpperCase())}</td>
      <td style="padding:0.65rem 0.5rem;font-size:0.8rem;color:var(--text-muted);">${f.lines}</td>
      <td style="padding:0.65rem 0.5rem;font-size:0.8rem;font-weight:700;color:${f.score >= 80 ? 'var(--accent-emerald)' : 'var(--accent-rose)'};">${f.score}</td>
      <td style="padding:0.65rem 0.5rem;font-size:0.8rem;font-weight:700;color:${f.issuesCount > 0 ? 'var(--accent-rose)' : 'var(--accent-emerald)'};">${f.issuesCount}</td>
      <td style="padding:0.65rem 0.5rem;font-size:0.75rem;color:var(--text-dim);">${escapeHtml(f.scanType || 'Audited')}</td>
    </tr>
  `).join('');

  elements.projectScannedTable.innerHTML = `
    <table style="width:100%;border-collapse:collapse;font-size:0.85rem;">
      <thead>
        <tr style="border-bottom:2px solid var(--border-subtle);color:var(--text-muted);font-size:0.75rem;text-transform:uppercase;">
          <th style="padding:0.5rem;">File Path</th>
          <th style="padding:0.5rem;">Language</th>
          <th style="padding:0.5rem;">Lines</th>
          <th style="padding:0.5rem;">Score</th>
          <th style="padding:0.5rem;">Issues</th>
          <th style="padding:0.5rem;">Method</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  `;

  if (elements.projectIssuesList) {
    const diags = report.topDiagnostics || [];
    if (diags.length === 0) {
      elements.projectIssuesList.innerHTML = `
        <div style="padding:1rem;color:var(--accent-emerald);font-weight:700;font-size:0.88rem;">
          ✨ No critical defects or syntax errors detected across scanned project files.
        </div>`;
    } else {
      elements.projectIssuesList.innerHTML = diags.map(d => `
        <div class="issue-item-card sev-${d.severity || 'medium'}">
          <div class="issue-top">
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:0.35rem;min-width:0;">
              <span class="issue-line-badge">${escapeHtml(d.file || 'file')}:${d.startLine || 1}</span>
              <span class="issue-category-name">${escapeHtml(d.title || d.category || 'Defect')}</span>
            </div>
            <span class="metric-chip chip-${d.severity || 'medium'}">${escapeHtml((d.severity || 'medium').toUpperCase())}</span>
          </div>
          <p class="issue-body-msg">${escapeHtml(d.message || '')}</p>
          ${d.suggestedFix ? `<div class="patch-box"><code>${escapeHtml(d.suggestedFix)}</code></div>` : ''}
        </div>
      `).join('');
    }
  }

  elements.projectSecurityObservations.innerHTML = (report.securityObservations || [])
    .map(o => `<li>${escapeHtml(o)}</li>`).join('');

  elements.projectQualityRecommendations.innerHTML = (report.qualityRecommendations || [])
    .map(r => `<li>${escapeHtml(r)}</li>`).join('');
}

// ---------------- Modern Dialog Handlers ----------------
function setupDialogs() {
  elements.btnOpenHistory.addEventListener('click', () => {
    state.sidebarUserToggled = true;
    const isOpen = document.body.classList.contains('sidebar-open');
    setSidebarOpen(!isOpen);
    if (!isOpen) {
      refreshHistory();
      if (state.user && elements.sidebarHistorySearch) {
        setTimeout(() => elements.sidebarHistorySearch.focus(), 120);
      }
    }
  });
  elements.btnCloseHistory.addEventListener('click', () => elements.historyDialog.close());

  elements.btnOpenAuth.addEventListener('click', () => elements.authDialog.showModal());
  elements.userBadge.addEventListener('click', () => elements.authDialog.showModal());
  elements.btnCloseAuth.addEventListener('click', () => elements.authDialog.close());

  [elements.historyDialog, elements.authDialog].forEach(dialog => {
    dialog.addEventListener('click', (e) => {
      const r = dialog.getBoundingClientRect();
      const isOutside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (isOutside) dialog.close();
    });
  });
}

// ---------------- Single File Analysis Execution ----------------
async function runAnalysis() {
  const rawCode = elements.codeInput.value;
  if (!rawCode.trim()) {
    alert('Please enter or paste some code to audit.');
    elements.codeInput.focus();
    return;
  }

  state.currentOriginalCode = rawCode;
  state.rejectedIndices = new Set();

  elements.emptyState.style.display = 'none';
  elements.resultsView.style.display = 'none';
  elements.scannerLoading.style.display = 'flex';
  elements.scanProgressStep.textContent = 'Parsing tokens • Validating syntax • Auditing security vectors';
  elements.btnScan.disabled = true;

  try {
    const payload = {
      code: rawCode,
      language: elements.langSelect.value,
      filename: 'source'
    };

    const lineCount = rawCode.split(/\r\n|\r|\n/).length;
    let analysisResult;

    if (lineCount > 500) {
      // Large file mode (>500 lines up to 20,000 lines): submit async background job & poll progress
      elements.scanProgressStep.textContent = `Submitting ${lineCount} lines to chunked background analyzer...`;
      const startRes = await fetch('/api/analyze/async', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.success) {
        throw new Error(startData.error || 'Failed to start large-file analysis job.');
      }

      const jobId = startData.jobId;
      while (true) {
        await new Promise(r => setTimeout(r, 900));
        const pollRes = await fetch(`/api/analyze/status/${encodeURIComponent(jobId)}`, {
          headers: getAuthHeaders()
        });
        const pollData = await pollRes.json();
        if (!pollRes.ok || !pollData.success) {
          throw new Error(pollData.error || 'Failed to check background analysis progress.');
        }

        if (pollData.progress?.step) {
          const pct = pollData.progress.percent ?? 0;
          elements.scanProgressStep.textContent = `${pollData.progress.step} (${pct}%)`;
        }

        if (pollData.status === 'completed') {
          analysisResult = pollData.analysis;
          state.activeSessionId = pollData.sessionId || null;
          break;
        }
        if (pollData.status === 'failed') {
          throw new Error(pollData.error || 'Large-file analysis job failed.');
        }
      }
    } else {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to complete code audit.');
      }
      analysisResult = data.analysis;
      state.activeSessionId = data.sessionId || null;
    }

    state.currentAnalysis = analysisResult;
    renderAnalysisResults(analysisResult);
    refreshHistory();
  } catch (err) {
    alert(`Error: ${err.message}`);
    elements.emptyState.style.display = 'flex';
  } finally {
    elements.scannerLoading.style.display = 'none';
    elements.btnScan.disabled = false;
  }
}

// ---------------- Auto-Fix & Diff Helpers ----------------
function getActiveFixedCode() {
  const analysis = state.currentAnalysis;
  if (!analysis) return '';
  if (state.rejectedIndices.size === 0) {
    return analysis.fixedCode || state.currentOriginalCode || '';
  }

  // Reconstruct repaired source excluding any user-rejected diagnostics
  const baseCode = state.currentOriginalCode || elements.codeInput.value || '';
  const allLines = baseCode.split(/\r\n|\r|\n/);
  const linesToReplace = new Map();

  (analysis.diagnostics || []).forEach((d, idx) => {
    if (state.rejectedIndices.has(idx)) return;
    if (d.source !== 'system' && d.suggestedFix && d.suggestedFix.trim() && d.startLine >= 1 && d.startLine <= allLines.length) {
      if (!linesToReplace.has(d.startLine)) {
        linesToReplace.set(d.startLine, d.suggestedFix);
      }
    }
  });

  if (linesToReplace.size === 0) return baseCode;

  const fixedLines = [...allLines];
  for (const [lineNum, fix] of linesToReplace.entries()) {
    const idx = lineNum - 1;
    const indentMatch = fixedLines[idx].match(/^\s*/);
    const indent = indentMatch ? indentMatch[0] : '';
    const cleanFix = fix.trim();
    fixedLines[idx] = cleanFix.includes('\n')
      ? cleanFix.split('\n').map(l => indent + l.trimStart()).join('\n')
      : (cleanFix.startsWith(indent) ? cleanFix : `${indent}${cleanFix}`);
  }
  return fixedLines.join('\n');
}

function renderDiffView(origText, fixedText) {
  if (!elements.fixedDiffViewer) return;
  const origLines = String(origText || '').split(/\r\n|\r|\n/);
  const fixedLines = String(fixedText || '').split(/\r\n|\r|\n/);
  const maxLen = Math.max(origLines.length, fixedLines.length);
  const rows = [];

  for (let i = 0; i < maxLen; i++) {
    const o = origLines[i];
    const f = fixedLines[i];
    if (o === f) {
      rows.push(`<div class="diff-line diff-ctx"><span class="diff-ln">${i + 1}</span><span>  ${escapeHtml(o ?? '')}</span></div>`);
    } else {
      if (o !== undefined) {
        rows.push(`<div class="diff-line diff-del"><span class="diff-ln">${i + 1}</span><span>- ${escapeHtml(o)}</span></div>`);
      }
      if (f !== undefined) {
        rows.push(`<div class="diff-line diff-add"><span class="diff-ln">${i + 1}</span><span>+ ${escapeHtml(f)}</span></div>`);
      }
    }
  }

  elements.fixedDiffViewer.innerHTML = rows.join('') || '<div class="diff-line diff-ctx">No differences found.</div>';
}

window.toggleRejectDiagnostic = function(idx) {
  if (state.rejectedIndices.has(idx)) {
    state.rejectedIndices.delete(idx);
    showToast('Suggestion restored.');
  } else {
    state.rejectedIndices.add(idx);
    showToast('Suggestion rejected and excluded from Auto-Fix.');
  }
  if (state.currentAnalysis) {
    renderDiagnosticsCards(state.currentAnalysis.diagnostics || []);
    refreshFixedOutputs();
  }
};

function refreshFixedOutputs() {
  const activeFix = getActiveFixedCode();
  elements.fixedCodeViewer.textContent = activeFix || '// No modified code provided.';
  if (state.diffViewMode === 'diff') {
    renderDiffView(state.currentOriginalCode || elements.codeInput.value, activeFix);
  }
}

function renderDiagnosticsCards(diagnostics) {
  if (diagnostics.length === 0) {
    elements.issuesList.innerHTML = `
      <div style="text-align:center;padding:2.5rem;color:var(--accent-emerald);">
        <div style="font-size:2.5rem;margin-bottom:0.5rem;">✨</div>
        <h3 style="font-size:1.15rem;font-weight:800;">Flawless Execution</h3>
        <p style="font-size:0.85rem;margin-top:0.4rem;color:var(--text-muted);">
          No defects, security vulnerabilities, or style warnings detected in this code block.
        </p>
      </div>`;
    return;
  }

  elements.issuesList.innerHTML = diagnostics.map((diag, idx) => {
    const isRejected = state.rejectedIndices.has(idx);
    return `
      <div class="issue-item-card sev-${diag.severity || 'medium'} ${isRejected ? 'is-rejected' : ''}" data-index="${idx}">
        <div class="issue-top">
          <div style="display:flex;align-items:center;flex-wrap:wrap;gap:0.25rem;">
            <span class="issue-line-badge" onclick="window.highlightEditorLine(${diag.startLine || 1})">
              📍 Line ${diag.startLine || 'General'}${diag.startColumn ? ':' + diag.startColumn : ''}
            </span>
            <span class="issue-category-name">${escapeHtml(diag.title || diag.category || 'Defect')}</span>
          </div>
          <div style="display:flex;align-items:center;gap:0.35rem;">
            <span class="metric-chip chip-${diag.severity || 'medium'}">${(diag.severity || 'medium').toUpperCase()}</span>
          </div>
        </div>
        <p class="issue-body-msg">${escapeHtml(diag.message || '')}</p>
        ${diag.rootCause ? `<div class="issue-why-box"><strong>Root Cause:</strong> ${escapeHtml(diag.rootCause)}</div>` : ''}
        ${diag.suggestedFix ? `
          <div class="patch-box">
            <code>${escapeHtml(diag.suggestedFix)}</code>
            <div class="patch-actions-group">
              <button class="btn btn-sm" onclick="navigator.clipboard.writeText('${escapeJsString(diag.suggestedFix)}');window.showToast('Patch copied to clipboard!');">
                📋 Copy
              </button>
              <button class="btn btn-sm" onclick="window.toggleRejectDiagnostic(${idx})" title="Ignore or restore this suggestion">
                ${isRejected ? '↩️ Restore' : '✕ Reject'}
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

// ---------------- Render Results ----------------
function renderAnalysisResults(analysis) {
  elements.resultsView.style.display = 'flex';

  const score = analysis.score ?? 70;
  elements.scoreNum.textContent = score;
  elements.scoreGauge.className = 'score-circle-meter ' + (score >= 80 ? 'meter-good' : score >= 50 ? 'meter-mid' : 'meter-bad');

  elements.scoreTitle.textContent = score >= 85 ? 'Production Grade Code' : score >= 60 ? 'Defects & Hazards Detected' : 'Critical Logic & Security Flaws';
  elements.scoreSummary.textContent = analysis.summary || 'Code audit completed.';

  const metrics = analysis.metrics || {};
  elements.pillCritical.textContent = `🔴 ${metrics.criticalCount ?? 0} Critical`;
  elements.pillHigh.textContent = `⚠️ ${metrics.highCount ?? 0} High`;
  elements.pillMedium.textContent = `🔷 ${metrics.mediumCount ?? 0} Medium`;
  elements.pillLow.textContent = `ℹ️ ${metrics.lowCount ?? 0} Low`;

  const diagnostics = Array.isArray(analysis.diagnostics) ? analysis.diagnostics : [];
  markErrorLines(diagnostics);
  renderDiagnosticsCards(diagnostics);

  if (elements.fixVerificationBadge) {
    if (analysis.fixVerified) {
      elements.fixVerificationBadge.className = 'metric-chip chip-low';
      elements.fixVerificationBadge.style.color = 'var(--accent-emerald)';
      elements.fixVerificationBadge.textContent = '✓ AST Syntax Verified';
      elements.fixVerificationBadge.title = analysis.fixVerificationNote || '';
    } else {
      elements.fixVerificationBadge.className = 'metric-chip chip-high';
      elements.fixVerificationBadge.textContent = '⚠ Review Before Applying';
      elements.fixVerificationBadge.title = analysis.fixVerificationNote || 'Manual review recommended.';
    }
  }

  refreshFixedOutputs();

  const report = analysis.report || {};
  elements.reportSecurity.textContent = (report.securityObservations || []).join(' ') || 'No critical OWASP vulnerabilities noted.';
  elements.reportPerformance.textContent = (report.performanceObservations || []).join(' ') || 'Algorithmic performance aligns with expected bounds.';

  elements.reportBestPractices.innerHTML = (report.bestPractices || ['Adhere to standard language conventions', 'Add unit test coverage'])
    .map(bp => `<li>${escapeHtml(bp)}</li>`).join('');

  elements.reportRemediation.innerHTML = (report.remediationSteps || ['Review suggestions', 'Apply automated fixes', 'Re-run audit test'])
    .map(st => `<li>${escapeHtml(st)}</li>`).join('');
}

// ---------------- Dashboard & History Management ----------------
function updateDashboardMetrics(history) {
  if (!elements.dashTotalAnalyses) return;
  const total = history.length;
  const totalIssues = history.reduce((sum, item) => sum + (item.diagnosticsCount || item.metrics?.totalIssues || 0), 0);
  const avgScore = total > 0 ? Math.round(history.reduce((sum, item) => sum + (item.score ?? 0), 0) / total) : null;

  elements.dashTotalAnalyses.textContent = total;
  elements.dashTotalIssues.textContent = totalIssues;
  elements.dashAvgScore.textContent = avgScore !== null ? `${avgScore}/100` : '—';

  if (elements.dashRecentLinks) {
    if (total === 0) {
      elements.dashRecentLinks.innerHTML = '<span style="font-size:0.78rem;color:var(--text-dim);">No saved scans yet</span>';
    } else {
      elements.dashRecentLinks.innerHTML = history.slice(0, 4).map(item => `
        <button type="button" class="dash-pill-btn" onclick="window.restoreHistoryItem('${item.id}')" title="${escapeHtml(item.snippet || item.projectName)}">
          ${escapeHtml((item.language || 'code').toUpperCase())} • ${item.score}/100
        </button>
      `).join('');
    }
  }
}

async function refreshHistory() {
  try {
    const res = await fetch('/api/history', { headers: getAuthHeaders() });
    const data = await res.json();
    if (data.success) {
      state.history = data.history || [];
      elements.historyCountBadge.textContent = state.user ? state.history.length : 0;
      updateDashboardMetrics(state.history);
      renderHistoryList('');
      renderSidebarHistory(elements.sidebarHistorySearch?.value?.toLowerCase() || '');
    }
  } catch (err) {
    console.warn('[History] Refresh notice:', err);
  }
}

function getDateBucket(isoStr) {
  if (!isoStr) return 'Earlier';
  const d = new Date(isoStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);

  if (d >= startOfToday) return 'Today';
  if (d >= startOfYesterday) return 'Yesterday';
  return 'Earlier';
}

function getHistoryDisplayTitle(item) {
  if (item.projectName && !['Single File Analysis', 'Large File Audit', 'Untitled', 'Source'].includes(item.projectName)) {
    return item.projectName;
  }
  if (item.snippet) {
    const clean = item.snippet.replace(/^(\/\/|#|\/\*)\s*/, '').trim();
    if (clean) return clean.slice(0, 48);
  }
  return item.summary || `${(item.language || 'code').toUpperCase()} Audit`;
}

function renderSidebarHistory(filterQuery = '') {
  if (!elements.sidebarHistoryList) return;

  if (!state.user) {
    elements.sidebarHistoryList.innerHTML = '';
    if (elements.sidebarTotalLabel) elements.sidebarTotalLabel.textContent = '0 audits';
    return;
  }

  const filtered = state.history.filter(item => {
    if (!filterQuery) return true;
    return (
      (item.snippet && item.snippet.toLowerCase().includes(filterQuery)) ||
      (item.language && item.language.toLowerCase().includes(filterQuery)) ||
      (item.summary && item.summary.toLowerCase().includes(filterQuery)) ||
      (item.projectName && item.projectName.toLowerCase().includes(filterQuery))
    );
  });

  if (elements.sidebarTotalLabel) {
    elements.sidebarTotalLabel.textContent = `${state.history.length} audit${state.history.length === 1 ? '' : 's'}`;
  }

  if (filtered.length === 0) {
    elements.sidebarHistoryList.innerHTML = `
      <div style="text-align:center;padding:2rem 0.75rem;color:var(--text-dim);font-size:0.8rem;line-height:1.5;">
        ${filterQuery ? 'No matching audits found.' : 'No saved audits yet. Run your first code audit to save it here!'}
      </div>`;
    return;
  }

  const buckets = { Today: [], Yesterday: [], Earlier: [] };
  filtered.forEach(item => {
    buckets[getDateBucket(item.createdAt)].push(item);
  });

  const htmlParts = [];
  ['Today', 'Yesterday', 'Earlier'].forEach(groupName => {
    const items = buckets[groupName];
    if (!items.length) return;
    htmlParts.push(`<div class="sidebar-date-group">${groupName}</div>`);
    items.forEach(item => {
      const isActive = state.activeSessionId === item.id;
      const scoreColor = (item.score ?? 100) >= 80 ? 'var(--accent-emerald)' : (item.score ?? 100) >= 55 ? 'var(--accent-amber)' : 'var(--accent-rose)';
      const title = getHistoryDisplayTitle(item);
      htmlParts.push(`
        <div class="sidebar-item ${isActive ? 'is-active' : ''}" onclick="window.restoreHistoryItem('${item.id}')" title="${escapeHtml(item.snippet || title)}">
          <div class="sidebar-item-main">
            <div class="sidebar-item-title">${escapeHtml(title)}</div>
            <div class="sidebar-item-meta">
              <span class="sidebar-lang-pill">${escapeHtml((item.language || 'code').toUpperCase())}</span>
              <span class="sidebar-score-pill" style="color:${scoreColor};">${item.score ?? 100}/100</span>
              <span>•</span>
              <span>${formatDate(item.createdAt)}</span>
            </div>
          </div>
          <button type="button" class="sidebar-item-del" onclick="event.stopPropagation();window.deleteHistoryItem('${item.id}')" title="Delete audit" aria-label="Delete audit">✕</button>
        </div>
      `);
    });
  });

  elements.sidebarHistoryList.innerHTML = htmlParts.join('');
}

function renderHistoryList(filterQuery = '') {
  const filtered = state.history.filter(item => {
    if (!filterQuery) return true;
    return (
      (item.snippet && item.snippet.toLowerCase().includes(filterQuery)) ||
      (item.language && item.language.toLowerCase().includes(filterQuery)) ||
      (item.summary && item.summary.toLowerCase().includes(filterQuery)) ||
      (item.projectName && item.projectName.toLowerCase().includes(filterQuery))
    );
  });

  if (filtered.length === 0) {
    elements.historyItems.innerHTML = `
      <div style="text-align:center;padding:2rem;color:var(--text-dim);font-size:0.85rem;">
        No audit records found.
      </div>`;
    return;
  }

  elements.historyItems.innerHTML = filtered.map(item => `
    <div style="background:var(--bg-surface-subtle);border:1px solid var(--border-subtle);border-radius:10px;padding:0.85rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;">
      <div onclick="window.restoreHistoryItem('${item.id}')" style="cursor:pointer;flex:1;min-width:0;">
        <div style="display:flex;align-items:center;gap:0.5rem;font-size:0.75rem;color:var(--text-dim);margin-bottom:0.25rem;">
          <span style="color:var(--primary);font-weight:800;">${escapeHtml(item.language.toUpperCase())}</span>
          <span>•</span>
          <span>${formatDate(item.createdAt)}</span>
          <span>•</span>
          <span style="color:${item.score >= 80 ? 'var(--accent-emerald)' : 'var(--accent-rose)'};font-weight:700;">
            Score: ${item.score}/100
          </span>
        </div>
        <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${escapeHtml(item.snippet || item.summary || item.projectName || 'Code audit record')}
        </div>
      </div>
      <div style="display:flex;gap:0.35rem;">
        <button class="btn btn-sm btn-primary" onclick="window.restoreHistoryItem('${item.id}')" title="Load into studio">
          Restore
        </button>
        <button class="btn btn-sm" onclick="window.deleteHistoryItem('${item.id}')" title="Delete">
          🗑️
        </button>
      </div>
    </div>
  `).join('');
}

window.restoreHistoryItem = async function(id) {
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success && data.session) {
      const s = data.session;
      state.activeSessionId = s.id || id;
      const loadedCode = s.code || s.snippet || '';
      elements.codeInput.value = loadedCode;
      state.currentOriginalCode = loadedCode;
      state.rejectedIndices = new Set();
      elements.langSelect.value = s.language || 'javascript';
      state.activeLanguage = s.language || 'javascript';
      elements.codeInput.dispatchEvent(new Event('input'));
      
      state.currentAnalysis = {
        score: s.score,
        summary: s.summary,
        metrics: s.metrics,
        diagnostics: s.diagnostics,
        fixedCode: s.fixedCode,
        report: s.report
      };
      switchMode('single');
      renderAnalysisResults(state.currentAnalysis);
      renderSidebarHistory(elements.sidebarHistorySearch?.value?.toLowerCase() || '');
      if (elements.historyDialog.open) elements.historyDialog.close();
      if (window.innerWidth <= 1024) setSidebarOpen(false);
      showToast('Restored saved audit from history!');
    }
  } catch (err) {
    alert('Failed to load history record.');
  }
};

window.deleteHistoryItem = async function(id) {
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      if (state.activeSessionId === id) state.activeSessionId = null;
      await refreshHistory();
      showToast('Record deleted.');
    }
  } catch (err) {
    alert('Failed to delete history item.');
  }
};

// ---------------- Markdown Report Download ----------------
function downloadMarkdownReport() {
  if (!state.currentAnalysis) {
    alert('No active audit to export.');
    return;
  }

  const a = state.currentAnalysis;
  const timestamp = new Date().toLocaleString();
  const md = `# ⚡ Bug Catcher Pro - Enterprise Code Audit Report
**Date:** ${timestamp}  
**Platform:** Bug Catcher Pro V2 Enterprise  
**Overall Code Quality Score:** ${a.score} / 100  
**Language:** ${state.activeLanguage.toUpperCase()}  

---

## Executive Summary
${a.summary}

### Health Metrics
- **Critical Issues:** ${a.metrics?.criticalCount ?? 0}
- **High Severity:** ${a.metrics?.highCount ?? 0}
- **Medium Severity:** ${a.metrics?.mediumCount ?? 0}
- **Low Severity:** ${a.metrics?.lowCount ?? 0}
- **Complexity Assessment:** ${a.metrics?.complexity || 'Moderate'}
- **Security Posture:** ${a.metrics?.securityRating || 'Standard'}

---

## Detailed Line-by-Line Findings
${(a.diagnostics || []).map(i => `
### [Line ${i.startLine || 'N/A'}:${i.startColumn || 1}] ${i.title} (${(i.severity || 'medium').toUpperCase()})
- **Category:** ${i.category}
- **Message:** ${i.message}
- **Root Cause:** ${i.rootCause || 'Potential runtime instability.'}
- **Suggested Patch:**
\`\`\`${state.activeLanguage}
${i.suggestedFix || '// Patch'}
\`\`\`
`).join('\n')}

---

## Security & Best Practices Audit
### AppSec Review
${(a.report?.securityObservations || []).join('\n') || 'No major CVE vulnerabilities detected.'}

### Performance Analysis
${(a.report?.performanceObservations || []).join('\n') || 'Efficiency is within expected parameters.'}

### Recommended Engineering Practices
${(a.report?.bestPractices || []).map(bp => `- ${bp}`).join('\n')}

---

## Zero-Defect Repaired Source Code
\`\`\`${state.activeLanguage}
${a.fixedCode || '// Repaired code'}
\`\`\`

---
*Generated by Bug Catcher Pro — Designed & Developed by Nikhil Kumar Giri (TECH_LORO Innovations)*
`;

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a');
  aEl.href = url;
  aEl.download = `bug-catcher-audit-${Date.now()}.md`;
  aEl.click();
  URL.revokeObjectURL(url);
  showToast('Audit report downloaded as Markdown!');
}

// ---------------- Helper Utilities ----------------
window.highlightEditorLine = highlightEditorLine;

window.showToast = function(msg) {
  const existing = document.getElementById('appToast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'appToast';
  toast.textContent = msg;
  toast.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    background: #ffffff;
    color: #0f172a;
    border: 1px solid var(--primary);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
    padding: 0.85rem 1.4rem;
    border-radius: 12px;
    font-size: 0.88rem;
    font-weight: 700;
    z-index: 9999;
    animation: fadeInToast 0.25s var(--ease-spring);
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
};

function formatDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeJsString(str) {
  if (!str) return '';
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '');
}
