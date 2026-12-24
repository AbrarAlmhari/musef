
import React, { useEffect, useState } from 'react';
import { X, ShieldAlert } from 'lucide-react';

interface DispatchCountdownProps {
  onConfirm: () => void;
  onCancel: () => void;
  severity: string;
}

export const DispatchCountdown: React.FC<DispatchCountdownProps> = ({ onConfirm, onCancel, severity }) => {
  const [timeLeft, setTimeLeft] = useState(10);
  
  // Total duration in seconds for calculation
  const TOTAL_TIME = 10;

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onConfirm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [onConfirm]);

  // Determine color theme based on time left
  let colorTheme = 'slate';
  if (timeLeft <= 5) colorTheme = 'amber';
  if (timeLeft <= 2) colorTheme = 'red';

  const getColorClasses = () => {
    switch (colorTheme) {
      case 'amber': return {
        text: 'text-amber-600',
        bg: 'bg-amber-50',
        border: 'border-amber-100',
        ring: 'stroke-amber-500',
        ringBg: 'stroke-amber-100',
        button: 'hover:bg-amber-50 text-amber-700 border-amber-200'
      };
      case 'red': return {
        text: 'text-red-600',
        bg: 'bg-red-50',
        border: 'border-red-100',
        ring: 'stroke-red-600',
        ringBg: 'stroke-red-100',
        button: 'hover:bg-red-50 text-red-700 border-red-200'
      };
      default: return { // slate/blue (clinical default)
        text: 'text-slate-800',
        bg: 'bg-white',
        border: 'border-slate-100',
        ring: 'stroke-blue-500',
        ringBg: 'stroke-slate-100',
        button: 'hover:bg-slate-50 text-slate-600 border-slate-200'
      };
    }
  };

  const theme = getColorClasses();

  // SVG Configuration
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  
  // Calculate stroke-dashoffset for countdown effect
  // Starts at 0 (full) -> Goes to circumference (empty)
  const strokeDashoffset = circumference - ((timeLeft / TOTAL_TIME) * circumference);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/95 backdrop-blur-md font-sans animate-fade-in transition-colors duration-500">
      
      {/* Top Warning Label */}
      <div className={`absolute top-0 w-full p-4 flex justify-center transition-colors duration-500 ${theme.bg}`}>
        <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${theme.text}`}>
          <ShieldAlert className="w-4 h-4" />
          <span>Automatic Dispatch Sequence Initiated</span>
        </div>
      </div>

      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-10 p-8">
        
        {/* Minimal Timer UI */}
        <div className="relative w-72 h-72 flex items-center justify-center">
          {/* SVG Container - Rotated -90deg to start at 12 o'clock */}
          <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 280 280">
            {/* Background Ring */}
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              className={`${theme.ringBg} transition-colors duration-500`}
              strokeWidth="6"
            />
            {/* Progress Ring */}
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              className={`${theme.ring} transition-all duration-1000 ease-linear`}
              strokeWidth="6"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </svg>
          
          <div className="absolute inset-0 flex flex-col items-center justify-center space-y-1">
            <span className={`text-8xl font-light tabular-nums tracking-tighter transition-colors duration-300 ${theme.text}`}>
              {timeLeft}
            </span>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Seconds</span>
          </div>
        </div>

        {/* Info Block */}
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">Contacting Emergency Services</h2>
          <p className="text-slate-500 text-sm">
            Severity Assessment: <span className="font-semibold text-slate-800">{severity}</span>
          </p>
        </div>

        {/* Cancel Action - Minimal & Professional */}
        <button 
          onClick={onCancel}
          className={`w-full max-w-[220px] py-3.5 px-6 rounded-2xl border bg-white transition-all active:scale-95 flex items-center justify-center gap-2 shadow-sm hover:shadow-md ${theme.button}`}
        >
          <X className="w-4 h-4" />
          <span className="text-sm font-bold">Cancel Request</span>
        </button>
      </div>

      <style>{`
        .animate-fade-in {
          animation: fadeIn 0.3s ease-out forwards;
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
};
