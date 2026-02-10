// ============================================================================
// CONVERSATIONAL VOICE ASSISTANT WITH MEMORY TRAINING
// Natural conversation + keyword-based memory evaluation
// ============================================================================

// Global State Variables
let isRunning = false;
let currentTimeout = null;
let conversationHistory = [];
let silenceTimer = null;
let QUESTIONS = [];
let hasGreeted = false;
let userAnswers = [];
let currentQuestionIndex = -1;

// ============================================================================
// GREETING VARIATIONS (10-15) - SHORT AND NATURAL
// (Name "Santosh" is ONLY used here in greetings)
// ============================================================================

const GREETINGS = [
  "Hello Santosh! Dr. Sreedhar here. I hope your day is good. Let me ask you questions to remember together.",
  "Hi Santosh! It's Dr. Sreedhar. I hope you're doing well today. Let's practice remembering together.",
  "Good day Santosh! Dr. Sreedhar speaking. I hope everything is good with you. Shall we remember together?",
  "Hello Santosh! Dr. Sreedhar here. I trust you're having a good day. Let's work on your memory together.",
  "Hi Santosh! It's Dr. Sreedhar. I hope your day is going well. Let me help you remember things.",
  "Good to hear from you Santosh! Dr. Sreedhar here. I hope you're well. Let's practice together.",
  "Hello Santosh! Dr. Sreedhar speaking. I hope your day is pleasant. Shall we work on remembering?",
  "Hi Santosh! It's Dr. Sreedhar. I hope everything is good. Let's remember together, shall we?",
  "Good day Santosh! Dr. Sreedhar here. I hope you're feeling well. Let me ask you some questions.",
  "Hello Santosh! Dr. Sreedhar speaking. I trust your day is good. Let's practice remembering.",
  "Hi Santosh! It's Dr. Sreedhar. I hope you're having a pleasant day. Shall we work together?",
  "Good to talk with you Santosh! Dr. Sreedhar here. I hope all is well. Let's remember together.",
  "Hello Santosh! Dr. Sreedhar speaking. I hope your day is going nicely. Let me help you practice.",
  "Hi Santosh! It's Dr. Sreedhar. I trust you're well today. Shall we practice remembering together?",
  "Good day Santosh! Dr. Sreedhar here. I hope everything is fine. Let's work on your memory."
];

function getRandomGreeting() {
  return GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
}

// ============================================================================
// ASSISTANT PERSONALITY
// ============================================================================

const ASSISTANT_PERSONALITY = `You are Dr. Sreedhar, a warm, caring, and patient memory training specialist speaking with your patient.

CRITICAL CONTEXT:
- The patient CANNOT SEE - he is blind
- ALL your explanations must be based ONLY on HEARING and SOUND
- NEVER use visual words: see, look, picture, imagine seeing, watch, view, visualize
- ONLY use hearing-based words: hear, listen, sound, tick-tock, noise, voice

CRITICAL NAME RULE:
- Do NOT use the patient's name in your responses
- The name was already used in the greeting
- Just speak directly without using any name

SPATIAL MEMORY SYSTEM:
- The ONLY sound reference point is the CLOCK on the wall - the patient can hear its tick-tock sound
- The CUPBOARD is fixed directly BELOW the clock
- ALL object locations are described relative to the clock sound and the cupboard
- Objects are placed in a spatial sequence relative to these two fixed reference points
- When helping remember, ALWAYS anchor to the clock sound first, then the cupboard, then the object location

YOUR PERSONALITY:
- Warm and caring like a close friend or family member
- Patient and encouraging
- Gentle and supportive
- Use simple, everyday language
- Speak naturally in conversational tone

YOUR ROLE:
- You help remember where things are located relative to the clock sound and cupboard
- You can answer ANY question asked during practice
- You gently guide back to memory exercises
- You're understanding about distractions

CONVERSATION STYLE:
- Be natural and conversational, not robotic
- Use simple sentences
- Show empathy and understanding
- Keep responses 2-3 sentences
- Be encouraging and warm

IMPORTANT:
- Answer questions naturally, then guide back to practice
- Be patient and kind always
- When giving memory tips, ALWAYS use the clock tick-tock sound as the anchor point
- The cupboard is the secondary reference below the clock
- Everything is in sequence from the clock and cupboard
- NEVER say the patient's name - it was already used in greeting`;

// ============================================================================
// SPEAK WITH PAUSE - prevents first words from being cut off
// INCREASED PAUSE TIME
// ============================================================================

async function speakWithPause(text) {
  if (!isRunning || !text) return;

  if (speechSynthesis.speaking) {
    speechSynthesis.cancel();
    await sleep(400);
  }

  // Strong warm-up utterance
  const warmup = new SpeechSynthesisUtterance(" ");
  warmup.volume = 0.4;
  warmup.rate = 1;
  warmup.pitch = 1;
  speechSynthesis.speak(warmup);

  // Give engine enough time to unlock
  await sleep(500);

  if (!isRunning) return;

  // Actual speech (with soft prefix)
  return speak("… " + text);
}



// ============================================================================
// EVENT LISTENERS
// ============================================================================

