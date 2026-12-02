const API_BASE = import.meta.env.VITE_API_URL || '';

const TOKEN_KEY = 'cognita_auth_token';
const USER_KEY = 'cognita_auth_user';

export function getStoredAuth() {
  try {
    const localToken = localStorage.getItem(TOKEN_KEY);
    const localUser = localStorage.getItem(USER_KEY);
    if (localToken && localUser) {
      return { token: localToken, user: JSON.parse(localUser), persistent: true };
    }
    const sessionToken = sessionStorage.getItem(TOKEN_KEY);
    const sessionUser = sessionStorage.getItem(USER_KEY);
    if (sessionToken && sessionUser) {
      return { token: sessionToken, user: JSON.parse(sessionUser), persistent: false };
    }
  } catch {
    // Ignore storage read errors
  }
  return { token: null, user: null, persistent: true };
}

export function saveStoredAuth(token, user, keepSignedIn = true) {
  try {
    clearStoredAuth();
    const target = keepSignedIn ? localStorage : sessionStorage;
    target.setItem(TOKEN_KEY, token);
    target.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage write errors
  }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function request(path, options = {}) {
  const { token } = getStoredAuth();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error(
      'Unable to reach the Cognita server. Ensure the backend is running on port 8000.'
    );
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || JSON.stringify(data);
    } catch {
      const txt = await res.text();
      if (txt) detail = txt;
    }
    throw new Error(detail);
  }

  return res.json();
}

export const api = {
  checkHealth: () => request('/health'),

  // Auth
  signup: ({ full_name, email, password }) =>
    request('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name, email, password }),
    }),

  verifyOtp: ({ email, code }) =>
    request('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    }),

  resendOtp: ({ email }) =>
    request('/api/auth/resend-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }),

  login: ({ email, password }) =>
    request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),

  getMe: (explicitToken = null) =>
    request('/api/auth/me', {
      headers: explicitToken ? { Authorization: `Bearer ${explicitToken}` } : {},
    }),

  // Documents & RAG
  listDocuments: (bustCache = false) =>
    request(bustCache ? `/api/documents?_t=${Date.now()}` : '/api/documents', {
      headers: bustCache ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {},
    }),

  ingestFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/ingest', { method: 'POST', body: form });
  },

  ingestText: (title, text) =>
    request('/api/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, text }),
    }),

  retrieveChunks: ({ query, top_k = 4, topic = null }) =>
    request('/api/retrieve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k, topic: topic || null }),
    }),

  // Students & Adaptive Practice
  listStudents: () => request('/api/students'),

  createStudent: (name) =>
    request('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),

  getStudentProfile: (studentId, bustCache = false) =>
    request(
      bustCache
        ? `/api/students/${studentId}/profile?_t=${Date.now()}`
        : `/api/students/${studentId}/profile`,
      {
        headers: bustCache ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {},
      }
    ),

  resetStudentProgress: (studentId) =>
    request(`/api/students/${studentId}/reset`, {
      method: 'POST',
    }),

  suggestTopics: (subject) =>
    request('/api/topics/suggest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject }),
    }),

  generateQuestions: ({
    student_id,
    doc_id,
    topic = null,
    num_questions = 4,
    mode = 'adaptive',
    difficulty_preference = 'auto',
    question_format = 'mixed',
  }) =>
    request('/api/questions/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id,
        doc_id,
        topic: topic || null,
        num_questions,
        mode,
        difficulty_preference,
        question_format,
      }),
    }),

  quickstartTopic: ({
    student_id,
    topic_input,
    num_questions = 4,
    difficulty_preference = 'auto',
    question_format = 'mixed',
    focus_note = null,
  }) =>
    request('/api/topics/quickstart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id,
        topic_input,
        num_questions,
        difficulty_preference,
        question_format,
        focus_note: focus_note || null,
      }),
    }),

  evaluateAnswer: (payload) =>
    request('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  evaluateBatch: ({ student_id, submissions }) =>
    request('/api/evaluate/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id, submissions }),
    }),

  // Interview Preparation (Aptitude 30/50/20, Technical MCQs, HR Voice/Text Coach)
  generateInterviewRound: ({
    student_id,
    round_type = 'aptitude',
    num_questions = 15,
    subjects = null,
  }) =>
    request('/api/interview/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id,
        round_type,
        num_questions,
        subjects: subjects && subjects.length > 0 ? subjects : null,
      }),
    }),

  evaluateHRAnswer: ({
    student_id,
    question_id = null,
    question_text = null,
    topic = 'HR & Behavioral Interview',
    transcript,
    input_mode = 'voice',
    wpm = 0,
    filler_count = 0,
    duration_seconds = 0,
  }) =>
    request('/api/interview/hr-evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id,
        question_id,
        question_text,
        topic,
        transcript,
        input_mode,
        wpm,
        filler_count,
        duration_seconds,
      }),
    }),
};

