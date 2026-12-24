
import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob, FunctionDeclaration, Type } from '@google/genai';
import { Mic, MessageSquare, Square, Loader2, HeartPulse, Activity, X } from 'lucide-react';
import { SymptomReport } from '../types';
import { generateSymptomReportFromTranscript } from '../services/gemini';

interface SymptomLiveModeProps {
  onClose: () => void;
  onEmergencyTrigger: (reason: string) => void;
  onReportGenerated: (report: SymptomReport) => void;
}

// Audio Utils Implementation
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const dispatchFunction: FunctionDeclaration = {
  name: 'triggerEmergencyDispatch',
  parameters: {
    type: Type.OBJECT,
    description: 'Triggers emergency ambulance dispatch based on critical symptoms detected during conversation.',
    properties: {
      reason: {
        type: Type.STRING,
        description: 'The critical reason for the dispatch (e.g., chest pain, difficulty breathing, stroke signs).',
      },
    },
    required: ['reason'],
  },
};

export const SymptomLiveMode: React.FC<SymptomLiveModeProps> = ({ onClose, onEmergencyTrigger, onReportGenerated }) => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  
  // Transcription state
  const [currentTurnUser, setCurrentTurnUser] = useState('');
  const [currentTurnAI, setCurrentTurnAI] = useState('');
  
  const conversationHistoryRef = useRef<string>("");
  const audioContextsRef = useRef<{ input: AudioContext; output: AudioContext } | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const startSession = async () => {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextsRef.current = { input: inputCtx, output: outputCtx };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        const sessionPromise = ai.live.connect({
          model: 'gemini-2.5-flash-native-audio-preview-12-2025',
          callbacks: {
            onopen: () => {
              if (!isMountedRef.current) return;
              setIsConnecting(false);
              setIsActive(true);
              const source = inputCtx.createMediaStreamSource(stream);
              const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
              scriptProcessor.onaudioprocess = (e) => {
                if (!isMountedRef.current) return;
                const inputData = e.inputBuffer.getChannelData(0);
                const l = inputData.length;
                const int16 = new Int16Array(l);
                for (let i = 0; i < l; i++) {
                  int16[i] = inputData[i] * 32768;
                }
                const pcmBlob: Blob = {
                  data: encode(new Uint8Array(int16.buffer)),
                  mimeType: 'audio/pcm;rate=16000',
                };
                sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
              };
              source.connect(scriptProcessor);
              scriptProcessor.connect(inputCtx.destination);
            },
            onmessage: async (message: LiveServerMessage) => {
              if (!isMountedRef.current) return;

              if (message.serverContent?.inputTranscription) {
                const text = message.serverContent.inputTranscription.text;
                setCurrentTurnUser(prev => prev + text);
              }
              if (message.serverContent?.outputTranscription) {
                const text = message.serverContent.outputTranscription.text;
                setCurrentTurnAI(prev => prev + text);
              }
              
              if (message.serverContent?.turnComplete) {
                setCurrentTurnUser(prev => {
                  if (prev) conversationHistoryRef.current += `User: ${prev}\n`;
                  return '';
                });
                setCurrentTurnAI(prev => {
                  if (prev) conversationHistoryRef.current += `AI: ${prev}\n`;
                  return '';
                });
              }

              const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
              if (base64Audio) {
                const outCtx = audioContextsRef.current!.output;
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outCtx.currentTime);
                const audioBuffer = await decodeAudioData(decode(base64Audio), outCtx, 24000, 1);
                const source = outCtx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outCtx.destination);
                source.addEventListener('ended', () => sourcesRef.current.delete(source));
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                sourcesRef.current.add(source);
              }

              if (message.serverContent?.interrupted) {
                sourcesRef.current.forEach(s => {
                  try { s.stop(); } catch(e) {}
                });
                sourcesRef.current.clear();
                nextStartTimeRef.current = 0;
              }

              if (message.toolCall) {
                for (const fc of message.toolCall.functionCalls) {
                  if (fc.name === 'triggerEmergencyDispatch') {
                    const reason = (fc.args as any).reason;
                    
                    // UNIFIED TIMER LOGIC:
                    // 1. Trigger global dispatch immediately
                    onEmergencyTrigger(reason);
                    
                    // 2. Terminate session (stop audio, save transcript)
                    conversationHistoryRef.current += `\n[SYSTEM: EMERGENCY DISPATCH TRIGGERED - Reason: ${reason}]`;
                    handleEndSession(); 
                  }
                }
              }
            },
            onclose: () => {
              if (isMountedRef.current) setIsActive(false);
            },
            onerror: () => {
              if (isMountedRef.current) setIsActive(false);
            },
          },
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
            systemInstruction: 'You are a supportive First Aid Symptom care assistant. Monitor the user for critical symptoms. If you detect: Chest pain, Difficulty breathing, Severe bleeding, Stroke signs, or Unconsciousness, you MUST immediately call the "triggerEmergencyDispatch" tool. Be decisive but calm.',
            tools: [{ functionDeclarations: [dispatchFunction] }],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          }
        });

        sessionRef.current = sessionPromise;
      } catch (err) {
        console.error("Failed to start session", err);
        onClose();
      }
    };

    startSession();
    return () => {
      isMountedRef.current = false;
      forceClose();
    };
  }, []);

  const forceClose = () => {
    sourcesRef.current.forEach(s => {
      try { s.stop(); } catch(e) {}
    });
    sourcesRef.current.clear();

    if (sessionRef.current) {
      sessionRef.current.then((s: any) => {
        try { s.close(); } catch(e) { console.warn("Session close failed", e); }
      });
    }

    if (audioContextsRef.current) {
      const { input, output } = audioContextsRef.current;
      if (input.state !== 'closed') input.close().catch(() => {});
      if (output.state !== 'closed') output.close().catch(() => {});
    }
  };

  const handleEndSession = async () => {
    forceClose();
    if (isMountedRef.current) setIsActive(false);
    if (isMountedRef.current) setIsGeneratingReport(true);

    if (currentTurnUser) conversationHistoryRef.current += `User: ${currentTurnUser}\n`;
    if (currentTurnAI) conversationHistoryRef.current += `AI: ${currentTurnAI}\n`;

    try {
      const report = await generateSymptomReportFromTranscript(conversationHistoryRef.current);
      if (isMountedRef.current) onReportGenerated(report);
    } catch (e) {
      console.error("Failed to generate report", e);
      if (isMountedRef.current) onClose();
    } finally {
      if (isMountedRef.current) setIsGeneratingReport(false);
    }
  };

  if (isGeneratingReport) {
    return (
      <div className="fixed inset-0 bg-slate-900 z-[60] flex flex-col items-center justify-center p-6 text-white font-sans">
        <Loader2 className="w-16 h-16 text-teal-500 animate-spin mb-6" />
        <h2 className="text-2xl font-bold mb-2">Generating Medical Report</h2>
        <p className="text-slate-400">Analyzing conversation data & creating summary...</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900 z-[60] flex flex-col items-center justify-center p-6 text-white font-sans overflow-hidden">
      
      {/* Close Button */}
      <button 
        onClick={handleEndSession} 
        className="absolute top-6 right-6 p-3 bg-white/10 rounded-full hover:bg-white/20 transition-all z-20"
      >
        <X className="w-6 h-6" />
      </button>

      <div className="text-center space-y-8 max-w-sm w-full">
        <div className="relative">
          <div className={`w-32 h-32 rounded-full mx-auto flex items-center justify-center border-4 transition-all duration-700 ${
            isConnecting ? 'border-slate-700' : 'border-blue-500 shadow-[0_0_40px_rgba(59,130,246,0.3)]'
          }`}>
            {isConnecting ? (
              <div className="w-10 h-10 border-4 border-slate-700 border-t-white rounded-full animate-spin"></div>
            ) : (
              <div className="relative">
                <Mic className={`w-12 h-12 text-blue-400 ${isActive ? 'opacity-100' : 'opacity-50'}`} />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-2xl font-bold tracking-tight">
            {isConnecting ? 'Establishing Connection...' : 'Listening...'}
          </h3>
          <p className="text-slate-400 text-sm font-medium uppercase tracking-widest">
            {isConnecting ? 'Secure Medical Channel' : 'Care Professional Active'}
          </p>
        </div>

        <div className="bg-black/30 backdrop-blur-md rounded-2xl p-6 h-48 flex flex-col gap-4 overflow-y-auto border border-white/5 relative">
          <div className="space-y-4 text-left">
             {currentTurnUser && (
               <div className="flex gap-2">
                 <Mic className="w-4 h-4 text-blue-400 shrink-0 mt-1" />
                 <p className="text-sm text-slate-300 italic">"{currentTurnUser}"</p>
               </div>
             )}
             {currentTurnAI && (
               <div className="flex gap-2">
                 <MessageSquare className="w-4 h-4 text-teal-400 shrink-0 mt-1" />
                 <p className="text-sm text-slate-200">{currentTurnAI}</p>
               </div>
             )}
             {!currentTurnUser && !currentTurnAI && !isConnecting && (
               <p className="text-xs text-slate-500 text-center mt-12">
                 Describe how you are feeling...
               </p>
             )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
           <div className="bg-white/5 p-4 rounded-xl border border-white/5 flex flex-col items-center">
             <Activity className="w-5 h-5 text-teal-500 mb-2" />
             <span className="text-[10px] uppercase font-bold text-slate-500">Vitals Monitoring</span>
             <span className="text-xs font-bold text-slate-200">Active</span>
           </div>
           <div className="bg-white/5 p-4 rounded-xl border border-white/5 flex flex-col items-center">
             <HeartPulse className="w-5 h-5 text-red-500 mb-2" />
             <span className="text-[10px] uppercase font-bold text-slate-500">Risk Assessment</span>
             <span className="text-xs font-bold text-slate-200">Running...</span>
           </div>
        </div>
      </div>

      <div className="absolute bottom-12 w-full px-8">
        <button 
          onClick={handleEndSession}
          className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl shadow-lg border border-slate-700 flex items-center justify-center gap-3 transition-all active:scale-[0.98]"
        >
          <Square className="w-5 h-5 fill-current" />
          End Session
        </button>
      </div>
    </div>
  );
};