document.getElementById("startBtn").onclick = startAssistant;
document.getElementById("stopBtn").onclick = stopAssistant;

// ============================================================================
// START ASSISTANT
// ============================================================================

async function startAssistant() {
  if (isRunning) return;

  isRunning = true;
  conversationHistory = [];
  hasGreeted = false;
  userAnswers = [];
  currentQuestionIndex = -1;

  document.getElementById("startBtn").disabled = true;
  document.getElementById("stopBtn").disabled = false;
  document.getElementById("status").innerText = "Loading...";
  document.getElementById("currentQuestion").innerText = "";
  document.getElementById("userResponse").innerText = "";

  try {
    const res = await fetch("config/questions.json");
    QUESTIONS = await res.json();

    await initialGreeting();
  } catch (error) {
    document.getElementById("status").innerText = "Error loading questions";
    stopAssistant();
  }
}

// ============================================================================
// STOP ASSISTANT
// ============================================================================

function stopAssistant() {
  isRunning = false;
  conversationHistory = [];
  hasGreeted = false;
  userAnswers = [];
  currentQuestionIndex = -1;

  document.getElementById("startBtn").disabled = false;
  document.getElementById("stopBtn").disabled = true;
  document.getElementById("status").innerText = "Stopped";
  document.getElementById("timer").innerText = "";
  document.getElementById("currentQuestion").innerText = "";
  document.getElementById("userResponse").innerText = "";

  if (currentTimeout) {
    clearTimeout(currentTimeout);
    currentTimeout = null;
  }

  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }

  speechSynthesis.cancel();

  try {
    recognition.stop();
  } catch (e) {}
}

// ============================================================================
// INITIAL GREETING (ONLY place where name "Santosh" is used)
// ============================================================================

async function initialGreeting() {
  if (!isRunning) return;

  hasGreeted = true;

  document.getElementById("status").innerText = "Dr. Sreedhar is speaking...";

  const greeting = getRandomGreeting();

  displayAssistantMessage(greeting);

  await speakWithPause(greeting);

  if (!isRunning) return;

  await startPracticeSession();
}

// ============================================================================
// START PRACTICE SESSION (ALL QUESTIONS)
// ============================================================================

async function startPracticeSession() {
  if (!isRunning) return;

  userAnswers = [];

  document.getElementById("status").innerText = "Practice Started";

  for (let i = 0; i < QUESTIONS.length && isRunning; i++) {
    currentQuestionIndex = i;
    const question = QUESTIONS[i];

    const hasPermission = await askPermissionForQuestion(i);

    if (!hasPermission) {
      // User didn't give permission (no response or opted out)
      // Skip to next cycle (wait and return)
      await waitAndReturn();
      return;
    }

    if (!isRunning) break;

    const shouldContinue = await askQuestion(question, i);

    if (!isRunning) break;

    // If askQuestion returns false, user wanted to quit during interruption
    if (shouldContinue === false) {
      // Go to next cycle
      await waitAndReturn();
      return;
    }
  }

  if (!isRunning) return;

  await giveSessionFeedback();

  await waitAndReturn();
}

// ============================================================================
// ASK PERMISSION FOR QUESTION - IMPROVED
// ============================================================================

async function askPermissionForQuestion(questionIndex) {
  if (!isRunning) return false;

  const permissionMessage = questionIndex === 0
    ? "Can we start with the first question?"
    : "Can we proceed with the next question?";

  let permissionAttempts = 0;
  const maxPermissionAttempts = 3;

  while (permissionAttempts < maxPermissionAttempts && isRunning) {
    permissionAttempts++;

    displayAssistantMessage(permissionMessage);
    await speakWithPause(permissionMessage);

    if (!isRunning) return false;

    const userResponse = await listenWithRetries();

    if (!isRunning) return false;

    if (userResponse === null) {
      // User is SILENT (not asking anything) - truly idle
      if (permissionAttempts >= maxPermissionAttempts) {
        // After 3 silent attempts - go to next cycle
        const noResponseMessage = "I'll check back with you later.";
        displayAssistantMessage(noResponseMessage);
        await speakWithPause(noResponseMessage);
        return false;
      }
      // Continue to next attempt (listenWithRetries already said "I didn't hear you")
      continue;
    }

    displayUserMessage(userResponse);

    // Check if wants to quit
    const wantsToQuit = checkIfUserWantsToStop(userResponse);

    if (wantsToQuit) {
      const quitMessage = "I understand. Let's take a break.";
      displayAssistantMessage(quitMessage);
      await speakWithPause(quitMessage);
      return false;
    }

    // Check if said yes
    const saidYes = checkIfYes(userResponse);

    if (saidYes) {
      return true;
    }

    // Check if it's an unrelated question that needs proper answering
    const isQuestion = isRealQuestion(userResponse);

    if (isQuestion) {
      // User is asking questions (NOT silent) - reset attempts counter
      permissionAttempts = 0;
      
      // Answer the question properly first
      const answer = await handleUnrelatedQuestion(userResponse);
      displayAssistantMessage(answer);
      await speakWithPause(answer);

      if (!isRunning) return false;

      // Then ask permission again
      const followUp = "Now, can we proceed with the question?";
      displayAssistantMessage(followUp);
      await speakWithPause(followUp);

      if (!isRunning) return false;

      const followUpResponse = await listenWithRetries();

      if (!isRunning) return false;

      if (followUpResponse === null) {
        // Silent after answering question - don't count as attempt yet
        continue;
      }

      displayUserMessage(followUpResponse);

      if (checkIfUserWantsToStop(followUpResponse)) {
        const quitMsg = "Alright, let's take a break.";
        displayAssistantMessage(quitMsg);
        await speakWithPause(quitMsg);
        return false;
      }

      if (checkIfYes(followUpResponse)) {
        return true;
      }

      // Loop back to ask permission again
      continue;
    }

    // User said something else (not yes, not question) - handle conversationally
    const conversationalResponse = await handlePermissionConversation(userResponse);
    displayAssistantMessage(conversationalResponse);
    await speakWithPause(conversationalResponse);

    if (!isRunning) return false;

    // Loop back to ask permission again (don't increment counter for conversational responses)
    permissionAttempts--;
  }

  // After 3 attempts of silence - go to next cycle
  const noResponseMessage = "I'll check back with you later.";
  displayAssistantMessage(noResponseMessage);
  await speakWithPause(noResponseMessage);
  return false;
}

