// Strings for the settings module.

export const en: Record<string, string> = {
  "settings.title": "Settings",
  "settings.subtitle": "Configure your LiveKit deployment",
  "settings.general": "General",
  "settings.turn": "TURN / STUN",
  "settings.api": "API",
  "settings.security": "Security",
  "settings.limits": "Limits",
  "settings.recording": "Recording",
  "settings.egress": "Egress",
  "settings.webhooks": "Webhooks",
  "settings.developer": "Developer",

  // Tabs
  "settings.tabs.webhooks": "Webhooks",
  "settings.tabs.environment": "Environment",
  "settings.tabs.tokens": "Access tokens",

  // Connection
  "settings.connection.title": "Server connection",
  "settings.connection.subtitle": "Live status of your LiveKit cluster",
  "settings.connection.test": "Test connection",
  "settings.connection.testing": "Testing...",
  "settings.connection.loading": "Loading configuration…",
  "settings.connection.noUrl": "No URL configured",
  "settings.connection.unhealthy": "Unhealthy",
  "settings.connection.apiKey": "API key",
  "settings.connection.apiSecret": "API secret",
  "settings.connection.activeRooms": "Active rooms",
  "settings.connection.set": "✓ Set",
  "settings.connection.missing": "✗ Missing",
  "settings.connection.rechecked": "Connection re-checked",
  "settings.connection.testFailed": "Failed to test connection",

  // Connection status labels
  "settings.status.connected": "Connected",
  "settings.status.error": "Connection error",
  "settings.status.notConfigured": "Not configured",
  "settings.status.unknown": "Unknown",

  // Webhooks
  "settings.webhooks.title": "Webhook endpoints",
  "settings.webhooks.subtitle": "Point your LiveKit project and SIP provider at these URLs. The SIP endpoint accepts the full call/CRM payload.",
  "settings.webhooks.livekitTitle": "LiveKit events",
  "settings.webhooks.livekitDesc": "room & participant lifecycle, SIP attributes",
  "settings.webhooks.sipTitle": "SIP / call CRM",
  "settings.webhooks.sipDesc": "provider callbacks, transcript, costs, recordings",
  "settings.webhooks.noteEvents": "LiveKit events drive the live calls table (status, numbers, duration).",
  "settings.webhooks.notePayloadPrefix": "Send a",
  "settings.webhooks.notePayloadSuffix": "to the SIP endpoint to see the full documented payload contract (customer, agent, transcript with per-message STT/LLM/TTS cost, recordings, custom fields).",
  "settings.webhooks.urlCopied": "Webhook URL copied",
  "settings.webhooks.copyFailed": "Copy failed",

  // Environment
  "settings.environment.title": "Environment configuration",
  "settings.environment.subtitle": "Read-only — set via environment variables and loaded at boot. Secrets are never exposed here.",
  "settings.environment.notSet": "not set",
  "settings.environment.derivedUrl": "derived from LIVEKIT_URL",
  "settings.environment.auto": "auto",
  "settings.environment.secretSet": "•••• set",
  "settings.environment.changeNotePrefix": "To change these, update your",
  "settings.environment.changeNoteSuffix": "/ deployment secrets and restart the service.",

  // Tokens
  "settings.tokens.title": "Access token generator",
  "settings.tokens.subtitle": "Mint signed LiveKit JWTs for clients, agents, or SIP dialers — including SIP admin/call grants.",
}

