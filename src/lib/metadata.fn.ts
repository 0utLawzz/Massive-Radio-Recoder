import { createServerFn } from "@tanstack/react-start";
import type { LiveMetadataRequest, LiveMetadataResponse } from "@/lib/metadata.server";

export const getLiveStreamMetadata = createServerFn({ method: "POST" })
  .validator((raw: LiveMetadataRequest) => raw)
  .handler(async ({ data }): Promise<LiveMetadataResponse> => {
    const { fetchLiveMetadataServer } = await import("./metadata.server");
    return fetchLiveMetadataServer(data);
  });