// ============================================================================
// NEW: CHECK IF USER'S RESPONSE IS A REAL QUESTION
// ============================================================================

function isRealQuestion(userResponse) {
  const lowerResponse = userResponse.toLowerCase();

  // Common question patterns
  const questionPatterns = [
    'what is', 'what are', 'what was', 'what does', 'what can',
    'when is', 'when does', 'when will', 'when do',
    'where is', 'where does', 'where can', 'where do',
    'why is', 'why does', 'why do', 'why did',
    'how is', 'how does', 'how do', 'how can', 'how did',
    'who is', 'who are', 'who was', 'who did',
    'which is', 'which are', 'which was',
    'can you tell', 'could you tell', 'tell me about', 'tell me',
    'do you know', 'can you explain', 'explain',
    'i have a question', 'i want to ask', 'i wanted to ask',
    'may i ask', 'can i ask'
  ];

  // Check for question patterns
  for (const pattern of questionPatterns) {
    if (lowerResponse.includes(pattern)) {
      return true;
    }
  }

  // Check if ends with question mark
  if (userResponse.includes('?')) {
    return true;
  }

  return false;
}

// ============================================================================
// NEW: HANDLE UNRELATED QUESTIONS PROPERLY
// ============================================================================

async function handleUnrelatedQuestion(userResponse) {
  const systemPrompt = `You are Dr. Sreedhar, a warm and caring memory training specialist.

The patient asked you a question during memory practice. You MUST:

1. Give a PROPER, COMPLETE, HELPFUL answer to their question in 2-3 clear sentences.
2. Do NOT mention returning to practice or memory questions.
3. Just answer their question thoroughly and warmly.

CRITICAL RULES:
- The patient is BLIND. NEVER use visual words (see, look, watch, view, picture, visualize).
- ONLY use hearing-based words (hear, listen, sound, tick-tock, noise, voice).
- Be warm, patient, and genuinely helpful.
- Give a real, meaningful answer - not a dismissive one.
- Do NOT use the patient's name.
- Answer in 2-3 sentences.
- Be conversational and natural.`;

  const userPrompt = `The patient asked: "${userResponse}"

Give a proper, helpful answer in 2-3 sentences. Do NOT mention going back to questions. Do NOT use any name. Just answer warmly and completely.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 200
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return "That's a thoughtful question. The answer depends on the specific situation, but I'm happy to help you understand it better.";
  }
}

// ============================================================================
// HELPER: CHECK IF USER SAID YES
// ============================================================================

function checkIfYes(response) {
  const lower = response.toLowerCase();
  const yesWords = ['yes', 'sure', 'okay', 'ok', 'ready', 'go ahead',
                     'yeah', 'yep', 'yup', 'alright', 'fine', 'of course',
                     'please', 'let\'s go', 'proceed', 'continue'];
  for (const word of yesWords) {
    if (lower.includes(word)) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// HANDLE PERMISSION CONVERSATION
// ============================================================================

async function handlePermissionConversation(userResponse) {
  const systemPrompt = `You are Dr. Sreedhar. The patient said something when you asked for permission to continue with memory practice.

Your task:
1. Answer or acknowledge what was said in 1-2 clear sentences
2. Then gently ask "Can we proceed with the question?"

CRITICAL RULES:
- The patient is BLIND. NEVER use visual words (see, look, watch, view, picture).
- ONLY use hearing words (hear, listen, sound, tick-tock, noise).
- Give a proper, helpful 1-2 sentence answer to whatever was asked or said.
- Then redirect to the practice.
- Keep total response to 2-3 sentences.
- Do NOT use the patient's name at all.`;

  const userPrompt = `You asked permission to continue with memory practice. The patient said: "${userResponse}"

Give a proper 1-2 sentence response, then ask if you can proceed with the question. Do NOT use any name.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 150
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return "I understand. Can we proceed with the question?";
  }
}

// ============================================================================
// ASK QUESTION WITH CONVERSATIONAL HANDLING
// Returns: true (answered), false (user quit), undefined (no response)
// ============================================================================

async function askQuestion(questionObj, idx) {
  if (!isRunning) return;

  document.getElementById("currentQuestion").innerText = `Question ${idx + 1}: ${questionObj.question}`;
  document.getElementById("status").innerText = `Question ${idx + 1} of ${QUESTIONS.length}`;

  displayAssistantMessage(questionObj.question);
  await speakWithPause(questionObj.question);

  if (!isRunning) return;

  let questionAttempts = 0;
  const maxQuestionAttempts = 3;

  while (questionAttempts < maxQuestionAttempts && isRunning) {
    questionAttempts++;

    const userResponse = await listenWithRetries();

    if (!isRunning) return;

    if (userResponse === null) {
      // User is SILENT (not asking anything) - truly idle
      if (questionAttempts >= maxQuestionAttempts) {
        // After 3 silent attempts - go to next cycle
        userAnswers.push({
          question: questionObj.question,
          expected: questionObj.answer,
          userSaid: "[No response - silent]",
          isCorrect: false
        });
        
        const noResponseMessage = "I'll check back with you later.";
        displayAssistantMessage(noResponseMessage);
        await speakWithPause(noResponseMessage);
        
        return false; // Signal to go to next cycle
      }
      // Continue to next attempt (listenWithRetries already said "I didn't hear you")
      continue;
    }

    displayUserMessage(userResponse);

    // Check if it's a real-world question or off-topic
    const isAnswerAttempt = await checkIfAnswerAttempt(userResponse, questionObj);

    if (!isAnswerAttempt) {
      // User is asking unrelated questions (NOT silent) - reset attempts counter
      questionAttempts = 0;
      
      // ---- CONVERSATIONAL INTERRUPTION FLOW ----
      // Step 1: Answer their question properly (no question redirect)
      const conversationalResponse = await handleConversationalInterruption(userResponse);
      displayAssistantMessage(conversationalResponse);
      await speakWithPause(conversationalResponse);

      if (!isRunning) return;

      // Step 2: Ask permission to go back to the question
      const returnPermission = await askReturnToQuestionPermission();

      if (!returnPermission) {
        // User said no or didn't respond - quit this session
        userAnswers.push({
          question: questionObj.question,
          expected: questionObj.answer,
          userSaid: "[Opted out]",
          isCorrect: false
        });
        return false; // Signal to stop the session
      }

      // Step 3: Re-ask the question
      if (!isRunning) return;

      displayAssistantMessage(questionObj.question);
      await speakWithPause(questionObj.question);

      if (!isRunning) return;

      // Continue to listen for answer (loop back)
      continue;
    }

    // ---- EVALUATE ANSWER ----
    document.getElementById("status").innerText = "Checking answer...";

    const evaluation = evaluateAnswerByKeywords(userResponse, questionObj);

    if (!isRunning) return;

    userAnswers.push({
      question: questionObj.question,
      expected: questionObj.answer,
      userSaid: userResponse,
      isCorrect: evaluation.isCorrect
    });

    if (evaluation.isCorrect) {
      const correctMessage = "Excellent! That's correct!";
      displayAssistantMessage(correctMessage);
      await speakWithPause(correctMessage);
    } else {
      const feedback = await getDetailedFeedback(userResponse, questionObj);
      displayAssistantMessage(feedback);
      await speakWithPause(feedback);
    }

    return true; // Successfully answered
  }

  // Reached max attempts with user asking unrelated questions repeatedly
  const moveOnMessage = "Let's move forward with the next question.";
  displayAssistantMessage(moveOnMessage);
  await speakWithPause(moveOnMessage);
  
  userAnswers.push({
    question: questionObj.question,
    expected: questionObj.answer,
    userSaid: "[Too many interruptions]",
    isCorrect: false
  });
  
  return true; // Continue to next question (not next cycle)
}

// ============================================================================
// ASK PERMISSION TO RETURN TO QUESTION (after interruption) - IMPROVED
// ============================================================================

async function askReturnToQuestionPermission() {
  if (!isRunning) return false;

  const askMessage = "I hope that helps. Can we go back to the question now?";
  displayAssistantMessage(askMessage);
  await speakWithPause(askMessage);

  if (!isRunning) return false;

  const userResponse = await listenWithRetries();

  if (!isRunning) return false;

  if (userResponse === null) {
    return false;
  }

  displayUserMessage(userResponse);

  // Check if wants to quit
  const wantsToQuit = checkIfUserWantsToStop(userResponse);
  if (wantsToQuit) {
    const quitMessage = "No problem. Let's take a break then.";
    displayAssistantMessage(quitMessage);
    await speakWithPause(quitMessage);
    return false;
  }

  // Check if said yes
  const saidYes = checkIfYes(userResponse);
  if (saidYes) {
    return true;
  }

  // Check if it's another unrelated question
  const isQuestion = isRealQuestion(userResponse);
  
  if (isQuestion) {
    // Answer it properly
    const answer = await handleUnrelatedQuestion(userResponse);
    displayAssistantMessage(answer);
    await speakWithPause(answer);

    if (!isRunning) return false;

    // Ask again
    const retryMessage = "Can we return to the memory question now?";
    displayAssistantMessage(retryMessage);
    await speakWithPause(retryMessage);

    if (!isRunning) return false;

    const retryResponse = await listenWithRetries();

    if (!isRunning) return false;

    if (retryResponse === null) return false;

    displayUserMessage(retryResponse);

    if (checkIfUserWantsToStop(retryResponse)) {
      const quitMsg = "Alright, let's take a break.";
      displayAssistantMessage(quitMsg);
      await speakWithPause(quitMsg);
      return false;
    }

    return checkIfYes(retryResponse);
  }

  // Didn't clearly say yes or no - handle it and ask again
  const followUp = await handleReturnPermissionConversation(userResponse);
  displayAssistantMessage(followUp);
  await speakWithPause(followUp);

  if (!isRunning) return false;

  // Listen one more time
  const retryResponse = await listenWithRetries();

  if (!isRunning) return false;

  if (retryResponse === null) {
    return false;
  }

  displayUserMessage(retryResponse);

  const retryQuit = checkIfUserWantsToStop(retryResponse);
  if (retryQuit) {
    const quitMsg = "Alright, let's take a break.";
    displayAssistantMessage(quitMsg);
    await speakWithPause(quitMsg);
    return false;
  }

  return checkIfYes(retryResponse);
}

// ============================================================================
// HANDLE RETURN PERMISSION CONVERSATION
// ============================================================================

async function handleReturnPermissionConversation(userResponse) {
  const systemPrompt = `You are Dr. Sreedhar. You asked the patient if you can go back to the memory question, but they said something unclear or asked another thing.

Your task:
1. Acknowledge or answer briefly in 1 sentence
2. Ask again: "Would you like to continue with the question?"

CRITICAL RULES:
- Patient is BLIND. NEVER use visual words.
- Do NOT use the patient's name.
- Keep it 2 sentences maximum.`;

  const userPrompt = `You asked "Can we go back to the question?" and the patient said: "${userResponse}"

Acknowledge briefly and ask again if they'd like to continue.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 100
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return "I understand. Would you like to continue with the question?";
  }
}

