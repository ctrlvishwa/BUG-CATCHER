import AdmZip from 'adm-zip';
import { chunkSourceCode, deduplicateDiagnostics } from '../backend/services/analysis/chunker.js';
import { validateSyntax } from '../backend/parsers/syntaxValidator.js';
import { detectLanguage } from '../backend/services/language/detector.js';
import { sendOtpCode, verifyOtpCode } from '../backend/services/authentication/otp.js';
import { signSessionToken, verifySessionToken } from '../backend/services/authentication/session.js';
import {
  saveAnalysisSession,
  fetchUserHistory,
  fetchSessionById,
  deleteSessionById,
  clearUserHistory
} from '../backend/services/history/index.js';
import { extractAndValidateZip } from '../backend/services/project-review/index.js';
import { handleVerifyOtp, handleDemoAuth, handleGoogleAuth } from '../backend/controllers/authController.js';
import { handleGetHistory, handleClearHistory } from '../backend/controllers/historyController.js';
import { optionalAuth } from '../backend/middleware/auth.js';
import { createRateLimiter } from '../backend/middleware/rateLimit.js';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, testName, extraInfo = '') {
  if (condition) {
    console.log(`✅ [PASS] ${testName}`);
    testsPassed++;
  } else {
    console.error(`❌ [FAIL] ${testName} ${extraInfo}`);
    testsFailed++;
  }
}

