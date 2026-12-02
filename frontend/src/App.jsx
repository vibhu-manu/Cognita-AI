import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, getStoredAuth, saveStoredAuth, clearStoredAuth } from './api';
import LandingPage from './components/LandingPage';
import AuthPage from './components/AuthPage';
import TopBar from './components/TopBar';
import DomainHub from './components/DomainHub';
import InterviewPrepTab from './components/InterviewPrepTab';
import ExamPrepTab from './components/ExamPrepTab';
import ProgressMasteryTab from './components/ProgressMasteryTab';

export default function App() {
  const [view, setView] = useState('landing');
  const [authInitialMode, setAuthInitialMode] = useState('signin');
  const [restoringSession, setRestoringSession] = useState(true);

  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState('hub');
  const [interviewRound, setInterviewRound] = useState('aptitude');
  const [backendHealthy, setBackendHealthy] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [autoLoadSampleSignal, setAutoLoadSampleSignal] = useState(0);
  const [pendingSampleAfterAuth, setPendingSampleAfterAuth] = useState(false);

  const [analyticsRefresh, setAnalyticsRefresh] = useState(0);
  const [pendingPracticeRequest, setPendingPracticeRequest] = useState(null);

  const pingHealth = useCallback(async () => {
    try {
      const res = await api.checkHealth();
      setBackendHealthy(res.status === 'ok');
    } catch {
      setBackendHealthy(false);
    }
  }, []);

  const loadDocuments = useCallback(
    async (preferDocId = null, bustCache = false) => {
      try {
        const docs = await api.listDocuments(bustCache);
        setDocuments(docs);
        if (preferDocId) {
          setSelectedDocId(preferDocId);
        } else if (docs.length > 0 && !selectedDocId) {
          setSelectedDocId(docs[0].id);
        }
      } catch {
        // Backend may still be starting
      }
    },
    [selectedDocId]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      pingHealth();
      loadDocuments();
      const stored = getStoredAuth();
      if (stored.token) {
        try {
          const res = await api.getMe(stored.token);
          if (mounted && res.user) {
            setCurrentUser(res.user);
            saveStoredAuth(stored.token, res.user, stored.persistent);
            setView('workspace');
          }
        } catch {
          clearStoredAuth();
        }
      }
      if (mounted) setRestoringSession(false);
    })();

    const timer = setInterval(pingHealth, 15000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthenticated = (token, user, keepSignedIn) => {
    saveStoredAuth(token, user, keepSignedIn);
    setCurrentUser(user);
    loadDocuments();
    setView('workspace');
    if (pendingSampleAfterAuth) {
      setPendingSampleAfterAuth(false);
      setActiveTab('exam');
      setAutoLoadSampleSignal((n) => n + 1);
    } else {
      setActiveTab('hub');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = () => {
    clearStoredAuth();
    setCurrentUser(null);
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartLearning = () => {
    if (currentUser) {
      setActiveTab('hub');
      setView('workspace');
    } else {
      setAuthInitialMode('signup');
      setView('auth');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignInClick = () => {
    if (currentUser) {
      setActiveTab('hub');
      setView('workspace');
    } else {
      setAuthInitialMode('signin');
      setView('auth');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrySampleLesson = () => {
    if (currentUser) {
      setActiveTab('exam');
      setView('workspace');
      setAutoLoadSampleSignal((n) => n + 1);
    } else {
      setPendingSampleAfterAuth(true);
      setAuthInitialMode('signup');
      setView('auth');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePracticeTopic = (topic) => {
    setPendingPracticeRequest({ topic, count: 3, ts: Date.now() });
    setActiveTab('exam');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (restoringSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB]">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#E5E7EB] border-t-[#1D4ED8]" />
      </div>
    );
  }

  const activeStudentId = currentUser?.student_id || null;

  return (
    <AnimatePresence mode="wait">
      {view === 'landing' && (
        <motion.div
          key="cognita-landing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
        >
          <LandingPage
            currentUser={currentUser}
            onStartLearning={handleStartLearning}
            onSignIn={handleSignInClick}
            onTrySampleLesson={handleTrySampleLesson}
          />
        </motion.div>
      )}

      {view === 'auth' && (
        <motion.div
          key="cognita-auth"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
        >
          <AuthPage
            initialMode={authInitialMode}
            onBackToLanding={() => setView('landing')}
            onAuthenticated={handleAuthenticated}
          />
        </motion.div>
      )}

      {view === 'workspace' && currentUser && (
        <motion.div
          key="cognita-workspace"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="min-h-screen bg-[#F9FAFB] text-[#111827]"
        >
          <TopBar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onGoHome={() => setView('landing')}
            currentUser={currentUser}
            onSignOut={handleSignOut}
            backendHealthy={backendHealthy}
          />

          <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <AnimatePresence mode="wait">
              {activeTab === 'hub' && (
                <motion.div
                  key="tab-hub"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <DomainHub
                    currentUser={currentUser}
                    documentsCount={documents.length}
                    onSelectInterviewRound={(round) => {
                      setInterviewRound(round || 'aptitude');
                      setActiveTab('interview');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenExamPrep={() => {
                      setActiveTab('exam');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenMastery={() => {
                      setAnalyticsRefresh((n) => n + 1);
                      setActiveTab('mastery');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </motion.div>
              )}

              {activeTab === 'interview' && (
                <motion.div
                  key="tab-interview"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <InterviewPrepTab
                    activeStudentId={activeStudentId}
                    initialRound={interviewRound}
                    onEvaluationCompleted={() => setAnalyticsRefresh((n) => n + 1)}
                    onGoToMastery={() => {
                      setAnalyticsRefresh((n) => n + 1);
                      setActiveTab('mastery');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </motion.div>
              )}

              {activeTab === 'exam' && (
                <motion.div
                  key="tab-exam"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <ExamPrepTab
                    documents={documents}
                    selectedDocId={selectedDocId}
                    setSelectedDocId={setSelectedDocId}
                    activeStudentId={activeStudentId}
                    onDocumentsChanged={loadDocuments}
                    pendingPracticeRequest={pendingPracticeRequest}
                    clearPendingPracticeRequest={() => setPendingPracticeRequest(null)}
                    autoLoadSampleSignal={autoLoadSampleSignal}
                    clearAutoLoadSampleSignal={() => setAutoLoadSampleSignal(0)}
                    onEvaluationCompleted={() => setAnalyticsRefresh((n) => n + 1)}
                    onGoToMastery={() => {
                      setAnalyticsRefresh((n) => n + 1);
                      setActiveTab('mastery');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </motion.div>
              )}

              {activeTab === 'mastery' && (
                <motion.div
                  key="tab-mastery"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <ProgressMasteryTab
                    activeStudentId={activeStudentId}
                    refreshTrigger={analyticsRefresh}
                    onPracticeTopic={handlePracticeTopic}
                    onGoToPractice={() => setActiveTab('exam')}
                    onRefreshDocuments={() => loadDocuments(null, true)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
