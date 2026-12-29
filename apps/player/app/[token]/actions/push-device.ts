"use server";

import {
  pushSubscriptionSchema,
  registerPushDevice,
  removePushDevice,
  sendTestPush,
  type TestPushResult,
} from "@repo/push-notifications";
import { z } from "zod";

const deviceSchema = z.object({
  token: z.string().min(1),
  endpoint: z.url(),
});

const registrationSchema = z.object({
  token: z.string().min(1),
  subscription: pushSubscriptionSchema,
  replaces: z.array(z.string()).max(2),
});

export async function registerDevice(input: unknown): Promise<boolean> {
  return registerPushDevice(registrationSchema.parse(input));
}

export async function removeDevice(input: unknown): Promise<void> {
  await removePushDevice(deviceSchema.parse(input));
}

export async function testDevice(input: unknown): Promise<TestPushResult> {
  return sendTestPush(deviceSchema.parse(input));
}