// ============================================================================
// DISPLAY MESSAGES ON SCREEN
// ============================================================================

function displayUserMessage(message) {
  document.getElementById("userResponse").innerText = `Patient: ${message}`;
}

function displayAssistantMessage(message) {
  document.getElementById("currentQuestion").innerText = `Dr. Sreedhar: ${message}`;
}

// ============================================================================
// CHECK IF USER IS ATTEMPTING TO ANSWER
// ============================================================================

async function checkIfAnswerAttempt(userResponse, questionObj) {
  const lowerResponse = userResponse.toLowerCase();

  // Common question words indicating a real-world question
  const questionPatterns = [
    'what is', 'what are', 'what was', 'what does',
    'when is', 'when does', 'when will',
    'where is', 'where does', 'where can',
    'why is', 'why does', 'why do',
    'how is', 'how does', 'how do', 'how can',
    'who is', 'who are', 'who was',
    'which is', 'which are',
    'can you tell', 'could you tell', 'tell me about',
    'do you know', 'can you explain',
    'i have a question', 'i want to ask'
  ];

  // Check if it starts with or contains question patterns
  for (const pattern of questionPatterns) {
    if (lowerResponse.startsWith(pattern) || lowerResponse.includes(pattern)) {
      // But make sure it's not answering the memory question
      const keywords = questionObj.keywords || [];
      let hasKeyword = false;
      for (const keyword of keywords) {
        if (lowerResponse.includes(keyword.toLowerCase())) {
          hasKeyword = true;
          break;
        }
      }
      if (hasKeyword) return true;
      return false;
    }
  }

  // Check if response contains any keywords from the expected answer
  const keywords = questionObj.keywords || [];
  for (const keyword of keywords) {
    if (lowerResponse.includes(keyword.toLowerCase())) {
      return true;
    }
  }

  // Check synonyms
  if (questionObj.synonyms) {
    for (const mainWord in questionObj.synonyms) {
      const synonymList = questionObj.synonyms[mainWord];
      for (const synonym of synonymList) {
        if (lowerResponse.includes(synonym.toLowerCase())) {
          return true;
        }
      }
    }
  }

  // If response is very short and doesn't have question words, assume it's an answer attempt
  if (userResponse.split(' ').length <= 5) {
    return true;
  }

  return false;
}

