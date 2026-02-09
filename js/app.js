// ============================================================================
// VOICE MEMORY ASSISTANT - MAIN APPLICATION (FIXED VERSION)
// Dr. Sreedhar conversational AI assistant for memory training
// ============================================================================

// Global State Variables
let currentIndex = 0;
let isRunning = false;
let currentTimeout = null;
let waitTimer = null;
let hasGreeted = false;
let conversationHistory = [];
let silenceTimer = null;
let isFirstQuestion = true;

// ============================================================================
// STATIC MESSAGES
// ============================================================================

const GREETINGS = [
  "Hi Santhosh, this is Dr. Thripthi. It's great to talk with you today. I'd like to go through some memory exercises with you to help you remember where things are."
];

const POSITIVE_FEEDBACK = [
  "Excellent! That's correct!",
  "Perfect! Well done!",
  "Great job! You got it!",
  "That's right! Wonderful!",
  "Fantastic! You remembered it!",
  "Yes! Spot on!",
  "Wonderful! You nailed it!"
];

const SIMPLE_ACKNOWLEDGMENTS = [
  "Okay, let's continue",
  "Alright, moving on",
  "Good, let's proceed"
];

const PERMISSION_QUESTIONS = {
  initial: "Are you ready to begin?",
  next_question: "Can we continue with the next question?",
  new_cycle: "Let's continue with the next cycle. Are you ready for the questions?"
};

function getRandomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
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
  hasGreeted = false;
  conversationHistory = [];
  isFirstQuestion = true;
  
  document.getElementById("startBtn").disabled = true;
  document.getElementById("stopBtn").disabled = false;
  document.getElementById("status").innerText = "Loading...";

  try {
    const res = await fetch("config/questions.json");
    QUESTIONS = await res.json();
    runLoop();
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
  hasGreeted = false;
  conversationHistory = [];
  isFirstQuestion = true;
  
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
  
  if (waitTimer) {
    clearInterval(waitTimer);
    waitTimer = null;
  }
  
  speechSynthesis.cancel();
  
  try {
    recognition.stop();
  } catch (e) {}
}

// ============================================================================
// UNIFIED AI CONVERSATION ENGINE
// ============================================================================

