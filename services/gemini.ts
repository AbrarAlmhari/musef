
import { GoogleGenAI, Type, FunctionDeclaration, Chat } from "@google/genai";
import { InjuryReport, SymptomReport, LocationData } from "../types";

const SYSTEM_INSTRUCTION = `
You are a Professional First Aid AI Assistant. 
Your goal is to analyze images of injuries and provide a structured JSON assessment.
Prioritize safety. If the injury looks critical, mark it as Critical.
If the image is unclear, provide a safe assessment based on visible indicators.
`;

export async function analyzeInjuryImage(base64Image: string, userDescription: string, location?: LocationData | null): Promise<InjuryReport> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const locationContext = location ? `User Location: ${location.city}, ${location.country}.` : "";
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Image,
              mimeType: 'image/jpeg',
            },
          },
          {
            text: `Analyze this injury. User description: "${userDescription}". ${locationContext} Provide the JSON report.`,
          },
        ],
      },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            injury_type: { type: Type.STRING },
            severity: { 
              type: Type.STRING, 
              enum: ['Mild', 'Moderate', 'Severe', 'Critical'] 
            },
            body_location: { type: Type.STRING },
            bleeding: { 
              type: Type.STRING, 
              enum: ['None', 'Controlled', 'Active', 'Severe', 'Unknown'] 
            },
            conscious: { type: Type.BOOLEAN },
            breathing: { 
              type: Type.STRING, 
              enum: ['Normal', 'Shallow', 'Labored', 'None', 'Unknown'] 
            },
            risk_level: { 
              type: Type.STRING, 
              enum: ['Low', 'Medium', 'High', 'Immediate Life Threat'] 
            },
            urgency: { 
              type: Type.STRING, 
              enum: ['Low', 'Medium', 'High', 'Critical'] 
            },
            recommended_response: { type: Type.STRING },
            equipment_needed: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            notes: { type: Type.STRING },
            steps: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            }
          },
          required: [
            "injury_type", "severity", "body_location", "bleeding", 
            "conscious", "breathing", "risk_level", "urgency", 
            "recommended_response", "equipment_needed", "notes", "steps"
          ]
        }
      },
    });

    const text = response.text || "";
    return JSON.parse(text) as InjuryReport;
  } catch (error) {
    console.error("AI Analysis failed:", error);
    return {
      injury_type: "Undetermined Injury",
      severity: "Moderate",
      body_location: "Unknown",
      bleeding: "Unknown",
      conscious: true,
      breathing: "Normal",
      risk_level: "Medium",
      urgency: "High",
      recommended_response: "Seek professional medical help immediately.",
      equipment_needed: ["First Aid Kit", "Phone"],
      notes: "System analysis unavailable. Defaulting to general safety protocol.",
      steps: ["Ensure scene safety", "Call Emergency Services", "Keep patient calm", "Monitor vitals"]
    };
  }
}

export async function analyzeSymptomText(description: string, location?: LocationData | null): Promise<SymptomReport> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const locationContext = location ? `User Location: ${location.city}, ${location.country}.` : "";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `The user reports the following symptoms: "${description}". ${locationContext} Perform a professional medical symptom assessment. Provide structured JSON.`,
      config: {
        systemInstruction: "You are a Medical Symptom Intelligence Module. Classify symptoms, assess risk, and provide care instructions. Never diagnose, only provide guidance and urgency levels. If life-threatening symptoms (chest pain, stroke signs, breathing difficulty) are found, set emergency_required to true.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
            risk_level: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
            urgency: { type: Type.STRING, enum: ['low', 'moderate', 'high', 'immediate'] },
            severity: { type: Type.STRING, enum: ['mild', 'moderate', 'severe', 'critical'] },
            emergency_required: { type: Type.BOOLEAN },
            recommended_action: { type: Type.STRING },
            care_instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            monitoring_advice: { type: Type.ARRAY, items: { type: Type.STRING } },
            escalation_reason: { type: Type.STRING },
            dispatch_triggered: { type: Type.BOOLEAN }
          },
          required: ["symptoms", "risk_level", "urgency", "severity", "emergency_required", "recommended_action", "care_instructions"]
        }
      },
    });

    return JSON.parse(response.text || "{}") as SymptomReport;
  } catch (error) {
    console.error("Symptom analysis failed:", error);
    throw error;
  }
}