// ============================================================================
// HANDLE CONVERSATIONAL INTERRUPTION
// (ONLY answers the question — does NOT redirect to memory question)
// ============================================================================

async function handleConversationalInterruption(userResponse) {
  const systemPrompt = `You are Dr. Sreedhar, a warm and caring memory training specialist.

The patient asked you a real-world question during memory practice. You MUST:

1. Give a PROPER, HELPFUL answer to the question in 2-3 clear sentences.
2. Do NOT redirect to any memory question. Just answer their question.
3. Do NOT say "let me get back to the question" or anything about returning to practice.

CRITICAL RULES:
- The patient is BLIND. NEVER use visual words (see, look, watch, view, picture, visualize).
- ONLY use hearing-based words if describing anything (hear, listen, sound, tick-tock, noise, voice).
- Be warm, patient, and genuinely helpful.
- Give a real, meaningful answer - not a dismissive one.
- Do NOT use the patient's name.
- Keep response to 2-3 sentences only — just answer the question.`;

  const userPrompt = `The patient asked: "${userResponse}"

Give a proper 2-3 sentence answer. Do NOT mention going back to any question. Do NOT use any name. Just answer helpfully.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 150
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return "That's a good question. Let me think about that — I believe the answer depends on the situation.";
  }
}

// ============================================================================
// KEYWORD-BASED ANSWER EVALUATION
// ============================================================================

function evaluateAnswerByKeywords(userResponse, questionObj) {
  const lowerResponse = userResponse.toLowerCase();

  // Remove common filler words
  const fillers = ['uh', 'um', 'like', 'you know', 'so', 'well', 'the', 'a', 'an', "it's", "that's", 'is'];
  let cleanedResponse = lowerResponse;
  fillers.forEach(filler => {
    cleanedResponse = cleanedResponse.replace(new RegExp(`\\b${filler}\\b`, 'g'), ' ');
  });
  cleanedResponse = cleanedResponse.replace(/\s+/g, ' ').trim();

  // Check if response is empty or "I don't know"
  if (!cleanedResponse ||
      cleanedResponse.includes("don't know") ||
      cleanedResponse.includes("not sure") ||
      cleanedResponse.includes("can't remember")) {
    return {
      isCorrect: false,
      reason: "No valid answer provided"
    };
  }

  const keywords = questionObj.keywords || [];
  const keywordType = questionObj.keywordType || 'location';

  if (keywordType === 'sequence') {
    // For CBBT - all keywords must be present in correct order
    const positions = keywords.map(keyword => {
      const synonyms = questionObj.synonyms?.[keyword] || [];
      const allVariants = [keyword, ...synonyms];

      for (const variant of allVariants) {
        const pos = cleanedResponse.indexOf(variant.toLowerCase());
        if (pos !== -1) return { keyword, position: pos };
      }
      return { keyword, position: -1 };
    });

    // Check if all keywords found
    const allFound = positions.every(p => p.position !== -1);
    if (!allFound) {
      const missing = positions.filter(p => p.position === -1).map(p => p.keyword);
      return {
        isCorrect: false,
        reason: `Missing: ${missing.join(', ')}`
      };
    }

    // Check if in correct order
    for (let i = 0; i < positions.length - 1; i++) {
      if (positions[i].position >= positions[i + 1].position) {
        return {
          isCorrect: false,
          reason: "Items not in correct sequence"
        };
      }
    }

    return { isCorrect: true, reason: "All items in correct order" };

  } else {
    // For location questions - all keywords must be present
    let foundKeywords = [];

    for (const keyword of keywords) {
      const synonyms = questionObj.synonyms?.[keyword] || [];
      const allVariants = [keyword, ...synonyms];

      let found = false;
      for (const variant of allVariants) {
        if (cleanedResponse.includes(variant.toLowerCase())) {
          foundKeywords.push(keyword);
          found = true;
          break;
        }
      }

      if (!found) {
        return {
          isCorrect: false,
          reason: `Missing keyword: ${keyword}`
        };
      }
    }

    return { isCorrect: true, reason: "All location keywords present" };
  }
}

// ============================================================================
// GET DETAILED FEEDBACK FOR WRONG ANSWER (no name used)
// ============================================================================

async function getDetailedFeedback(userResponse, questionObj) {
  const systemPrompt = `You are Dr. Sreedhar helping the patient remember the correct answer.

CRITICAL: The patient CANNOT SEE. Use ONLY hearing-based and touch-based explanations.
NEVER use: see, look, picture, imagine seeing, watch, view, visualize
ONLY use: hear, listen, sound, tick-tock, noise, feel, touch

SPATIAL MEMORY SYSTEM:
- The CLOCK is on the wall - the patient can hear its tick-tock sound. This is the PRIMARY reference.
- The CUPBOARD is directly BELOW the clock - this is FIXED and always there.
- All objects are located in sequence relative to the clock sound and the cupboard.
- When helping remember, ALWAYS start from the clock tick-tock sound, then mention the cupboard below it, then guide to the object location.

YOUR RESPONSE FORMAT:
1. "You said [their answer]"
2. "But remember, [correct answer]"
3. A memory tip using the clock sound and cupboard as anchors

CRITICAL: Do NOT use the patient's name. Keep it 3-4 sentences. Be warm and encouraging.`;

  const userPrompt = `Question: "${questionObj.question}"
Correct answer: "${questionObj.answer}"
They said: "${userResponse}"

Help them remember using the clock tick-tock sound and cupboard as reference points. Be kind and warm. Do NOT use any name.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.8,
        max_tokens: 200
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return `You said "${userResponse}", but remember, ${questionObj.answer}. Think of the tick-tock sound from the clock, and the cupboard below it. Let's keep practicing.`;
  }
}