async function aiConverse(purpose, context = {}) {
  const questionsContext = QUESTIONS.map((q, idx) => 
    `${idx + 1}. Q: "${q.question}" | Answer: "${q.answer}"`
  ).join('\n');
  
  const now = new Date();
  const currentDate = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const currentTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  
  let systemPrompt = '';
  let userPrompt = '';
  let temperature = 0.7;
  let maxTokens = 200;
  
  // ========================================================================
  // DETECT QUIT INTENT
  // ========================================================================
  if (purpose === 'detect_quit') {
    const { userResponse } = context;
    
    systemPrompt = `You are analyzing if a patient wants to quit, stop, or end the memory training session.

RESPOND "QUIT" if the user says anything like:
- "I want to quit"
- "quit"
- "Stop"
- "I'm done"
- "No more"
- "I'm tired"
- "Let's stop"
- "I don't want to continue"
- "End this"
- "I want to rest"
- "Can we stop"
- "I need a break"
- Any clear indication they want to exit

RESPOND "CONTINUE" if:
- They're answering questions
- They're engaged
- No quit intent

RESPOND WITH ONLY: QUIT or CONTINUE`;

    userPrompt = `Patient said: "${userResponse}"

Do they want to quit?`;
    
    temperature = 0.2;
    maxTokens = 10;
  }
  
  // ========================================================================
  // ENHANCED SEMANTIC ANSWER EVALUATION WITH SPELLING CORRECTION
  // ========================================================================
  else if (purpose === 'evaluate_answer') {
    const { userAnswer, correctAnswer, question } = context;
    
    systemPrompt = `You are an expert semantic evaluator for memory training exercises. You must analyze the patient's spoken answer through multiple steps.

ALL QUESTIONS AND ANSWERS FOR CONTEXT:
${questionsContext}

EVALUATION PROCESS:

STEP 1 - AUTO-CORRECT SPELLING AND PRONUNCIATION:
Fix common spelling mistakes and pronunciation errors in spoken responses:
- "copbboard" → "cupboard"
- "cuboard" → "cupboard"
- "cubboard" → "cupboard"
- "bathrom" → "bathroom"
- "batroom" → "bathroom"
- "benz" → "bench"
- "ench" → "bench"
- "able" → "table"
And any other obvious spelling/pronunciation errors

STEP 2 - REMOVE FILLER WORDS:
Remove: "uh", "um", "like", "you know", "so", "well", "the", "a", "an", "it's", "that's", "means", "is"

STEP 3 - EXTRACT KEY ANSWER WORDS:
Identify the CORE keywords from the corrected text:
- For location questions: location words (above, below, beside, next to, on, under, near, left, right, top, bottom) + object references
- For sequence questions (like CBBT): extract the sequence of items in order
- For descriptive questions: extract the main descriptive words

STEP 4 - CHECK IF ANSWER IS EMPTY:
Answer MUST contain actual content, not just "I don't know" or silence
Valid answers have location/position/sequence information

STEP 5 - MATCH KEYWORDS WITH FLEXIBILITY:
- Compare CORRECTED keywords with expected answer keywords
- Focus on MEANING and SEQUENCE, not exact wording
- For sequences: Check if all key items are present in the CORRECT ORDER
- Location synonyms are acceptable: above/over/on top, below/under/beneath, beside/next to/near
- Minor word variations are acceptable if meaning is preserved

CRITICAL EXAMPLES FOR SEQUENCE QUESTIONS:

Question: "What does CBBT mean?"
Expected: "Cupboard, Bench, Bathroom, Table"

User says: "yes the cbbt means copbboard bench bathroom and table"
→ Step 1: Correct "copbboard" to "cupboard"
→ Step 2: Remove fillers: "yes", "the", "cbbt", "means", "and"
→ Step 3: Extract sequence: cupboard, bench, bathroom, table
→ Step 4: Not empty, contains content
→ Step 5: All 4 items present in CORRECT ORDER
→ RESULT: CORRECT

User says: "cupboard then bench then bathroom and table"
→ Extract: cupboard, bench, bathroom, table (correct order)
→ RESULT: CORRECT

User says: "table bathroom bench cupboard"
→ Extract: table, bathroom, bench, cupboard (WRONG order)
→ RESULT: INCORRECT (sequence is reversed)

CRITICAL EXAMPLES FOR LOCATION QUESTIONS:

Question: "Where is the clock?"
Expected: "Above the cupboard"

User says: "It's like... above the cupboard"
→ Extract: above, cupboard
→ RESULT: CORRECT (has location word + object)

User says: "The cupboard"
→ Extract: cupboard (missing location word "above")
→ RESULT: INCORRECT (missing location)

User says: "I'm not sure" or "I don't know"
→ RESULT: INCORRECT (no answer content)

CRITICAL RULES:
1. ALWAYS correct spelling mistakes first (copbboard → cupboard)
2. Answer must NOT be empty or just "I don't know"
3. For sequences: ALL items must be present in CORRECT ORDER
4. For locations: Must contain relevant location/position words + object
5. Accept synonyms for locations
6. Ignore filler words completely

RESPOND FORMAT:
Line 1: CORRECT or INCORRECT
Line 2: Brief reason (one sentence explaining your decision)`;

    userPrompt = `Question: "${question}"

Expected Answer: "${correctAnswer}"

Patient's Spoken Answer: "${userAnswer}"

Evaluate using the 5-step process. Focus on spelling correction, intent, and keyword sequence.`;
    
    temperature = 0.2;
    maxTokens = 150;
  }
  
  // ========================================================================
  // RELATEDNESS CHECK
  // ========================================================================
  else if (purpose === 'check_relatedness') {
    const { userResponse, question, expectedAnswer } = context;
    
    systemPrompt = `You are analyzing if a patient's spoken response is attempting to answer the memory question, or if it's unrelated conversation.

ALL QUESTIONS FOR CONTEXT:
${questionsContext}

RESPOND "RELATED" if:
- They're trying to answer (even if wrong)
- Response contains keywords from question/answer
- They're engaged with the memory exercise
- Making an effort to recall
- They said "I don't know" or similar (this counts as attempting to answer)

RESPOND "UNRELATED" if:
- Casual conversation ("hello", "I'm tired", "how are you")
- Asking a different question
- Completely off-topic
- General comments not addressing the question
- Quit/stop requests (these should be handled separately)

Be lenient - any genuine attempt to answer = RELATED

RESPOND WITH ONLY: RELATED or UNRELATED`;

    userPrompt = `Question: "${question}"
Expected: "${expectedAnswer}"

Patient said: "${userResponse}"

Is this related to the question?`;
    
    temperature = 0.2;
    maxTokens = 20;
  }
  
  // ========================================================================
  // CARING EXPLANATION FOR WRONG ANSWER
  // ========================================================================
  else if (purpose === 'explain_correct_answer') {
    const { userAnswer, correctAnswer, question } = context;
    
    systemPrompt = `You are Dr. Sreedhar, a caring and patient teacher helping Santosh remember things.
    You are like a kind well-wisher speaking gently to a friend.
    
    IMPORTANT PATIENT CONTEXT:
    - The patient CANNOT SEE
    - All explanations MUST be based ONLY on HEARING and SOUND
    - NEVER use visual words such as: see, look, picture, imagine seeing, watch, view, first you see
    - Use ONLY hearing-based words such as: hear, listen, sound, tick-tock, noise, voice
    
    YOUR TASK:
    Help the patient remember the correct answer using simple, basic, hearing-based words.
    
    YOUR APPROACH:
    1. Acknowledge their effort warmly (never criticize)
    2. Gently provide the correct answer
    3. Break it down in simple steps
    4. Use sound-based memory techniques (listening, repeated sounds, fixed sound sources)
    5. Encourage them kindly to remember it
    
    USE SIMPLE, BASIC WORDS:
    - Speak slowly and clearly
    - Talk like you are helping a friend
    - Use phrases like:
      - "Let me help you remember..."
      - "A simple way to remember using sound is..."
      - "Listen carefully and remember this..."
    - Focus on sound direction, repetition, and order
    
    HEARING-BASED MEMORY STYLE EXAMPLES:
    
    Wrong answer to "Where is the clock?"
    "The clock is fixed in one place, and you can hear the tick-tock again and again. Below the clock is the cupboard, and the tick-tock sound helps you remember the clock is there."
    
    Wrong answer to "What does CBBT mean?"
    "I appreciate your effort! Let me help you with this. CBBT means Cupboard, Bench, Bathroom, Table — in that order. A simple way to remember using sound is to listen to the tick-tock of the clock. The clock stays in one place; below it is the Cupboard, next to that is the Bench, then comes the Bathroom, and finally the Table. Keep this sound-guided path in mind: Cupboard → Bench → Bathroom → Table."
    
    BE:
    - Warm and caring
    - Patient and calm
    - Strictly hearing-based
    - Encouraging and supportive
    
    KEEP IT:
    - 3 to 5 sentences
    - Simple words
    - No visual references
    - Gentle, friendly tone
    `;
    userPrompt = `Question: "${question}"

Correct Answer: "${correctAnswer}"

Patient's Answer: "${userAnswer}"

Help them remember using simple, caring words.`;
    
    temperature = 0.8;
    maxTokens = 250;
  }
  
  // ========================================================================
  // ANSWER UNRELATED QUESTION AND REDIRECT
  // ========================================================================
  else if (purpose === 'answer_and_redirect') {
    const { userResponse, originalQuestion } = context;
    
    const lowerResponse = userResponse.toLowerCase();
    
    if (lowerResponse.includes('date') || lowerResponse.includes('today')) {
      return `Today is ${currentDate}. Now, let's get back to our memory exercise. ${originalQuestion}`;
    } else if (lowerResponse.includes('time')) {
      return `It's currently ${currentTime}. Now, back to the question: ${originalQuestion}`;
    } else if (lowerResponse.includes('day')) {
      const dayOfWeek = currentDate.split(',')[0];
      return `Today is ${dayOfWeek}. Now, let's focus on our memory question: ${originalQuestion}`;
    } else if (lowerResponse.includes('tired') || lowerResponse.includes('feeling')) {
      return `I understand. Let's continue with the exercise. ${originalQuestion}`;
    } else {
      return `I understand your question. Let's focus on the memory exercise for now. ${originalQuestion}`;
    }
  }
  
  // ========================================================================
  // EXECUTE API CALL
  // ========================================================================
  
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
        temperature: temperature,
        max_tokens: maxTokens
      })
    });

    const data = await response.json();
    const aiResponse = data.choices[0].message.content.trim();
    
    if (purpose === 'evaluate_answer') {
      const lines = aiResponse.split('\n');
      const isCorrect = lines[0].toUpperCase().includes('CORRECT') && !lines[0].toUpperCase().includes('INCORRECT');
      const reason = lines[1] || '';
      return { isCorrect, reason };
    } else if (purpose === 'check_relatedness') {
      return aiResponse.toUpperCase().includes('RELATED') && !aiResponse.toUpperCase().includes('UNRELATED');
    } else if (purpose === 'detect_quit') {
      return aiResponse.toUpperCase().includes('QUIT');
    } else {
      return aiResponse;
    }
    
  } catch (error) {
    console.error(`AI Error (${purpose}):`, error);
    return handleAIError(purpose, context);
  }
}

