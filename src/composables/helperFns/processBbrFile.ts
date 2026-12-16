import { ref, type Ref, readonly } from "vue";
import { decodeBase64File } from "./decodeBase64File";
import { unzipFile } from "./unzipFile";
import { processXML } from "./processXML";

export interface BbrFileProcessor {
  processFile: (file: File) => Promise<Document>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  clearError: () => void;
}

const extractReplayPayload = (content: string): string => {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) {
    return trimmed;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("Replay file looks like JSON but could not be parsed.");
  }

  const replayData = (parsed as { replayData?: unknown }).replayData;
  if (typeof replayData !== "string" || !replayData) {
    throw new Error("Replay file is missing the replayData field.");
  }
  return replayData.trim();
};

export const useBbrFileProcessor =(): BbrFileProcessor => {
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  const processFile = async (file: File): Promise<Document> => {
    if (!file) {
      throw new Error("No file provided");
    }

    isLoading.value = true;
    error.value = null;

    try {
      // Decode the file
      const decoded = await decodeBase64File(file);

      // Newer BBR files are JSON with the compressed replay in `replayData`;
      // older files are the base64 payload on its own.
      const payload = extractReplayPayload(decoded);

      // Unzip the file
      const unzipped = await unzipFile(payload);

      // Recursive base64 decode on the XML string
      const processedXML = await processXML(unzipped);

      return processedXML;
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : "Unknown error occurred";
      error.value = errorMessage;
      console.error("Error processing BBR file:", err);
      throw err;
    } finally {
      isLoading.value = false;
    }
  };

  const clearError = () => {
    error.value = null;
  };

  return {
    processFile,
    isLoading: readonly(isLoading),
    error: readonly(error),
    clearError,
  };
};