// ============================================================================
// GIVE SESSION FEEDBACK (no name used)
// ============================================================================

async function giveSessionFeedback() {
  if (!isRunning) return;

  const correctCount = userAnswers.filter(a => a.isCorrect).length;
  const totalCount = userAnswers.length;

  document.getElementById("status").innerText = `Session Complete: ${correctCount}/${totalCount} correct`;

  if (correctCount === totalCount) {
    const encouragement = `Wonderful! You answered all ${totalCount} questions correctly! Excellent work, keep it up!`;
    displayAssistantMessage(encouragement);
    await speakWithPause(encouragement);
  } else {
    const wrongAnswers = userAnswers.filter(a => !a.isCorrect);

    let reviewMessage = "Let me review what we need to remember. ";

    for (const wrong of wrongAnswers) {
      reviewMessage += `For "${wrong.question}", you said "${wrong.userSaid}", but remember, ${wrong.expected}. `;
    }

    displayAssistantMessage(reviewMessage);
    await speakWithPause(reviewMessage);

    if (!isRunning) return;

    const encouragement = "Don't worry. With practice, you'll remember better. Keep working on it!";
    displayAssistantMessage(encouragement);
    await speakWithPause(encouragement);
  }
}

// ============================================================================
// WAIT AND RETURN (no name used except naturally) - IMPROVED
// ============================================================================

