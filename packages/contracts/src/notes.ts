import { z } from 'zod';
import { memberIdSchema } from '@dayweave/contracts/identifiers';
import { validText } from '@dayweave/contracts/text';

export const familyNoteUpdateSchema = z.strictObject({
  text: validText.regex(/^[\s\S]{0,500}$/u),
  version: z.int32().nonnegative(),
});
export const familyNoteSchema = familyNoteUpdateSchema.extend({
  editorMemberId: memberIdSchema.nullable(),
});
export type FamilyNoteUpdate = z.infer<typeof familyNoteUpdateSchema>;
export type FamilyNote = z.infer<typeof familyNoteSchema>;
