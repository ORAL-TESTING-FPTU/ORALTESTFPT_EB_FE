import { z } from "zod";
import { QUESTION_TYPES } from "./model";

export const builderQuestionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(QUESTION_TYPES),
  points: z.number().finite().positive(),
  prompt: z.string(),
  explanation: z.string(),
  difficulty: z.enum(["EASY", "AVERAGE", "CHALLENGING"]),
  answerConfiguration: z.object({
    choices: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
    correctChoiceId: z.string().optional(),
    correctChoiceIds: z.array(z.string()).optional(),
    correctBoolean: z.boolean().optional(),
    acceptedAnswer: z.string().optional(),
    matchingPairs: z.array(z.object({ id: z.string(), left: z.string(), right: z.string() })).optional(),
    expectedAnswer: z.string().optional(),
    rubric: z.string().optional(),
    mediaUrl: z.string().optional(),
  }),
});

export type BuilderQuestionSchema = z.infer<typeof builderQuestionSchema>;