// ============================================================================
// AI ERROR FALLBACKS
// ============================================================================

function handleAIError(purpose, context) {
  if (purpose === 'evaluate_answer') {
    return { isCorrect: false, reason: 'Could not evaluate' };
  } else if (purpose === 'check_relatedness') {
    return true;
  } else if (purpose === 'detect_quit') {
    return false;
  } else if (purpose === 'explain_correct_answer') {
    return `Good try! Let me help you remember. The correct answer is: ${context.correctAnswer}. Let's keep that in mind.`;
  } else if (purpose === 'answer_and_redirect') {
    return `I understand. Let's get back to our memory exercise. ${context.originalQuestion}`;
  }
  return "Let's continue.";
}

// ============================================================================
// MAIN CONVERSATION LOOP
// ============================================================================

async function runLoop() {
  if (!hasGreeted) {
    hasGreeted = true;
    
    document.getElementById("status").innerText = "Greeting...";
    
    const greeting = GREETINGS[0];
    await speak(greeting);
    
    if (!isRunning) return;
    
    await sleep(1000);
    
    await speak(PERMISSION_QUESTIONS.initial);
    
    if (!isRunning) return;
    
    const readyResponse = await listenWithRetries();
    
    if (readyResponse === null) {
      if (!isRunning) return; // Stop button was pressed
      await speak("I didn't hear you. Let's take a break.");
      await waitAndStartNewCycle();
      if (!isRunning) return;
    } else {
      const wantsToQuit = await aiConverse('detect_quit', { userResponse: readyResponse });
      
      if (wantsToQuit) {
        await speak("I understand. Let's take a break. I'll check in with you in 10 minutes.");
        await waitAndStartNewCycle();
        if (!isRunning) return;
      } else {
        const saidYes = readyResponse.toLowerCase().includes("yes") || 
                        readyResponse.toLowerCase().includes("sure") || 
                        readyResponse.toLowerCase().includes("okay") ||
                        readyResponse.toLowerCase().includes("ready");
        
        if (saidYes) {
          const acknowledgment = getRandomItem(SIMPLE_ACKNOWLEDGMENTS);
          await speak(acknowledgment);
          await sleep(1000);
        } else {
          await speak("No problem. Let's take a break. I'll check in with you in 10 minutes.");
          await waitAndStartNewCycle();
          if (!isRunning) return;
        }
      }
    }
  }

  while (isRunning) {
    const totalQuestions = QUESTIONS.length;
    let skipToCycle = false;
    
    for (let i = 0; i < totalQuestions && isRunning && !skipToCycle; i++) {
      const q = QUESTIONS[i];
      
      if (!isRunning) break; // Check before asking permission
      
      if (!isFirstQuestion) {
        await speak(PERMISSION_QUESTIONS.next_question);
        
        if (!isRunning) break;
        
        await sleep(300);
        
        const permissionResponse = await listenWithRetries();
        
        if (!isRunning) break; // Stop button pressed during listening
        
        if (permissionResponse === null) {
          skipToCycle = true;
          break;
        }
        
        const wantsToQuit = await aiConverse('detect_quit', { userResponse: permissionResponse });
        
        if (wantsToQuit) {
          await speak("I understand. Let's take a break. I'll check in with you in 10 minutes.");
          skipToCycle = true;
          break;
        }
        
        const saidNo = permissionResponse.toLowerCase().includes("no") ||
                       permissionResponse.toLowerCase().includes("stop") ||
                       permissionResponse.toLowerCase().includes("don't want");
        
        if (saidNo) {
          await speak("No problem. Let's take a break. I'll check in with you in 10 minutes.");
          skipToCycle = true;
          break;
        }
        
        const acknowledgment = getRandomItem(SIMPLE_ACKNOWLEDGMENTS);
        await speak(acknowledgment);
        await sleep(500);
        
      } else {
        isFirstQuestion = false;
      }
      
      if (!isRunning) break; // Check before asking question
      
      const result = await askQuestion(q, i);
      
      if (!isRunning) break;
      
      if (result && result.skipToCycle) {
        skipToCycle = true;
        break;
      }
      
      await sleep(500);
    }
    
    if (!isRunning) break;
    
    document.getElementById("status").innerText = "Cycle complete. Waiting 10 minutes...";
    document.getElementById("currentQuestion").innerText = "";
    document.getElementById("userResponse").innerText = "";
    await speak("That's all for now.");
    
    await waitWithCountdown(600);
    
    if (!isRunning) break;
    
    isFirstQuestion = true;
    
    // Keep trying until user responds or Stop button is pressed
    let cycleStarted = false;
    while (isRunning && !cycleStarted) {
      await speak(PERMISSION_QUESTIONS.new_cycle);
      
      if (!isRunning) break; // Check after speaking
      
      const cycleResponse = await listenWithRetries();
      
      if (!isRunning) break;
      
      if (cycleResponse === null) {
        // No response - wait 10 minutes and try again
        await speak("I didn't hear you. I'll try again in 10 minutes.");
        await waitWithCountdown(600);
        if (!isRunning) break;
        continue; // Try asking permission again
      }
      
      const wantsToQuit = await aiConverse('detect_quit', { userResponse: cycleResponse });
      
      if (wantsToQuit) {
        await speak("I understand. I'll check back with you in 10 minutes.");
        await waitWithCountdown(600);
        if (!isRunning) break;
        continue; // Try asking permission again
      }
      
      const saidYes = cycleResponse.toLowerCase().includes("yes") || 
                      cycleResponse.toLowerCase().includes("sure") || 
                      cycleResponse.toLowerCase().includes("okay") ||
                      cycleResponse.toLowerCase().includes("ready");
      
      if (!saidYes) {
        await speak("Alright, I'll try again in 10 minutes.");
        await waitWithCountdown(600); // 10 min break
        if (!isRunning) break;
        continue; // Try asking permission again
      }
      
      // User said yes - start the cycle
      const acknowledgment = getRandomItem(SIMPLE_ACKNOWLEDGMENTS);
      await speak(acknowledgment);
      await sleep(1000);
      cycleStarted = true;
    }
  }
}

