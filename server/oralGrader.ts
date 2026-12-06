import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { OralExamRubricCriterion, OralExamSession, WorkspaceContextSnapshot } from '../shared/types.ts';
import { retrieveContextForQuery } from './gemini.ts';
import { formatWorkspaceContextPrompt } from './synthesisEngine.ts';

export class OralGraderError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'OralGraderError';
    this.statusCode = statusCode;
  }
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new OralGraderError(
      'GEMINI_API_KEY is required for calibrated Gemini Decisions API oral exam grading.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const CONCEPTUAL_CRITERIA = [
  'Incorrect or off-topic core physical/conceptual statement.',
  'Partial recall with major factual gaps or vague definitions.',
  'Mostly accurate core definition with minor imprecision.',
  'Rigorous, exact, and well-grounded statement of core principles.',
];

const MECHANISM_CRITERIA = [
  'No causal mechanism, derivation, or mathematical structure provided.',
  'Mentions surface phenomenon without explaining why or how it operates.',
  'Explains causal mechanism cleanly with partial formal relationships.',
  'Complete mechanistic derivation linking cause, variables, and constraints.',
];

const EDGE_CASE_CRITERIA = [
  'Ignores boundary conditions, assumptions, or limiting regimes.',
  'Implicitly assumes ideal regime without stating assumptions.',
  'Identifies primary regime assumptions or limitations.',
  'Explicitly analyzes boundary conditions, edge cases, and failure regimes.',
];

const CLARITY_CRITERIA = [
  'Disorganized or contradictory explanation.',
  'Understandable but imprecise scientific terminology.',
  'Clear structure using appropriate domain terminology.',
  'Concise, authoritative, and unambiguous scientific exposition.',
];

