import { createServerFn } from "@tanstack/react-start";
import type { SocialPlatformId } from "@/lib/social-publish";
import type { DispatchSocialInput, SocialEnvReadiness } from "@/lib/social-publish.server";

export const getSocialEnvReadiness = createServerFn({ method: "POST" }).handler(
  async (): Promise<SocialEnvReadiness> => {
    const { readSocialEnvReadiness } = await import("./social-publish.server");
    return readSocialEnvReadiness();
  },
);

export const testSocialProfile = createServerFn({ method: "POST" })
  .validator(
    (raw: { platform: SocialPlatformId; authMode: "webhook" | "server-env" | "oauth-token"; webhookUrl?: string }) =>
      raw,
  )
  .handler(async ({ data }) => {
    const { runSocialProfileTest } = await import("./social-publish.server");
    return runSocialProfileTest(data);
  });

export const dispatchSocialPost = createServerFn({ method: "POST" })
  .validator((raw: DispatchSocialInput) => raw)
  .handler(async ({ data }) => {
    const { executeSocialDispatch } = await import("./social-publish.server");
    return executeSocialDispatch(data);
  });