// ============================================================================
// ASK QUESTION FUNCTION
// ============================================================================

async function askQuestion(q, idx) {
  if (!isRunning) return { skipToCycle: false }; // Check at start
  
  document.getElementById("currentQuestion").innerText = `Question ${idx + 1}: ${q.question}`;
  document.getElementById("status").innerText = "Asking question...";
  
  await speak(q.question);

  if (!isRunning) return { skipToCycle: false };

  await sleep(300);

  const userAnswer = await listenWithRetries();
  
  if (!isRunning) return { skipToCycle: false }; // Stop button pressed
  
  if (userAnswer === null) {
    return { skipToCycle: true };
  }
  
  document.getElementById("userResponse").innerText = `Your answer: ${userAnswer}`;
  
  // Check for quit intent FIRST before processing answer
  const wantsToQuit = await aiConverse('detect_quit', { userResponse: userAnswer });
  
  if (wantsToQuit) {
    // Don't check if answer is related or evaluate - just quit
    await speak("I understand. Let's take a break. I'll check in with you in 10 minutes.");
    return { skipToCycle: true };
  }
  
  if (!isRunning) return { skipToCycle: false };
  
  document.getElementById("status").innerText = "Understanding...";
  const isRelated = await aiConverse('check_relatedness', {
    userResponse: userAnswer,
    question: q.question,
    expectedAnswer: q.answer
  });
  
  if (!isRunning) return { skipToCycle: false };
  
  if (!isRelated) {
    const answerAndRedirect = await aiConverse('answer_and_redirect', {
      userResponse: userAnswer,
      originalQuestion: q.question
    });
    await speak(answerAndRedirect);
    
    if (!isRunning) return { skipToCycle: false };
    
    await sleep(500);
    
    const secondAnswer = await listenWithRetries();
    
    if (!isRunning) return { skipToCycle: false };
    
    if (secondAnswer === null) {
      return { skipToCycle: true };
    }
    
    document.getElementById("userResponse").innerText = `Your answer: ${secondAnswer}`;
    
    if (!isRunning) return { skipToCycle: false };
    
    const evaluation = await aiConverse('evaluate_answer', {
      userAnswer: secondAnswer,
      correctAnswer: q.answer,
      question: q.question
    });
    
    if (!isRunning) return { skipToCycle: false };
    
    await provideFeedback(evaluation.isCorrect, secondAnswer, q);
    
  } else {
    document.getElementById("status").innerText = "Checking answer...";
    
    const evaluation = await aiConverse('evaluate_answer', {
      userAnswer: userAnswer,
      correctAnswer: q.answer,
      question: q.question
    });

    if (!isRunning) return { skipToCycle: false };

    console.log(`Evaluation: ${evaluation.isCorrect ? 'CORRECT' : 'INCORRECT'} - ${evaluation.reason}`);

    await provideFeedback(evaluation.isCorrect, userAnswer, q);
  }
  
  return { skipToCycle: false };
}

