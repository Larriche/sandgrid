import { z } from "zod";

const emailAddressSchema = z.string().email();

const oneOrManyEmailsSchema = z.union([
  emailAddressSchema,
  z.array(emailAddressSchema).min(1),
]);

const attachmentSchema = z.object({
  filename: z.string().min(1),
  content: z.string().min(1),
  type: z.string().optional(),
  disposition: z.enum(["attachment", "inline"]).optional(),
  contentId: z.string().optional(),
});

export const sdkMailSendSchema = z
  .object({
    to: oneOrManyEmailsSchema,
    cc: oneOrManyEmailsSchema.optional(),
    bcc: oneOrManyEmailsSchema.optional(),
    from: emailAddressSchema,
    replyTo: emailAddressSchema.optional(),
    subject: z.string().optional(),
    text: z.string().optional(),
    html: z.string().optional(),
    attachments: z.array(attachmentSchema).optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.text && !value.html) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one of text or html is required",
        path: ["text"],
      });
    }
  });

export type SdkMailSendPayload = z.infer<typeof sdkMailSendSchema>;

export const webhookConfigSchema = z
  .object({
    targetUrl: z.string().url().nullable().optional(),
    authHeader: z.string().optional(),
    enabled: z.boolean().optional(),
    timeoutMs: z.number().int().min(100).max(30000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.enabled === true && !value.targetUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetUrl"],
        message: "targetUrl is required when webhook dispatching is enabled",
      });
    }
  });

const eventTypeSchema = z.enum([
  "open",
  "click",
  "bounce",
  "dropped",
  "deferred",
  "spamreport",
  "unsubscribe",
  "group_unsubscribe",
  "group_resubscribe",
]);

export const messageEventCreateSchema = z
  .object({
    event: eventTypeSchema,
    recipient: emailAddressSchema.optional(),
    url: z.string().url().optional(),
    ip: z.string().optional(),
    useragent: z.string().optional(),
    reason: z.string().optional(),
    status: z.string().optional(),
    type: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.event === "click" && !value.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message: "url is required when event is click",
      });
    }
  });

export type WebhookConfigInput = z.infer<typeof webhookConfigSchema>;
export type MessageEventCreateInput = z.infer<typeof messageEventCreateSchema>;

export function toEmailArray(value: string | string[] | undefined): string[] {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}
