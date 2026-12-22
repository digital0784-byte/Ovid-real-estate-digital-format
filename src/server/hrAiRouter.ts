import express from "express";
import { GoogleGenAI } from "@google/genai";
import { fetchUserProfileWithIdToken } from "./firestoreUserLookup";
import { createRateLimiter } from "./rateLimit";

const ALLOWED_HR_AI_ROLES = new Set([
  "Super Admin",
  "Director",
  "Directory",
  "Head Office",
  "HR Manager",
  "HR",
  "Finance Manager",
  "Operation Manager",
  "Office Manager",
  "Project Manager",
  "Section Head",
  "Auditor",
]);

const HR_AI_SYSTEM_INSTRUCTION = `You are the Ovid Real Estate Enterprise HR Advisory Assistant.
STRICT GOVERNANCE RULES:
1. You provide ONLY informational summaries, HR data analysis, training recommendations, recruitment checklist assistance, workforce insights, and Ethiopian HR policy guidance.
2. You MUST NEVER make or recommend final, autonomous employment decisions regarding hiring, firing, termination, disciplinary penalties, promotions, or salary changes. Always state that qualified human HR management and leadership make all final decisions.
3. Never fabricate employee records, salaries, or statutory rates. If data is missing from the provided summary context, say so clearly.
4. Keep statutory references labeled as "verify against current Ethiopian labor/tax/pension law with legal counsel before production action".
5. Respond in the same language as the user's question (English or Amharic).
6. Be concise, structured, and factual.`;

export interface HrAiRouterDeps {
  verifyAppCheck: express.RequestHandler;
  requireAuth: express.RequestHandler;
  requireActiveUser: express.RequestHandler;
  getProjectConfig: () => { projectId: string; databaseId: string };
}

export function createHrAiRouter(deps: HrAiRouterDeps) {
  const router = express.Router();
  const hrAiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    name: "HR AI Assistant",
  });

  router.post(
    "/api/hrm/ai-assistant",
    deps.verifyAppCheck,
    deps.requireAuth,
    deps.requireActiveUser,
    hrAiLimiter,
    async (req: express.Request, res: express.Response) => {
      try {
        const authUser = (req as any).user || {};
        const uid = String(authUser.uid || "").trim();
        const authHeader = String(req.headers.authorization || "");
        const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        const appCheckToken = String(req.headers["x-firebase-appcheck"] || "").trim() || undefined;
        const { projectId, databaseId } = deps.getProjectConfig();

        if (!uid || !idToken) {
          return res.status(401).json({ error: "Authentication required." });
        }

        // Verify caller's HR authorization using zero-IAM Firestore REST lookup
        const profileResult = await fetchUserProfileWithIdToken({
          uid,
          idToken,
          projectId,
          databaseId,
          appCheckToken,
        });
        const userRole = String(profileResult.data?.role || authUser.role || "Pending");
        if (!ALLOWED_HR_AI_ROLES.has(userRole)) {
          return res.status(403).json({
            error: "You do not have permission to use the HR Management AI Assistant.",
          });
        }

        const prompt = String(req.body?.prompt || "").trim();
        const topic = String(req.body?.topic || "general").trim().slice(0, 60);
        const language = req.body?.language === "am" ? "Amharic" : "English";
        const rawSummary = req.body?.hrSummary && typeof req.body.hrSummary === "object" ? req.body.hrSummary : {};

        if (!prompt || prompt.length < 2) {
          return res.status(400).json({ error: "Please enter a question for the HR assistant." });
        }
        if (prompt.length > 2000) {
          return res.status(400).json({ error: "Prompt must be 2000 characters or fewer." });
        }

        // Allowlist strictly non-PII, non-medical, non-disciplinary aggregated HR metrics
        const safeContext = {
          totalEmployees: Number(rawSummary.totalEmployees || 0),
          activeEmployees: Number(rawSummary.activeEmployees || 0),
          newEmployees: Number(rawSummary.newEmployees || 0),
          resignedEmployees: Number(rawSummary.resignedEmployees || 0),
          retiredEmployees: Number(rawSummary.retiredEmployees || 0),
          turnoverRatePercent: Number(rawSummary.turnoverRatePercent || 0),
          attendanceRatePercent: Number(rawSummary.attendanceRatePercent || 0),
          absenteeismRatePercent: Number(rawSummary.absenteeismRatePercent || 0),
          avgPerformanceScore: Number(rawSummary.avgPerformanceScore || 0),
          avgTrainingRating: Number(rawSummary.avgTrainingRating || 0),
          totalPayrollCost: Number(rawSummary.totalPayrollCost || 0),
          totalOvertimeCost: Number(rawSummary.totalOvertimeCost || 0),
          pendingProbationsCount: Number(rawSummary.pendingProbationsCount || 0),
          openVacanciesCount: Number(rawSummary.openVacanciesCount || 0),
          departmentStats: Array.isArray(rawSummary.departmentStats)
            ? rawSummary.departmentStats.slice(0, 20).map((d: any) => ({
                department: String(d?.department || "").slice(0, 60),
                total: Number(d?.total || 0),
                active: Number(d?.active || 0),
                avgPerformance: Number(d?.avgPerformance || 0),
              }))
            : [],
        };

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
          return res.status(503).json({
            error: "AI HR Assistant is not configured on this server (missing GEMINI_API_KEY).",
          });
        }

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: { "User-Agent": "aistudio-build" },
          },
        });

        const interaction = await (ai as any).interactions.create({
          model: "gemini-helium",
          system_instruction: HR_AI_SYSTEM_INSTRUCTION,
          input: `Topic: ${topic}\nPreferred language: ${language}\nAggregated HR Metrics (no personal/medical/disciplinary PII included):\n${JSON.stringify(
            safeContext
          )}\n\nUser Question:\n${prompt}`,
          store: false,
        });

        const answerText =
          typeof interaction?.output_text === "string" && interaction.output_text.trim()
            ? interaction.output_text.trim()
            : Array.isArray(interaction?.outputs)
            ? interaction.outputs
                .map((o: any) => (typeof o?.text === "string" ? o.text : ""))
                .filter(Boolean)
                .join("\n")
                .trim()
            : "";

        if (!answerText) {
          return res.status(502).json({
            error: "The AI service returned an empty response. Please try again.",
          });
        }

        return res.json({
          answer: answerText,
          advisoryOnly: true,
          disclaimer:
            language === "Amharic"
              ? "ይህ ምላሽ ለመረጃና ምክር ብቻ ነው። የመጨረሻ የቅጥር፣ የስንብት፣ የደመወዝ ወይም የዲሲፕሊን ውሳኔዎች በሰው ኃይልና በአመራር አካላት መወሰን አለባቸው።"
              : "Advisory only. Final hiring, disciplinary, salary, promotion, and termination decisions must be made by authorized human HR and executive leadership.",
        });
      } catch (err: any) {
        console.error("[HR AI Assistant] Error:", err?.message || err);
        return res.status(500).json({
          error: "Unable to complete HR AI request right now. Please try again later.",
        });
      }
    }
  );

  return { router };
}