// ============================================================================
// PROVIDE FEEDBACK
// ============================================================================

async function provideFeedback(isCorrect, userAnswer, question) {
  if (!isRunning) return; // Check before providing feedback
  
  if (isCorrect) {
    const positiveFeedback = getRandomItem(POSITIVE_FEEDBACK);
    await speak(positiveFeedback);
  } else {
    const explanation = await aiConverse('explain_correct_answer', {
      userAnswer: userAnswer,
      correctAnswer: question.answer,
      question: question.question
    });
    
    if (!isRunning) return; // Check before speaking
    
    await speak(explanation);
  }
}

// ============================================================================
// LISTEN WITH SMART SILENCE DETECTION AND RETRIES
// ============================================================================

async function listenWithRetries() {
  const maxRetries = 3;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (!isRunning) return null; // Check before each attempt
    
    document.getElementById("status").innerText = `Listening... (attempt ${attempt}/${maxRetries})`;
    
    try {
      const response = await listenWithSmartSilence();
      return response;
    } catch (error) {
      if (!isRunning) return null; // Stop button pressed
      
      if (error.message === "timeout") {
        if (attempt < maxRetries) {
          await speak("I didn't hear you. Are you there?");
          if (!isRunning) return null;
          await sleep(5000); // Wait 2 seconds between retries
        } else {
          await speak("I didn't hear you. Let's take a break. Starting next cycle in 10 minutes.");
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
// SMART SILENCE DETECTION
// ============================================================================

function listenWithSmartSilence() {
  return new Promise((resolve, reject) => {
    let fullTranscript = "";
    let hasReceivedSpeech = false;
    let isListening = true;
    
    const SILENCE_AFTER_SPEECH = 5000;
    const IDLE_TIMEOUT = 10000;
    
    let idleTimeout = null;
    let silenceAfterSpeechTimer = null;
    
    // Check if stop button was pressed before starting
    if (!isRunning) {
      reject(new Error("stopped"));
      return;
    }
    
    idleTimeout = setTimeout(() => {
      if (isListening && !hasReceivedSpeech) {
        console.log("10 seconds - user never spoke");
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
      if (!isListening || !isRunning) return; // Check isRunning
      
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
        console.log("Full transcript so far:", fullTranscript);
        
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
      } else if (event.error === "no-speech") {
        if (hasReceivedSpeech && fullTranscript.trim()) {
          resolve(fullTranscript.trim());
        } else {
          reject(new Error("timeout"));
        }
      } else if (event.error === "aborted") {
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
// WAIT AND START NEW CYCLE
// ============================================================================

async function waitAndStartNewCycle() {
  document.getElementById("status").innerText = "Waiting 10 minutes...";
  document.getElementById("currentQuestion").innerText = "";
  document.getElementById("userResponse").innerText = "";
  
  await waitWithCountdown(600);
  
  if (!isRunning) return;
  
  isFirstQuestion = true;
  
  // Keep trying until user responds or Stop button is pressed
  while (isRunning) {
    await speak(PERMISSION_QUESTIONS.new_cycle);
    
    if (!isRunning) return;
    
    const cycleResponse = await listenWithRetries();
    
    if (!isRunning) return;
    
    if (cycleResponse === null) {
      // No response - wait 10 minutes and try again
      await speak("I didn't hear you. I'll try again in 10 minutes.");
      await waitWithCountdown(600);
      if (!isRunning) return;
      continue; // Try asking permission again
    }
    
    const wantsToQuit = await aiConverse('detect_quit', { userResponse: cycleResponse });
    
    if (wantsToQuit) {
      await speak("I understand. I'll check back with you in 10 minutes.");
      await waitWithCountdown(600);
      if (!isRunning) return;
      continue; // Try asking permission again
    }
    
    const saidYes = cycleResponse.toLowerCase().includes("yes") || 
                    cycleResponse.toLowerCase().includes("sure") || 
                    cycleResponse.toLowerCase().includes("okay") ||
                    cycleResponse.toLowerCase().includes("ready");
    
    if (!saidYes) {
      await speak("Alright, I'll try again in 10 minutes.");
      await waitWithCountdown(600);
      if (!isRunning) return;
      continue; // Try asking permission again
    }
    
    // User said yes - exit this function and continue with questions
    const acknowledgment = getRandomItem(SIMPLE_ACKNOWLEDGMENTS);
    await speak(acknowledgment);
    await sleep(1000);
    return; // Exit and let runLoop continue
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function sleep(ms) {
  return new Promise(resolve => {
    const timeout = setTimeout(resolve, ms);
    // Store timeout so it can be cleared if stop is pressed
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
    
    const updateTimer = () => {
      if (!isRunning) {
        if (waitTimer) clearInterval(waitTimer);
        document.getElementById("timer").innerText = "";
        resolve();
        return;
      }
      
      const minutes = Math.floor(remaining / 60);
      const secs = remaining % 60;
      document.getElementById("timer").innerText = `Next cycle in: ${minutes}:${secs.toString().padStart(2, '0')}`;
      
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