async function runAllTests() {
  console.log('========================================================');
  console.log('🤖 BUG CATCHER V2 COMPLETE VERIFICATION SUITE');
  console.log('========================================================\n');

  // --- 1. Language Detection across 11+ Languages ---
  console.log('--- 1. Testing Language Detector across 11+ Languages ---');
  const testCases = [
    { code: 'def calculate():\n    return 42', name: 'calc.py', expected: 'python' },
    { code: 'const express = require("express");', name: 'app.js', expected: 'javascript' },
    { code: 'interface User { id: string; }', name: 'types.ts', expected: 'typescript' },
    { code: 'public class Main { public static void main(String[] args) {} }', name: 'Main.java', expected: 'java' },
    { code: '#include <stdio.h>\nint main() { printf("hi"); }', name: 'prog.c', expected: 'c' },
    { code: '#include <iostream>\nint main() { std::cout << 42; }', name: 'app.cpp', expected: 'cpp' },
    { code: 'package main\nimport "fmt"\nfunc main() {}', name: 'main.go', expected: 'go' },
    { code: '<?php echo "Hello World"; ?>', name: 'index.php', expected: 'php' },
    { code: 'using System;\nclass Program { static void Main() {} }', name: 'App.cs', expected: 'csharp' },
    { code: '<!DOCTYPE html><html><body><h1>Title</h1></body></html>', name: 'index.html', expected: 'html' },
    { code: 'body { margin: 0; background-color: #fff; }', name: 'styles.css', expected: 'css' }
  ];

  for (const tc of testCases) {
    const res = detectLanguage(tc.code, tc.name);
    assert(res.language === tc.expected, `Language detection for ${tc.expected} (${tc.name})`);
  }

  // --- 2. Deterministic Syntax & AST Validators (JS + Python + TypeScript) ---
  console.log('\n--- 2. Testing Deterministic Syntax & AST Validators ---');
  const brokenJs = 'function calculate(x) { return x + ; }';
  const brokenJsDiags = validateSyntax(brokenJs, 'javascript');
  assert(brokenJsDiags.length > 0 && brokenJsDiags[0].category === 'syntax_error', 'JS VM AST catches invalid JavaScript syntax');

  const brokenPy = 'def foo(\n  return 1';
  const brokenPyDiags = validateSyntax(brokenPy, 'python');
  assert(brokenPyDiags.length > 0 && brokenPyDiags[0].severity === 'critical', 'Python AST / parser catches Python SyntaxError');

  const cleanPy = 'def clean_func(x):\n    return x + 1\n';
  assert(validateSyntax(cleanPy, 'python').length === 0, 'Python AST produces 0 errors for clean Python');

  const validTs = 'interface User { id: string; }\nconst u: User = { id: "1" };';
  assert(validateSyntax(validTs, 'typescript').length === 0, 'TypeScript interface syntax produces 0 false-positive VM errors');

  const unclosedBrackets = 'function test() { if (true) { console.log("oops"); ';
  assert(validateSyntax(unclosedBrackets, 'javascript').length > 0, 'Bracket stack catches unclosed delimiter blocks');

  // --- 3. Large File Chunking up to 20,000 Lines ---
  console.log('\n--- 3. Testing Boundary-Aware Chunker up to 20,000 Lines ---');
  const lines20k = [];
  for (let i = 1; i <= 20000; i++) {
    lines20k.push(`function fn_${i}() { return ${i}; }`);
  }
  const bigCode = lines20k.join('\n');
  const chunks = chunkSourceCode(bigCode, 320, 30);
  assert(chunks.length >= 60, `Chunker partitioned 20,000 lines into ${chunks.length} chunks`);
  assert(chunks[0].startLine === 1, 'Chunk 0 starts at exact line 1');
  assert(chunks[chunks.length - 1].endLine === 20000, `Final chunk ends at exact line 20000 (got ${chunks[chunks.length - 1].endLine})`);

  const duplicateDiags = [
    { id: '1', startLine: 15, severity: 'critical', title: 'SQLi', message: 'SQL injection' },
    { id: '2', startLine: 15, severity: 'critical', title: 'SQLi', message: 'SQL injection' },
    { id: '3', startLine: 20, severity: 'low', title: 'Lint', message: 'Missing semicolon' }
  ];
  assert(deduplicateDiagnostics(duplicateDiags).length === 2, 'Deduplicator removes duplicate boundary diagnostics');

  // --- 4. 6-Digit Email OTP & Signed HMAC Session Tokens ---
  console.log('\n--- 4. Testing 6-Digit Email OTP & Signed Session Token Security ---');
  const testEmail = 'dev@example.com';
  let otpRes = null;
  try {
    otpRes = await sendOtpCode(testEmail);
    assert(
      otpRes.isEmail === true && (otpRes.deliveryMode === 'live_email' || /^\d{6}$/.test(otpRes.demoOtp)),
      `Email OTP processed via [${otpRes.deliveryMode}]`
    );
    assert(otpRes.cooldownSeconds === 45, '45s resend cooldown returned');
    if (otpRes.deliveryMode === 'live_email') {
      assert(otpRes.demoOtp === undefined, 'Live Email OTP does NOT leak secret code in API response');
    }
  } catch (err) {
    assert(
      /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT/i.test(err.message),
      `Email OTP attempted live SMTP delivery cleanly (offline sandbox: ${err.code || err.message})`
    );
  }

  let badEmailThrew = false;
  try {
    await sendOtpCode('+919259470921');
  } catch {
    badEmailThrew = true;
  }
  assert(badEmailThrew, 'Rejects non-email / phone input cleanly now that Email OTP only is active');

  if (otpRes) {
    let wrongOtpThrew = false;
    try {
      verifyOtpCode(testEmail, '000000');
    } catch (err) {
      wrongOtpThrew = err.message.includes('Invalid 6-digit OTP');
    }
    assert(wrongOtpThrew, 'Rejects invalid OTP with remaining attempts error');
  }

  let demoData = null;
  handleDemoAuth({}, { json(d) { demoData = d; } });
  assert(demoData?.success && demoData?.token && demoData?.user?.isDemo, 'Auth issues explicitly flagged signed token');
  const verifyRespData = demoData;
  const decodedTokenUser = verifySessionToken(verifyRespData.token);
  assert(decodedTokenUser && decodedTokenUser.uid === verifyRespData.user.uid, 'Signed session token verifies cleanly');
  assert(verifySessionToken(verifyRespData.token + 'tampered') === null, 'Tampered bearer token is strictly rejected');

  // Middleware test: Bearer token -> verified req.user; forged uid -> guest fallback
  let mwReq = { headers: { authorization: `Bearer ${verifyRespData.token}` } };
  await optionalAuth(mwReq, {}, () => {});
  assert(mwReq.user && !mwReq.user.isGuest && mwReq.user.uid === verifyRespData.user.uid, 'optionalAuth resolves signed token user');

  let forgedReq = { headers: { authorization: `Bearer ${verifyRespData.user.uid}` } };
  await optionalAuth(forgedReq, {}, () => {});
  assert(forgedReq.user && forgedReq.user.isGuest === true && forgedReq.user.uid === 'guest', 'optionalAuth rejects raw unsigned UID as guest');

  // Google Auth missing GOOGLE_CLIENT_ID safety check
  let googleResStatus = 200;
  await handleGoogleAuth(
    { body: { credential: 'fake.jwt.token' } },
    {
      status(s) { googleResStatus = s; return this; },
      json() { return this; }
    }
  );
  assert(googleResStatus === 503 || googleResStatus === 401 || googleResStatus === 500, 'Google Auth does not simulate login for invalid token');

  // --- 5. Rate Limiter Middleware ---
  console.log('\n--- 5. Testing Sliding-Window Rate Limiter ---');
  const limiter = createRateLimiter({ windowMs: 10000, max: 2 });
  let blockedStatus = 0;
  const mockRateReq = { ip: '10.0.0.99', headers: {}, path: '/test-limit' };
  const mockRateRes = {
    set() {},
    status(s) { blockedStatus = s; return this; },
    json() { return this; }
  };
  let passedCount = 0;
  limiter(mockRateReq, mockRateRes, () => { passedCount++; });
  limiter(mockRateReq, mockRateRes, () => { passedCount++; });
  limiter(mockRateReq, mockRateRes, () => { passedCount++; });
  assert(passedCount === 2 && blockedStatus === 429, 'Rate limiter permits 2 calls and rejects 3rd with HTTP 429');

  // --- 6. History Isolation & Clear History ---
  console.log('\n--- 6. Testing History User Isolation & Clear History ---');
  const userA = verifyRespData.user;
  const userB = { uid: 'usr_other_999', email: 'other@example.com' };

  const savedA = await saveAnalysisSession({
    userId: userA.uid,
    userEmail: userA.email,
    language: 'javascript',
    code: 'const a = 1;',
    score: 90,
    summary: 'User A secret code',
    diagnostics: []
  });

  // User B tries to list or read User A's session
  const histB = await fetchUserHistory({ userId: userB.uid, userEmail: userB.email });
  assert(!histB.some(item => item.id === savedA.id), 'User B history listing does NOT include User A records');

  const crossFetch = await fetchSessionById(savedA.id, userB.uid);
  assert(crossFetch === null, 'User B cannot fetch User A session by ID');

  // Controller ignores spoofed query parameters
  let ctrlHistoryResp = null;
  await handleGetHistory(
    { user: { uid: userB.uid, email: userB.email }, query: { userId: userA.uid, email: userA.email } },
    { json(d) { ctrlHistoryResp = d; }, status() { return this; } }
  );
  assert(ctrlHistoryResp && !ctrlHistoryResp.history.some(h => h.id === savedA.id), 'Controller ignores spoofed req.query.userId/email');

  // User A deletes / clears own history
  let clearResp = null;
  await handleClearHistory(
    { user: { uid: userA.uid, email: userA.email } },
    { json(d) { clearResp = d; }, status() { return this; } }
  );
  assert(clearResp?.success === true && clearResp.removedCount >= 1, 'User A can clear own history via handleClearHistory');

  // --- 7. Project Review ZIP Security ---
  console.log('\n--- 7. Testing Project Review ZIP Extraction & Filters ---');
  const zip = new AdmZip();
  zip.addFile('package.json', Buffer.from(JSON.stringify({ name: 'demo', dependencies: { express: '^4.19.0' } }), 'utf-8'));
  zip.addFile('src/server.js', Buffer.from('const app = require("express")();\n', 'utf-8'));
  zip.addFile('src/calc.py', Buffer.from('def add(a, b): return a + b\n', 'utf-8'));
  zip.addFile('node_modules/pkg/index.js', Buffer.from('// ignored\n', 'utf-8'));
  zip.addFile('__MACOSX/src/._server.js', Buffer.from('mac metadata\n', 'utf-8'));
  zip.addFile('.DS_Store', Buffer.from('mac ds\n', 'utf-8'));
  zip.addFile('.git/config', Buffer.from('// ignored\n', 'utf-8'));
  zip.addFile('assets/logo.png', Buffer.from('mock', 'utf-8'));

  const extracted = extractAndValidateZip(zip.toBuffer());
  assert(extracted.projectFiles.length === 3, `Extracted 3 valid project files, got: ${extracted.projectFiles.length}`);
  assert(extracted.skippedFiles.length >= 5, 'Filtered node_modules, __MACOSX, .DS_Store, .git, and binaries');
  assert(extracted.languages.includes('javascript') && extracted.languages.includes('python'), 'Detected mixed JS + Python project');

  console.log('\n========================================================');
  console.log(`🎉 TEST SUMMARY: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log('========================================================\n');

  if (testsFailed > 0) {
    process.exitCode = 1;
  }
}

runAllTests().catch(err => {
  console.error('Fatal Test Runner Error:', err);
  process.exit(1);
});