export async function gradeOralExamWithDecisions(params: {
  topic: string;
  question: string;
  studentAnswer: string;
  groundTruthContext?: string;
  contextSnapshot?: WorkspaceContextSnapshot;
}): Promise<{
  session: OralExamSession;
  sm2Quality: 'again' | 'good' | 'easy';
}> {
  const decisionsAi = getDecisionsClient();
  const topic = params.topic.trim();
  const question = params.question.trim();
  const studentAnswer = params.studentAnswer.trim();

  if (!topic || !question || !studentAnswer) {
    throw new OralGraderError('topic, question, and studentAnswer are all required.', 400);
  }

  const localCtx = retrieveContextForQuery(`${topic} ${question}`);
  const referenceSnippet =
    params.groundTruthContext?.trim() ||
    localCtx.topArticles
      .slice(0, 2)
      .map((a) => `${a.title}: ${a.shortDefinition} ${a.fundamentalPrinciples.slice(0, 3).join(' ')}`)
      .join('\n') ||
    formatWorkspaceContextPrompt(params.contextSnapshot).text ||
    `Standard academic consensus on ${topic}.`;

  const payload = {
    topic,
    question,
    reference_ground_truth: referenceSnippet.slice(0, 4000),
    student_answer: studentAnswer.slice(0, 5000),
  };

  try {
    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: [
        {
          type: 'text',
          text: JSON.stringify(payload),
        },
      ],
      questions: {
        conceptual_accuracy: {
          type: 'score',
          instructions:
            'Evaluate the conceptual and factual accuracy of `student_answer` relative to `question` and `reference_ground_truth`.',
          criteria: CONCEPTUAL_CRITERIA,
        },
        mechanism_depth: {
          type: 'score',
          instructions:
            'Evaluate the depth of causal, mechanistic, or mathematical explanation in `student_answer`.',
          criteria: MECHANISM_CRITERIA,
        },
        edge_cases: {
          type: 'score',
          instructions:
            'Evaluate how well `student_answer` addresses boundary conditions, assumptions, and regime limits.',
          criteria: EDGE_CASE_CRITERIA,
        },
        clarity: {
          type: 'score',
          instructions:
            'Evaluate the precision and clarity of scientific communication in `student_answer`.',
          criteria: CLARITY_CRITERIA,
        },
        mastered: {
          type: 'noul',
          instructions:
            'Does `student_answer` demonstrate sufficient mastery of `topic` and `question` to advance in spaced repetition?',
          criteria: {
            true_description: 'Accurate core principle plus sound mechanistic or boundary reasoning.',
            false_description: 'Contains major conceptual errors, missing mechanism, or vague hand-waving.',
          },
        },
        misconception_pattern: {
          type: 'choice',
          instructions:
            'Classify the primary error or misconception pattern in `student_answer`, or select none if sound.',
          criteria: {
            boundary_omission: 'Core concept right, but overlooks regime limits or key assumptions.',
            causal_reversal: 'Confuses cause and effect or misstates direction of dependence.',
            factual_error: 'Direct contradiction with verified principles or equations.',
            incomplete_mechanism: 'States outcome without explaining the underlying mechanism.',
            none: 'No substantive scientific misconception detected.',
          },
        },
      },
    });

    const answers = result.answers;
    if (!answers) {
      throw new OralGraderError(
        `Decisions API returned no answers (${JSON.stringify(result.prompt_feedback || 'blocked')}).`,
        400
      );
    }

    const extractScore = (key: string, name: string, criteria: string[]): OralExamRubricCriterion => {
      const ans = answers[key];
      if (!ans || ans.type !== 'score') {
        throw new OralGraderError(`Missing Decisions API score answer for ${key}.`, 502);
      }
      const maxScore = criteria.length - 1;
      const topEntry = Object.entries(ans.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];
      return {
        name,
        score: ans.score,
        maxScore,
        normalized: maxScore > 0 ? ans.score / maxScore : 0,
        topLabel: (topEntry && ans.legend[topEntry]) || criteria[Math.round(ans.score)] || '',
        confidence: ans.confidence,
      };
    };

    const conceptual_accuracy = extractScore('conceptual_accuracy', 'Conceptual Accuracy', CONCEPTUAL_CRITERIA);
    const mechanism_depth = extractScore('mechanism_depth', 'Mechanism Depth', MECHANISM_CRITERIA);
    const edge_cases = extractScore('edge_cases', 'Boundary & Edge Cases', EDGE_CASE_CRITERIA);
    const clarity = extractScore('clarity', 'Precision & Clarity', CLARITY_CRITERIA);

    const masteredAns = answers.mastered;
    const misconceptionAns = answers.misconception_pattern;
    const masteryProb = masteredAns?.type === 'noul' ? masteredAns.noul : 0;
    const masteryConf = masteredAns?.type === 'noul' ? masteredAns.confidence : 0.5;
    const misconceptionCat = misconceptionAns?.type === 'choice' ? misconceptionAns.choice : 'none';
    const misconceptionConf = misconceptionAns?.type === 'choice' ? misconceptionAns.confidence : 0.5;

    const overallScore =
      (conceptual_accuracy.normalized +
        mechanism_depth.normalized +
        edge_cases.normalized +
        clarity.normalized) /
      4;
    const mastered = masteryProb >= 0.55;
    const sm2Quality: 'again' | 'good' | 'easy' =
      overallScore >= 0.8 && mastered ? 'easy' : mastered ? 'good' : 'again';

    const now = Date.now();
    const session: OralExamSession = {
      id: `exam-${crypto.randomUUID().slice(0, 8)}`,
      topic,
      question,
      studentAnswer,
      overallScore,
      mastered,
      masteryConfidence: masteryConf,
      misconceptionCategory: misconceptionCat,
      misconceptionConfidence: misconceptionConf,
      rubric: {
        conceptual_accuracy,
        mechanism_depth,
        edge_cases,
        clarity,
      },
      nextReviewSummary:
        sm2Quality === 'easy'
          ? 'SM-2 Easy · Interval extended'
          : sm2Quality === 'good'
            ? 'SM-2 Good · Standard retention step'
            : 'SM-2 Again · Re-queued for 5-minute reinforcement',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'local',
    };

    return { session, sm2Quality };
  } catch (err) {
    if (err instanceof OralGraderError) throw err;
    const msg = err instanceof Error ? err.message : 'Decisions API grading failed.';
    throw new OralGraderError(msg, 502);
  }
}
