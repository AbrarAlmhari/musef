import React, { useEffect, useState, useRef } from 'react';
import { InjuryReport, DispatchReport, LocationData } from '../types';
import { Phone, CheckCircle, Volume2, Shield, Send, MessageSquare, MapPin } from 'lucide-react';
import { saveDispatchLog, getUserProfile } from '../services/storage';

interface DispatchSimulationProps {
  report: InjuryReport;
  userLocation: LocationData | null;
  onComplete: () => void;
  onCancel: () => void;
  dispatchMeta: {
    type: 'ai_auto_triggered' | 'user_manual_triggered' | 'ai_recommended_user_confirmed';
    source: 'injury_care' | 'symptom_care' | 'live_chat' | 'manual_button';
  };
}

type CallState = 'DIALING' | 'CONNECTED' | 'TRANSMITTING' | 'COMPLETED';

export const DispatchSimulation: React.FC<DispatchSimulationProps> = ({ report, userLocation, onComplete, onCancel, dispatchMeta }) => {
  const [callState, setCallState] = useState<CallState>('DIALING');
  const [scriptProgress, setScriptProgress] = useState(0);
  const logSavedRef = useRef(false);

  // Load profile for number
  const userProfile = getUserProfile();
  const EMERGENCY_NUMBER = userProfile?.emergency_contact.number || "911"; 
  const CLEAN_NUMBER = EMERGENCY_NUMBER.replace(/[^0-9]/g, '');

  // --- NEW: REAL TWILIO CALL EXECUTION ---
  const triggerRealTwilioCall = async (script: string) => {
    try {
      const response = await fetch('http://localhost:3001/api/dispatch-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speechScript: script }) // Matches the server.js expectation
      });
      
      if (response.ok) {
        console.log("Twilio Voice Dispatch initiated successfully.");
      }
    } catch (error) {
      console.error("Failed to connect to local dispatch server:", error);
    }
  };

  const generateScript = () => {
    const address = userLocation?.address || "Location data unavailable";
    const lat = userLocation?.latitude.toFixed(4) || "Unknown";
    const long = userLocation?.longitude.toFixed(4) || "Unknown";
    
    const severityCode = report.severity === 'Critical' ? "Code Red" : report.severity === 'Severe' ? "Code Orange" : "Code Yellow";
    const consciousState = report.conscious ? "Alert" : "Unconscious";
    const breathingState = report.breathing === 'Normal' ? "Stable" : report.breathing;
    const bleedingState = report.bleeding === 'None' ? "Negative" : report.bleeding;

    return `
      This is an automated emergency dispatch from First Aid AI. 
      Attention all units. ${severityCode} Medical Incident.
      
      Location follows: ${address}. 
      GPS Coordinates: Latitude ${lat}, Longitude ${long}.
      
      Patient Condition Report:
      Injury Type: ${report.injury_type}.
      Severity Level: ${report.severity}.
      Consciousness: ${consciousState}.
      Breathing: ${breathingState}.
      Bleeding Status: ${bleedingState}.
      
      System Assessment Note: ${report.notes}.
      
      Immediate medical assistance required. 
      Dispatching digital packet. 
      End of transmission.
    `;
  };

  const generateWhatsAppMessage = () => {
    const locString = userLocation 
      ? `\n*Location:* ${userLocation.address}\n*Maps:* https://maps.google.com/?q=${userLocation.latitude},${userLocation.longitude}` 
      : `\n*Location:* Detecting...`;

    const text = `🚨 *EMERGENCY DISPATCH ALERT* 🚨
    
*Priority:* ${report.severity}
*Injury:* ${report.injury_type}
${locString}

*Patient Status:*
- Conscious: ${report.conscious ? 'Yes' : 'No'}
- Breathing: ${report.breathing}
- Bleeding: ${report.bleeding}

*System Analysis:* ${report.notes}
*Action:* ${report.recommended_response}

_Automated Dispatch System_`;
    return encodeURIComponent(text);
  };

  const handleRealCall = () => {
    window.open(`tel:${EMERGENCY_NUMBER}`);
  };

  const handleWhatsAppDispatch = () => {
    window.open(`https://wa.me/${CLEAN_NUMBER}?text=${generateWhatsAppMessage()}`, '_blank');
  };

  const handleLogDispatch = (status: 'executed' | 'canceled') => {
    if (logSavedRef.current) return;

    const dispatchReport: DispatchReport = {
      dispatch_id: `disp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      user_id: userProfile?.user_id || "unknown",
      timestamp: new Date().toISOString(),
      trigger_type: dispatchMeta.type,
      trigger_source: dispatchMeta.source,
      dispatch_method: 'voice_simulation',
      dispatch_target: EMERGENCY_NUMBER,
      risk_level: report.risk_level,
      severity: report.severity,
      reason_for_dispatch: report.injury_type,
      ai_decision_summary: `System identified ${report.severity} severity. Automated protocol initiated.`,
      patient_status: {
        conscious: report.conscious,
        breathing: report.breathing,
        bleeding: report.bleeding,
        pain_level: "Unknown"
      },
      location: userLocation || {
        latitude: 0, longitude: 0, accuracy: 0, address: "Unknown", 
        city: "Unknown", country: "Unknown", timestamp: new Date().toISOString(), source: 'Manual'
      },
      dispatch_status: status === 'executed' ? 'executed' : 'canceled',
      user_canceled: status === 'canceled',
      cancellation_reason: status === 'canceled' ? 'User cancelled dispatch request' : null,
      system_tag: "Emergency Dispatch Record"
    };

    saveDispatchLog(dispatchReport);
    logSavedRef.current = true;
  };

  useEffect(() => {
    let ttsUtterance: SpeechSynthesisUtterance | null = null;

    const startSequence = async () => {
      await new Promise(r => setTimeout(r, 1500));
      setCallState('CONNECTED');

      if ('speechSynthesis' in window) {
        const script = generateScript();
        ttsUtterance = new SpeechSynthesisUtterance(script);
        ttsUtterance.rate = 0.95;
        
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = voices.find(v => v.name.includes('Google US English')) || 
                               voices.find(v => v.lang === 'en-US' && !v.name.includes('Microsoft')) || 
                               voices.find(v => v.lang === 'en-US') ||
                               voices[0];
        if (preferredVoice) ttsUtterance.voice = preferredVoice;

        ttsUtterance.onstart = () => {
          setCallState('TRANSMITTING');
          // TRIGGER REAL PHONE CALL IMMEDIATELY ON SPEECH START
          triggerRealTwilioCall(script); 
          
          const duration = script.length * 60; 
          const interval = 100;
          let elapsed = 0;
          
          const progressTimer = setInterval(() => {
            elapsed += interval;
            setScriptProgress(Math.min(100, (elapsed / duration) * 100));
            if (elapsed >= duration || callState === 'COMPLETED') clearInterval(progressTimer);
          }, interval);
        };

        ttsUtterance.onend = () => {
          setCallState('COMPLETED');
          setScriptProgress(100);
          handleLogDispatch('executed'); 
        };

        setTimeout(() => window.speechSynthesis.speak(ttsUtterance!), 500);
      } else {
        setTimeout(() => {
          setCallState('COMPLETED');
          handleLogDispatch('executed');
        }, 4000);
      }
    };

    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.onvoiceschanged = startSequence;
    } else {
      startSequence();
    }

    return () => {
      if (ttsUtterance) window.speechSynthesis.cancel();
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-slate-900 text-white z-50 flex flex-col font-sans">
      <div className="bg-slate-800 p-4 pt-12 flex justify-between items-center shadow-md z-20 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-red-500" />
          <span className="font-bold tracking-wide uppercase text-sm">Emergency Dispatch</span>
        </div>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${callState === 'CONNECTED' || callState === 'TRANSMITTING' ? 'bg-green-500 animate-pulse' : 'bg-slate-500'}`}></div>
          <span className="text-xs font-mono text-slate-400">
            {callState === 'DIALING' ? 'ENCRYPTING...' : 'SECURE LINE'}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none">
           <div className={`w-[600px] h-[600px] border border-red-500 rounded-full transition-all duration-1000 ${callState === 'TRANSMITTING' ? 'animate-ping' : 'opacity-0'}`}></div>
           <div className={`w-[400px] h-[400px] border border-red-500 rounded-full transition-all duration-1000 delay-300 ${callState === 'TRANSMITTING' ? 'animate-ping' : 'opacity-0'}`}></div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center p-6 z-10 space-y-8">
          <div className="text-center space-y-6">
            <div className={`w-32 h-32 rounded-full flex items-center justify-center mx-auto transition-all duration-700 ${
              callState === 'DIALING' ? 'bg-slate-800 ring-4 ring-slate-700 animate-pulse' :
              callState === 'CONNECTED' || callState === 'TRANSMITTING' ? 'bg-red-600 ring-4 ring-red-900 shadow-[0_0_60px_rgba(220,38,38,0.5)] scale-110' :
              'bg-teal-600 ring-4 ring-teal-900 shadow-[0_0_60px_rgba(13,148,136,0.5)]'
            }`}>
              {callState === 'DIALING' && <Phone className="w-12 h-12 text-slate-400" />}
              {(callState === 'CONNECTED' || callState === 'TRANSMITTING') && <Volume2 className="w-12 h-12 text-white animate-pulse" />}
              {callState === 'COMPLETED' && <CheckCircle className="w-12 h-12 text-white" />}
            </div>
            
            <div>
              <h2 className="text-3xl font-black tracking-tight font-mono">{EMERGENCY_NUMBER}</h2>
              <p className={`text-xs font-bold uppercase tracking-[0.2em] mt-3 ${
                callState === 'DIALING' ? 'text-slate-400' : 
                callState === 'COMPLETED' ? 'text-teal-400' : 'text-red-400'
              }`}>
                {callState === 'DIALING' && "Establishing Link..."}
                {callState === 'CONNECTED' && "Connection Established"}
                {callState === 'TRANSMITTING' && "Broadcasting Incident Data"}
                {callState === 'COMPLETED' && "Transmission Successful"}
              </p>
            </div>
          </div>

          <div className="w-full max-w-sm bg-slate-800/80 backdrop-blur-md rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
            <div className="bg-black/40 p-3 flex justify-between items-center border-b border-white/5">
               <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-2">
                 <Send className="w-3 h-3" /> Live Data Stream
               </span>
               <div className="flex gap-1">
                 {[...Array(3)].map((_, i) => (
                   <div key={i} className={`w-1.5 h-1.5 rounded-full ${callState === 'TRANSMITTING' ? 'bg-green-500 animate-pulse' : 'bg-slate-600'}`} style={{ animationDelay: `${i * 0.15}s` }}></div>
                 ))}
               </div>
            </div>
            <div className="p-5 space-y-4">
               <div className="flex justify-between items-start">
                 <div className="flex items-center gap-3">
                   <div className="p-2 bg-red-500/20 rounded-lg">
                     <Shield className="w-4 h-4 text-red-500" />
                   </div>
                   <div>
                     <p className="text-xs text-slate-400 font-bold uppercase">Incident Class</p>
                     <p className="text-sm font-semibold text-white tracking-wide">{report.injury_type}</p>
                   </div>
                 </div>
                 <div className="text-right">
                   <p className="text-xs text-slate-400 font-bold uppercase">Priority Level</p>
                   <p className="text-sm font-bold text-red-400 tracking-wide">{report.severity.toUpperCase()}</p>
                 </div>
               </div>
               
               <div className="h-px bg-white/10 w-full"></div>

               <div className="flex items-center gap-3">
                 <div className="p-2 bg-blue-500/20 rounded-lg">
                   <MapPin className="w-4 h-4 text-blue-400" />
                 </div>
                 <div className="min-w-0">
                   <p className="text-xs text-slate-400 font-bold uppercase">Geo-Coordinates</p>
                   <p className="text-xs text-white font-mono truncate">
                     {userLocation ? `${userLocation.latitude.toFixed(5)}, ${userLocation.longitude.toFixed(5)}` : "Acquiring..."}
                   </p>
                 </div>
               </div>
            </div>
            
            {(callState === 'TRANSMITTING' || callState === 'CONNECTED') && (
              <div className="h-1 bg-slate-700 w-full mt-auto">
                <div 
                  className="h-full bg-red-500 transition-all duration-300 ease-linear shadow-[0_0_10px_rgba(239,68,68,0.5)]" 
                  style={{ width: `${scriptProgress}%` }}
                ></div>
              </div>
            )}
          </div>

          {(callState === 'TRANSMITTING' || callState === 'COMPLETED') && (
            <div className="w-full max-w-sm grid grid-cols-2 gap-3 animate-fade-in-up">
              <button 
                onClick={handleRealCall}
                className="bg-white hover:bg-slate-100 text-slate-900 py-3.5 px-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all text-sm"
              >
                <Phone className="w-4 h-4" />
                Manual Call
              </button>
              <button 
                onClick={handleWhatsAppDispatch}
                className="bg-green-600 hover:bg-green-500 text-white py-3.5 px-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all text-sm"
              >
                <MessageSquare className="w-4 h-4" />
                WhatsApp
              </button>
            </div>
          )}

        </div>
      </div>

      <div className="p-6 bg-slate-900 border-t border-slate-800">
        {callState === 'COMPLETED' ? (
          <button 
            onClick={onComplete}
            className="w-full py-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2"
          >
            Start First Aid Protocol <Shield className="w-4 h-4" />
          </button>
        ) : (
          <button 
            onClick={() => {
              if ('speechSynthesis' in window) window.speechSynthesis.cancel();
              handleLogDispatch('canceled');
              onCancel();
            }}
            className="w-full py-4 bg-red-900/10 hover:bg-red-900/30 border border-red-900/30 text-red-500 rounded-xl font-semibold transition-all"
          >
            Abort Dispatch Sequence
          </button>
        )}
      </div>
      
      <style>{`
        .animate-fade-in-up {
          animation: fadeInUp 0.5s ease-out forwards;
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};