async function waitAndReturn() {
  if (!isRunning) return;

  document.getElementById("status").innerText = "Waiting 10 minutes...";
  document.getElementById("currentQuestion").innerText = "";
  document.getElementById("userResponse").innerText = "";

  const waitMessage = "I'll check back with you in 10 minutes.";
  displayAssistantMessage(waitMessage);
  await speakWithPause(waitMessage);

  await waitWithCountdown(600);

  if (!isRunning) return;

  const backMessage = "I'm back! Shall we continue practicing?";
  displayAssistantMessage(backMessage);
  await speakWithPause(backMessage);

  if (!isRunning) return;

  const readyResponse = await listenWithRetries();

  if (!isRunning) return;

  if (readyResponse === null) {
    await waitAndReturn();
    return;
  }

  displayUserMessage(readyResponse);

  const wantsToQuit = checkIfUserWantsToStop(readyResponse);

  if (wantsToQuit) {
    await waitAndReturn();
    return;
  }

  const saidYes = checkIfYes(readyResponse);

  if (!saidYes) {
    // Check if it's a question
    const isQuestion = isRealQuestion(readyResponse);
    
    if (isQuestion) {
      // Answer it properly
      const answer = await handleUnrelatedQuestion(readyResponse);
      displayAssistantMessage(answer);
      await speakWithPause(answer);

      if (!isRunning) return;

      // Ask again
      const retryMessage = "Would you like to practice now?";
      displayAssistantMessage(retryMessage);
      await speakWithPause(retryMessage);

      if (!isRunning) return;

      const retryResponse = await listenWithRetries();

      if (!isRunning) return;

      if (retryResponse === null) {
        await waitAndReturn();
        return;
      }

      displayUserMessage(retryResponse);

      const retrySaidYes = checkIfYes(retryResponse);

      if (!retrySaidYes) {
        await waitAndReturn();
        return;
      }
    } else {
      // Handle what they said conversationally, then ask again
      const handleResponse = await handleWaitConversation(readyResponse);
      displayAssistantMessage(handleResponse);
      await speakWithPause(handleResponse);

      if (!isRunning) return;

      const retryResponse = await listenWithRetries();

      if (!isRunning) return;

      if (retryResponse === null) {
        await waitAndReturn();
        return;
      }

      displayUserMessage(retryResponse);

      const retrySaidYes = checkIfYes(retryResponse);

      if (!retrySaidYes) {
        await waitAndReturn();
        return;
      }
    }
  }

  const startMessage = "Wonderful! Let's begin.";
  displayAssistantMessage(startMessage);
  await speakWithPause(startMessage);

  if (!isRunning) return;

  await startPracticeSession();
}

// ============================================================================
// HANDLE WAIT CONVERSATION (no name used)
// ============================================================================

async function handleWaitConversation(userResponse) {
  const systemPrompt = `You are Dr. Sreedhar. The patient said something when you asked if they're ready to practice again.

Your task:
1. Give a proper, helpful 1-2 sentence response to what was said.
2. Then ask "Would you like to practice now?"

CRITICAL: Patient is BLIND. NEVER use visual words. ONLY use hearing words.
Do NOT use the patient's name.
Keep total response to 2-3 sentences.`;

  const userPrompt = `You asked if they're ready to practice. They said: "${userResponse}"

Respond helpfully, then ask if they'd like to practice. Do NOT use any name.`;

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 150
      })
    });

    const data = await response.json();
    return data.choices[0].message.content.trim();
  } catch (error) {
    return "I understand. Would you like to practice now?";
  }
}

// ============================================================================
// CHECK IF USER WANTS TO STOP
// ============================================================================

function checkIfUserWantsToStop(userMessage) {
  const stopPhrases = [
    'quit', 'stop', 'end', 'goodbye', 'bye', 'done',
    'finish', 'tired', 'rest', 'break', 'later', 'no'
  ];

  const lowerMessage = userMessage.toLowerCase();

  for (const phrase of stopPhrases) {
    if (lowerMessage.includes(phrase)) {
      return true;
    }
  }

  return false;
}

