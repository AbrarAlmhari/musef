
import React, { useState, useEffect, useCallback } from 'react';
import { InjuryReport } from '../types';
import { ChevronRight, ChevronLeft, Volume2, VolumeX, CheckCircle, Home, HelpCircle, ThumbsUp, ThumbsDown, Loader2, Sparkles, Stethoscope } from 'lucide-react';
import { getAlternativesForStep } from '../services/gemini';

interface StepGuidanceProps {
  report: InjuryReport;
  onExit: () => void;
}

export const StepGuidance: React.FC<StepGuidanceProps> = ({ report, onExit }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [alternative, setAlternative] = useState<string | null>(null);
  const [loadingAlt, setLoadingAlt] = useState(false);
  const [feedback, setFeedback] = useState<'yes' | 'no' | null>(null);

  // Strict Voice Configuration
  const speakText = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) return;
    
    // Ensure clean slate
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Guidelines: Calm, confident, neutral, professional.
    utterance.rate = 0.95; // Moderate pace for clarity
    utterance.pitch = 1.0; // Neutral pitch
    utterance.volume = 1.0;

    // Intelligent Voice Selection
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.name.includes('Google US English')) || 
                           voices.find(v => v.name.includes('Samantha')) || // Premium iOS voice
                           voices.find(v => v.lang === 'en-US' && !v.name.includes('Microsoft')) || // Prefer native
                           voices.find(v => v.lang === 'en-US');
    
    if (preferredVoice) utterance.voice = preferredVoice;
    
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = (e) => {
      console.error("TTS Error:", e);
      setSpeaking(false);
    };
    
    window.speechSynthesis.speak(utterance);
  }, []);

  const cancelSpeech = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }, []);

  // Initialize Voices (Chrome requires onvoiceschanged)
  useEffect(() => {
    const loadVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();
    
    return () => {
      cancelSpeech();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [cancelSpeech]);

  // Trigger speech on step change
  useEffect(() => {
    setAlternative(null);
    setFeedback(null);
    
    // Small delay to ensure smooth transition from previous step audio
    const timer = setTimeout(() => {
      speakText(report.steps[currentStep]);
    }, 300);

    return () => clearTimeout(timer);
  }, [currentStep, report.steps, speakText]);

  const toggleSpeech = () => {
    if (speaking) {
      cancelSpeech();
    } else {
      const textToSpeak = alternative ? `${report.steps[currentStep]}. Alternative suggestion: ${alternative}` : report.steps[currentStep];
      speakText(textToSpeak);
    }
  };

  const handleNeedHelp = async () => {
    setLoadingAlt(true);
    const altText = await getAlternativesForStep(report.injury_type, report.steps[currentStep]);
    setAlternative(altText);
    setLoadingAlt(false);
    speakText(`Alternative suggestion: ${altText}`);
  };

  const nextStep = () => {
    if (currentStep < report.steps.length - 1) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const progress = ((currentStep + 1) / report.steps.length) * 100;

  return (
    <div className="flex flex-col h-full bg-white font-sans">
      {/* Header */}
      <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <button onClick={onExit} className="p-2 hover:bg-slate-50 rounded-full transition-colors">
          <Home className="w-5 h-5 text-slate-500" />
        </button>
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-50 rounded-lg">
            <Stethoscope className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-slate-800 text-sm leading-none">Medical Guide</span>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{report.injury_type}</span>
          </div>
        </div>
        <div className="w-9"></div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-slate-100">
        <div 
          className="h-full bg-blue-600 transition-all duration-500 ease-out shadow-[0_0_10px_rgba(37,99,235,0.3)]"
          style={{ width: `${progress}%` }}
        ></div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col p-6 overflow-y-auto">
        <div className="flex-1 flex flex-col justify-center space-y-8">
          
          {/* Step Indicator */}
          <div className="flex justify-between items-end border-b border-slate-100 pb-4">
             <div>
                <span className="text-xs font-black text-blue-600 uppercase tracking-widest mb-1 block">
                  Step {currentStep + 1} / {report.steps.length}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Action Protocol</span>
             </div>
             {speaking && (
               <div className="flex gap-1 items-end h-4">
                 <div className="w-1 bg-blue-500 h-full animate-[bounce_1s_infinite]"></div>
                 <div className="w-1 bg-blue-500 h-2/3 animate-[bounce_1s_infinite_0.2s]"></div>
                 <div className="w-1 bg-blue-500 h-1/2 animate-[bounce_1s_infinite_0.4s]"></div>
               </div>
             )}
          </div>

          {/* Main Instruction Text */}
          <div className="relative">
             <h2 className="text-2xl md:text-3xl font-bold text-slate-900 leading-tight">
               {report.steps[currentStep]}
             </h2>
          </div>
          
          {/* Feedback/Interaction Zone */}
          <div className="bg-slate-50 rounded-2xl p-5 border border-slate-100">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-4 text-center">Step Verification</p>
            <div className="flex gap-4 justify-center">
              <button 
                onClick={() => setFeedback('yes')}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-4 rounded-xl border-2 transition-all ${
                  feedback === 'yes' ? 'bg-green-500 border-green-500 text-white shadow-lg shadow-green-200' : 'bg-white border-slate-200 text-slate-400 hover:border-green-200 hover:text-green-600'
                }`}
              >
                <ThumbsUp className="w-6 h-6" />
                <span className="font-bold text-xs uppercase">Completed</span>
              </button>
              <button 
                onClick={() => {
                  setFeedback('no');
                  if (!alternative) handleNeedHelp();
                }}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-4 rounded-xl border-2 transition-all ${
                  feedback === 'no' ? 'bg-amber-500 border-amber-500 text-white shadow-lg shadow-amber-200' : 'bg-white border-slate-200 text-slate-400 hover:border-amber-200 hover:text-amber-600'
                }`}
              >
                <ThumbsDown className="w-6 h-6" />
                <span className="font-bold text-xs uppercase">Issue / Help</span>
              </button>
            </div>
          </div>

          {/* Alternatives/Help Area */}
          <div className="min-h-[120px]">
            {loadingAlt ? (
              <div className="flex flex-col items-center justify-center p-6 text-slate-400 gap-3 animate-pulse">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                <p className="text-xs font-bold uppercase tracking-widest">Retrieving Alternatives...</p>
              </div>
            ) : alternative ? (
              <div className="bg-blue-50 p-5 rounded-2xl border border-blue-100 animate-fade-in-up shadow-sm">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-blue-800 text-xs uppercase tracking-widest">Adaptive Guidance</h3>
                </div>
                <p className="text-blue-900 text-sm leading-relaxed font-medium">
                  {alternative}
                </p>
              </div>
            ) : (
              <button 
                onClick={handleNeedHelp}
                className="w-full py-5 px-6 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center gap-4 text-slate-400 hover:border-blue-300 hover:text-blue-600 hover:bg-blue-50/50 transition-all active:scale-[0.98] group"
              >
                <HelpCircle className="w-6 h-6 group-hover:scale-110 transition-transform" />
                <div className="text-left">
                  <p className="text-sm font-bold text-slate-600 group-hover:text-blue-700">Missing Supplies?</p>
                  <p className="text-[10px] uppercase font-bold opacity-60">Find safe household alternatives</p>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="p-6 border-t border-slate-100 bg-white sticky bottom-0 z-20 shadow-[0_-5px_20px_rgba(0,0,0,0.02)]">
        <div className="flex items-center justify-between gap-4 mb-4">
           <button 
             onClick={toggleSpeech}
             className={`p-4 rounded-full transition-all active:scale-90 shadow-sm ${
               speaking ? 'bg-blue-600 text-white shadow-blue-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
             }`}
           >
             {speaking ? <Volume2 className="w-6 h-6 animate-pulse" /> : <VolumeX className="w-6 h-6" />}
           </button>
           
           <div className="flex gap-3 flex-1 justify-end">
             <button 
               onClick={prevStep}
               disabled={currentStep === 0}
               className="p-4 rounded-full bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed active:scale-90 transition-all hover:bg-slate-200"
             >
               <ChevronLeft className="w-6 h-6" />
             </button>
             <button 
               onClick={nextStep}
               disabled={currentStep === report.steps.length - 1}
               className="flex-1 max-w-[200px] py-4 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-slate-200 active:scale-95 transition-all disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
             >
               {currentStep === report.steps.length - 1 ? (
                 <>All Steps Done <CheckCircle className="w-5 h-5" /></>
               ) : (
                 <>Next Step <ChevronRight className="w-5 h-5" /></>
               )}
             </button>
           </div>
        </div>
        
        {currentStep === report.steps.length - 1 && (
           <button 
             onClick={onExit}
             className="w-full py-4 bg-teal-600 text-white font-bold rounded-2xl shadow-lg shadow-teal-100 active:scale-[0.98] transition-all hover:bg-teal-700"
           >
             Complete Session
           </button>
        )}
      </div>

      <style>{`
        .animate-fade-in-up {
          animation: fadeInUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};
