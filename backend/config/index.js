import dotenv from 'dotenv';
dotenv.config();

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  
  // Groq API
  groq: {
    apiKey: process.env.GROQ_API_KEY || '',
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    fallbackModel: 'llama-3.1-8b-instant',
    candidateModels: [
      process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'openai/gpt-oss-20b',
      'llama3-70b-8192'
    ],
    timeoutMs: 45000,
    maxRetries: 2
  },

  // Supabase PostgreSQL
  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    isConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
  },

  // Firebase Authentication (Admin + optional Web Client Phone Auth)
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    isConfigured: Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY)
  },

  firebaseWeb: {
    apiKey: process.env.FIREBASE_WEB_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebaseapp.com` : ''),
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
    isConfigured: Boolean(process.env.FIREBASE_WEB_API_KEY && process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_APP_ID)
  },

  // Real Email OTP Delivery (Gmail SMTP or Resend)
  emailOtp: {
    smtpHost: process.env.SMTP_HOST || (process.env.SMTP_USER?.endsWith('@gmail.com') ? 'smtp.gmail.com' : ''),
    smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@bugcatcher.pro',
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFrom: process.env.RESEND_FROM || 'Bug Catcher Pro <onboarding@resend.dev>',
    get isConfigured() {
      return Boolean((this.smtpHost && this.smtpUser && this.smtpPass) || this.resendApiKey);
    }
  },

  // Real Phone SMS OTP Delivery (Fast2SMS or Twilio)
  smsOtp: {
    fast2smsApiKey: process.env.FAST2SMS_API_KEY || '',
    twilioSid: process.env.TWILIO_ACCOUNT_SID || '',
    twilioToken: process.env.TWILIO_AUTH_TOKEN || '',
    twilioFrom: process.env.TWILIO_PHONE_NUMBER || '',
    get isConfigured() {
      return Boolean(this.fast2smsApiKey || (this.twilioSid && this.twilioToken && this.twilioFrom));
    }
  },

  // Google OAuth Client ID (optional, for client-side Google Identity Services)
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',

  // Limits
  limits: {
    maxSingleFileLines: 20000,
    maxSingleFileChars: 1000000, // ~1MB text
    maxZipFileSize: 25 * 1024 * 1024, // 25MB
    maxZipExtractedFiles: 300,
    maxZipExtractedBytes: 100 * 1024 * 1024, // 100MB
    chunkSizeLines: 320,
    chunkOverlapLines: 30
  }
};