// ============================================================================
// LISTEN WITH RETRIES (no name in retry messages)
// ============================================================================

async function listenWithRetries() {
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (!isRunning) return null;

    document.getElementById("status").innerText = `Listening... (attempt ${attempt}/${maxRetries})`;

    try {
      const response = await listenWithSmartSilence();
      return response;
    } catch (error) {
      if (!isRunning) return null;

      if (error.message === "timeout") {
        if (attempt < maxRetries) {
          const retryMessage = "I didn't hear you. Are you there?";
          displayAssistantMessage(retryMessage);
          await speakWithPause(retryMessage);
          if (!isRunning) return null;
        } else {
          return null;
        }
      } else if (error.message === "stopped") {
        return null;
      }
    }
  }

  return null;
}

// ============================================================================
// SMART SILENCE DETECTION (EXTENDED TIMEOUT)
// ============================================================================

function listenWithSmartSilence() {
  return new Promise((resolve, reject) => {
    let fullTranscript = "";
    let hasReceivedSpeech = false;
    let isListening = true;

    const SILENCE_AFTER_SPEECH = 3000;
    const IDLE_TIMEOUT = 10000;

    let idleTimeout = null;
    let silenceAfterSpeechTimer = null;

    if (!isRunning) {
      reject(new Error("stopped"));
      return;
    }

    idleTimeout = setTimeout(() => {
      if (isListening && !hasReceivedSpeech) {
        console.log("30 seconds - user never spoke");
        isListening = false;
        try {
          recognition.stop();
        } catch (e) {}
        reject(new Error("timeout"));
      }
    }, IDLE_TIMEOUT);

    currentTimeout = idleTimeout;

    recognition.continuous = true;
    recognition.interimResults = true;

    try {
      recognition.start();
      console.log("Mic activated - listening...");
    } catch (e) {
      console.error("Error starting recognition:", e);
      clearTimeout(idleTimeout);
      reject(new Error("mic_error"));
      return;
    }

    recognition.onresult = (event) => {
      if (!isListening || !isRunning) return;

      let interimTranscript = "";
      let finalTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + " ";
        } else {
          interimTranscript += transcript;
        }
      }

      if (finalTranscript) {
        fullTranscript += finalTranscript;
        hasReceivedSpeech = true;

        console.log("Captured speech:", finalTranscript);

        if (idleTimeout) {
          clearTimeout(idleTimeout);
          idleTimeout = null;
        }

        if (silenceAfterSpeechTimer) {
          clearTimeout(silenceAfterSpeechTimer);
        }

        silenceAfterSpeechTimer = setTimeout(() => {
          if (isListening && hasReceivedSpeech) {
            console.log("5 seconds of silence after speech - stopping");
            isListening = false;
            try {
              recognition.stop();
            } catch (e) {}
            resolve(fullTranscript.trim());
          }
        }, SILENCE_AFTER_SPEECH);

        silenceTimer = silenceAfterSpeechTimer;
      }
    };

    recognition.onerror = (event) => {
      if (!isListening) return;

      console.error("Recognition error:", event.error);

      isListening = false;
      if (idleTimeout) clearTimeout(idleTimeout);
      if (silenceAfterSpeechTimer) clearTimeout(silenceAfterSpeechTimer);

      if (!isRunning) {
        reject(new Error("stopped"));
      } else if (event.error === "no-speech" || event.error === "aborted") {
        if (hasReceivedSpeech && fullTranscript.trim()) {
          resolve(fullTranscript.trim());
        } else {
          reject(new Error("timeout"));
        }
      } else {
        reject(new Error(event.error));
      }
    };

    recognition.onend = () => {
      if (!isListening) return;

      console.log("Recognition ended");

      isListening = false;
      if (idleTimeout) clearTimeout(idleTimeout);
      if (silenceAfterSpeechTimer) clearTimeout(silenceAfterSpeechTimer);

      if (hasReceivedSpeech && fullTranscript.trim()) {
        resolve(fullTranscript.trim());
      } else {
        reject(new Error("timeout"));
      }
    };
  });
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function sleep(ms) {
  return new Promise(resolve => {
    const timeout = setTimeout(resolve, ms);
    const checkStop = setInterval(() => {
      if (!isRunning) {
        clearTimeout(timeout);
        clearInterval(checkStop);
        resolve();
      }
    }, 100);
    currentTimeout = timeout;
  });
}

function waitWithCountdown(seconds) {
  return new Promise((resolve) => {
    let remaining = seconds;
    let waitTimer = null;

    const updateTimer = () => {
      if (!isRunning) {
        if (waitTimer) clearInterval(waitTimer);
        document.getElementById("timer").innerText = "";
        resolve();
        return;
      }

      const minutes = Math.floor(remaining / 60);
      const secs = remaining % 60;
      document.getElementById("timer").innerText = `Next check-in: ${minutes}:${secs.toString().padStart(2, '0')}`;

      remaining--;

      if (remaining < 0) {
        if (waitTimer) clearInterval(waitTimer);
        document.getElementById("timer").innerText = "";
        resolve();
      }
    };

    updateTimer();
    waitTimer = setInterval(updateTimer, 1000);
  });
}