export const hi: Record<string, string> = {
  "settings.title": "सेटिंग्स",
  "settings.subtitle": "अपने लाइवकिट परिनियोजन को कॉन्फ़िगर करें",
  "settings.general": "सामान्य",
  "settings.turn": "TURN / STUN",
  "settings.api": "API",
  "settings.security": "सुरक्षा",
  "settings.limits": "सीमाएँ",
  "settings.recording": "रिकॉर्डिंग",
  "settings.egress": "एग्रेस",
  "settings.webhooks": "वेबहुक",
  "settings.developer": "डेवलपर",

  // Tabs
  "settings.tabs.webhooks": "वेबहुक",
  "settings.tabs.environment": "एनवायरनमेंट",
  "settings.tabs.tokens": "एक्सेस टोकन",

  // Connection
  "settings.connection.title": "सर्वर कनेक्शन",
  "settings.connection.subtitle": "आपके लाइवकिट क्लस्टर की लाइव स्थिति",
  "settings.connection.test": "कनेक्शन जाँचें",
  "settings.connection.testing": "जाँच हो रही है...",
  "settings.connection.loading": "कॉन्फ़िगरेशन लोड हो रहा है…",
  "settings.connection.noUrl": "कोई URL कॉन्फ़िगर नहीं है",
  "settings.connection.unhealthy": "अस्वस्थ",
  "settings.connection.apiKey": "API कुंजी",
  "settings.connection.apiSecret": "API सीक्रेट",
  "settings.connection.activeRooms": "सक्रिय रूम",
  "settings.connection.set": "✓ सेट है",
  "settings.connection.missing": "✗ अनुपलब्ध",
  "settings.connection.rechecked": "कनेक्शन फिर से जाँचा गया",
  "settings.connection.testFailed": "कनेक्शन जाँचने में विफल",

  // Connection status labels
  "settings.status.connected": "कनेक्टेड",
  "settings.status.error": "कनेक्शन त्रुटि",
  "settings.status.notConfigured": "कॉन्फ़िगर नहीं है",
  "settings.status.unknown": "अज्ञात",

  // Webhooks
  "settings.webhooks.title": "वेबहुक एंडपॉइंट",
  "settings.webhooks.subtitle": "अपने लाइवकिट प्रोजेक्ट और SIP प्रदाता को इन URL की ओर इंगित करें। SIP एंडपॉइंट पूरा कॉल/CRM पेलोड स्वीकार करता है।",
  "settings.webhooks.livekitTitle": "लाइवकिट इवेंट",
  "settings.webhooks.livekitDesc": "रूम और प्रतिभागी जीवनचक्र, SIP विशेषताएँ",
  "settings.webhooks.sipTitle": "SIP / कॉल CRM",
  "settings.webhooks.sipDesc": "प्रदाता कॉलबैक, ट्रांसक्रिप्ट, लागत, रिकॉर्डिंग",
  "settings.webhooks.noteEvents": "लाइवकिट इवेंट लाइव कॉल तालिका को संचालित करते हैं (स्थिति, नंबर, अवधि)।",
  "settings.webhooks.notePayloadPrefix": "SIP एंडपॉइंट पर एक",
  "settings.webhooks.notePayloadSuffix": "भेजें ताकि पूरा प्रलेखित पेलोड अनुबंध देखा जा सके (ग्राहक, एजेंट, प्रति-संदेश STT/LLM/TTS लागत के साथ ट्रांसक्रिप्ट, रिकॉर्डिंग, कस्टम फ़ील्ड)।",
  "settings.webhooks.urlCopied": "वेबहुक URL कॉपी हो गया",
  "settings.webhooks.copyFailed": "कॉपी विफल",

  // Environment
  "settings.environment.title": "एनवायरनमेंट कॉन्फ़िगरेशन",
  "settings.environment.subtitle": "केवल-पढ़ने योग्य — एनवायरनमेंट वैरिएबल के माध्यम से सेट और बूट पर लोड किया जाता है। सीक्रेट यहाँ कभी उजागर नहीं होते।",
  "settings.environment.notSet": "सेट नहीं है",
  "settings.environment.derivedUrl": "LIVEKIT_URL से प्राप्त",
  "settings.environment.auto": "स्वतः",
  "settings.environment.secretSet": "•••• सेट है",
  "settings.environment.changeNotePrefix": "इन्हें बदलने के लिए, अपनी",
  "settings.environment.changeNoteSuffix": "/ परिनियोजन सीक्रेट अपडेट करें और सेवा को पुनः आरंभ करें।",

  // Tokens
  "settings.tokens.title": "एक्सेस टोकन जनरेटर",
  "settings.tokens.subtitle": "क्लाइंट, एजेंट या SIP डायलर के लिए हस्ताक्षरित लाइवकिट JWT बनाएँ — जिसमें SIP एडमिन/कॉल ग्रांट शामिल हैं।",
}