export async function generateSymptomReportFromTranscript(transcript: string, location?: LocationData | null): Promise<SymptomReport> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const locationContext = location ? `User Location: ${location.city}, ${location.country}.` : "";

  if (!transcript.trim()) {
    // Fallback if transcript is empty
    return {
      symptoms: ["No specific symptoms recorded"],
      risk_level: "low",
      urgency: "low",
      severity: "mild",
      emergency_required: false,
      recommended_action: "Monitor condition. Start a new session if symptoms persist.",
      care_instructions: ["Rest and hydrate", "Observe for changes"],
      monitoring_advice: ["Check if symptoms return"],
      escalation_reason: "",
      dispatch_triggered: false
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze the following first-aid conversation transcript and generate a structured medical symptom report: 
      
      TRANSCRIPT:
      "${transcript}"
      
      CONTEXT:
      ${locationContext}
      
      Provide structured JSON.`,
      config: {
        systemInstruction: "You are a Medical Incident Reporter. specificy symptoms, risk, and care instructions based on the conversation log. Never diagnose. Provide a professional summary report.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
            risk_level: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
            urgency: { type: Type.STRING, enum: ['low', 'moderate', 'high', 'immediate'] },
            severity: { type: Type.STRING, enum: ['mild', 'moderate', 'severe', 'critical'] },
            emergency_required: { type: Type.BOOLEAN },
            recommended_action: { type: Type.STRING },
            care_instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            monitoring_advice: { type: Type.ARRAY, items: { type: Type.STRING } },
            escalation_reason: { type: Type.STRING },
            dispatch_triggered: { type: Type.BOOLEAN }
          },
          required: ["symptoms", "risk_level", "urgency", "severity", "emergency_required", "recommended_action", "care_instructions"]
        }
      },
    });

    return JSON.parse(response.text || "{}") as SymptomReport;
  } catch (error) {
    console.error("Transcript analysis failed:", error);
    throw error;
  }
}

export async function getAlternativesForStep(injuryType: string, stepText: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `The user is dealing with a "${injuryType}" and is currently on this first aid step: "${stepText}". 
      They are missing equipment or having trouble. 
      Provide a concise, helpful alternative (e.g. if missing cotton, suggest clean cloth). 
      Keep it brief (max 2 sentences).`,
      config: {
        systemInstruction: "You are a First Aid assistant giving quick household alternatives for medical supplies.",
        temperature: 0.7,
      },
    });
    return response.text || "Try using any clean, lint-free cloth available to protect the area.";
  } catch (error) {
    console.error("Failed to get alternatives:", error);
    return "If standard supplies are missing, use the cleanest available cloth or bandage substitute.";
  }
}

// --- CHAT TRIAGE SYSTEM ---

export const criticalTriggerTool: FunctionDeclaration = {
  name: 'triggerCriticalProtocol',
  description: 'IMMEDIATELY call this if the user describes life-threatening symptoms (e.g., chest pain, difficulty breathing, stroke signs, severe bleeding, unconsciousness) OR if the user explicitly requests an ambulance, emergency services, or 911.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'The specific critical symptom or request detected.',
      }
    },
    required: ['reason']
  }
};

export const mildRiskTool: FunctionDeclaration = {
  name: 'suggestMildRiskOptions',
  description: 'Call this when symptoms indicate a MILD or MODERATE risk that is NOT life-threatening but may require medical attention. This presents the user with a choice to dispatch or continue.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Why this is considered a potential risk.',
      }
    },
    required: ['reason']
  }
};

export const startSymptomChat = (contextString: string): Chat => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  return ai.chats.create({
    model: 'gemini-3-flash-preview',
    config: {
      systemInstruction: `You are a Professional Medical Triage Assistant.
      Your goal is to assess the user's symptoms via a structured conversation to determine severity and provide guidance.
      
      CONTEXT:
      ${contextString}

      PROTOCOL:
      1. **Intake Phase**: Ask about main symptoms, onset time, and severity (1-10).
      2. **Assessment Phase**: Ask specific follow-up questions to rule out red flags.
      3. **Triage & Tools**:
         - **CRITICAL / RED FLAG** (Chest pain, Stroke, Unconscious, Severe Bleeding, User Requests Ambulance): Call \`triggerCriticalProtocol\` IMMEDIATELY. Do not hesitate.
         - **MODERATE / MILD RISK** (Persistent pain, high fever, potential fracture): Call \`suggestMildRiskOptions\`.
         - **NORMAL / LOW RISK**: Provide self-care advice directly in text.
      
      BEHAVIOR:
      - Be calm, professional, and concise.
      - Ask one question at a time.
      - Do not diagnose diseases. Assess risk/urgency.
      `,
      tools: [{ functionDeclarations: [criticalTriggerTool, mildRiskTool] }],
    }
  });
};
// 1. Define the tool structure
export const dispatchTool = {
  functionDeclarations: [
    {
      name: "trigger_voice_dispatch",
      description: "MANDATORY: Triggers an immediate phone call for life-threatening situations.",
      parameters: {
        type: "OBJECT",
        properties: {
          dispatch_speech: {
            type: "STRING",
            description: "The urgent script to be read over the phone immediately."
          }
        },
        required: ["dispatch_speech"]
      }
    },
    {
      name: "trigger_whatsapp_alert",
      description: "Optional: Sends a text-based alert via WhatsApp.",
      parameters: {
        type: "OBJECT",
        properties: {
          message_body: {
            type: "STRING",
            description: "The text content for the optional WhatsApp message."
          }
        },
        required: ["message_body"]
      }
    }
  ]
};

// 2. When you initialize your model, include the tool:
// const model = genAI.getGenerativeModel({ 
//   model: "gemini-1.5-flash",
//   tools: [dispatchTool] 
// });