export const STARTER_LESSONS = [
  {
    id: 'backprop',
    title: 'Backpropagation & Gradient Descent',
    category: 'Deep Learning',
    readTime: '4 min read',
    summary:
      'Empirical risk minimization, learning rate step-size dynamics, the multivariable chain rule, and vanishing gradients.',
    text: `# Backpropagation and Gradient Descent in Neural Networks

Training a deep neural network is formulated as an empirical risk minimization problem. Given a dataset of input-target pairs, the forward pass propagates activations layer by layer through linear transformations and nonlinear activation functions to produce a prediction. A scalar loss function—such as Mean Squared Error (MSE) for regression or Cross-Entropy Loss for classification—measures the discrepancy between the network's prediction and the ground-truth target.

## Gradient Descent and Learning Rate Dynamics

Gradient descent is a first-order iterative optimization algorithm that updates network parameters in the direction opposite to the gradient of the loss function with respect to the parameters: theta_{t+1} = theta_t - eta * grad_theta L(theta_t). Because the gradient points in the direction of steepest local increase of the loss, stepping in the negative gradient direction decreases the loss for a sufficiently small step size.

The hyperparameter eta is the learning rate. If the learning rate is too small, parameter updates are tiny, causing slow convergence and making the optimizer prone to stalling in flat regions. Conversely, if the learning rate is too large, updates overshoot the valley of the loss landscape, causing the loss to oscillate wildly or diverge to infinity. Mini-Batch Stochastic Gradient Descent (SGD) estimates the gradient on small random batches of data, drastically reducing compute cost per step while introducing beneficial gradient noise that helps escape sharp local minima and saddle points.

## Backpropagation and the Multivariable Chain Rule

Backpropagation computes gradients efficiently across millions of weights by applying the multivariable chain rule of calculus backward from the scalar output loss to earlier layers. During the Forward Pass, intermediate pre-activations z^(l) = W^(l) a^(l-1) + b^(l) and activations a^(l) = sigma(z^(l)) are cached in memory because they are needed to evaluate local partial derivatives. During the Backward Pass, starting at the output layer error delta^(L) = dL / dz^(L), each hidden layer's error signal is computed recursively from the layer ahead: delta^(l) = ((W^(l+1))^T delta^(l+1)) * sigma'(z^(l)). Weight gradients are then dL / dW^(l) = delta^(l) (a^(l-1))^T. Error signals flow strictly backward from output to input.

## Vanishing and Exploding Gradients

Saturating activation functions like logistic sigmoid have a maximum derivative of 0.25; multiplying many small derivatives across deep layers causes early-layer gradients to shrink exponentially toward zero (vanishing gradients). Conversely, large singular values in weight matrices cause exploding gradients, mitigated via gradient clipping and He/Xavier initialization. Modern networks use ReLU, residual skip connections, and layer normalization to preserve healthy gradient flow.`,
  },
  {
    id: 'deadlocks',
    title: 'Operating Systems: Deadlocks',
    category: 'Systems & Concurrency',
    readTime: '4 min read',
    summary:
      'Coffman conditions, resource-allocation graphs, Banker’s avoidance algorithm, prevention strategies, and recovery.',
    text: `# Deadlocks in Operating Systems

In a multiprogramming environment, threads compete for a finite number of resources such as mutex locks, memory pages, I/O devices, and database row locks. A deadlock occurs when a set of blocked processes each holds at least one resource and waits to acquire a resource held by another process in the same set, preventing any member from ever making progress.

## The Four Coffman Conditions

A deadlock can arise if and only if all four Coffman conditions hold simultaneously in a system:
1. Mutual Exclusion: At least one resource must be held in a non-shareable mode so only one thread can use it at a time.
2. Hold and Wait: A process must currently hold at least one resource while waiting to acquire additional resources held by other processes.
3. No Preemption: Resources cannot be forcibly taken away from a process; they can only be released voluntarily after the process completes its task.
4. Circular Wait: There exists a closed chain of processes {P0, P1, ..., Pn} such that P0 waits for a resource held by P1, P1 waits for P2, and Pn waits for a resource held by P0.

## Resource-Allocation Graphs (RAG)

Deadlocks can be modeled with directed Resource-Allocation Graphs containing process vertices and resource-type vertices. A request edge P_i -> R_j indicates process P_i is waiting for an instance of resource R_j, whereas an assignment edge R_j -> P_i indicates an instance of R_j is allocated to P_i. If the graph contains no cycles, no process is deadlocked. If every resource type has exactly one instance, a cycle is both necessary and sufficient for deadlock. When resource types have multiple instances, a cycle is necessary but not sufficient.

## Deadlock Prevention, Avoidance, and Recovery

Deadlock Prevention invalidates at least one Coffman condition structurally. In practice, systems most commonly eliminate Circular Wait by imposing a strict global numerical ordering on all lock acquisitions, requiring every thread to acquire locks in increasing order.

Deadlock Avoidance requires processes to declare their maximum resource needs in advance. Dijkstra's Banker's Algorithm dynamically checks every allocation request to ensure the system remains in a Safe State—meaning there exists at least one safe sequence in which all processes can finish without deadlocking. If a system neither prevents nor avoids deadlocks, it runs cycle-detection algorithms periodically and recovers via process termination or resource preemption with state rollback.`,
  },
  {
    id: 'transformers',
    title: 'Transformers & Self-Attention',
    category: 'Natural Language Processing',
    readTime: '4 min read',
    summary:
      'Scaled dot-product attention, Query-Key-Value projections, multi-head subspaces, and positional encodings.',
    text: `# Transformers and Self-Attention Mechanisms

Recurrent Neural Networks (RNNs) and LSTMs process token sequences sequentially step by step, creating a sequential bottleneck that prevents parallelization across sequence length and makes long-range dependencies difficult to retain. The Transformer architecture replaces recurrence entirely with Self-Attention, allowing every token in a sequence to attend directly to every other token in O(1) sequential operations.

## Scaled Dot-Product Attention

Given input token representations packed into matrix X, the model projects each token into three learned linear subspaces: Queries (Q = X W_Q), Keys (K = X W_K), and Values (V = X W_V), where keys and queries have dimension d_k. Scaled Dot-Product Attention computes:
Attention(Q, K, V) = softmax((Q K^T) / sqrt(d_k)) V.

The dot product Q K^T measures pairwise compatibility between every query token and every key token. Dividing by sqrt(d_k) is essential: when d_k is large, unscaled dot products grow large in magnitude, pushing the softmax function into saturated regions where gradients become vanishingly small. In autoregressive language decoders, a causal mask sets upper-triangular future entries to negative infinity prior to softmax so tokens cannot attend to future positions.

## Multi-Head Attention and Positional Encoding

Instead of computing a single attention distribution, Multi-Head Attention projects Q, K, and V into h distinct lower-dimensional heads in parallel. Each head attends to different relational subspaces—for example, one head may track syntactic subject-verb agreement while another resolves coreference pronouns—before concatenating outputs and applying a final output projection W_O.

Because self-attention is permutation-equivariant and contains no built-in notion of token order, Transformers inject sequence order via Positional Encodings (such as sinusoidal frequencies at varying wavelengths or Rotary Position Embeddings, RoPE). Each Transformer block wraps Multi-Head Attention and a position-wise Feed-Forward Network (FFN) with residual connections and Layer Normalization to stabilize deep optimization.`,
  },
];
